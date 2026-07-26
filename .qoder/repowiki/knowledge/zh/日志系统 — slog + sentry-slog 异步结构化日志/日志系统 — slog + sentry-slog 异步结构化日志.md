---
kind: logging_system
name: 日志系统 — slog + sentry-slog 异步结构化日志
category: logging_system
scope:
    - '**'
source_files:
    - src-tauri/src/main.rs
    - src-tauri/Cargo.toml
    - src-tauri/src/behavior/farming_behavior.rs
    - src-tauri/src/behavior/shout_behavior.rs
    - src-tauri/src/behavior/support_behavior.rs
---

## 使用的框架与工具
- Rust 后端使用 `slog`（2.7.0）作为核心日志库，配合 `slog-term`（2.9.0）输出到终端、`slog-async`（2.7.0）实现异步写入。
- 通过 `sentry`（0.27.0）+ `sentry-slog`（0.27.0）将错误/异常上报至 Sentry 服务。
- 前端仅使用 `console.log` 做简单调试输出，无独立日志框架。

## 核心文件与位置
- `src-tauri/src/main.rs`：应用启动时初始化 Sentry、构建 `slog_term::CompactFormat` 装饰器、`slog_async::Async` 异步 Drain，并创建根 Logger 注入 `AppState`。
- `src-tauri/Cargo.toml`：声明 `slog`、`slog-term`、`slog-async`、`sentry`、`sentry-slog` 依赖。
- `src-tauri/src/behavior/farming_behavior.rs`、`shout_behavior.rs`、`support_behavior.rs`：行为模块通过构造函数注入 `&Logger`，在关键路径调用 `slog::debug!` / `slog::info!` / `slog::error!` / `slog::trace!`。
- `src/components/utils/StopWatch.tsx`、`src/index.tsx`：前端仅用 `console.log` 打印少量调试信息。

## 架构与约定
- **全局 Logger 单例**：`main.rs` 中 `Logger::root(drain.fuse(), slog::o!())` 创建根 logger，并通过 `AppState { logger }` 由 Tauri 的 `.manage()` 管理，各 tauri command 和后台线程通过 `state.logger.clone()` 获取共享实例。
- **异步 Drain 链**：`slog_term::TermDecorator` → `CompactFormat` → `filter_level(Level::Trace)` → `slog_async::Async` → `sentry_slog::SentryDrain`，最终输出到 stdout 并桥接 Sentry。
- **结构化字段**：所有日志均通过 `slog::o!("key" => value, ...)` 附带上下文字段，如 `"event_payload"`、`"error"`、`"message"`、`"old_mode"`、`"new_mode"` 等，便于检索与分析。
- **日志级别策略**：默认过滤级别为 `Level::Trace`（最详细），业务关键路径使用 `debug!`（如喊话消息、行为停止）、`info!`（模式切换）、`error!`（配置解析失败）、`trace!`（配置变更事件）。未启用 `warn!` 级别的使用。
- **Sentry 集成**：初始化时设置 `release` 和 `server_name` 为版本号前缀，所有通过 slog 输出的 error 及以上级别自动上报。
- **前端无日志框架**：React 部分仅使用 `console.log` 做开发期调试，生产构建不输出额外日志。

## 约定与约束
- 所有 Rust 模块必须通过构造函数接收 `&Logger` 引用，禁止在模块内部自行创建 logger 实例。
- 日志输出统一使用 `slog::debug!` / `info!` / `error!` / `trace!` 宏，禁止直接使用 `println!` / `eprintln!` 记录业务日志。
- 每条日志必须包含有意义的结构化字段（键值对），便于按字段过滤与聚合。
- 日志输出目标固定为 stdout（终端）+ Sentry，未配置文件落盘或远程日志服务。
- 前端不使用任何日志库，仅保留 `console.log` 用于开发调试。