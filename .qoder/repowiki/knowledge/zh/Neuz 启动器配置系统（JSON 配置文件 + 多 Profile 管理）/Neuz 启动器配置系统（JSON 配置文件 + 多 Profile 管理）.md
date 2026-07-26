---
kind: configuration_system
name: Neuz 启动器配置系统（JSON 配置文件 + 多 Profile 管理）
category: configuration_system
scope:
    - '**'
source_files:
    - src-tauri/src/ipc/bot_config.rs
    - src/models/BotConfig.tsx
    - src-tauri/src/main.rs
    - src-tauri/tauri.conf.json
    - src/Launcher.tsx
    - src/components/behaviors/FarmingConfig.tsx
---

## 系统概述

Neuz 启动器采用基于 JSON 文件的本地持久化配置方案，通过 Tauri IPC 在 React 前端与 Rust 后端之间同步配置。配置按「Profile（用户档案）」维度隔离存储，每个 Profile 拥有独立的配置文件和附加数据目录。

## 核心架构

### 配置数据结构
- **Rust 端** (`src-tauri/src/ipc/bot_config.rs`): 使用 `serde` 的 `Serialize/Deserialize` 定义配置结构体，包括 `BotConfig`、`FarmingConfig`、`SupportConfig`、`ShoutConfig` 等，所有字段均为 `Option<T>` 类型以支持默认值回退
- **前端端** (`src/models/BotConfig.tsx`): TypeScript 类型定义与 Rust 端保持同步，包含槽位配置、行为模式等完整结构

### 配置存储机制
- **存储位置**: 使用 Tauri 的 `app_data_dir()` 获取应用数据目录
- **文件命名**: `.botconfig_{profile_id}` (如 `.botconfig_DEFAULT`)
- **目录结构**: `profile_{profile_id}/` 用于存储每个 Profile 的附加数据
- **序列化格式**: JSON 格式，通过 `serde_json` 进行读写

### 配置同步流程
1. **启动时加载**: `BotConfig::deserialize_or_default()` 从磁盘读取配置，不存在则返回默认值
2. **运行时监听**: 通过全局事件 `bot_config_c2s` 接收前端配置变更
3. **变更检测**: 使用 `change_id` 计数器确保前后端同步一致性
4. **持久化保存**: 配置变更后调用 `serialize()` 写入磁盘
5. **状态广播**: 通过 `bot_config_s2c` 事件将最新配置推送给前端

### Profile 管理系统
- **创建/删除/重命名/复制**: 通过 Tauri 命令提供完整的 Profile CRUD 操作
- **默认 Profile**: 首次启动自动创建 `profile_DEFAULT`
- **隔离性**: 每个 Profile 拥有独立的配置文件和数据目录

## 配置项分类

### 打猎配置 (FarmingConfig)
- 技能槽位配置 (9 个快捷栏 × 10 个槽位)
- 怪物识别参数 (颜色阈值、名称宽度范围)
- 战斗策略 (AOE 数量、优先级、冷却时间)
- AFK 处理 (超时断开、死亡断开)

### 辅助配置 (SupportConfig)
- 团队辅助技能槽位
- 距离限制、Buff 间隔
- 队伍状态检测

### 喊话配置 (ShoutConfig)
- 喊话间隔、消息列表
- AFK 相关设置

## 设计特点

- **向后兼容**: 所有配置字段为可选类型，新增字段不影响旧配置
- **默认值保护**: 缺失字段自动回退到合理默认值
- **运行状态分离**: 保存时自动清除 `is_running` 等运行时状态
- **线程安全**: 使用 `parking_lot::RwLock` 保证多线程访问安全
- **调试友好**: 详细的日志记录和错误处理