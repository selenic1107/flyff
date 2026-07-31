import styled from 'styled-components'

import BooleanSlider from '../config/BooleanSlider'
import ConfigLabel from '../config/ConfigLabel'
import ConfigTable from '../config/ConfigTable'
import ConfigTableRow from '../config/ConfigTableRow'
import NumericInput from '../config/NumericInput'
import ColorSelector from '../config/ColorSelector'

import SkillRow from '../config/SkillRow'
import BuffRows from '../config/BuffRows'
import CollapsibleSection from '../config/CollapsibleSection'
import { createSlotBars, FarmingConfigModel, SlotBars, SlotType } from '../../models/BotConfig'
import { findSlotIndexByType, usedSlotIndices } from '../config/hotkey'
import { useEffect, useRef, useState } from 'react'
import { FrontendInfoModel } from '../../models/FrontendInfo'
import Modal from '../Modal'
import useModal from '../utils/UseModal'
import YesNoModal from '../YesNoModal'
import { MsFormat, StopWatchValues } from '../utils/StopWatch'
import { DefaultValuesChecker } from '../utils/DefaultValuesChecker'
import TimeInput from '../config/TimeInput'

type Props = {
    className?: string,
    info: FrontendInfoModel | null,
    config: FarmingConfigModel,
    onChange: (config: FarmingConfigModel) => void,
    botStopWatch: StopWatchValues | null,
    botState: string,
}

const FarmingConfig = ({ className, info, config, onChange, botStopWatch, botState }: Props) => {
    const statsModal = useModal()
    const debugModal = useModal()
    const debugWarningModal = useModal(debugModal)
    const onDeathModal = useModal(debugModal)
    const onAFKModal = useModal()

    const mobsNameDebugModal = useModal(debugModal)
    const mobsColorsDebugModal = useModal(mobsNameDebugModal)
    const resetSlotYesNo = useModal(debugModal)
    const obstacleAvoidanceDebugModal = useModal(debugModal)

    const selectedMobType = useRef(0)

    const defaultValues = {
        'passive_mobs_colors': [234, 234, 149],
        'passive_tolerence': 5,
        'aggressive_mobs_colors': [179, 23, 23],
        'aggressive_tolerence': 10,
        'obstacle_avoidance_cooldown': 3000,
        'obstacle_avoidance_max_try': 3,
        'min_mobs_name_width': 15,
        'max_mobs_name_width': 180,
        'circle_pattern_rotation_duration': 30,
        'min_hp_attack': 30,
        'prevent_already_attacked': true,
        'prioritize_aggro': true,
        'interval_between_buffs': 2000,
        'aoe_farming': 1,
    }

    DefaultValuesChecker(config, defaultValues, onChange)

    const colorsRefResetter = [
        () => onChange({...config, ...{passive_mobs_colors: defaultValues['passive_mobs_colors'], passive_tolerence: defaultValues['passive_tolerence']} }),
        () => onChange({...config, ...{aggressive_mobs_colors: defaultValues['aggressive_mobs_colors'], aggressive_tolerence: defaultValues['aggressive_tolerence']} })
    ]

    const [debugMode, setDebugMode] = useState(false);

    useEffect(() => {
        if (debugMode) {
            debugWarningModal.open()
        }
    }, [debugMode])
    // StopWatchs
    const searchMobStopWatch = MsFormat(info?.last_search_duration ?? 0),
    fightStopWatch = MsFormat(info?.last_search_duration ?? 0)

    const globalKPM = ((info?.enemy_kill_count?? 0) / Math.round(Number(botStopWatch?.timer ?? 0) / 60000)).toFixed(2)
    const globalKPH = (Number(globalKPM) * 60).toFixed(2)

    // 技能栏（bar 0）编辑辅助
    const slotBars = config.slot_bars
    const updateSlotBars = (next: SlotBars) => onChange({ ...config, slot_bars: next })
    const updateSlotBarsFn = (updater: (prev: SlotBars) => SlotBars) => {
        const current = config.slot_bars
        const next = updater(current!)
        onChange({ ...config, slot_bars: next })
    }
    const used = usedSlotIndices(slotBars)
    const idxOf = (type: SlotType) => findSlotIndexByType(slotBars, type)
    const occ = (self: number) => used.filter(i => i !== self)

    return (
        <div className={className}>
            <div className="skill-config">
                <CollapsibleSection title="挂机技能">
                    <SkillRow label="攻击" type="AttackSkill" slotBars={slotBars} onChange={updateSlotBars}
                        currentIndex={idxOf('AttackSkill')} occupied={occ(idxOf('AttackSkill'))} showCooldown />
                    <SkillRow label="AOE" type="AOEAttackSkill" slotBars={slotBars} onChange={updateSlotBars}
                        currentIndex={idxOf('AOEAttackSkill')} occupied={occ(idxOf('AOEAttackSkill'))} showCooldown />
                </CollapsibleSection>
                <CollapsibleSection title="buff技能">
                    <BuffRows slotBars={slotBars} onChange={updateSlotBars} slotBarsUpdater={updateSlotBarsFn} />
                </CollapsibleSection>
                <CollapsibleSection title="拾取设置">
                    <SkillRow label="拾取" type="PickupMotion" slotBars={slotBars} onChange={updateSlotBars}
                        currentIndex={idxOf('PickupMotion')} occupied={occ(idxOf('PickupMotion'))} />
                    <SkillRow label="宠物" type="PickupPet" slotBars={slotBars} onChange={updateSlotBars}
                        currentIndex={idxOf('PickupPet')} occupied={occ(idxOf('PickupPet'))} showCooldown />
                </CollapsibleSection>
            </div>
            {/* DEBUG */}
            <YesNoModal isShowing={resetSlotYesNo.isShown} hide={resetSlotYesNo.close}
                title={<h4>确认重置技能槽，此操作不可撤销</h4>}
                onYes={() => {onChange({ ...config, slot_bars: createSlotBars() })}}/>
            <Modal isShowing={debugModal.isShown} hide={debugModal.close} title={<h4>设置</h4>} body={
                <ConfigTable>
                    <ConfigTableRow
                        label={<ConfigLabel name="怪物检测" helpText="" />}
                        item={<button onClick={mobsNameDebugModal.open}>⚙️</button>}
                    />
                    <ConfigTableRow
                        label={<ConfigLabel name="避让设置" helpText="" />}
                        item={<button onClick={obstacleAvoidanceDebugModal.open}>⚙️</button>}
                    />
                    <ConfigTableRow
                        label={<ConfigLabel name="死亡事件" helpText="" />}
                        item={<button onClick={onDeathModal.open}>⚙️</button>}
                    />
                    <ConfigTableRow
                        label={<ConfigLabel name="Buff间隔" helpText="" />}
                        item={<TimeInput value={config.interval_between_buffs} onChange={value => onChange({...config, interval_between_buffs: value})} />}
                    />
                    <ConfigTableRow
                        label={<ConfigLabel name="调试模式" />}
                        item={<BooleanSlider value={debugMode} onChange={value => setDebugMode(value)} />}
                    />

                    <ConfigTableRow
                        label={<ConfigLabel name="重置所有技能槽" helpText="" />}
                        item={<button onClick={resetSlotYesNo.open}>⚙️</button>}
                    />
                </ConfigTable>
            }/>
            <Modal isShowing={mobsColorsDebugModal.isShown} hide={mobsColorsDebugModal.close} title={(selectedMobType.current === 0)? <h4>被动怪检测</h4> : <h4>主动怪检测</h4>} body={
                <ConfigTable>
                    <ConfigTableRow
                        layout="v"
                        label={<ConfigLabel name="颜色" helpText="怪物名称颜色参考。仅建议高级用户修改。" />}
                        item={<ColorSelector value={(selectedMobType.current === 0)? config.passive_mobs_colors ?? [] : config.aggressive_mobs_colors ?? []} onChange={value => onChange?.((selectedMobType.current === 0)?{ ...config, passive_mobs_colors: value}: { ...config, aggressive_mobs_colors: value})} />}
                    />
                    <ConfigTableRow
                        layout="v"
                        label={<ConfigLabel name="容差" helpText="怪物名称颜色容差。仅建议高级用户修改。" />}
                        item={<NumericInput min={0} max={255} unit="#" value={(selectedMobType.current === 0)? config.passive_tolerence : config.aggressive_tolerence} onChange={value => onChange?.((selectedMobType.current === 0)? { ...config, passive_tolerence: value } : { ...config, aggressive_tolerence: value })} />}
                    />
                    <ConfigTableRow
                    layout="v"
                        label={<ConfigLabel name="" helpText="" />}
                        item={<button onClick={()=>colorsRefResetter[selectedMobType.current]()}>重置</button>}
                    />
                </ConfigTable>
            }/>
            <Modal isShowing={obstacleAvoidanceDebugModal.isShown} hide={obstacleAvoidanceDebugModal.close} title={<h4>避让设置</h4>} body={
                <ConfigTable>
                    <ConfigTableRow
                        layout="v"
                        label={<ConfigLabel name="避开已被攻击的怪物" helpText="检查怪物是否已被其他玩家攻击，如果是则避开。组队时必须关闭" />}
                        item={<BooleanSlider value={config.prevent_already_attacked ?? true} onChange={value => onChange?.({ ...config, prevent_already_attacked: value })} />}
                    />
                    <ConfigTableRow
                        layout="v"
                        label={<ConfigLabel name="避障冷却时间" helpText="当怪物血量不变时，尝试移动或逃脱的等待时间" />}
                        item={<TimeInput value={config.obstacle_avoidance_cooldown} onChange={value => onChange({...config, obstacle_avoidance_cooldown: value})} />}
                    />
                    <ConfigTableRow
                        layout="v"
                        label={<ConfigLabel name="避障最大尝试次数" helpText="达到此次数后将放弃攻击并寻找新目标" />}
                        item={<NumericInput unit='#' value={config.obstacle_avoidance_max_try} onChange={value => onChange({...config, obstacle_avoidance_max_try: value})} />}
                    />
                </ConfigTable>
            }/>
            <Modal isShowing={mobsNameDebugModal.isShown} hide={mobsNameDebugModal.close} title={<h4>怪物检测</h4>} body={
                <ConfigTable>
                    { debugMode &&
                    <>
                        <ConfigTableRow
                            layout="v"
                            label={<ConfigLabel name="被动怪检测" helpText="" />}
                            item={<button onClick={() => {
                                selectedMobType.current = 0
                                mobsColorsDebugModal.open()
                            }}>⚙️</button>}
                        />
                        <ConfigTableRow
                            layout="v"
                            label={<ConfigLabel name="主动怪检测" helpText="" />}
                            item={<button onClick={() => {
                                selectedMobType.current = 1
                                mobsColorsDebugModal.open()
                            }}>⚙️</button>}
                        />
                        <ConfigTableRow
                            layout="v"
                            label={<ConfigLabel name="怪物名最小宽度" helpText="" />}
                            item={<NumericInput unit='px' value={config.min_mobs_name_width} onChange={value => onChange({...config, min_mobs_name_width: value})} />}
                        />
                        <ConfigTableRow
                            layout="v"
                            label={<ConfigLabel name="怪物名最大宽度" helpText="" />}
                            item={<NumericInput unit='px' value={config.max_mobs_name_width} onChange={value => onChange({...config, max_mobs_name_width: value})} />}
                        />
                    </> }
                    <ConfigTableRow
                        layout="v"
                        label={<ConfigLabel name="环形移动时长" helpText="机器人将以环形移动来寻找目标。0表示原地不动。数值越小移动范围越大。默认：30" />}
                        item={<NumericInput value={config.circle_pattern_rotation_duration} onChange={value => onChange?.({ ...config, circle_pattern_rotation_duration: value })} />}
                    />

                    <ConfigTableRow
                        layout="v"
                        label={<ConfigLabel name="最低攻击血量百分比" helpText="攻击怪物所需的最低血量百分比（仅对被动怪有效）" />}
                        item={<NumericInput unit='%' value={config.min_hp_attack} onChange={value => onChange({...config, min_hp_attack: value})} />}
                    />


                    <ConfigTableRow
                        layout="v"
                        label={<ConfigLabel name="最大同时攻击怪物数" helpText="同时攻击的最大怪物数量" />}
                        item={<NumericInput value={config.aoe_farming} onChange={value => onChange?.({ ...config, aoe_farming: value })} />}
                    />
                    <ConfigTableRow
                        layout="v"
                        label={<ConfigLabel name="优先仇恨" helpText="选择目标时，优先攻击仇恨目标" />}
                        item={<BooleanSlider value={config.prioritize_aggro ?? true} onChange={value => onChange?.({ ...config, prioritize_aggro: value })} />}
                    />

                </ConfigTable>
            }/>
            <Modal isShowing={debugWarningModal.isShown} hide={debugWarningModal.close}
            title={<h4>警告 - 调试模式</h4>} body={
                <div className='modalCenteredContent'>
                    <h1>警告！</h1>
                    <h2>仅限高级用户使用！如果设置出错，只需重置配置即可</h2>
                </div>
            }/>
            {/* DEBUG END */}
            <Modal isShowing={onDeathModal.isShown} hide={onDeathModal.close}
            title={<h4>自动断线</h4>} body={
                <ConfigTable>
                    <ConfigTableRow
                        label={<ConfigLabel name="无怪超时时间" helpText="在此时间内未找到怪物将自动断线" />}
                        item={<TimeInput value={config.mobs_timeout} onChange={value => onChange({...config, mobs_timeout: value})} />}
                    />
                    <ConfigTableRow
                        label={<ConfigLabel name="自动断线" helpText="启用后将自动断线，否则将等待复活" />}
                        item={<BooleanSlider value={config.on_death_disconnect ?? true} onChange={value => onChange?.({ ...config, on_death_disconnect: value })} />}
                    />
                </ConfigTable>
            }/>

            <Modal isShowing={onAFKModal.isShown} hide={onAFKModal.close}
                   title={<h4>AFK挂机行为</h4>} body={
                <ConfigTable>
                    <ConfigTableRow
                        layout="v"
                        label={<ConfigLabel name="自动断线" helpText="启用后将自动断开挂机角色" />}
                        item={<BooleanSlider value={config.on_afk_disconnect ?? false} onChange={value => onChange?.({ ...config, on_afk_disconnect: value })} />}
                    />

                    <ConfigTableRow
                        label={<ConfigLabel name="无操作超时时间" helpText="启用AFK断线后，超过此时间将自动断线" />}
                        item={<TimeInput value={config.afk_timeout} onChange={value => onChange({...config, afk_timeout: value})} />}
                    />

                </ConfigTable>
            }/>

            <Modal isShowing={statsModal.isShown} hide={statsModal.close}
            title={<h4>统计 - 状态：{ botState }</h4>} body={
                <div className="stats">
                    <div className="row">
                        <div>击杀数：{info?.enemy_kill_count}</div>
                    </div>
                    <div className="row">
                        <div>挂机时长：{botStopWatch?.toStringShort()}</div>
                    </div>
                    <div className="row">
                        <div>上次搜索时间：{searchMobStopWatch}</div>
                    </div>
                    <div className="row">
                        <div>上次战斗时间：{fightStopWatch}</div>
                    </div>
                    <div className="row">
                        <div>上次击杀统计（约）：{info?.kill_min_avg}/分钟 | {info?.kill_hour_avg}/小时</div>
                    </div>
                    <div className="row">
                        <div>全局击杀统计（约）：{globalKPM === "NaN" || globalKPM === "Infinity" ? 0 : globalKPM}/分钟
                        | {globalKPH === "NaN" || globalKPH === "Infinity" ? 0 : globalKPH}/小时</div>
                    </div>
                </div>
            }/>
            {info && (
                <div className="info">
                    <div className="row">
                        <div>状态：{ botState }</div>
                    </div>
                    <div className="row">
                        <div>目标检测模式：{ config.is_stop_fighting? "🛑" : "✅" }</div>
                    </div>
                    <button className="btn sm"
                            onClick={e => onChange?.({ ...config, is_stop_fighting: !config.is_stop_fighting })} >
                            检测 🎯
                    </button>
                    <div className="row">
                        <button className="btn sm" onClick={statsModal.open}>统计 📊</button>
                        <button className="btn sm" onClick={debugModal.open}>设置 ⚙️</button>
                    </div>
                </div>
            )}
        </div>
    )
}

export default styled(FarmingConfig)`
    & .modalCenteredContent {
        text-align: center;
    }
    & .skill-config {
        width: calc(min(640px, max(320px, 76vw)));
        margin: 0 auto;
    }
`
