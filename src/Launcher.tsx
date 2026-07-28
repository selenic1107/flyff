import { useReducer, useState, useMemo, useRef, useEffect } from 'react'
import { invoke } from '@tauri-apps/api'
import { sample } from 'lodash'
import styled from 'styled-components'

import FlyffLogo from './assets/msc_dark.png'
import LauncherBackground from './assets/launcher_background_ice.png'
import LauncherBackground2 from './assets/launcher_background.png'
import MissionControl from './MissionControl'
import { randomNumberInRange } from './components/utils/RandomInt'
import useModal from './components/utils/UseModal'
import { getVersion } from '@tauri-apps/api/app'
import YesNoModal from './components/YesNoModal'
import ProfileDisplay from './components/ProfileDisplay'
import TextInput from './components/config/TextInput'

const launcherBackgrounds = [LauncherBackground, LauncherBackground2]
const Greetings = [
    '😭 真市场交易正在毁掉我们的游戏 😭',
    'Gala，如果你看到这个，就雇了我吧',
    '我是一个机器人，我是一个机器人',
    'Gala vs 计算机视觉',
    '不是病毒，保证的',
    'Neuz.exe',
    '还记得 sunkist 吗？',
    '仅限精选个人使用',
    '...你自己算算吧',
    '吸血鬼帝国',
    '认证硬核',
    '我不是机器人',
    '我的薯条是用 Gpotato 做的',
    '请不要封我',
    '请不要封禁我',
    '在 GitHub 上给我一颗星',
    '氪金干嘛，不如挂机',
    '硬核挂机玩家 vs 氪金小白',
    '你会肝吗兄弟',
    '干嘛浪费时间刷怪',
    '干嘛浪费时间，不如挂机',
    '挂机 & 摸鱼',
    '不喜欢机器人？那就别玩游戏',
    '我在 Bangs 那里摸鱼',
    'Gala 因为我的私服告了我 😥',
    '0 BTC 就能买 👍',
    '免费的永远是最好的',
    '/say 我',
    'MPL 开源许可',
    '能给我加个 Buff 吗？',
    '请复活我',
    '抽蚂蚁',
    '马德里加尔街资本',
    '马德里加尔街联盟',
    '马德里加尔街赌场',
    '马德里加尔街搬砖',
    '马德里加尔街可乐',
    '马德里加尔天麻联盟',
    '还记得 CFlyff 吗',
    'Sly 来过这里',
    '梦想飞飞',
]

type Props = {
    className?: string,
}

const Launcher = ({ className }: Props) => {
    const [hasEnteredMainLoop, enterMainLoop] = useReducer(() => true, false);
    const [isLaunched, setIsLaunched] = useState(false)
    const greeting = useMemo(() => sample(Greetings), []);

    const [currentVersion, setCurrentVersion] = useState("NaN")
    const lastVersion = useRef("NaN")
    const updateModal = useModal()

    const newProfileModal = useModal()
    const renameProfileModal = useModal()
    const copyProfileModal = useModal()
    const resetProfileModal = useModal()


    const delProfileModal = useModal()

    const [profileId, setPID] = useState<string>("")
    const [idList, setList] = useState<string[]>(["DEFAULT"])
    const [currentPage,setPage] = useState(1)
    const [newProfile,setNewProfile] = useState("")

    const launch = () => {
        if (!hasEnteredMainLoop && profileId !== "" ) {
            enterMainLoop()
            invoke('create_window',{profileId: profileId}).then(()=> {
                invoke('start_bot',{profileId: profileId}).then(()=> {setIsLaunched(true)})
            })

        }
    }

    const getData=()=>{
        fetch('https://raw.githubusercontent.com/MadrigalStreetCartel/neuz/main/updater.json')
        .then(function(response){
            return response.json();
        })
        .then(function(myJson) {
            if(currentVersion !== "NaN" && myJson.version !== currentVersion) {
                lastVersion.current = myJson.version
                updateModal.open()
            }
        });
    }

    if (currentVersion === "NaN") {
        getVersion().then((value) => {
            setCurrentVersion(value)
        })

    }

    const refreshProfiles = () => {
        invoke('get_profiles').then((value: any)=> {
            if(value) setList(value);
        })
    }

    useEffect(() => {
        getData()
        refreshProfiles()

    },[currentVersion])

    return (
            <div className={className}>
                <YesNoModal isShowing={updateModal.isShown} hide={updateModal.close}
                    title={<h4>有新版本可用！</h4>}
                    body={
                        <>
                            <p>V{lastVersion.current} 版本已发布！</p>
                            <p>你当前使用的是 V{currentVersion}。</p>
                            <p>是否打开下载页面？</p>
                        </>
                    }
                    onYes={() => {window.open("https://github.com/MadrigalStreetCartel/neuz/releases/Neuz-v" + lastVersion.current)}}
                />

                <YesNoModal isShowing={newProfileModal.isShown} hide={newProfileModal.close}
                    title={<h4>新建配置</h4>}
                    body={
                        <TextInput unit='#' value={newProfile} onChange={(value) => {setNewProfile(value.toUpperCase()) }} />
                    }
                    onYes={() => {
                        if (newProfile.length > 0 && !idList.includes("profile_" + newProfile.toUpperCase())){
                            invoke('create_profile', {profileId:newProfile.toUpperCase()})
                            setList((oldValue) => [...oldValue, "profile_" + newProfile.toUpperCase()])
                        }
                        setNewProfile("")
                    }}
                />

                <YesNoModal isShowing={renameProfileModal.isShown} hide={renameProfileModal.close}
                    title={<h4>重命名配置 {profileId?.replaceAll("profile_", "")}</h4>}
                    body={
                        <TextInput unit='#' value={newProfile} onChange={(value) => {setNewProfile(value) }} />
                    }
                    onYes={() => {
                        if (!idList.includes("profile_" + newProfile.toUpperCase())){
                            invoke('rename_profile', {profileId: profileId, newProfileId: newProfile})
                            setList((oldValue) => [...oldValue.filter((val) => val.replaceAll("profile_", "") !== profileId), "profile_" + newProfile.toUpperCase()])
                        }
                        setNewProfile("")
                    }}
                />

                <YesNoModal isShowing={copyProfileModal.isShown} hide={copyProfileModal.close}
                    title={<h4>将复制配置 {profileId?.replaceAll("profile_", "")}</h4>}
                    body={
                        <TextInput unit='#' value={newProfile} onChange={(value) => {setNewProfile(value) }} />
                    }
                    onYes={() => {
                        if (!idList.includes("profile_" + newProfile.toUpperCase())){
                            invoke('copy_profile', {profileId: profileId, newProfileId: newProfile})
                            setList((oldValue) => [...oldValue, "profile_" + newProfile.toUpperCase()])
                        }
                        setNewProfile("")
                    }}
                />

                <YesNoModal isShowing={delProfileModal.isShown} hide={delProfileModal.close}
                    title={<h4>确定要删除此配置吗？</h4>}
                    body={
                       <h3>此操作不可撤销</h3>
                    }
                    onYes={() => {
                        invoke('remove_profile', {profileId: profileId})
                        setList((oldValue) => oldValue.filter((filtred) => filtred.replaceAll("profile_","") !== profileId))
                        setPage(1)
                        setPID("")
                    }}
                />

                <YesNoModal isShowing={resetProfileModal.isShown} hide={resetProfileModal.close}
                    title={<h4>确定要重置此配置吗？</h4>}
                    body={
                       <h3>此操作不可撤销</h3>
                    }
                    onYes={() => {
                        invoke('reset_profile', {profileId: profileId})
                    }}
                />

                {!isLaunched && (
                    <div className="container">
                        <div className="logo-container">
                            <img className="logo" alt="Flyff Universe Logo" src={FlyffLogo} />
                            <span className="greet">{greeting}</span>
                        </div>

                        <div className="profile-panel">
                            <div className="panel-header">
                                <span className="panel-title">📋 配置管理</span>
                                {profileId !== "" && <span className="panel-badge">当前：{profileId}</span>}
                            </div>
                            <p className="panel-desc">选择 / 创建 / 编辑 / 复制你的配置文件</p>

                            <div className="action-grid">
                                <div className="action-btn action-btn--green" onClick={newProfileModal.open}>
                                    <span className="action-icon">+</span>新建
                                </div>
                                <div className="action-btn action-btn--blue" onClick={()=> {profileId !== null && renameProfileModal.open()}}>
                                    <span className="action-icon">✎</span>重命名
                                </div>
                                <div className="action-btn action-btn--blue" onClick={()=> {profileId !== null && copyProfileModal.open()}}>
                                    <span className="action-icon">⧉</span>复制
                                </div>
                                <div className="action-btn action-btn--red" onClick={()=> {profileId !== null && delProfileModal.open()}}>
                                    <span className="action-icon">×</span>删除
                                </div>
                                <div className="action-btn action-btn--orange" onClick={()=> {profileId !== null && resetProfileModal.open()}}>
                                    <span className="action-icon">↻</span>重置
                                </div>
                                <div className="action-btn action-btn--gray" onClick={refreshProfiles}>
                                    <span className="action-icon">↺</span>刷新
                                </div>
                            </div>

                            <div className="profile-list">
                                {(() => {
                                    const items = idList.sort((a,b) => (a > b) ? 1 : ((b > a) ? -1 : 0)).slice( (currentPage -1) * 4,  (currentPage -1) * 4 + 4)
                                    const padded = [...items]
                                    while (padded.length < 4) padded.push('')
                                    return padded.map((pid, index) => {
                                        if (!pid) {
                                            return <div key={`empty-${index}`} className="profile-card profile-card--empty" />
                                        }
                                        const name = pid.startsWith("profile_") ? pid.replace("profile_","") : pid
                                        const isSelected = name === profileId
                                        return (
                                            <div key={index} className={`profile-card ${isSelected ? 'profile-card--selected' : ''}`} onClick={() => setPID(name)}>
                                                <span className="profile-index">{(currentPage - 1) * 4 + index + 1}</span>
                                                <span className="profile-name">{name}</span>
                                                {isSelected && <span className="profile-check">✓</span>}
                                            </div>
                                        )
                                    })
                                })()}
                            </div>

                            <div className="pagination">
                                <div className="page-btn" onClick={()=> {setPage((current) => current === 1? current: current -1)}}>◀</div>
                                <span className="page-info">{currentPage} / {Math.ceil(idList.length / 4)}</span>
                                <div className="page-btn" onClick={()=> {setPage((current) => current === Math.ceil(idList.length / 4)? current: current +1)}}>▶</div>
                            </div>
                        </div>

                        <div className="btn btn--play" onClick={launch}>🎮 开始游戏</div>
                    </div>
                )}
                {isLaunched && (
                    <>
                        <ProfileDisplay profileId={profileId?? ""} />
                        <MissionControl currentVersion={currentVersion} lastVersion={lastVersion.current} profileId={profileId} />
                    </>
                )}

            </div>
    )
}

export default styled(Launcher)`
    display: flex;
    flex-direction: column;
    align-items: center;
    justify-content: center;
    width: 100vw;
    height: 100vh;
    background-image: url(${launcherBackgrounds[randomNumberInRange(0,1)]});
    background-attachment: fixed;
    background-repeat: no-repeat;
    background-position: center center;
    background-size: cover;

    & .container {
        display: flex;
        flex-direction: column;
        align-items: center;
        justify-content: center;
        gap: 0.5rem;
        padding: 0.5rem 0;
    }

    & .logo-container {
        display: flex;
        justify-content: center;
        position: relative;
        width: 100%;
        background: hsla(203, 100%, 0%, .75);
        backdrop-filter: blur(.5rem);
        padding: 0.75rem;
        box-shadow: 0 0 .1rem hsla(0,0%,0%,.5), 0 0 .5rem hsla(0,0%,0%,.5);
        border-radius: 0.5rem;

        & .logo {
            width: 100%;
            padding: 0;
            height: auto;
            max-height: 64px;
            object-fit: scale-down;
            opacity: .9;
        }

        @keyframes wiggle {
            0% { transform: scale(1) rotate(0deg); }
            33% { transform: scale(1.1) rotate(-1deg); }
            66% { transform: scale(1.1) rotate(1deg); }
            100% { transform: scale(1) rotate(0deg); }
        }

        & .greet {
            position: absolute;
            white-space: nowrap;
            text-align: center;
            font-size: 0.85rem;
            color: white;
            bottom: 0.4rem;
            animation: wiggle 5s ease-in-out infinite;
        }
    }

    /* 配置面板 */
    & .profile-panel {
        width: calc(min(500px, 90vw));
        background: hsla(203, 100%, 0%, .75);
        backdrop-filter: blur(.5rem);
        border-radius: 0.75rem;
        padding: 0.75rem 1rem;
        box-shadow: 0 .2rem 1rem hsla(0,0%,0%,.4);
        border: 1px solid hsla(203, 100%, 40%, .3);
    }

    & .panel-header {
        display: flex;
        align-items: center;
        justify-content: space-between;
        margin-bottom: 0.25rem;
    }

    & .panel-title {
        font-size: 1rem;
        font-weight: 700;
        color: #fff;
    }

    & .panel-badge {
        font-size: 0.75rem;
        color: #7dd3fc;
        background: hsla(203, 80%, 50%, .2);
        padding: 0.15rem 0.5rem;
        border-radius: 1rem;
        border: 1px solid hsla(203, 80%, 60%, .4);
    }

    & .panel-desc {
        font-size: 0.75rem;
        color: hsla(0, 0%, 100%, .6);
        margin: 0 0 0.5rem 0;
    }

    /* 操作按钮网格 */
    & .action-grid {
        display: grid;
        grid-template-columns: repeat(3, 1fr);
        gap: 0.35rem;
        margin-bottom: 0.6rem;
    }

    & .action-btn {
        cursor: pointer;
        user-select: none;
        display: flex;
        align-items: center;
        justify-content: center;
        gap: 0.25rem;
        padding: 0.4rem 0.4rem;
        border-radius: 0.4rem;
        font-size: 0.8rem;
        font-weight: 500;
        color: #fff;
        transition: all .15s ease;
        border: 1px solid transparent;

        &:hover {
            transform: translateY(-1px);
            box-shadow: 0 .2rem .5rem hsla(0,0%,0%,.3);
        }

        &:active {
            transform: translateY(0);
        }
    }

    & .action-icon {
        font-size: 0.85rem;
    }

    & .action-btn--green {
        background: hsla(145, 60%, 35%, .7);
        border-color: hsla(145, 60%, 45%, .5);
        &:hover { background: hsla(145, 60%, 40%, .85); }
    }

    & .action-btn--blue {
        background: hsla(210, 60%, 35%, .7);
        border-color: hsla(210, 60%, 45%, .5);
        &:hover { background: hsla(210, 60%, 40%, .85); }
    }

    & .action-btn--red {
        background: hsla(0, 60%, 35%, .7);
        border-color: hsla(0, 60%, 45%, .5);
        &:hover { background: hsla(0, 60%, 40%, .85); }
    }

    & .action-btn--orange {
        background: hsla(30, 60%, 35%, .7);
        border-color: hsla(30, 60%, 45%, .5);
        &:hover { background: hsla(30, 60%, 40%, .85); }
    }

    & .action-btn--gray {
        background: hsla(210, 10%, 30%, .7);
        border-color: hsla(210, 10%, 40%, .5);
        &:hover { background: hsla(210, 10%, 38%, .85); }
    }

    /* 配置列表 */
    & .profile-list {
        display: flex;
        flex-direction: column;
        gap: 0.25rem;
        margin-bottom: 0.5rem;
    }

    & .profile-card {
        display: flex;
        align-items: center;
        gap: 0.5rem;
        padding: 0.5rem 0.75rem;
        background: hsla(210, 20%, 15%, .6);
        border: 1px solid hsla(210, 20%, 30%, .4);
        border-radius: 0.4rem;
        cursor: pointer;
        transition: all .15s ease;

        &:hover {
            background: hsla(210, 30%, 25%, .7);
            border-color: hsla(210, 60%, 50%, .5);
        }
    }

    & .profile-card--selected {
        background: hsla(210, 60%, 25%, .8) !important;
        border-color: hsla(200, 80%, 60%, .8) !important;
        box-shadow: 0 0 .5rem hsla(200, 80%, 60%, .3);
    }

    & .profile-card--empty {
        opacity: 0.3;
        pointer-events: none;
    }

    & .profile-index {
        display: flex;
        align-items: center;
        justify-content: center;
        width: 1.3rem;
        height: 1.3rem;
        border-radius: 50%;
        background: hsla(210, 40%, 30%, .8);
        color: hsla(200, 80%, 75%, 1);
        font-size: 0.65rem;
        font-weight: 700;
        flex-shrink: 0;
    }

    & .profile-card--selected .profile-index {
        background: hsla(200, 80%, 50%, .8);
        color: #fff;
    }

    & .profile-name {
        flex: 1;
        color: #e2e8f0;
        font-size: 0.85rem;
        font-weight: 500;
    }

    & .profile-card--selected .profile-name {
        color: #fff;
        font-weight: 600;
    }

    & .profile-check {
        color: #7dd3fc;
        font-size: 0.95rem;
        font-weight: 700;
    }

    /* 分页 */
    & .pagination {
        display: flex;
        align-items: center;
        justify-content: center;
        gap: 0.6rem;
    }

    & .page-btn {
        cursor: pointer;
        user-select: none;
        display: flex;
        align-items: center;
        justify-content: center;
        width: 1.6rem;
        height: 1.6rem;
        border-radius: 50%;
        background: hsla(210, 20%, 25%, .7);
        color: #94a3b8;
        font-size: 0.75rem;
        transition: all .15s ease;
        border: 1px solid hsla(210, 20%, 35%, .5);

        &:hover {
            background: hsla(210, 40%, 35%, .8);
            color: #fff;
        }
    }

    & .page-info {
        color: hsla(0, 0%, 100%, .7);
        font-size: 0.8rem;
        min-width: 3rem;
        text-align: center;
    }

    /* 开始游戏按钮 */
    & .btn {
        cursor: pointer;
        user-select: none;
        padding: 0.6rem 1rem;
        width: calc(min(500px, 90vw));
        text-align: center;
        border-radius: 0.5rem;
        color: white;
        background: hsla(203, 100%, 0%, .75);
        backdrop-filter: blur(.5rem);
        transition: all .15s ease;
        box-shadow: 0 .1rem .1rem 0 hsla(0,0%,0%,1);
        border: 1px solid hsl(0,0%,10%);
        font-size: 1.15rem;

        &:hover {
            background: hsla(203, 100%, 45%, .5);
            border: 1px solid hsl(0,0%,10%);
            box-shadow: 0 .1rem .1rem 0 hsla(0,0%,0%,1), 0 .5rem 2rem 0 hsla(0,0%,0%,.25), 0 2rem 2rem 0 hsla(0,0%,0%,.25);
        }
    }

    & .btn--play {
        background: linear-gradient(135deg, hsla(145, 60%, 30%, .85), hsla(170, 60%, 25%, .85));
        border-color: hsla(145, 60%, 40%, .5);

        &:hover {
            background: linear-gradient(135deg, hsla(145, 60%, 38%, .9), hsla(170, 60%, 32%, .9));
            border-color: hsla(145, 60%, 50%, .7);
        }
    }

    & .sm {
        padding: 0.25rem 0.25rem;
        align-self: center;
        width: 60%;
        font-size: 1.25rem;
    }

    & .m {
        padding: 0.5rem 0.5rem;
        align-self: center;
        width: 100%;
        font-size: 1rem;
    }
`
