---
kind: dependency_management
name: 依赖管理（Yarn + Cargo 双包管理器）
category: dependency_management
scope:
    - '**'
source_files:
    - package.json
    - yarn.lock
    - src-tauri/Cargo.toml
    - src-tauri/Cargo.lock
---

本仓库采用前后端分离的双包管理器策略：前端使用 Yarn（v1 lockfile），后端 Rust/Tauri 使用 Cargo。两者均通过锁定文件保证可重复构建，且未使用私有注册表或 vendoring。

**前端依赖管理（Yarn）**
- 声明文件：`package.json`，包含 `dependencies` 与 `devDependencies` 两部分，核心依赖包括 React 18、Tauri API、Recoil、styled-components、react-scripts 等。
- 锁定文件：根目录 `yarn.lock`（yarn.lock v1），由 Yarn 自动生成并纳入版本控制，确保所有开发者安装完全一致的依赖树。
- 脚本命令：`start`、`build`、`test`、`eject` 基于 react-scripts；`tauri`、`tauri:build`、`tauri:dev` 调用 Tauri CLI；`fmt` 委托到 `src-tauri` 执行 `cargo fmt`。
- 浏览器兼容性通过 `browserslist` 配置限定生产/开发环境目标。
- 未发现 `.npmrc`、`.yarnrc`、`pnpm-lock.yaml`、`node_modules` 或私有 registry 配置，依赖全部来自公共 npm/yarn 源。

**Rust 依赖管理（Cargo）**
- 声明文件：`src-tauri/Cargo.toml`，定义 package 元数据、`[dependencies]`、`[build-dependencies]`、`[features]`。
- 锁定文件：`src-tauri/Cargo.lock`（version = 3），由 Cargo 自动生成并纳入版本控制，记录每个 crate 的精确版本与 checksum。
- 关键依赖：`tauri 1.4`（启用 `api-all` features）、`rand`、`image`、`guard`、`parking_lot`、`rayon`、`serde`/`serde_json`、`slog` 系列日志库、`sentry` 错误上报、`raw-window-handle` 以及通过 git URL 引入的 `libscreenshot`。
- 特性开关：默认启用 `custom-protocol` feature，用于生产模式下的自定义协议支持。
- 未发现 `Cargo.config`、私有 crates.io mirror、`vendor/` 目录或 `CARGO_HOME` 自定义配置，crate 全部从 crates.io 索引拉取。

**跨层约定与约束**
- 两个包管理器各自维护独立的锁定文件，提交至 Git 以保证 CI 与本地构建一致性。
- Tauri 前端通过 `@tauri-apps/api` 与 Rust 后端通信，版本号与 `src-tauri/Cargo.toml` 中的 `tauri 1.4` 保持对应。
- 构建脚本 `package.json` 中的 `tauri:build` 会触发 Tauri 打包流程，间接调用 `cargo build`，形成前后端联合构建链。
- 未发现自动更新依赖的工具（如 Dependabot、Renovate），依赖升级需手动修改 `package.json` 与 `Cargo.toml` 后重新生成锁定文件。