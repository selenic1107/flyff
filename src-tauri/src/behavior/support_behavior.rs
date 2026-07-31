use std::time::{ Duration, Instant };

use slog::Logger;
use tauri::Window;

use super::Behavior;

use crate::{
    data::Point,
    image_analyzer::ImageAnalyzer,
    ipc::{ BotConfig, FrontendInfo, SlotType, SupportConfig },
    movement::{ prelude::*, MovementAccessor },
    platform::{ eval_simple_click, send_slot_eval },
    play,
};
const HEAL_SKILL_CAST_TIME: u64 = 2000;
const BUFF_CAST_TIME: u64 = 2500;
const AOE_SKILL_CAST_TIME: u64 = 100;
pub struct SupportBehavior<'a> {
    logger: &'a Logger,
    movement: &'a MovementAccessor,
    window: &'a Window,
    self_buff_usage_last_time: [[Option<Instant>; 20]; 9],
    slots_usage_last_time: [[Option<Instant>; 20]; 9],
    last_jump_time: Instant,
    avoid_obstacle_direction: String,

    is_waiting_for_revive: bool,

    last_far_from_target: Option<Instant>,
    last_target_distance: Option<i32>,

    wait_duration: Option<Duration>,
    wait_start: Instant,
    has_target: bool,
    self_buffing: bool,
    target_buffing: bool,
    //is_on_flight: bool,
    buff_counter: u32,
    /// 当前检测周期内已检查过的 Buff 槽位（避免重复检查同一个）
    buff_cycle_checked: Vec<(usize, usize)>,
    /// 上一轮 Buff 检测周期完成时间（用于轮间等待 buff_check_interval）
    last_buff_cycle_complete: Option<Instant>,
    /// 队伍面板是否检测到已打开（像素检测自动判定）
    party_panel_open: bool,
}

impl<'a> Behavior<'a> for SupportBehavior<'a> {
    fn new(logger: &'a Logger, movement: &'a MovementAccessor, window: &'a Window) -> Self {
        Self {
            logger,
            movement,
            window,
            self_buff_usage_last_time: [[None; 20]; 9],
            slots_usage_last_time: [[None; 20]; 9],
            last_jump_time: Instant::now(),
            avoid_obstacle_direction: "D".to_owned(),
            is_waiting_for_revive: false,
            last_far_from_target: None,
            last_target_distance: None,
            wait_duration: None,
            wait_start: Instant::now(),
            has_target: false,
            self_buffing: false,
            target_buffing: false,
            buff_counter: 0,
            buff_cycle_checked: Vec::new(),
            last_buff_cycle_complete: None,
            party_panel_open: false,
            //is_on_flight: false,
        }
    }

    fn start(&mut self, _config: &BotConfig) {}
    fn update(&mut self, _config: &BotConfig) {}
    fn stop(&mut self, _config: &BotConfig) {
        self.slots_usage_last_time = [[None; 20]; 9];
        self.self_buff_usage_last_time = [[None; 20]; 9];
        self.has_target = false;
        self.self_buffing = false;
        self.wait_duration = None;
        self.wait_start = Instant::now();
        self.buff_cycle_checked.clear();
        self.last_buff_cycle_complete = None;
        slog::debug!(self.logger, "辅助行为已停止");
    }

    fn interupt(&mut self, config: &BotConfig) {
        self.stop(config);
    }

    fn run_iteration(
        &mut self,
        _frontend_info: &mut FrontendInfo,
        config: &BotConfig,
        image: &mut ImageAnalyzer
    ) {
        let config = config.support_config();
        self.update_slots_usage(config);

        self.has_target = image.client_stats.target_is_mover;

        // 像素检测队伍面板状态
        if config.is_in_party() {
            let panel_open = image.is_party_panel_open();
            if panel_open != self.party_panel_open {
                slog::debug!(self.logger, "队伍面板状态变化"; "打开" => panel_open);
                self.party_panel_open = panel_open;
            }
        }

        self.use_party_skills(config);
        self.check_self_restorations(config, image);

        if self.has_target == false {
            if config.is_in_party() {
                self.select_party_leader(config);
            }
            return;
        }

        self.follow_target();
        if self.rez_target(config, image) {
            //slog::debug!(self.logger, "Rezzing target");
            if self.is_waiting_for_revive {
                if image.client_stats.target_hp.value > 0 {
                    self.is_waiting_for_revive = false;
                }
            } else {
                self.is_waiting_for_revive = true;
                self.slots_usage_last_time = [[None; 20]; 9];
                self.buff_cycle_checked.clear();
                return;
            }
        }

        self.check_target_restorations(config, image);
        if image.client_stats.target_on_screen {
            let dist = self.is_target_in_range(config, image);
            if dist == false {
                return;
            }
        }

        if self.wait_cooldown() {
            // 等待冷却期间不重置 buff_cycle_checked，保持 Buff 检测连续性
            return;
        }
        self.random_camera_movement();

        if config.is_in_party() {
            let self_buff = self.get_slot_for(
                config,
                None,
                SlotType::BuffSkill,
                false,
                Some(self.self_buff_usage_last_time)
            );

            self.send_buff(config, self_buff, true, image);
        }

        // 目标 Buff 检测与施放：遍历所有 BuffSkill 槽位，每个槽位每检测周期只检查一次
        if self.self_buffing == false && image.client_stats.target_is_alive {
            // 轮间间隔控制：轮内（buff_cycle_checked非空）立即检测，轮间等待 buff_check_interval
            let in_buff_cycle = !self.buff_cycle_checked.is_empty();
            let should_check_buffs = if in_buff_cycle {
                true
            } else {
                match self.last_buff_cycle_complete {
                    Some(last_complete) => last_complete.elapsed().as_millis() >= config.buff_check_interval(),
                    None => true,
                }
            };

            if should_check_buffs {
                // 统计当前 Buff 数量和配置数量
                let (current_buffs, detected_buffs) = self.count_current_buffs(config, image);
                let configured_buffs = self.count_configured_buffs(config);

                // 如果当前 Buff 数量 == 配置数量，目标已有所有 Buff，重置周期并等待
                if current_buffs == configured_buffs {
                    if !self.buff_cycle_checked.is_empty() {
                        slog::debug!(self.logger, "目标Buff已满，重置检测周期";
                            "已检查数量" => self.buff_cycle_checked.len());
                    }
                    self.buff_cycle_checked.clear();
                    self.last_buff_cycle_complete = Some(Instant::now());
                } else {
                    // 当前 Buff 数量 < 配置数量，需要继续检查/施放
                    let next_buff = self.get_next_buff_slot(config, &detected_buffs);
                    match next_buff {
                        Some(slot_index) => {
                            self.buff_cycle_checked.push(slot_index);
                            self.send_buff(config, Some(slot_index), false, image);
                            // 如果施放了 Buff，等待施法完成后再检查下一个
                        }
                        None => {
                            // 所有 Buff 槽位都已检查完毕，但 Buff 数量仍不足，重置周期继续检查
                            slog::debug!(self.logger, "所有Buff槽位已检查但数量不足，重置周期";
                                "已检查数量" => self.buff_cycle_checked.len(),
                                "当前Buff" => current_buffs,
                                "配置Buff" => configured_buffs);
                            self.buff_cycle_checked.clear();
                            self.last_buff_cycle_complete = Some(Instant::now());
                        }
                    }
                }
            }
        }

        // 更新 Buff 检测可视化 overlay（有目标时始终更新）
        self.update_buff_overlay(config, image);
    }
}

impl SupportBehavior<'_> {
    fn random_camera_movement(&mut self) {
        //add movement every minute to try to avoid bot detection
        if self.last_jump_time.elapsed().as_millis() > 10000 {
            use crate::movement::prelude::*;
            play!(self.movement => [
                // Rotate in random direction for a random duration
                Rotate(rot::Right, dur::Fixed(50)),
                // Wait a bit to wait for monsters to enter view
                Wait(dur::Fixed(50)),
            ]);

            self.last_jump_time = Instant::now();
        }
    }
    fn get_target_distance(&mut self, image: &mut ImageAnalyzer) -> Option<i32> {
        if let Some(target_distance) = image.client_stats.target_distance {
            return Some(target_distance);
        } else {
            return Some(9999);
        }
    }
    fn move_circle_pattern(&mut self) {
        use crate::movement::prelude::*;
        play!(self.movement => [
            HoldKeys(vec!["W", "Space", &self.avoid_obstacle_direction]),
            Wait(dur::Fixed(100)),
            ReleaseKey(&self.avoid_obstacle_direction),
            Wait(dur::Fixed(500)),
            ReleaseKeys(vec!["Space", "W"]),
            //HoldKeyFor("S", dur::Fixed(50)),
            PressKey("Z"),
        ]);

        self.avoid_obstacle_direction = {
            if self.avoid_obstacle_direction == "D" { "A".to_owned() } else { "D".to_owned() }
        };
    }
    fn is_target_in_range(&mut self, config: &SupportConfig, image: &mut ImageAnalyzer) -> bool {
        let distance = self.get_target_distance(image);
        if let Some(distance) = distance {
            if distance == 9999 {
                self.move_circle_pattern();
                return false;
            }

            if distance > (config.get_max_main_distance() as i32) {
                if let Some(last_target_distance) = self.last_target_distance {
                    if distance > (config.get_max_main_distance() as i32) * 2 {
                        self.move_circle_pattern();
                    } else {
                        if let Some(last_far_from_target) = self.last_far_from_target {
                            if
                                last_far_from_target.elapsed().as_millis() > 3000 &&
                                last_target_distance < distance
                            {
                                self.last_far_from_target = Some(Instant::now());
                                self.move_circle_pattern();
                            }
                        } else {
                            self.last_far_from_target = Some(Instant::now());
                        }
                    }
                }
                self.last_target_distance = Some(distance);
                self.follow_target();

                return false;
            } else {
                self.last_far_from_target = None; //Some(Instant::now());
                return true;
            }
        }
        return false;
    }
    fn send_buff(
        &mut self,
        config: &SupportConfig,
        buff: Option<(usize, usize)>,
        is_self_buff: bool,
        image: &ImageAnalyzer
    ) {
        if buff.is_some() {
            let slot = buff.unwrap();

            // 非自身 Buff 时，检测目标 Buff 区域是否已存在该 Buff（遍历 16 格扫描）
            if !is_self_buff {
                let slot_data = &config.slots(slot.0)[slot.1];
                if let Some(points) = slot_data.buff_detection_points() {
                    if let Some(matched_slot) = image.is_buff_active(points, config.buff_tolerance(), config.buff_area_x(), config.buff_area_y(), self.logger) {
                        slog::trace!(self.logger, "目标已有该Buff，跳过";
                            "栏位" => slot.0, "槽位" => slot.1, "匹配格子" => matched_slot);
                        return;
                    }
                }
            }

            let key_label = Self::buff_key_label(slot.0, slot.1);
            if is_self_buff {
                if self.self_buffing == false {
                    self.self_buffing = true;
                    slog::debug!(self.logger, "开始给自己加Buff");
                    self.buff_counter = 0;
                }
                self.lose_target();
            } else {
                if self.target_buffing == false {
                    self.target_buffing = true;
                    slog::debug!(self.logger, "开始给目标加Buff");
                    self.buff_counter = 0;
                }
            }
            slog::debug!(self.logger, "准备施放Buff：{}", key_label);
            self.send_slot(slot, is_self_buff);
            self.buff_counter += 1;
            self.wait(Duration::from_millis(BUFF_CAST_TIME));
        } else if is_self_buff {
            if self.self_buffing {
                self.self_buffing = false;
                slog::debug!(self.logger, "结束给自己加Buff"; "数量" => self.buff_counter);
                self.select_party_leader(config);
            }
        } else if is_self_buff == false {
            if self.target_buffing {
                self.target_buffing = false;
                slog::debug!(self.logger, "结束给目标加Buff"; "数量" => self.buff_counter);
            }
        }
    }
    fn wait_cooldown(&mut self) -> bool {
        if self.wait_duration.is_some() {
            if self.wait_start.elapsed() < self.wait_duration.unwrap() {
                //let remaining = self.wait_duration.unwrap() - self.wait_start.elapsed();
                //slog::debug!(self.logger, "Waiting for {:?} Remaining {:?}", self.wait_duration.unwrap(), remaining);
                return true;
            } else {
                self.wait_duration = None;
                //slog::debug!(self.logger, "Wait time finished");
            }
        }
        return false;
    }
    fn wait(&mut self, duration: Duration) {
        self.wait_duration = {
            if self.wait_duration.is_some() {
                Some(self.wait_duration.unwrap() + duration)
            } else {
                self.wait_start = Instant::now();
                Some(duration)
            }
        };
    }

    fn rez_target(&mut self, config: &SupportConfig, image: &mut ImageAnalyzer) -> bool {
        if image.client_stats.target_is_mover && image.client_stats.target_is_alive == false {
            self.get_slot_for(config, None, SlotType::RezSkill, true, None);
            return true;
        } else {
            return false;
        }
    }
    fn lose_target(&mut self) {
        if self.has_target {
            play!(self.movement => [
               PressKey("Escape"),
               Wait(dur::Random(200..250)),
           ]);
        }
    }

    fn select_party_leader(&mut self, _config: &SupportConfig) {
        //slog::debug!(self.logger, "selecting party leader");
        //attempt to get party leader
        play!(self.movement => [
            // Open party menu
            PressKey("P"),
        ]);
        std::thread::sleep(Duration::from_millis(150));
        let point = Point::new(213, 440); //moving to the "position of the party window
        eval_simple_click(self.window, point);
        play!(self.movement => [
        PressKey("Z"),
        Wait(dur::Fixed(10)),
        PressKey("P"),
        ]);
        std::thread::sleep(Duration::from_millis(500));
    }

    fn follow_target(&mut self) {
        if self.has_target {
            play!(self.movement => [
                PressKey("Z"),
            ]);
        }
    }

    /// Update slots cooldown timers
    fn update_slots_usage(&mut self, config: &SupportConfig) {
        for (slotbar_index, slot_bars) in self.slots_usage_last_time.into_iter().enumerate() {
            for (slot_index, last_time) in slot_bars.into_iter().enumerate() {
                let cooldown = config
                    .get_slot_cooldown(slotbar_index, slot_index)
                    .unwrap_or(100)
                    .try_into();
                if let Some(last_time) = last_time {
                    if let Ok(cooldown) = cooldown {
                        let slot_last_time = last_time.elapsed().as_millis();
                        if slot_last_time > cooldown {
                            self.slots_usage_last_time[slotbar_index][slot_index] = None;
                        }
                    }
                }
            }
        }
        for (slotbar_index, slot_bars) in self.self_buff_usage_last_time.into_iter().enumerate() {
            for (slot_index, last_time) in slot_bars.into_iter().enumerate() {
                let cooldown = config
                    .get_slot_cooldown(slotbar_index, slot_index)
                    .unwrap_or(100)
                    .try_into();
                if let Some(last_time) = last_time {
                    if let Ok(cooldown) = cooldown {
                        let slot_last_time = last_time.elapsed().as_millis();
                        if slot_last_time > cooldown {
                            self.self_buff_usage_last_time[slotbar_index][slot_index] = None;
                        }
                    }
                }
            }
        }
    }

    fn get_slot_for(
        &mut self,
        config: &SupportConfig,
        threshold: Option<u32>,
        slot_type: SlotType,
        send: bool,
        last_slots_usage: Option<[[Option<Instant>; 20]; 9]>
    ) -> Option<(usize, usize)> {
        let is_self_buff = {
            if let Some(_) = last_slots_usage { true } else { false }
        };
        let slot_usage = {
            if let Some(last_slots_usage) = last_slots_usage {
                last_slots_usage
            } else {
                self.slots_usage_last_time
            }
        };
        if let Some(slot_index) = config.get_usable_slot_index(slot_type, threshold, slot_usage) {
            if send {
                self.send_slot(slot_index, is_self_buff);
            }
            return Some(slot_index);
        }
        None
    }

    /// 获取下一个未检查的 BuffSkill 槽位（跳过无检测点、已检查、已检测到的、不对目标的）
    fn get_next_buff_slot(&self, config: &SupportConfig, detected_buffs: &[(usize, usize)]) -> Option<(usize, usize)> {
        for bar in 0..9 {
            let slots = config.slots(bar);
            for slot_idx in 0..20 {
                let slot = &slots[slot_idx];
                if slot.get_slot_type() != SlotType::BuffSkill {
                    continue;
                }
                if !slot.slot_enabled() {
                    continue;
                }
                // 跳过不对目标施放的Buff（仅对自己）
                if !slot.buff_on_target() {
                    continue;
                }
                // 跳过无检测点的Buff
                if slot.buff_detection_points().is_none() {
                    continue;
                }
                if self.buff_cycle_checked.contains(&(bar, slot_idx)) {
                    continue;
                }
                // 跳过已检测到的Buff
                if detected_buffs.contains(&(bar, slot_idx)) {
                    continue;
                }
                return Some((bar, slot_idx));
            }
        }
        None
    }

    /// 统计目标当前 Buff 数量：遍历所有启用的 BuffSkill 槽位，使用检测点匹配
    /// 返回：(已检测到的Buff数量, 已检测到的Buff位置列表)
    fn count_current_buffs(&self, config: &SupportConfig, image: &ImageAnalyzer) -> (u8, Vec<(usize, usize)>) {
        let base_x = config.buff_area_x();
        let base_y = config.buff_area_y();
        let tolerance = config.buff_tolerance();
        let mut count = 0u8;
        let mut detected = Vec::new();

        for bar in 0..9 {
            let slots = config.slots(bar);
            for slot_idx in 0..20 {
                let slot = &slots[slot_idx];
                if slot.get_slot_type() != SlotType::BuffSkill {
                    continue;
                }
                if !slot.slot_enabled() {
                    continue;
                }
                // 跳过不对目标施放的Buff（仅对自己）
                if !slot.buff_on_target() {
                    continue;
                }
                // 只检测有检测点的Buff
                if let Some(points) = slot.buff_detection_points() {
                    if image.is_buff_active(points, tolerance, base_x, base_y, self.logger).is_some() {
                        count += 1;
                        detected.push((bar, slot_idx));
                    }
                }
            }
        }
        (count, detected)
    }

    /// 统计已配置的 BuffSkill 数量（只计有检测点的启用BuffSkill，且对目标施放）
    fn count_configured_buffs(&self, config: &SupportConfig) -> u8 {
        let mut count = 0u8;
        for bar in 0..9 {
            let slots = config.slots(bar);
            for slot in &slots {
                if slot.get_slot_type() == SlotType::BuffSkill && slot.slot_enabled() {
                    // 跳过不对目标施放的Buff（仅对自己）
                    if !slot.buff_on_target() {
                        continue;
                    }
                    // 只计有检测点的Buff
                    if slot.buff_detection_points().is_some() {
                        count += 1;
                    }
                }
            }
        }
        count
    }

    fn send_slot(&mut self, slot_index: (usize, usize), is_self_buff: bool) {
        // Send keystroke for first slot mapped to pill
        send_slot_eval(self.window, slot_index.0, slot_index.1);
        // Update usage last time
        if is_self_buff {
            self.self_buff_usage_last_time[slot_index.0][slot_index.1] = Some(Instant::now());
        } else {
            self.slots_usage_last_time[slot_index.0][slot_index.1] = Some(Instant::now());
        }
    }

    fn use_party_skills(&mut self, config: &SupportConfig) {
        let party_skills = config.get_all_usable_slot_for_type(
            SlotType::PartySkill,
            self.slots_usage_last_time
        );
        for slot_index in party_skills {
            self.send_slot(slot_index, false);
        }
    }

    fn check_self_restorations(&mut self, config: &SupportConfig, image: &mut ImageAnalyzer) {
        let health_stat = Some(image.client_stats.hp.value);
        // Use a HealSkill if configured when health is under 85
        let pill = self.get_slot_for(config, health_stat, SlotType::Pill, true, None);
        if pill.is_none() {
            let heal = self.get_slot_for(config, health_stat, SlotType::HealSkill, false, None);
            if heal.is_none() {
                let aoe_heal = self.get_slot_for(
                    config,
                    health_stat,
                    SlotType::AOEHealSkill,
                    true,
                    None
                );
                if aoe_heal.is_none() {
                    self.get_slot_for(config, health_stat, SlotType::Food, true, None);
                } else {
                    std::thread::sleep(Duration::from_millis(AOE_SKILL_CAST_TIME));
                    self.get_slot_for(config, health_stat, SlotType::AOEHealSkill, true, None);
                    std::thread::sleep(Duration::from_millis(AOE_SKILL_CAST_TIME));
                    self.get_slot_for(config, health_stat, SlotType::AOEHealSkill, true, None);
                }
            } else {
                if config.is_in_party() {
                    self.lose_target();
                }
                self.send_slot(heal.unwrap(), true);
            }

            // Check MP
            let mp_stat = Some(image.client_stats.mp.value);
            self.get_slot_for(config, mp_stat, SlotType::MpRestorer, true, None);

            // Check FP

            let fp_stat = Some(image.client_stats.fp.value);
            self.get_slot_for(config, fp_stat, SlotType::FpRestorer, true, None);
        }
    }

    fn check_target_restorations(&mut self, config: &SupportConfig, image: &mut ImageAnalyzer) {
        let target_health_stat = Some(image.client_stats.target_hp.value);
        // Use a HealSkill if configured when health is under 85

        let heal = self.get_slot_for(config, target_health_stat, SlotType::HealSkill, true, None);
        if heal.is_none() {
            let aoe_heal = self.get_slot_for(
                config,
                target_health_stat,
                SlotType::AOEHealSkill,
                true,
                None
            );
            if aoe_heal.is_some() {
                self.get_slot_for(config, target_health_stat, SlotType::AOEHealSkill, true, None);
                std::thread::sleep(Duration::from_millis(100));
                self.get_slot_for(config, target_health_stat, SlotType::AOEHealSkill, true, None);
                std::thread::sleep(Duration::from_millis(100));
            }
        } else {
            //self.wait(Duration::from_millis(HEAL_SKILL_CAST_TIME));
        }
    }

    /// 生成按键标签，如 "7"、"Alt+5"
    fn buff_key_label(bar_index: usize, slot_index: usize) -> String {
        if slot_index >= 10 {
            let key = (slot_index - 9) % 10;
            format!("Alt+{}", key)
        } else {
            let key = (slot_index + 1) % 10;
            format!("{}", key)
        }
    }

    /// 检查所有已配置的 BuffSkill 槽位，返回当前在目标上检测到的 Buff 列表
    /// 返回: (按键标签, 图标中心坐标, 检测点绝对坐标列表)
    fn get_detected_buffs(&self, config: &SupportConfig, image: &ImageAnalyzer) -> Vec<(String, (u32, u32), Vec<(u32, u32, String)>)> {
        let mut result = Vec::new();
        let base_x = config.buff_area_x();
        let base_y = config.buff_area_y();
        for bar in 0..9 {
            let slots = config.slots(bar);
            for slot_idx in 0..20 {
                let slot = &slots[slot_idx];
                if slot.get_slot_type() != SlotType::BuffSkill {
                    continue;
                }
                if let Some(points) = slot.buff_detection_points() {
                    if let Some(matched_grid) = image.is_buff_active(points, config.buff_tolerance(), base_x, base_y, self.logger) {
                        let key_label = Self::buff_key_label(bar, slot_idx);
                        // 计算图标中心坐标（图标 20x20，格子 24x24）
                        let col = (matched_grid % 8) as u32;
                        let row = (matched_grid / 8) as u32;
                        let icon_cx = base_x + col * 24 + 10;
                        let icon_cy = base_y + row * 24 + 10;
                        let point_positions: Vec<(u32, u32, String)> = points
                            .iter()
                            .map(|p| {
                                let (abs_x, abs_y) = p.absolute_position_at(matched_grid, base_x, base_y);
                                let color_hex = format!("#{:02x}{:02x}{:02x}", p.color[0], p.color[1], p.color[2]);
                                (abs_x, abs_y, color_hex)
                            })
                            .collect();
                        result.push((key_label, (icon_cx, icon_cy), point_positions));
                    }
                }
            }
        }
        result
    }

    /// 更新游戏画面上的 Buff 检测可视化 overlay
    fn update_buff_overlay(&self, config: &SupportConfig, image: &ImageAnalyzer) {
        let detected = self.get_detected_buffs(config, image);
        // 构造 JSON 传给 JS（包含 Buff 列表和统计信息）
        let items: Vec<String> = detected
            .iter()
            .map(|(key_label, (icon_cx, icon_cy), points)| {
                let points_json: Vec<String> = points
                    .iter()
                    .map(|(x, y, color)| {
                        format!(r#"{{"x":{},"y":{},"color":"{}"}}"#, x, y, color)
                    })
                    .collect();
                format!(
                    r#"{{"key_label":"{}","icon_cx":{},"icon_cy":{},"points":[{}]}}"#,
                    key_label,
                    icon_cx,
                    icon_cy,
                    points_json.join(",")
                )
            })
            .collect();
        let json = format!(
            r#"{{"buffs":[{}],"buff_count":{},"buff_area_x":{},"buff_area_y":{}}}"#,
            items.join(","),
            detected.len(),
            config.buff_area_x(),
            config.buff_area_y()
        );
        drop(self.window.eval(format!(
            r#"(function(){{ if(typeof updateBuffOverlay==='function'){{updateBuffOverlay({})}} }})()"#,
            json
        ).as_str()));
    }
}
