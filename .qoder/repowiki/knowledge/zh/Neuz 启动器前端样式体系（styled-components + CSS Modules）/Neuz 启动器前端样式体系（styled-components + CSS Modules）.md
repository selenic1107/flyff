---
kind: frontend_style
name: Neuz 启动器前端样式体系（styled-components + CSS Modules）
category: frontend_style
scope:
    - '**'
source_files:
    - src/index.css
    - src/Launcher.tsx
    - src/components/Modal.tsx
    - src/components/config/ConfigPanel.tsx
    - src/components/config/ConfigLabel.tsx
    - package.json
---

## 样式系统与框架

该 Neuz 启动器采用 **styled-components** 作为核心样式方案，结合 React 的 className 和少量全局 CSS，形成组件级样式封装模式。项目基于 Tauri + React 技术栈，使用 Create React App (react-scripts) 构建。

## 核心样式架构

### styled-components 组件化样式
- 每个 UI 组件都通过 `styled(Component)` HOC 包裹，将样式与组件逻辑紧密绑定
- 主要组件如 `Launcher`、`Modal`、`ConfigPanel`、`ConfigLabel` 均采用此模式
- 支持模板字符串中的动态样式（如随机背景图、状态驱动的样式变化）

### 全局样式基础
- `src/index.css` 提供基础重置：`box-sizing: border-box`、系统字体栈、禁用文本选择等
- 代码字体使用 `source-code-pro, Menlo, Monaco, Consolas` 等 monospace 字体
- 全局启用 `-webkit-font-smoothing` 和 `-moz-osx-font-smoothing` 优化字体渲染

### 设计令牌与主题
- 颜色系统基于 HSL/HSLA 色彩空间，大量使用半透明背景 `hsla(203, 100%, 0%, .75)`
- 统一的毛玻璃效果：`backdrop-filter: blur(.5rem)` / `blur(.9rem)`
- 圆角规范：`.25rem` 为标准圆角单位
- 阴影系统：多层 box-shadow 营造深度感

## 组件样式约定

### 按钮系统
- `.btn` 类提供统一按钮样式，支持 `.sm`、`.m` 尺寸变体
- 悬停效果包含背景色过渡、阴影增强动画
- 响应式宽度：`width: calc(min(500px, max(250px, 40vw)))`

### 模态框系统
- 标准化 modal-overlay、modal-wrapper、modal 结构
- 固定定位覆盖层，z-index 层级管理（1040-1050）
- 点击遮罩层关闭功能

### 配置面板系统
- 垂直布局为主，使用 flex-direction: column
- 统一的间距系统：gap: .5rem
- 滚动容器处理：overflow: auto

## 资源管理
- 图片资源集中在 `src/assets/` 目录
- 支持多分辨率图标（16x16、128x128、512x512）
- 背景图片随机切换机制（冰霜/普通两种主题）

## 响应式设计策略
- 主要使用 vw/vh 视口单位实现自适应布局
- Flexbox 为主要布局方案，避免复杂网格系统
- 移动端适配相对简单，主要针对桌面端优化

## 状态驱动样式
- 通过 Recoil 状态管理控制样式显示（如帮助文本展开/收起）
- 条件渲染配合样式类名实现交互反馈
- 动画效果使用 CSS keyframes（如 wiggle 动画）

## 约束与限制
- 未使用 CSS-in-JS 以外的样式方案（无 SCSS、LESS、Tailwind）
- 组件样式与逻辑强耦合，缺乏独立的样式文件
- 缺少统一的设计系统和主题变量管理
- 浏览器兼容性基于 browserslist 配置，主要面向现代浏览器