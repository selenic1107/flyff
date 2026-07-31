import { BuffDetectionPoint, SlotBars } from '../../models/BotConfig'
import { cloneSlotBars, findSlotIndicesByType } from './hotkey'

/** 将检测点数组转为单行字符串 "@x,y,rrggbb|@x,y,rrggbb" */
export function pointsToString(points?: BuffDetectionPoint[]): string {
    if (!points || points.length === 0) return ''
    return points.map(p => {
        const hex = p.color.map(c => c.toString(16).padStart(2, '0')).join('')
        return `@${p.x},${p.y},${hex}`
    }).join('|')
}

/** 解析单行字符串为检测点数组，格式：@x,y,rrggbb|@x,y,rrggbb */
export function stringToPoints(str: string): BuffDetectionPoint[] {
    if (!str.trim()) return []
    return str.split('|')
        .map(s => s.trim())
        .filter(s => s.startsWith('@'))
        .map(s => {
            const inner = s.slice(1)
            const parts = inner.split(',').map(p => p.trim())
            if (parts.length < 3) return null
            const x = parseInt(parts[0], 10)
            const y = parseInt(parts[1], 10)
            const hex = parts[2]
            if (hex.length !== 6) return null
            const r = parseInt(hex.slice(0, 2), 16)
            const g = parseInt(hex.slice(2, 4), 16)
            const b = parseInt(hex.slice(4, 6), 16)
            if (isNaN(x) || isNaN(y) || isNaN(r) || isNaN(g) || isNaN(b)) return null
            return { x, y, color: [r, g, b] as [number, number, number] }
        })
        .filter((p): p is BuffDetectionPoint => p !== null)
}

/** 按 buff_order 升序排列 buff 槽位索引（与 UI 显示顺序一致） */
function sortedBuffIndices(slotBars: SlotBars | undefined): number[] {
    const indices = findSlotIndicesByType(slotBars, 'BuffSkill')
    const orderOf = (i: number) => slotBars?.[0].slots[i].buff_order ?? i
    return indices.sort((a, b) => orderOf(a) - orderOf(b))
}

/**
 * 将所有 buff 槽位的检测点导出为多行文本，行序 = UI 显示顺序（按 buff_order 升序）。
 * 每行对应一个 buff 技能，无检测点的技能为空行。
 */
export function buffDetectionToText(slotBars?: SlotBars): string {
    const indices = sortedBuffIndices(slotBars)
    return indices
        .map(idx => pointsToString(slotBars?.[0].slots[idx].buff_detection_points))
        .join('\n')
}

/**
 * 将多行文本按 UI 显示顺序（buff_order 升序）写回各 buff 槽位的检测点。
 * 多余的行忽略，缺失的行视为空。
 */
export function applyBuffDetectionText(slotBars: SlotBars | undefined, text: string): SlotBars {
    const next = cloneSlotBars(slotBars)
    const indices = sortedBuffIndices(next)
    const lines = text.split('\n')
    indices.forEach((idx, i) => {
        const line = lines[i] ?? ''
        next[0].slots[idx] = { ...next[0].slots[idx], buff_detection_points: stringToPoints(line) }
    })
    return next
}
