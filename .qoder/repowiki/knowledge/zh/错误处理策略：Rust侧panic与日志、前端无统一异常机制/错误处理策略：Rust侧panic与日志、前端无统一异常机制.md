---
kind: error_handling
name: 错误处理策略：Rust侧panic与日志、前端无统一异常机制
category: error_handling
scope:
    - '**'
source_files:
    - src-tauri/src/main.rs
    - src-tauri/src/behavior/farming_behavior.rs
    - src/Launcher.tsx
---

该仓库是一个基于 Tauri 的跨平台桌面应用（React 前端 + Rust 后端），用于自动化驱动 FlyFF 游戏客户端。在错误处理方面，代码库没有建立统一的错误类型或错误传播体系，而是采用了较为松散的处理方式：

**Rust 后端（src-tauri/src）**
- 大量使用 `unwrap()` 和 `expect()` 直接解包 Option/Result，未进行错误传播。例如在 `main.rs` 中通过 `.unwrap()` 获取窗口句柄、路径解析结果等；在行为模块（如 `farming_behavior.rs`）中对配置项、时间戳等进行 unwrap 操作。
- 使用 `slog` 结构化日志记录错误信息，并通过 Sentry 集成上报崩溃和错误事件。`main.rs` 中初始化了 Sentry 客户端选项，将日志输出到 stdout 并同步到 Sentry。
- 对于 I/O 操作（如文件读写、目录创建），部分使用 `?` 运算符返回 `io::Result`，但许多地方直接使用 `drop()` 忽略错误。
- 没有定义自定义错误类型，也没有使用 `anyhow`、`thiserror` 等错误处理 crate。
- 程序崩溃时依赖 Rust 默认的 panic 处理，通过 Sentry 捕获崩溃堆栈。

**前端（src/）**
- React 组件中没有统一的错误边界（Error Boundary）或全局错误处理器。
- 异步调用（Tauri invoke）使用 Promise.then() 链式调用，但没有 catch 错误处理分支。
- 配置文件更新通过全局事件监听，解析失败时仅记录日志而不向上抛出。
- 没有 try-catch 块或错误状态管理。

**主要问题**
- 缺乏一致的错误处理模式，导致潜在的空指针解引用风险
- 用户无法获得有意义的错误反馈
- 调试困难，虽然有良好的日志系统，但错误上下文不够丰富
- 前端和后端的错误处理策略不一致