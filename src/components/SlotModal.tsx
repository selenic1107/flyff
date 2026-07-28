import { useState } from 'react'
import styled from 'styled-components'
import { cooldownSlotTypes, farmingSlotsBlacklist, SlotModel, SlotType, slotTypes, supportSlotsBlacklist, thresholdSlotTypes, translateDesc, BuffDetectionPoint } from '../models/BotConfig'
import ConfigLabel from './config/ConfigLabel'
import ConfigTableRow from './config/ConfigTableRow'
import NumericInput from './config/NumericInput'
import Select from 'react-select'
import Modal from './Modal'
import ConfigTable from './config/ConfigTable'
import BooleanSlider from './config/BooleanSlider'
import TimeInput from './config/TimeInput'
import StringList from './config/StringList'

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

/** 将检测点数组转为单行字符串 "@x,y,rrggbb|@x,y,rrggbb" */
function pointsToString(points?: BuffDetectionPoint[]): string {
    if (!points || points.length === 0) return ''
    return points.map(p => {
        const hex = p.color.map(c => c.toString(16).padStart(2, '0')).join('')
        return `@${p.x},${p.y},${hex}`
    }).join('|')
}

/** 解析字符串为检测点数组，格式：@x,y,rrggbb|@x,y,rrggbb */
function stringToPoints(str: string): BuffDetectionPoint[] {
    if (!str.trim()) return []
    return str.split('|')
        .map(s => s.trim())
        .filter(s => s.startsWith('@'))
        .map(s => {
            const inner = s.slice(1) // 去掉 @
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

const SlotModal = ({className, isShowing, hide, index, slot, onChange, barIndex, indexName, botMode}: Props) => {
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
        return(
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
                            label={<ConfigLabel name="Buff检测点" helpText="格式：@x,y,rrggbb|@x,y,rrggbb。偏移相对图标格子左上角(0-19)，定义单个图标内的特征点。系统自动遍历全部16个格子位置扫描，任一位置匹配则跳过施放。" />}
                            item={
                                <StringList
                                    messages={slot.buff_detection_points && slot.buff_detection_points.length > 0 ? [pointsToString(slot.buff_detection_points)] : []}
                                    onChange={lines => {
                                        const str = lines.join('|')
                                        slot.buff_detection_points = stringToPoints(str)
                                        onChange(barIndex, index, slot)
                                    }}
                                />
                            }
                        />
                    }

                    {slot.slot_type === 'BuffSkill' && botMode === 'support' &&
                        <ConfigTableRow
                            layout="v"
                            label={<ConfigLabel name="团队下对自己启用" helpText="在团队模式下是否对自己施放此Buff" />}
                            item={<BooleanSlider value={slot.self_buff_in_party ?? true} onChange={value => {slot.self_buff_in_party = value;onChange(barIndex, index, slot)}} />}
                        />
                    }

                    <ConfigTableRow
                        layout="v"
                        label={<ConfigLabel name="启用" />}
                        item={<BooleanSlider value={slot.slot_enabled ?? true} onChange={value => {slot.slot_enabled = value;onChange(barIndex, index, slot)}} />}
                    />
                </ConfigTable>
            }/>
        )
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
`
