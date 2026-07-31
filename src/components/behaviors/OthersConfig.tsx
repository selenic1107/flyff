import styled from 'styled-components'
import { BotConfigModel, SlotBars, SlotType } from '../../models/BotConfig'
import { cloneSlotBars, findSlotIndexByType, usedSlotIndices } from '../config/hotkey'
import CollapsibleSection from '../config/CollapsibleSection'
import HotkeySelect from '../config/HotkeySelect'
import TimeInput from '../config/TimeInput'
import NumericInput from '../config/NumericInput'
import StringList from '../config/StringList'
import ConfigLabel from '../config/ConfigLabel'
import ConfigTable from '../config/ConfigTable'
import ConfigTableRow from '../config/ConfigTableRow'
import { DefaultValuesChecker } from '../utils/DefaultValuesChecker'

type Props = {
    className?: string,
    config: BotConfigModel,
    onChange: (config: BotConfigModel) => void,
}

/** 在指定 slot_bars 中把某类型移动/设置到新的快捷键槽位（缺省时新建，OFF 时清除） */
const setTypeHotkey = (slotBars: SlotBars | undefined, type: SlotType, newIndex: number): SlotBars => {
    const next = cloneSlotBars(slotBars)
    const cur = findSlotIndexByType(next, type)
    if (cur >= 0) {
        const existing = { ...next[0].slots[cur] }
        next[0].slots[cur] = { slot_type: 'Unused', slot_enabled: false } as any
        if (newIndex >= 0) next[0].slots[newIndex] = { ...existing, slot_type: type, slot_enabled: true }
    } else if (newIndex >= 0) {
        next[0].slots[newIndex] = { slot_type: type, slot_enabled: true } as any
    }
    return next
}

/** 在指定 slot_bars 中局部更新某类型槽位的字段 */
const patchTypeSlot = (slotBars: SlotBars | undefined, type: SlotType, patch: object): SlotBars => {
    const next = cloneSlotBars(slotBars)
    const cur = findSlotIndexByType(next, type)
    if (cur >= 0) next[0].slots[cur] = { ...next[0].slots[cur], ...patch }
    return next
}

const OthersConfig = ({ className, config, onChange }: Props) => {
    const shoutConfig = config.shout_config
    DefaultValuesChecker(shoutConfig, { shout_interval: 30000 }, patched => onChange({ ...config, shout_config: patched }))

    // 食物类快捷键以刷怪配置为准显示，修改时同步写入刷怪与辅助两份 slot_bars
    const fBars = config.farming_config.slot_bars
    const used = usedSlotIndices(fBars)

    const onFoodHotkey = (type: SlotType, newIndex: number) => {
        onChange({
            ...config,
            farming_config: { ...config.farming_config, slot_bars: setTypeHotkey(config.farming_config.slot_bars, type, newIndex) },
            support_config: { ...config.support_config, slot_bars: setTypeHotkey(config.support_config.slot_bars, type, newIndex) },
        })
    }

    const onFoodPatch = (type: SlotType, patch: object) => {
        onChange({
            ...config,
            farming_config: { ...config.farming_config, slot_bars: patchTypeSlot(config.farming_config.slot_bars, type, patch) },
            support_config: { ...config.support_config, slot_bars: patchTypeSlot(config.support_config.slot_bars, type, patch) },
        })
    }

    const foodRow = (label: string, type: SlotType) => {
        const cur = findSlotIndexByType(fBars, type)
        const slot = cur >= 0 ? fBars?.[0].slots[cur] : undefined
        return (
            <div className="food-row" key={type}>
                <div className="label">{label}</div>
                <HotkeySelect value={cur} occupied={used.filter(i => i !== cur)} onChange={ni => onFoodHotkey(type, ni)} />
                <div className="cooldown"><TimeInput value={slot?.slot_cooldown} onChange={v => onFoodPatch(type, { slot_cooldown: v })} /></div>
                <div className="threshold"><NumericInput unit="%" value={slot?.slot_threshold} onChange={v => onFoodPatch(type, { slot_threshold: v })} /></div>
            </div>
        )
    }

    return (
        <div className={className}>
            <div className="skill-config">
                <CollapsibleSection title="食物选择">
                    {foodRow('食物', 'Food')}
                    {foodRow('药丸', 'Pill')}
                    {foodRow('FP', 'FpRestorer')}
                    {foodRow('MP', 'MpRestorer')}
                </CollapsibleSection>
                <CollapsibleSection title="喊话内容">
                    <ConfigTable>
                        <ConfigTableRow
                            layout="v"
                            label={<ConfigLabel name="消息列表" helpText="添加多条消息到列表中，每行一条消息。" />}
                            item={<StringList messages={shoutConfig.shout_messages ?? []} onChange={value => onChange({ ...config, shout_config: { ...shoutConfig, shout_messages: value } })} />}
                        />
                        <ConfigTableRow
                            layout="v"
                            label={<ConfigLabel name="间隔时间" helpText="每次喊话的间隔时间（毫秒）。" />}
                            item={<TimeInput value={shoutConfig.shout_interval} onChange={value => onChange({ ...config, shout_config: { ...shoutConfig, shout_interval: value } })} />}
                        />
                    </ConfigTable>
                </CollapsibleSection>
            </div>
        </div>
    )
}

export default styled(OthersConfig)`
    & .skill-config {
        width: calc(min(640px, max(320px, 76vw)));
        margin: 0 auto;
    }

    & .food-row {
        display: flex;
        align-items: center;
        gap: 0.35rem;
        color: white;
        font-size: 0.85rem;

        & .label {
            flex: 0 0 auto;
            min-width: 3.5rem;
        }

        & .cooldown {
            flex: 1 1 auto;
            min-width: 4rem;
        }

        & .threshold {
            flex: 0 0 auto;
            width: 4.5rem;
        }
    }
`
