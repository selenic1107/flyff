import IconMotionPickup from '../assets/icon_motion_pickup.png'
import IconVitalDrink from '../assets/icon_vitaldrink.png'
import IconRefresher from '../assets/icon_refresher.png'
import IconHealSkill from '../assets/heal_spell.png'
import IconAOEHealSkill from '../assets/icon_heal_rain.png'
import IconAOEAttackSkill from '../assets/aoe_attack_skill.png'
import IconRezSkill from '../assets/rez_spell.png'
import IconPartySkill from '../assets/party_skill_icon.png'

// Buff 技能图标（按 buff 行顺序从小到大读取 src/assets/buff）
import BuffIcon0 from '../assets/buff/0.png'
import BuffIcon1 from '../assets/buff/1.png'
import BuffIcon2 from '../assets/buff/2.png'
import BuffIcon3 from '../assets/buff/3.png'
import BuffIcon4 from '../assets/buff/4.png'
import BuffIcon5 from '../assets/buff/5.png'
import BuffIcon6 from '../assets/buff/6.png'
import BuffIcon7 from '../assets/buff/7.png'
import BuffIcon8 from '../assets/buff/8.png'
import BuffIcon9 from '../assets/buff/9.png'
import BuffIcon10 from '../assets/buff/10.png'
import BuffIcon11 from '../assets/buff/11.png'

// 按顺序排列的 buff 图标列表（0.png ~ 11.png）
export const buffIcons: string[] = [
    BuffIcon0, BuffIcon1, BuffIcon2, BuffIcon3, BuffIcon4, BuffIcon5,
    BuffIcon6, BuffIcon7, BuffIcon8, BuffIcon9, BuffIcon10, BuffIcon11,
]

/** 根据 buff 行序号（从 0 开始）获取对应的 Buff 图标；超出数量返回 null（显示占位空框） */
export const getBuffIconByIndex = (index: number): string | null => {
    return buffIcons[index] ?? null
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
    buff_on_target?: boolean,
    /** Buff 行顺序号（BuffRows 按此排序渲染；缺省回退槽位索引） */
    buff_order?: number,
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
    others_enabled?: boolean,
    farming_config: FarmingConfigModel,
    support_config: SupportConfigModel,
    shout_config: ShoutConfigModel,
}

export type AnyConfig = FarmingConfigModel | SupportConfigModel | ShoutConfigModel
