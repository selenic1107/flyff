---
kind: build_system
name: Tauri + React 构建与发布系统
category: build_system
scope:
    - '**'
source_files:
    - package.json
    - src-tauri/Cargo.toml
    - src-tauri/tauri.conf.json
    - .github/workflows/pr-nightly-build.yml
    - .github/workflows/pr-release-build.yml
    - .github/workflows/push-testing-build.yml
---

本项目采用 Tauri 作为跨平台桌面应用框架，将 React 前端与 Rust 后端打包为单一可执行文件。构建系统围绕 `yarn`、`react-scripts` 和 `tauri-cli` 组织，通过 GitHub Actions 实现多平台 CI/CD 流水线。

**构建流程**
- 前端构建：使用 `react-scripts build`（由 `yarn build` 触发），输出到 `build/` 目录
- Rust 后端：基于 Cargo 管理，Rust 版本要求 1.57+，使用 `tauri-build` 作为构建依赖
- 打包集成：`tauri.conf.json` 中配置 `beforeBuildCommand: "yarn build"`，确保前端先于 Rust 编译完成
- 开发模式：`tauri dev` 启动时连接 `http://localhost:3000` 的 React 开发服务器

**多平台支持**
- Windows：生成 MSI 安装包（位于 `releases/` 目录，按版本号命名如 `Neuz_0.16.2_x64_en-US.msi`）
- macOS：通过 `macos-latest` 构建，支持 `.app` 包格式
- Linux：通过 `ubuntu-20.04` 构建，需要 GTK3、WebKitGTK 等系统依赖

**CI/CD 流水线**
- `push-testing-build.yml`：所有分支 push 触发测试构建
- `pr-nightly-build.yml`：dev 分支 PR 合并后生成 nightly 预发布版本
- `pr-release-build.yml`：main 分支 PR 合并后生成正式 release 版本
- 所有工作流均使用 `tauri-apps/tauri-action@v0` 自动创建 GitHub Release

**版本管理策略**
- 前端版本在 `package.json` 中定义（当前 0.1.0）
- 包名版本在 `src-tauri/tauri.conf.json` 中单独设置（当前 0.16.4）
- 实际发布的 MSI 文件名包含完整版本号，表明版本可能独立管理
- GitHub Releases 标签格式：`Neuz-v__VERSION__`（正式版）或 `Neuz-nightly-v__VERSION__`（预发布版）

**关键约束**
- Ubuntu 构建环境必须安装 GTK3、WebKitGTK、AppIndicator、SVG 渲染库等依赖
- Node.js 固定使用 v20，Rust 使用 stable 工具链
- 安全配置启用 `api-all` allowlist，CSP 允许 `unsafe-eval` 和 `unsafe-inline`
- 更新功能默认关闭（`updater.active: false`）