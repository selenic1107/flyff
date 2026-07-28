import IconMotionPickup from '../assets/icon_motion_pickup.png'
import IconVitalDrink from '../assets/icon_vitaldrink.png'
import IconRefresher from '../assets/icon_refresher.png'
import IconHealSkill from '../assets/heal_spell.png'
import IconAOEHealSkill from '../assets/icon_heal_rain.png'
import IconAOEAttackSkill from '../assets/aoe_attack_skill.png'
import IconRezSkill from '../assets/rez_spell.png'
import IconPartySkill from '../assets/party_skill_icon.png'

// Buff 技能图标（按快捷键名称映射）
import BuffIcon7 from '../assets/buff/7.png'
import BuffIcon8 from '../assets/buff/8.png'
import BuffIconAlt0 from '../assets/buff/alt+0.png'
import BuffIconAlt1 from '../assets/buff/alt+1.png'
import BuffIconAlt2 from '../assets/buff/alt+2.png'
import BuffIconAlt3 from '../assets/buff/alt+3.png'
import BuffIconAlt4 from '../assets/buff/alt+4.png'
import BuffIconAlt5 from '../assets/buff/alt+5.png'
import BuffIconAlt6 from '../assets/buff/alt+6.png'
import BuffIconAlt7 from '../assets/buff/alt+7.png'
import BuffIconAlt8 from '../assets/buff/alt+8.png'
import BuffIconAlt9 from '../assets/buff/alt+9.png'

/** 根据快捷键名称获取对应的 Buff 图标 */
export const getBuffIconByKey = (keyName: string): string | null => {
    const iconMap: Record<string, string> = {
        '7': BuffIcon7,
        '8': BuffIcon8,
        'Alt+0': BuffIconAlt0,
        'Alt+1': BuffIconAlt1,
        'Alt+2': BuffIconAlt2,
        'Alt+3': BuffIconAlt3,
        'Alt+4': BuffIconAlt4,
        'Alt+5': BuffIconAlt5,
        'Alt+6': BuffIconAlt6,
        'Alt+7': BuffIconAlt7,
        'Alt+8': BuffIconAlt8,
        'Alt+9': BuffIconAlt9,
    }
    return iconMap[keyName] ?? null
}

export type FixedArray<TItem, TLength extends number> = [TItem, ...TItem[]] & { length: TLength }
export const slotTypes = ["Unused", "Food", "Pill", "HealSkill","AOEHealSkill", "MpRestorer",
                                                    "FpRestorer", "PickupPet", "PickupMotion", "AttackSkill",
                                                    "AOEAttackSkill", "BuffSkill", "RezSkill", "Flying", "PartySkill"] as const;
export const thresholdSlotTypes = ["Food", "Pill","HealSkill","MpRestorer", "FpRestorer", 'AOEHealSkill'];
export const cooldownSlotTypes = ["Food", "Pill", "HealSkill", "AOEHealSkill", "AttackSkill","AOEAttackSkill", "BuffSkill", "MpRestorer", "FpRestorer", "PickupPet","PartySkill"];
export const farmingSlotsBlacklist = ["Flying", "RezSkill","AOEHealSkill"]
//if we are leveling someone, the support role might want to pick up
export const supportSlotsBlacklist = ["AttackSkill","AOEAttackSkill"]


export type SlotType = typeof slotTypes[number];

export const createSlotBars = () => (
    [...new Array(9)].map(_ => ({slots:[...new Array(20)].map(_ => ({ slot_type: 'Unused', slot_enabled: false } as SlotModel))})) as SlotBars
)

export const SLOT_SIZE_PX = 40;

export const translateType = (type: SlotType) => {
    switch (type) {
        case 'Unused': return ''
        case 'Food': return '🍔'
        case 'Pill': return '💊'
        case 'HealSkill': return IconHealSkill
        case 'AOEHealSkill': return IconAOEHealSkill
        case 'MpRestorer': return IconRefresher
        case 'FpRestorer': return IconVitalDrink
        case 'PickupPet': return '🐶'
        case 'PickupMotion': return IconMotionPickup
        case 'AttackSkill': return '🗡️'
        case 'AOEAttackSkill': return IconAOEAttackSkill
        case 'BuffSkill': return '🪄'
        case 'RezSkill': return IconRezSkill
        case 'Flying': return '✈️'
        case 'PartySkill': return IconPartySkill
    }
}

export const translateDesc = (type: SlotType, defaultUnused: string = '') => {
    switch (type) {
        case 'Unused': return [defaultUnused, defaultUnused]
        case 'Food': return ['食物','食物']
        case 'Pill': return ['药丸','药丸']
        case 'HealSkill': return ["治疗","治疗技能"]
        case 'AOEHealSkill': return ["群体治疗","群体治疗技能"]
        case 'MpRestorer': return ['MP', 'MP恢复剂']
        case 'FpRestorer': return ['FP', 'FP恢复剂']
        case 'PickupPet': return ['宠物', '拾取宠物']
        case 'PickupMotion': return ['拾取', '拾取动作']
        case 'AttackSkill': return ['攻击', '攻击技能']
        case 'AOEAttackSkill': return ['AOE攻击', 'AOE攻击技能']
        case 'BuffSkill': return ['Buff', 'Buff技能']
        case 'RezSkill': return ['复活', '复活技能']
        case 'Flying': return ['飞行', '飞行板']
        case 'PartySkill': return ['队伍技能', '队伍技能']
    }
}
export type BuffDetectionPoint = {
    x: number,
    y: number,
    color: [number, number, number],
}

export type SlotModel = {
    slot_type: SlotType,
    slot_cooldown?: number,
    slot_threshold?: number,
    slot_enabled: boolean,
    buff_detection_points?: BuffDetectionPoint[],
    self_buff_in_party?: boolean,
}
export type SlotBarHolder = {
    slots: SlotBarModel
}

type SlotBarModel = FixedArray<SlotModel, 20>
export type SlotBars = FixedArray<SlotBarHolder, 9>

export type ModeModel = "Farming" | "Support" | "AutoShout"

export type FarmingConfigModel = Partial<{
    [key: string]: any;
    on_demand_pet: boolean,
    use_attack_skills: boolean,
    stay_in_area: boolean,
    slot_bars: SlotBars,
    circle_pattern_rotation_duration: number,

    passive_mobs_colors: number[];
    passive_tolerence: number;
    aggressive_mobs_colors: number[];
    aggressive_tolerence: number;

    is_stop_fighting: boolean;
    prevent_already_attacked: boolean;
    prioritize_aggro: boolean;

    obstacle_avoidance_cooldown: number,
    obstacle_avoidance_max_try: number,

    min_mobs_name_width: number,
    max_mobs_name_width: number,

    min_hp_attack: number,
    on_death_disconnect: boolean,
    interval_between_buffs: number,
    mobs_timeout: number,
    aoe_farming: number,

    on_afk_disconnect: boolean,
    afk_timeout: number,
    afk_ready_to_disconnect: boolean,
}>

export type SupportConfigModel = Partial<{
    [key: string]: any;
    slot_bars: SlotBars,
    obstacle_avoidance_cooldown: number,
    interval_between_buffs: number,
    is_in_party: boolean,
    on_death_disconnect: boolean,

    on_afk_disconnect: boolean,
    afk_timeout: number,
    afk_ready_to_disconnect: boolean,
    max_main_distance: number,
    buff_area_x: number,
    buff_area_y: number,
    /// 每轮 Buff 检测间隔（毫秒，默认 30000）
    buff_check_interval: number,
    /// Buff 图标色差容差（默认 20）
    buff_tolerance: number,
    /// 是否显示 Buff 区域 Overlay
    show_buff_overlay: boolean,
    /// 调试模式
    debug_mode: boolean,
}>

export type ShoutConfigModel = Partial<{
    [key: string]: any;
    shout_interval: number,
    shout_messages: string[],

    on_afk_disconnect: boolean,
    afk_timeout: number,
    afk_ready_to_disconnect: boolean,
}>

export type BotConfigModel = {
    change_id: number,
    is_running: boolean,
    mode?: ModeModel,
    farming_config: FarmingConfigModel,
    support_config: SupportConfigModel,
    shout_config: ShoutConfigModel,
}

export type AnyConfig = FarmingConfigModel | SupportConfigModel | ShoutConfigModel
