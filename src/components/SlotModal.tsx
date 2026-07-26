import { useState } from 'react'
import styled from 'styled-components'
import { cooldownSlotTypes, farmingSlotsBlacklist, SlotModel, SlotType, slotTypes, supportSlotsBlacklist, thresholdSlotTypes, translateDesc } from '../models/BotConfig'
import ConfigLabel from './config/ConfigLabel'
import ConfigTableRow from './config/ConfigTableRow'
import NumericInput from './config/NumericInput'
import Select from 'react-select'
import Modal from './Modal'
import ConfigTable from './config/ConfigTable'
import BooleanSlider from './config/BooleanSlider'
import TimeInput from './config/TimeInput'
import ColorSelector from './config/ColorSelector'
import ColorPickerModal from './ColorPickerModal'

type Props = {
    className?: string,
    isShowing: boolean,
    hide: () => void,
    index: number,
    slot?: SlotModel,
    onChange: (slot_bar_index:number, slot_index:number, slot:SlotModel) => void,
    barIndex: number,
    indexName: string,
    botMode: string,

}

const SlotModal = ({className, isShowing, hide, index, slot, onChange, barIndex, indexName, botMode}: Props) => {
    const [showColorPicker, setShowColorPicker] = useState(false)
    const blackList = botMode == "farming"? farmingSlotsBlacklist : supportSlotsBlacklist
    const options = slotTypes.map((type)=>{
        if (!blackList.includes(type))
        {
             return {value: type, label: translateDesc(type,"无")[1] }
        }
        return {}

    }).filter((item) => item.value != null )
        .sort((a,b) => {
            if (a.label !== undefined && b.label !== undefined) {
                return a.label.localeCompare(b.label);
            }
            return 0;
        } ) ;

    if (slot) {
        return(<>
            <Modal isShowing={isShowing} hide={hide} title={<h4>技能槽 F{barIndex + 1}-{indexName} - {slot.slot_type}</h4>} body={
                <ConfigTable>
                    <ConfigTableRow
                        layout="v"
                        label={<ConfigLabel name="类型" helpText="选择绑定到当前技能槽的操作。" />}
                        item={<div style={{width:'100%', color: 'black'}}><Select options={options} onChange={value => {slot.slot_type =  value?.value as SlotType || 'Unused';onChange(barIndex, index, slot)}} defaultValue={options.find(x => x.value == slot.slot_type)}/></div>}
                    />

                    {cooldownSlotTypes.includes(slot.slot_type) &&
                        <ConfigTableRow
                            layout="v"
                            label={<ConfigLabel name="冷却时间" helpText="两次使用的间隔时间。格式：hh:mm:ss:mss" />}
                            item={<TimeInput value={slot.slot_cooldown} onChange={value => {slot.slot_cooldown = value;onChange(barIndex, index, slot)}} />}
                        />
                    }

                    {thresholdSlotTypes.includes(slot.slot_type) &&
                        <ConfigTableRow
                            layout="v"
                            label={<ConfigLabel name="触发阈值" helpText="触发限制值。" />}
                            item={<NumericInput unit='%' value={slot.slot_threshold} onChange={value => {slot.slot_threshold = value;onChange(barIndex, index, slot)}} />}
                        />
                    }

                    {slot.slot_type === 'BuffSkill' &&
                        <ConfigTableRow
                            layout="v"
                            label={<ConfigLabel name="Buff图标检测" helpText="点击“取色”从游戏画面点选 Buff 图标。仅当目标 Buff 栏对应格子出现该颜色时才跳过施放。" />}
                            item={
                                <div style={{display:'flex', gap:'0.5rem', alignItems:'center', width:'100%', flexWrap:'wrap'}}>
                                    <ColorSelector value={slot.buff_icon_color || [0,0,0]} onChange={value => {slot.buff_icon_color = [...value];onChange(barIndex, index, slot)}} />
                                    <button className="pick-btn" onClick={() => setShowColorPicker(true)}>取色</button>
                                    {slot.buff_grid_slot !== undefined && (
                                        <span style={{color:'#aaa', fontSize:'0.75rem'}}>格子 #{slot.buff_grid_slot}</span>
                                    )}
                                </div>
                            }
                        />
                    }

                    <ConfigTableRow
                        layout="v"
                        label={<ConfigLabel name="启用" />}
                        item={<BooleanSlider value={slot.slot_enabled ?? true} onChange={value => {slot.slot_enabled = value;onChange(barIndex, index, slot)}} />}
                    />
                </ConfigTable>
            }/>

            <ColorPickerModal
                isShowing={showColorPicker}
                hide={() => setShowColorPicker(false)}
                onConfirm={({ color, gridSlot }) => {
                    if (slot) {
                        slot.buff_icon_color = [...color]
                        slot.buff_grid_slot = gridSlot
                        onChange(barIndex, index, slot)
                    }
                }}
            />
        </>)
    }else {
        return(<></>)
    }

}


export default styled(SlotModal)`
& img.type {
    width: 100%;
    height: 100%;
    object-fit: contain;
    padding: .25rem;
    border-radius: .25rem;
}

& .pick-btn {
    flex-shrink: 0;
    padding: 0.3rem 0.75rem;
    background: #4a90d9;
    color: white;
    border: none;
    border-radius: 4px;
    cursor: pointer;
    font-size: 0.8rem;
    white-space: nowrap;

    &:hover { background: #357abd; }
}
`


