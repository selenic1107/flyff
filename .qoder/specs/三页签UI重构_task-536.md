# 三页签 UI 重构实施计划

## 核心设计决策

**数据源不变原则**：`slot_bars` 仍是唯一数据源，Rust 端槽位选择、冷却管理、按键发送逻辑（`get_usable_slot_index`/`send_slot_eval`/`sendSlot`）全部不动。新 UI 只是换一种渲染/编辑方式：

- 快捷键下拉选项 → `slot_bars[0]`（F1 栏）的槽位位置：`1~9,0` → slot 0-9；`alt+1~alt+0` → slot 10-19
- 选"关闭" → 该槽位置为 `Unused`（功能不启用）
- 同一页签内已被其他行占用的按键在下拉中置灰禁用，避免冲突
- 新 UI 只管理 bar 0（现有双行技能栏定制正是 bar 0 的 20 格，旧配置天然兼容）

**模式组合规则**：
- 勾选刷怪 → `mode=Farming`；勾选辅助 → `mode=Support`；仅勾选其他 → `mode=AutoShout`
- 其他的勾选状态存入 `BotConfig` 新字段 `others_enabled`，Rust 主循环据此并行执行喊话
- 食物/药丸/FP/MP 移到"其他"页签统一配置，保存时**同步写入** `farming_config` 和 `support_config` 的 `slot_bars[0]` 相同位置（游戏内物理按键本就是同一套），使两个 behavior 的 `check_restorations` 零改动

## 前端改动

### 1. 页签与开始控制（`src/MissionControl.tsx`、`components/TabControl.tsx`、`components/Tab.tsx`）
- Tab 改为「☑复选框 + 文字」样式（刷怪/辅助/其他），替代现在的图片页签
- 勾选逻辑：刷怪与辅助互斥（勾选一个自动取消另一个）；其他独立叠加
- 点击页签主体 = 切换显示面板；点击复选框 = 切换启用状态（当前显示面板与勾选状态解耦）
- 右上角「开 始/停 止」按钮：无任何勾选时禁用；点击后按上述规则组装 `mode` + `others_enabled` + `is_running` 发送 `bot_config_c2s`
- `models/BotConfig.tsx`：`BotConfigModel` 增加 `others_enabled: boolean`
- 在开始左侧增加【精简】按钮，精简后样式与之前类似，额外补充3个页签显示，去除聚焦功能

### 2. 新增公共组件（`src/components/config/`）
- **`CollapsibleSection.tsx`**：蓝绿色标题栏 + 右侧 V 箭头，可展开/收起，包裹各设置区块
- **`HotkeySelect.tsx`**：快捷键下拉，21 个选项（关闭、1~9、0、alt+1~alt+9、alt+0），接收 `occupiedKeys` 参数将已占用项置灰；内部封装「按键 ↔ slot index」换算
- **`SkillRow.tsx`**：一行技能配置 = [图标框（可选）] + HotkeySelect + [对目标/对自己复选框（可选）] + TimeInput 冷却 + [NumericInput 阈值%（可选）]，复用现有 `TimeInput`（自带"有效/无效"提示）和 `NumericInput`

### 3. 刷怪页签（重写 `components/behaviors/FarmingConfig.tsx`）
- 顶部信息行保留现状：状态、目标检测模式（`is_stop_fighting` 切换）、统计📊弹窗、设置⚙️弹窗（怪物检测/避障/死亡/AFK 等高级设置全部原样保留在设置弹窗内）
- 移除 `SlotBar` 组件，替换为三个 CollapsibleSection：
  - **挂机技能**：固定两行——攻击（`AttackSkill`）、AOE（`AOEAttackSkill`），每行：快捷键 + 冷却
  - **buff技能**：动态行（`BuffSkill`），显示为技能1、技能2……底部「增加+」按钮新增一行（新行默认"关闭"，选择按键后写入 slot_bars）；行尾提供删除
  - **拾取设置**：拾取动作（`PickupMotion`，仅快捷键）、拾取宠物（`PickupPet`，快捷键 + 冷却）
- 食物/药丸/MP/FP 不再出现在此页签

### 4. 辅助页签（重写 `components/behaviors/SupportConfig.tsx`）
- 顶部信息行保留：挂机时长、队伍开关、设置⚙️弹窗（Buff 检测间隔/容差/区域坐标/overlay 等原样保留）
- 两个 CollapsibleSection：
  - **buff技能**：滑动区域（`max-height` 4 行，`overflow-y: auto`），动态行 + 「增加+」按钮。每行：技能图标框（仅显示，不可点击）、快捷键、**对目标**☑、**对自己**☑、冷却
    - 对自己 → 复用现有 `self_buff_in_party` 槽位字段
    - 对目标 → `SlotModel`/Rust `Slot` 新增 `buff_on_target` 字段（缺省视为 true，旧配置兼容）
    - 底部「增加+」按钮新增一行（新行默认"关闭"，选择按键后写入 slot_bars）；行尾提供删除
    - **技能图标**：按 buff 行顺序从小到大读取 `src/assets/buff` 目录下的图标（`0.png`、`1.png`、`2.png` …… 共 `0.png~11.png` 12 个）。第 1 行显示 `0.png`，第 2 行显示 `1.png`，依此类推；超出图标数量的行显示占位空框。图标仅作视觉标识，不参与检测逻辑
    - **检测点编辑（单一入口）**：检测点只在设置⚙️弹窗中编辑，且**仅在"调试模式"（`debug_mode=true`）下可见**。弹窗内提供一个文本区域，集中输入所有 buff 技能的检测点数据——每行对应一个 buff 技能，**行序 = 快捷键槽位顺序**（`1→9→0→alt+1→…→alt+0`，与界面 buff 行排列一致），每行格式沿用现有 `@x,y,rrggbb|@x,y,rrggbb`，无检测点的技能留空行。数据仍按槽位存储在各自 `buff_detection_points` 字段，文本区域仅为批量编辑视图，改快捷键/删行不会导致检测点错位
  - **治疗技能**：固定三行——治疗（`HealSkill`，快捷键+冷却+阈值%）、群体治疗（`AOEHealSkill`，同上）、复活（`RezSkill`，快捷键+冷却，阈值列显示为不可用占位，因复活由目标死亡触发而非阈值）

### 5. 其他页签（新建 `components/behaviors/OthersConfig.tsx`，替代 ShoutConfig 挂载位置）
- **食物选择**（CollapsibleSection）：固定四行——食物（`Food`）、药丸（`Pill`）、FP（`FpRestorer`）、MP（`MpRestorer`），每行：快捷键 + 冷却 + 阈值%；修改时同步写入 farming 与 support 两份 `slot_bars[0]`
- **喊话内容**（CollapsibleSection）：整体复用现有 `ShoutConfig` 的 StringList（消息列表 + 应用按钮）与 TimeInput 间隔时间，数据仍存 `shout_config`

### 6. 清理
- `SlotBar.tsx` 不再被引用（保留文件或删除引用均可，计划：移除 FarmingConfig/SupportConfig 中的引用，文件暂留）
- SlotModal 不再由 buff 行调起（检测点改由辅助页设置⚙️弹窗的文本区域集中编辑）；SlotModal 文件暂留，移除引用

## Rust 端改动

### 7. 配置结构（`src-tauri/src/ipc/bot_config.rs`）
- `BotConfig` 增加 `others_enabled: Option<bool>` + 访问方法
- `Slot` 结构增加 `buff_on_target: Option<bool>`（serde 可选，旧配置文件反序列化不受影响）

### 8. 并行调度（`src-tauri/src/main.rs`）
- 主循环在执行 `mode` 对应 behavior 的 `run_iteration` 之后：若 `others_enabled == true` 且 `mode != AutoShout`，同一 tick 内追加执行 `shout_behavior.run_iteration`
- `others_enabled` 变化时对 shout_behavior 调用 start/stop；仅勾选其他（mode=AutoShout）时走现有单行为路径，行为不变

### 9. 辅助行为（`src-tauri/src/behavior/support_behavior.rs`）
- 目标 Buff 检测/施放循环（`get_next_buff_slot`/`count_configured_buffs` 等）增加 `buff_on_target != false` 过滤；自 Buff 逻辑沿用 `self_buff_in_party`，两者判断互不影响

## 测试计划
1. `yarn tauri dev`（需先启动游戏客户端）
2. 验证：三页签勾选互斥规则、面板切换、各区块展开收起
3. 验证：快捷键下拉修改后 slot_bars 数据正确（占用键置灰、关闭即 Unused）、冷却/阈值保存生效、重启后配置恢复
4. 验证：刷怪+其他 同时运行时喊话按间隔发送、食物恢复正常；仅其他模式下喊话正常
5. 辅助模式：对目标/对自己复选框对 Buff 施放对象的控制；buff 行图标按顺序显示 `0.png~11.png`；检测点文本区域仅在调试模式下可见且批量编辑生效

## 假设说明
- 复活（RezSkill）不使用触发阈值，UI 中该行阈值列留空（现有 Rust 逻辑按目标死亡触发）
- 仅勾选"其他"运行时，只执行喊话（不做食物恢复检查，因食物阈值检测依赖刷怪/辅助行为的画面分析上下文）；如需"仅其他也吃药"可后续追加
- 刷怪/辅助的高级参数（怪物检测颜色、避障、AFK、死亡断线等）全部保留在各自"设置⚙️"弹窗中，本次不改动