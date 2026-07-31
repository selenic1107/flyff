import styled from 'styled-components'
import { SlotBars, SlotType } from '../../models/BotConfig'
import { cloneSlotBars, patchSlot, OFF } from './hotkey'
import HotkeySelect from './HotkeySelect'
import TimeInput from './TimeInput'
import NumericInput from './NumericInput'

type Props = {
    className?: string,
    /** 行显示名称 */
    label: string,
    /** 本行代表的技能类型 */
    type: SlotType,
    slotBars?: SlotBars,
    onChange: (next: SlotBars) => void,
    /** 本行当前绑定的槽位索引，OFF(-1) 表示未绑定/关闭 */
    currentIndex: number,
    /** 被其他行占用、需置灰的槽位索引 */
    occupied?: number[],
    showCooldown?: boolean,
    showThreshold?: boolean,
    /** 阈值列显示为不可用占位（如复活技能） */
    thresholdDisabled?: boolean,
    /** 显示技能图标框（buff 行）；icon 为 null 时显示占位空框 */
    showIcon?: boolean,
    icon?: string | null,
    /** 显示"对目标 / 对自己"复选框（buff 行） */
    showTargetSelf?: boolean,
    /** Buff 行顺序号：写入槽位时使用（缺省时保留原槽位已有值） */
    buffOrder?: number,
    /** 提供删除按钮（动态行） */
    onDelete?: (e?: React.MouseEvent) => void,
}

const SkillRow = ({
    className, label, type, slotBars, onChange, currentIndex, occupied = [],
    showCooldown = false, showThreshold = false, thresholdDisabled = false,
    showIcon = false, icon = null, showTargetSelf = false, buffOrder, onDelete,
}: Props) => {
    const slot = currentIndex >= 0 ? slotBars?.[0].slots[currentIndex] : undefined

    const handleHotkey = (newIndex: number) => {
        const next = cloneSlotBars(slotBars)
        if (currentIndex >= 0) {
            if (newIndex === OFF) {
                // 选"关闭"：保留行与全部设置（检测点/目标/自己/冷却），仅停用该技能（bot 跳过释放）
                next[0].slots[currentIndex] = { ...next[0].slots[currentIndex], slot_enabled: false }
                onChange(next)
                return
            }
            const existing = { ...next[0].slots[currentIndex] }
            next[0].slots[currentIndex] = { slot_type: 'Unused', slot_enabled: false } as any
            if (newIndex >= 0) {
                next[0].slots[newIndex] = { ...existing, slot_type: type, slot_enabled: true, buff_order: existing?.buff_order ?? buffOrder }
            }
        } else if (newIndex >= 0) {
            next[0].slots[newIndex] = { slot_type: type, slot_enabled: true, buff_order: buffOrder } as any
        }
        onChange(next)
    }

    const patch = (p: Partial<typeof slot>) => {
        if (currentIndex < 0) return
        onChange(patchSlot(slotBars, currentIndex, p as any))
    }

    return (
        <div className={className}>
            {showIcon && (
                <div className="icon-box">
                    {icon ? <img src={icon} alt="" /> : <div className="placeholder" />}
                </div>
            )}
            <div className="label">{label}</div>
            <HotkeySelect value={currentIndex} occupied={occupied} onChange={handleHotkey} />
            {showTargetSelf && (
                <div className="targets">
                    <label>
                        <input type="checkbox" disabled={currentIndex < 0}
                            checked={slot?.buff_on_target ?? true}
                            onChange={e => patch({ buff_on_target: e.target.checked })} />
                        <span>目标</span>
                    </label>
                    <label>
                        <input type="checkbox" disabled={currentIndex < 0}
                            checked={slot?.self_buff_in_party ?? true}
                            onChange={e => patch({ self_buff_in_party: e.target.checked })} />
                        <span>自己</span>
                    </label>
                </div>
            )}
            {showCooldown && (
                <div className="cooldown">
                    <TimeInput value={slot?.slot_cooldown} onChange={value => patch({ slot_cooldown: value })} />
                </div>
            )}
            {showThreshold && !thresholdDisabled && (
                <div className="threshold">
                    <NumericInput unit="%" value={slot?.slot_threshold} onChange={value => patch({ slot_threshold: value })} />
                </div>
            )}
            {showThreshold && thresholdDisabled && (
                <div className="threshold disabled">—</div>
            )}
            {onDelete && (
                <div className="delete" onClick={(e) => { e.stopPropagation(); onDelete(e) }} title="删除">✕</div>
            )}
        </div>
    )
}

export default styled(SkillRow)`
    display: flex;
    align-items: center;
    gap: 0.55rem;
    color: white;
    font-size: 0.85rem;

    & .icon-box {
        width: 28px;
        height: 28px;
        flex: 0 0 auto;
        border: 1px solid hsl(48,58%,43%);
        border-radius: .25rem;
        display: flex;
        align-items: center;
        justify-content: center;
        overflow: hidden;
        background: hsla(0,0%,100%,.05);

        & img {
            width: 100%;
            height: 100%;
            object-fit: contain;
        }

        & .placeholder {
            width: 100%;
            height: 100%;
        }
    }

    & .label {
        flex: 0 0 auto;
        min-width: 4.5rem;
    }

    & .targets {
        display: flex;
        align-items: center;
        gap: 0.4rem;
        flex: 0 0 auto;

        & label {
            display: flex;
            align-items: center;
            gap: 0.15rem;
            cursor: pointer;
            user-select: none;
        }
    }

    & .cooldown {
        flex: 0 0 auto;
        width: 6.5rem;
        min-width: 6.5rem;
        overflow: hidden;
    }

    & .threshold {
        flex: 0 0 auto;
        width: 4.5rem;

        &.disabled {
            text-align: center;
            color: hsl(0,0%,45%);
        }
    }

    & .delete {
        flex: 0 0 auto;
        cursor: pointer;
        color: hsl(0,70%,60%);
        padding: 0 .25rem;
        position: relative;
        z-index: 1;
        &:hover { color: hsl(0,80%,70%); }
    }
`
