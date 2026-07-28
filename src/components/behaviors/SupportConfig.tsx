import { createSlotBars, SupportConfigModel } from "../../models/BotConfig"
import { FrontendInfoModel } from "../../models/FrontendInfo"

import Modal from '../Modal'
import useModal from '../utils/UseModal'
import YesNoModal from '../YesNoModal'
import SlotBar from "../SlotBar"
import { StopWatchValues, useStopWatch } from "../utils/StopWatch"

import BooleanSlider from '../config/BooleanSlider'
import ConfigLabel from '../config/ConfigLabel'
import ConfigPanel from '../config/ConfigPanel'
import ConfigTable from '../config/ConfigTable'
import ConfigTableRow from '../config/ConfigTableRow'
import styled from "styled-components"
import { DefaultValuesChecker } from "../utils/DefaultValuesChecker"
import NumericInput from "../config/NumericInput"
import TimeInput from "../config/TimeInput"
import { invoke } from "@tauri-apps/api"

type Props = {
    className?: string,
    info: FrontendInfoModel | null,
    config: SupportConfigModel,
    onChange: (config: SupportConfigModel) => void,
    botStopWatch: StopWatchValues | null,
    botState: string,
    profileId?: string,
}

const SupportConfig = ({ className, info, config, onChange, botStopWatch, botState, profileId }: Props) => {
    const debugModal = useModal()
    const resetSlotYesNo = useModal(debugModal)
    const onDeathModal = useModal()
    const onAFKModal = useModal()

    const defaultValues = {
        'obstacle_avoidance_cooldown': 2000,
        'interval_between_buffs': 2000,
        'max_main_distance': 100,
        'buff_check_interval': 30000,
        'show_buff_overlay': false,
        'debug_mode': false,
    }

    DefaultValuesChecker(config, defaultValues, onChange)

    // Handle buff overlay toggle
    const handleBuffOverlayToggle = (value: boolean) => {
        const newConfig = { ...config, show_buff_overlay: value }
        onChange(newConfig)
        invoke('toggle_buff_overlay', {
            show: value,
            buff_area_x: config.buff_area_x ?? 306,
            buff_area_y: config.buff_area_y ?? 74
        }).catch(() => {})
    }

    const handleSaveDefaultConfig = () => {
        if (!profileId) return
        invoke('save_default_config', { profileId }).then(() => {
            alert('已保存为默认模板，新账号将自动继承此配置')
        }).catch((err) => {
            alert('保存失败: ' + err)
        })
    }

    return (
        <div className={className}>
            <SlotBar botMode="support" config={config} onChange={onChange} />
            <YesNoModal isShowing={resetSlotYesNo.isShown} hide={resetSlotYesNo.close}
                title={<h4>确认重置技能槽，此操作不可撤销</h4>}
                onYes={() => {
                    const newConfig = { ...config, slot_bars: createSlotBars() }
                    onChange(newConfig)
                }} />
            <Modal isShowing={debugModal.isShown} hide={debugModal.close} title={<h4>设置</h4>} body={
                <ConfigTable>
                    <ConfigTableRow
                        label={<ConfigLabel name="死亡事件" helpText="" />}
                        item={<button onClick={onDeathModal.open}>⚙️</button>}
                    />
                    <ConfigTableRow
                        label={<ConfigLabel name="AFK事件" helpText="" />}
                        item={<button onClick={onAFKModal.open}>⚙️</button>}
                    />
                    <ConfigTableRow
                        label={<ConfigLabel name="避障冷却时间" helpText="尝试避障并开始移动模式的等待时间" />}
                        item={<TimeInput value={config.obstacle_avoidance_cooldown} onChange={value => onChange?.({ ...config, obstacle_avoidance_cooldown: value })} />}
                    />
                    <ConfigTableRow
                        label={<ConfigLabel name="Buff间隔" helpText="" />}
                        item={<TimeInput value={config.interval_between_buffs} onChange={value => onChange({ ...config, interval_between_buffs: value })} />}
                    />
                    <ConfigTableRow
                        label={<ConfigLabel name="调试模式" helpText="开启后显示高级调试选项" />}
                        item={<BooleanSlider value={config.debug_mode ?? false} onChange={value => onChange({ ...config, debug_mode: value })} />}
                    />
                    {config.debug_mode && <ConfigTableRow
                        label={<ConfigLabel name="Buff检测间隔" helpText="每轮Buff检测的时间间隔" />}
                        item={<TimeInput value={config.buff_check_interval} onChange={value => onChange({ ...config, buff_check_interval: value })} />}
                    />}
                    {config.debug_mode && <ConfigTableRow
                        label={<ConfigLabel name="Buff色差容差" helpText="Buff图标颜色检测的容差值（0-255）" />}
                        item={<NumericInput value={config.buff_tolerance ?? 20} onChange={value => onChange({ ...config, buff_tolerance: value })} />}
                    />}
                    {config.debug_mode && <ConfigTableRow
                        label={<ConfigLabel name="Buff区域X" helpText="Buff检测区域起点X坐标" />}
                        item={<NumericInput value={config.buff_area_x ?? 306} onChange={value => onChange?.({ ...config, buff_area_x: value })} />}
                    />}
                    {config.debug_mode && <ConfigTableRow
                        label={<ConfigLabel name="Buff区域Y" helpText="Buff检测区域起点Y坐标" />}
                        item={<NumericInput value={config.buff_area_y ?? 74} onChange={value => onChange?.({ ...config, buff_area_y: value })} />}
                    />}
                    <ConfigTableRow
                        label={<ConfigLabel name="显示Buff区域" helpText="在游戏窗口显示Buff检测区域" />}
                        item={<BooleanSlider value={config.show_buff_overlay ?? false} onChange={handleBuffOverlayToggle} />}
                    />
                    <ConfigTableRow
                        label={<ConfigLabel name="最大跟随距离" helpText="与主角色的最大距离" />}
                        item={<NumericInput value={config.max_main_distance} onChange={value => onChange?.({ ...config, max_main_distance: value })} />}
                    />
                    <ConfigTableRow
                        label={<ConfigLabel name="重置所有技能槽" helpText="" />}
                        item={<button onClick={() => resetSlotYesNo.open()}>️</button>}
                    />
                </ConfigTable>
            } />
            <Modal isShowing={onDeathModal.isShown} hide={onDeathModal.close}
                title={<h4>死亡行为</h4>} body={
                    <ConfigTable>
                        <ConfigTableRow
                            layout="v"
                            label={<ConfigLabel name="自动断线" helpText="启用后将自动断开死亡角色的连接，否则将尝试按回车键复活" />}
                            item={<BooleanSlider value={config.on_death_disconnect ?? true} onChange={value => onChange?.({ ...config, on_death_disconnect: value })} />}
                        />
                    </ConfigTable>
                } />

            <Modal isShowing={onAFKModal.isShown} hide={onAFKModal.close}
                title={<h4>AFK挂机行为</h4>} body={
                    <ConfigTable>
                        <ConfigTableRow
                            layout="v"
                            label={<ConfigLabel name="自动断线" helpText="启用后将自动断开挂机角色的连接" />}
                            item={<BooleanSlider value={config.on_afk_disconnect ?? false} onChange={value => onChange?.({ ...config, on_afk_disconnect: value })} />}
                        />

                        <ConfigTableRow
                            label={<ConfigLabel name="无操作超时时间" helpText="启用AFK断线后，超过此时间将自动断线" />}
                            item={<TimeInput value={config.afk_timeout} onChange={value => onChange({ ...config, afk_timeout: value })} />}
                        />

                    </ConfigTable>
                } />

            {info && (
                <div className="info">
                    <div className="row">
                        <div>状态：{botState}</div>
                    </div>
                    <div className="row">
                        <div>挂机时长：{botStopWatch?.toStringShort()}</div>
                    </div>
                    <div className="row info-buttons">
                        <div className="party-toggle" onClick={() => onChange({ ...config, is_in_party: !config.is_in_party })}>
                            <span>队伍</span>
                            <BooleanSlider value={config.is_in_party ?? false} onChange={() => {}} />
                        </div>
                        <button className="btn sm" onClick={debugModal.open}>设置 ⚙️</button>
                        <button className="btn sm" onClick={handleSaveDefaultConfig}>💾 保存为默认模板</button>
                    </div>
                </div>
            )}
        </div>
    )
}

export default styled(SupportConfig)`
    & .info {
        & .info-buttons {
            display: flex;
            align-items: center;
            justify-content: space-between;
            gap: 0.5rem;
        }

        & .party-toggle {
            display: flex;
            align-items: center;
            gap: 0.5rem;
            cursor: pointer;
            user-select: none;
            font-size: 0.85rem;
            color: #e2e8f0;

            &:hover {
                color: #fff;
            }
        }
    }
`
