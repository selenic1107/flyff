import styled from "styled-components"
import { listen, emit } from '@tauri-apps/api/event'
import { useEffect, useState, useRef } from "react"

import TabControl from "./components/TabControl"
import Tab, { TabKey } from "./components/Tab"

import { BotConfigModel, ModeModel } from './models/BotConfig'
import FarmingConfig from "./components/behaviors/FarmingConfig"
import SupportConfig from "./components/behaviors/SupportConfig"
import OthersConfig from "./components/behaviors/OthersConfig"
import { FrontendInfoModel } from "./models/FrontendInfo"
import { invoke } from "@tauri-apps/api"
import { useStopWatch } from "./components/utils/StopWatch"

//type Bounds = {x: number, y: number, w: number, h: number}

type Props = {
    className?: string,
    currentVersion?: string,
    lastVersion?: string,
    profileId?: string,
}

const MissionControl = ({ className, lastVersion, currentVersion, profileId }: Props) => {
    //const [imageData, setImageData] = useState({ data: '', width: 0, height: 0 })
    const [info, setInfo] = useState<FrontendInfoModel | null>(null);
    const [config, setConfig] = useState<BotConfigModel | null>(null);
    const [logs, setLogs] = useState<string[]>([]);
    const logContentRef = useRef<HTMLDivElement>(null);

    // 日志自动滚动到底部
    useEffect(() => {
        if (logContentRef.current) {
            logContentRef.current.scrollTop = logContentRef.current.scrollHeight;
        }
    }, [logs]);

    useEffect(() => {
        listen<string>('bot_visualizer_update', event => {
        /*  const payload = event.payload as unknown as string[]
            const data = payload[0]
            const width = Number(payload[1])
            const height = Number(payload[2])
            setImageData({ data, width, height }) */
        })

        listen('bot_info_s2c', event => {
            const payload = event.payload as FrontendInfoModel
            setInfo(payload)
        })

        listen('bot_config_s2c', event => {
            const payload = event.payload as BotConfigModel
            setConfig(payload)
        })
    }, [])

    // Fetch logs periodically
    useEffect(() => {
        const interval = setInterval(() => {
            invoke<string[]>('get_recent_logs').then(setLogs).catch(() => {})
        }, 1000)
        return () => clearInterval(interval)
    }, [])

    const setRunningToggle = () => {
        if (!config) return
        const newConfig = { ...config, is_running: !config.is_running }
        emit('bot_config_c2s', newConfig)
    }

    const handleToggle = () => {
        if (!config) return
        const newConfig = { ...config }
        newConfig.farming_config.is_stop_fighting = !newConfig.farming_config.is_stop_fighting
        emit('bot_config_c2s', newConfig)
    }


    const emitConfig = (c: BotConfigModel) => emit('bot_config_c2s', c)

    // 页签勾选状态（从 config 推导）：刷怪与辅助互斥，其他独立叠加
    const isFarming = config?.mode === 'Farming'
    const isSupport = config?.mode === 'Support'
    const isOthers = (config?.others_enabled ?? false) || config?.mode === 'AutoShout'
    const anyChecked = isFarming || isSupport || isOthers

    const applySelection = (farming: boolean, support: boolean, others: boolean) => {
        if (!config) return
        let mode: ModeModel | undefined = undefined
        if (farming) mode = 'Farming'
        else if (support) mode = 'Support'
        else if (others) mode = 'AutoShout'
        emitConfig({ ...config, mode, others_enabled: others })
    }
    const toggleFarming = () => applySelection(!isFarming, false, isOthers)
    const toggleSupport = () => applySelection(false, !isSupport, isOthers)
    const toggleOthers = () => applySelection(isFarming, isSupport, !isOthers)

    const makeConfigUpdater = (key: string) => <T,>(patchedConfig: T) => {
        const newConfig = { ...config, [key]: patchedConfig }
        emit('bot_config_c2s', newConfig)
    }

    const [lightMode, setLightMode] = useState(false)
    const [activeTab, setActiveTab] = useState<TabKey | null>(null)
    const displayTab: TabKey = activeTab ?? (config?.mode === 'Support' ? 'Support' : config?.mode === 'AutoShout' ? 'Others' : 'Farming')
    const minSizeFarm = [250, 200]
    const minSize = [250, 160]
    const toogleLightMode = () => {
        const willBeLight = !lightMode
        invoke("toggle_main_size", {size: config?.mode === "Farming"? minSizeFarm : minSize}).then((value) => {
            setLightMode(value as boolean)
            if (value) {
                // Entering light mode - enable tracking
                invoke("enable_client_move_tracking").catch(err => console.error("Failed to enable tracking:", err))
            } else {
                // Exiting light mode - disable tracking
                invoke("disable_client_move_tracking").catch(err => console.error("Failed to disable tracking:", err))
            }
        })
    }

    const farmingState = config?.is_running? info?.is_running? !info?.is_alive? "死亡" : info.is_attacking? "战斗中" : "搜索中" : "就绪" : "空闲"
    const farmStopWatch = useStopWatch(farmingState === "搜索中" || farmingState === "战斗中")

    const supportState = config?.is_running? info?.is_running? !info?.is_alive? "死亡" : "治疗中" : "就绪" : "空闲"
    const suppStopWatch = useStopWatch(supportState === "治疗中")
    return (
        <div className={className}>
            {!lightMode && <div className={`vstack`}>
                {config && (
                    <>
                        <TabControl>
                            <Tab label="刷怪" tabKey="Farming" checked={isFarming} active={displayTab === 'Farming'} onToggle={toggleFarming} onSelect={() => setActiveTab('Farming')} />
                            <Tab label="辅助" tabKey="Support" checked={isSupport} active={displayTab === 'Support'} onToggle={toggleSupport} onSelect={() => setActiveTab('Support')} />
                            <Tab label="其他" tabKey="Others" checked={isOthers} active={displayTab === 'Others'} onToggle={toggleOthers} onSelect={() => setActiveTab('Others')} />
                        </TabControl>
                        <div className="config-container">
                            {displayTab === 'Farming' && (<FarmingConfig botState={farmingState} botStopWatch={farmStopWatch.watch} info={info} config={config.farming_config} onChange={makeConfigUpdater('farming_config')} />)}
                            {displayTab === 'Support' && (<SupportConfig botState={supportState} botStopWatch={suppStopWatch.watch} info={info} config={config.support_config} onChange={makeConfigUpdater('support_config')} profileId={profileId} />)}
                            {displayTab === 'Others' && (<OthersConfig config={config} onChange={emitConfig} />)}
                        </div>
                    </>
                )}


                <div className="footer">
                    <div className="footerCombinedBtn">
                        <div className="btn sm" onClick={toogleLightMode}>精简</div>
                        <div className={`btn start ${!anyChecked ? 'disabled' : ''}`} onClick={() => { if (anyChecked) setRunningToggle() }}>{config?.is_running ? '停止' : '开始'}</div>
                    </div>
                </div>
                <div className="log-container">
                    <div className="log-content" ref={logContentRef}>
                        {logs.map((log, i) => (
                            <div key={i} className="log-entry">{log}</div>
                        ))}
                    </div>
                </div>
                {/* <Footer currentVersion={currentVersion} lastVersion={lastVersion} /> */}
            </div>}

            {lightMode &&
                <div className="lightmode">
                    {config && (
                        <TabControl>
                            <Tab label="刷怪" tabKey="Farming" checked={isFarming} active={displayTab === 'Farming'} onToggle={toggleFarming} onSelect={() => setActiveTab('Farming')} />
                            <Tab label="辅助" tabKey="Support" checked={isSupport} active={displayTab === 'Support'} onToggle={toggleSupport} onSelect={() => setActiveTab('Support')} />
                            <Tab label="其他" tabKey="Others" checked={isOthers} active={displayTab === 'Others'} onToggle={toggleOthers} onSelect={() => setActiveTab('Others')} />
                        </TabControl>
                    )}
                    {config?.mode !== "AutoShout" && <div className={"stateDisplay"}>
                        状态：{config?.mode === "Farming"? farmingState : supportState}
                    </div>}
                    <div className="btn sm" id="back" onClick={toogleLightMode}>{"<-"}</div>
                    {config?.mode === "Farming" && <div className="btn sm" onClick={handleToggle}>
                    {config?.farming_config.is_stop_fighting? "🛑" : "✅" }🎯
                    </div>}
                    <div className={`btn sm ${!anyChecked ? 'disabled' : ''}`} onClick={() => { if (anyChecked) setRunningToggle() }}>{config?.is_running ? '停止' : '开始'}</div>
                </div>
            }
            {/* <div className="container" style={{ width: `${imageData.width}px`, height: `${imageData.height}px` }}>
                <img className="view" alt="" src={imageData.data} style={{ width: `${imageData.width}px`, height: `${imageData.height}px` }} />
                {enemyTags.map(({ x, y }) => (
                    <div className="enemy-tag" style={{ left: `${x}px`, top: `${y}px` }} />
                ))}
                {enemyBounds.map(({ x, y, w, h }) => (
                    <div className="enemy-rect" style={{ left: `${x}px`, top: `${y}px`, width: `${w}px`, height: `${h}px` }} />
                ))}
                {attackTargets.map(({ x, y }) => (
                    <div className="enemy-target" style={{ left: `${x}px`, top: `${y}px` }} />
                ))}
            </div> */}
        </div>
    )
}

export default styled(MissionControl)`
    width: 100%;
    height: 100%;
    display: flex;
    flex-direction: column;
    justify-content: flex-start;
    overflow: auto;
    padding: 0.25rem 0;
    padding-bottom: 0;

    & .stateDisplay {
        background: hsla(203, 100%, 0%, .75);
        backdrop-filter: blur(.5rem);
        margin-bottom: 5px;
        padding: 5px;
        width: 70%;
        color: white;
    }

    & .vstack {
        display: flex;
        flex-direction: column;
        align-items: center;
        gap: 0.5rem;
        height: 100%;
    }
    & .lightmode {
        justify-content: center;
        align-items: center;
        text-align: -webkit-center;
        margin-bottom: 10px;

        & #back {
            position: fixed;
            top: 5px;
            left: 5px;
            width: 40px;
            font-size: 15px;
        }
    }

    & .info {
        margin: 0 auto;
        margin-top: 5px;
        display: flex;
        flex-direction: column;
        padding: .5rem 1rem;
        gap: .5rem;
        color: white;
        background: hsla(203, 100%, 0%, .75);
        backdrop-filter: blur(.5rem);
        border-radius: 0.25rem;
        box-shadow: 0 .1rem .1rem 0 hsla(0,0%,0%,1);
        border: 1px solid hsl(0,0%,10%);
        z-index: 0;
        width: calc(min(640px, max(320px, 76vw)));


        &--slotbar {
            width: auto;
        }

        & .row {
            display: flex;
            align-items: center;
            justify-content: space-around;
        }
    }

    & .stats {
        & .row {
            color: white;
            display: flex;
            align-items: center;
            justify-content: space-around;
            gap: 3rem;
        }
    }

    & .container {
        overflow: hidden;
        position: relative;
    }

    & .config-container {
        width: 100%;
        max-width: 90vw;
        display: flex;
        flex-direction: column;
        align-items: center;
        gap: 0.25rem;
    }

    & .view {
        margin: 0;
        padding: 0;
        object-fit: fill;
    }

    & .enemy-tag {
        display: block;
        position: absolute;
        width: 4px;
        height: 4px;
        margin-top: -2px;
        margin-left: -2px;
        border-radius: 10rem;
        background-color: #ff0000;
        z-index: 1000;
    }

    & .enemy-rect {
        display: block;
        position: absolute;
        border: 2px solid #00ff00;
        z-index: 2000;
    }

    & .enemy-target {
        display: block;
        position: absolute;
        width: 10px;
        height: 10px;
        margin-top: -5px;
        margin-left: -5px;
        border-radius: 10rem;
        background-color: white;
        z-index: 3000;
    }

    & .footer {
        width: 100%;
        display: flex;
        flex-direction: column;
        justify-content: center;
        align-items: center;
        margin-top: auto;

        & .btn {
            cursor: pointer;
            user-select: none;
            padding: .25rem .5rem;
            width: calc(min(640px, max(320px, 76vw)));
            text-align: center;
            border-radius: 0.25rem;
            color: white;
            background: hsla(203, 100%, 0%, .75);
            backdrop-filter: blur(.5rem);
            transition: all .1s linear;
            box-shadow: 0 .1rem .1rem 0 hsla(0,0%,0%,1);
            border: 1px solid hsl(0,0%,10%);
            font-size: 1.5rem;

            &:hover {
                background: hsla(203, 100%, 45%, .5);
                border: 1px solid hsl(0,0%,10%);
                box-shadow: 0 .1rem .1rem 0 hsla(0,0%,0%,1), 0 .5rem 2rem 0 hsla(0,0%,0%,.25), 0 2rem 2rem 0 hsla(0,0%,0%,.25);
            }

            &.disabled {
                opacity: .45;
                cursor: not-allowed;

                &:hover {
                    background: hsla(203, 100%, 0%, .75);
                    box-shadow: 0 .1rem .1rem 0 hsla(0,0%,0%,1);
                }
            }
        }


    }

    & .footerCombinedBtn {
        width: calc(min(640px, max(320px, 76vw)));
        display: flex;
        flex-direction: row;
        gap: 0.35rem;

        & .btn {
            width: auto;
        }

        & .btn.sm {
            flex: 0 0 auto;
            font-size: 1rem;
            padding: .25rem .75rem;
        }

        & .btn.start {
            flex: 1 1 auto;
        }
    }

    & .log-container {
        width: 500px;
        max-width: 90vw;
        margin: 0.5rem auto;
        background: hsla(0, 0%, 10%, .8);
        border: 1px solid hsla(0, 0%, 30%, .5);
        border-radius: 0.25rem;
        overflow: hidden;
    }

    & .log-title {
        padding: 0.25rem 0.5rem;
        font-size: 0.75rem;
        font-weight: 600;
        color: hsla(0, 0%, 70%, 1);
        background: hsla(0, 0%, 15%, .9);
        border-bottom: 1px solid hsla(0, 0%, 30%, .5);
    }

    & .log-content {
        height: 40px;
        overflow-y: auto;
        padding: 0.25rem 0.5rem;
        font-family: 'Consolas', 'Monaco', monospace;
        font-size: 0.7rem;
        color: hsla(0, 0%, 80%, 1);
    }

    & .log-entry {
        padding: 0.1rem 0;
        border-bottom: 1px solid hsla(0, 0%, 20%, .3);
        white-space: nowrap;
        overflow: hidden;
        text-overflow: ellipsis;

        &:last-child {
            border-bottom: none;
        }
    }
`
