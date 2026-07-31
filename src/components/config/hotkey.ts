import { SlotBars, SlotModel, SlotType, createSlotBars } from '../../models/BotConfig'

/** 单条技能栏（bar 0）的槽位数量 */
export const NUM_SLOTS = 20
/** "关闭"（不启用该功能）对应的虚拟槽位索引 */
export const OFF = -1

/** 槽位索引(0-19) → 快捷键显示文本：0-8→1~9，9→0，10-18→alt+1~alt+9，19→alt+0 */
export const slotIndexToLabel = (i: number): string => {
    if (i < 0) return '关闭'
    if (i < 9) return String(i + 1)
    if (i === 9) return '0'
    if (i < 19) return `alt+${i - 9}`
    return 'alt+0'
}

export type HotkeyOption = { value: number, label: string }

/** 生成 21 个快捷键选项：关闭 + 1~9 + 0 + alt+1~alt+9 + alt+0 */
export const buildHotkeyOptions = (): HotkeyOption[] => {
    const opts: HotkeyOption[] = [{ value: OFF, label: '关闭' }]
    for (let i = 0; i < NUM_SLOTS; i++) {
        opts.push({ value: i, label: slotIndexToLabel(i) })
    }
    return opts
}

/** 深拷贝 slot_bars（保留 FixedArray 类型），缺省时生成空的 9×20 结构 */
export const cloneSlotBars = (slotBars?: SlotBars): SlotBars => {
    const src = slotBars ?? createSlotBars()
    return src.map(bar => ({ slots: bar.slots.map(s => ({ ...s })) })) as unknown as SlotBars
}

/** 在 bar 0 中查找指定类型的第一个槽位索引，找不到返回 OFF */
export const findSlotIndexByType = (slotBars: SlotBars | undefined, type: SlotType): number => {
    if (!slotBars) return OFF
    const slots = slotBars[0].slots
    for (let i = 0; i < slots.length; i++) {
        if (slots[i].slot_type === type) return i
    }
    return OFF
}

/** 返回 bar 0 中所有指定类型的槽位索引（按顺序） */
export const findSlotIndicesByType = (slotBars: SlotBars | undefined, type: SlotType): number[] => {
    if (!slotBars) return []
    const result: number[] = []
    const slots = slotBars[0].slots
    for (let i = 0; i < slots.length; i++) {
        if (slots[i].slot_type === type) result.push(i)
    }
    return result
}

/** 返回 bar 0 中所有已被占用（非 Unused）的槽位索引 */
export const usedSlotIndices = (slotBars: SlotBars | undefined): number[] => {
    if (!slotBars) return []
    const result: number[] = []
    const slots = slotBars[0].slots
    for (let i = 0; i < slots.length; i++) {
        // 仅将"已启用"的槽位视为占用；slot_enabled=false 是历史残留（曾关闭的技能），不应置灰
        if (slots[i].slot_type !== 'Unused' && slots[i].slot_enabled !== false) result.push(i)
    }
    return result
}

/** 将 fromIndex 处的槽位数据移动到 toIndex（保留冷却/阈值/检测点等），原位置清空 */
export const moveSlot = (slotBars: SlotBars | undefined, from: number, to: number): SlotBars => {
    const next = cloneSlotBars(slotBars)
    if (from === to) return next
    const moved: SlotModel = { ...next[0].slots[from] }
    next[0].slots[from] = { slot_type: 'Unused', slot_enabled: false } as SlotModel
    next[0].slots[to] = moved
    return next
}

/** 在指定槽位写入内容 */
export const setSlot = (slotBars: SlotBars | undefined, index: number, slot: SlotModel): SlotBars => {
    const next = cloneSlotBars(slotBars)
    next[0].slots[index] = { ...slot }
    return next
}

/** 清空指定槽位为 Unused */
export const clearSlot = (slotBars: SlotBars | undefined, index: number): SlotBars => {
    const next = cloneSlotBars(slotBars)
    next[0].slots[index] = { slot_type: 'Unused', slot_enabled: false } as SlotModel
    return next
}

/** 局部更新指定槽位的字段 */
export const patchSlot = (slotBars: SlotBars | undefined, index: number, patch: Partial<SlotModel>): SlotBars => {
    const next = cloneSlotBars(slotBars)
    next[0].slots[index] = { ...next[0].slots[index], ...patch }
    return next
}
