import { useState } from 'react'
import styled from 'styled-components'
import { getBuffIconByIndex, SlotBars } from '../../models/BotConfig'
import { findSlotIndicesByType, usedSlotIndices, clearSlot, OFF } from './hotkey'
import SkillRow from './SkillRow'

type Props = {
    className?: string,
    slotBars?: SlotBars,
    onChange: (next: SlotBars) => void,
    /** 函数式更新器，避免 pending 行闭包过期导致数据丢失 */
    slotBarsUpdater?: (updater: (prev: SlotBars) => SlotBars) => void,
    /** 显示技能图标框（辅助页），并按行顺序读取 src/assets/buff 图标 */
    showIcon?: boolean,
    /** 显示"对目标 / 对自己"复选框（辅助页） */
    showTargetSelf?: boolean,
    /** 滑动区域最多显示的行数（超出滚动） */
    maxVisibleRows?: number,
}

const BuffRows = ({ className, slotBars, onChange, slotBarsUpdater, showIcon = false, showTargetSelf = false, maxVisibleRows }: Props) => {
    // 已存在的 buff 槽位，按顺序号（buff_order，缺省回退槽位索引）升序渲染，
    // 保证行身份稳定：改键/删除中间行不会导致后续行错位
    const orderOf = (i: number) => slotBars?.[0].slots[i].buff_order ?? i
    const buffIndices = findSlotIndicesByType(slotBars, 'BuffSkill').sort((a, b) => orderOf(a) - orderOf(b))
    // 下一个可分配的顺序号（新增行依次 +1）
    const nextOrder = buffIndices.reduce((m, i) => Math.max(m, orderOf(i) + 1), 1)
    // 待新增的空行（尚未选择快捷键）
    const [pending, setPending] = useState<number[]>([])
    const [seq, setSeq] = useState(0)

    const used = usedSlotIndices(slotBars)

    const addRow = () => {
        setPending(p => [...p, seq])
        setSeq(s => s + 1)
    }

    const removePending = (id: number) => setPending(p => p.filter(x => x !== id))

    const handlePendingChange = (id: number) => (next: SlotBars) => {
        // 使用函数式更新器获取最新 slotBars，避免多个 pending 行闭包过期导致互相覆盖
        if (slotBarsUpdater) {
            slotBarsUpdater(() => next)
        } else {
            onChange(next)
        }
        removePending(id)
    }

    // 行内滚动区域高度（每行约 34px）
    const scrollStyle = maxVisibleRows
        ? { maxHeight: `${maxVisibleRows * 36}px`, overflowY: 'auto' as const }
        : undefined

    return (
        <div className={className}>
            <div className="rows" style={scrollStyle}>
                {buffIndices.map((slotIdx, rowIdx) => (
                    <SkillRow
                        key={`buff-${slotIdx}`}
                        label={`技能${rowIdx + 1}`}
                        type="BuffSkill"
                        slotBars={slotBars}
                        onChange={onChange}
                        currentIndex={slotIdx}
                        occupied={used.filter(i => i !== slotIdx)}
                        showCooldown
                        showIcon={showIcon}
                        icon={showIcon ? getBuffIconByIndex(rowIdx) : null}
                        showTargetSelf={showTargetSelf}
                        buffOrder={orderOf(slotIdx)}
                        onDelete={(e) => { e?.stopPropagation(); onChange(clearSlot(slotBars, slotIdx)) }}
                    />
                ))}
                {pending.map((id, i) => (
                    <SkillRow
                        key={`pending-${id}`}
                        label={`技能${buffIndices.length + i + 1}`}
                        type="BuffSkill"
                        slotBars={slotBars}
                        onChange={handlePendingChange(id)}
                        currentIndex={OFF}
                        occupied={used}
                        showCooldown
                        showIcon={showIcon}
                        icon={showIcon ? getBuffIconByIndex(buffIndices.length + i) : null}
                        showTargetSelf={showTargetSelf}
                        buffOrder={nextOrder + i}
                        onDelete={() => removePending(id)}
                    />
                ))}
            </div>
            <button className="add-btn" onClick={addRow}>增加 +</button>
        </div>
    )
}

export default styled(BuffRows)`
    display: flex;
    flex-direction: column;
    gap: 0.3rem;

    & .rows {
        display: flex;
        flex-direction: column;
        gap: 0.3rem;
    }

    & .add-btn {
        all: unset;
        cursor: pointer;
        align-self: center;
        color: white;
        background: hsla(0,0%,0%,.6);
        border: 1px solid hsl(0,0%,25%);
        border-radius: .25rem;
        padding: .15rem .75rem;
        margin-top: .1rem;

        &:hover {
            background: hsla(203,100%,45%,.5);
        }
    }
`
