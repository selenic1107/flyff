use std::{
    sync::mpsc::{sync_channel, Receiver},
    time::Instant,
};

//use libscreenshot::shared::Area;
use libscreenshot::{ImageBuffer, WindowCaptureProvider};
use rayon::iter::{ParallelBridge, ParallelIterator};
use slog::Logger;
use tauri::Window;

use crate::{
    data::{point_selector, Bounds, ClientStats, MobType, Point, PointCloud, Target, TargetType},
    ipc::FarmingConfig,
    platform::{IGNORE_AREA_BOTTOM, IGNORE_AREA_TOP},
    utils::Timer,
};

#[derive(Debug, Clone, Copy, Default)]
pub struct Color {
    pub refs: [u8; 3],
}

impl Color {
    pub fn new(r: u8, g: u8, b: u8) -> Self {
        Self { refs: [r, g, b] }
    }
}

#[derive(Debug, Clone)]
pub struct ImageAnalyzer {
    image: Option<ImageBuffer>,
    pub window_id: u64,
    pub client_stats: ClientStats,
}

impl ImageAnalyzer {
    pub fn new(window: &Window) -> Self {
        Self {
            window_id: 0,
            image: None,
            client_stats: ClientStats::new(window.to_owned()),
        }
    }

    pub fn image_is_some(&self) -> bool {
        self.image.is_some()
    }

    pub fn capture_window(&mut self, logger: &Logger) {
        let _timer = Timer::start_new("capture_window");
        if self.window_id == 0 {
            return;
        }

        if let Some(provider) = libscreenshot::get_window_capture_provider() {
            if let Ok(image) = provider.capture_window(self.window_id) {
                self.image = Some(image);
            } else {
                slog::warn!(logger, "Failed to capture window"; "window_id" => self.window_id);
            }
        }
    }

    pub fn pixel_detection(
        &self,
        colors: Vec<Color>,
        min_x: u32,
        min_y: u32,
        mut max_x: u32,
        mut max_y: u32,
        tolerence: Option<u8>,
    ) -> Receiver<Point> {
        let (snd, recv) = sync_channel::<Point>(4096);
        let image = self.image.as_ref().unwrap();

        if max_x == 0 {
            max_x = image.width();
        }

        if max_y == 0 {
            max_y = image.height();
        }

        image
            .enumerate_rows()
            .par_bridge()
            .for_each(move |(y, row)| {
                // Skip this row if it's in an ignored area
                let image_height = image.height();
                #[allow(clippy::absurd_extreme_comparisons)] // not always 0 (macOS)
                if y <= IGNORE_AREA_TOP
                    || y > image_height
                        .checked_sub(IGNORE_AREA_BOTTOM)
                        .unwrap_or(image_height)
                    || y > IGNORE_AREA_TOP + max_y
                    || y > max_y
                    || y < min_y
                {
                    return;
                }

                // Loop over columns
                'outer: for (x, _, px) in row {
                    if px.0[3] != 255 || x >= max_x {
                        return;
                    } else if x < min_x {
                        continue;
                    }

                    for ref_color in colors.iter() {
                        // Check if the pixel matches any of the reference colors
                        if Self::pixel_matches(&px.0, &ref_color.refs, tolerence.unwrap_or(5)) {
                            // #[allow(dropping_copy_types)]
                            // drop(snd.try_send(Point::new(x, y)));
                            // drop(snd.send(Point::new(x, y)));
                            #[allow(dropping_copy_types)]
                            drop(snd.try_send(Point::new(x, y)).map_err(|err| {
                                eprintln!("Error sending data: {}", err);
                            }));

                            // Continue to next column
                            continue 'outer;
                        }
                    }
                }
            });
        recv
    }

    fn merge_cloud_into_mobs(
        config: Option<&FarmingConfig>,
        cloud: &PointCloud,
        mob_type: TargetType, //ignore_size: bool,
    ) -> Vec<Target> {
        let _timer = Timer::start_new("merge_cloud_into_mobs");

        // Max merge distance
        let max_distance_x: u32 = 50;
        let max_distance_y: u32 = 3;

        // Cluster coordinates in x-direction
        let x_clusters = cloud.cluster_by_distance(max_distance_x, point_selector::x_axis);

        let mut xy_clusters = Vec::default();
        for x_cluster in x_clusters {
            // Cluster current x-cluster coordinates in y-direction
            let local_y_clusters =
                x_cluster.cluster_by_distance(max_distance_y, point_selector::y_axis);
            // Extend final xy-clusters with local y-clusters
            xy_clusters.extend(local_y_clusters.into_iter());
        }

        // Create mobs from clusters
        xy_clusters
            .into_iter()
            .map(|cluster| Target {
                target_type: mob_type,
                bounds: cluster.to_bounds(),
            })
            .filter(|mob| {
                if let Some(config) = config {
                    // Filter out small clusters (likely to cause misclicks)
                    mob.bounds.w > config.min_mobs_name_width() &&
                        // Filter out huge clusters (likely to be Violet Magician Troupe)
                        mob.bounds.w < config.max_mobs_name_width()
                } else {
                    true
                }
            })
            .collect()
    }

    /// Check if pixel `c` matches reference pixel `r` with the given `tolerance`.
    #[inline(always)]
    fn pixel_matches(c: &[u8; 4], r: &[u8; 3], tolerance: u8) -> bool {
        let matches_inner = |a: u8, b: u8| match (a, b) {
            (a, b) if a == b => true,
            (a, b) if a > b => a.saturating_sub(b) <= tolerance,
            (a, b) if a < b => b.saturating_sub(a) <= tolerance,
            _ => false,
        };
        let perm = [(c[0], r[0]), (c[1], r[1]), (c[2], r[2])];
        perm.iter().all(|&(a, b)| matches_inner(a, b))
    }

    pub fn identify_mobs(&self, config: &FarmingConfig) -> Vec<Target> {
        let _timer = Timer::start_new("identify_mobs");

        // Create collections for passive and aggro mobs
        let mut mob_coords_pas: Vec<Point> = Vec::default();
        let mut mob_coords_agg: Vec<Point> = Vec::default();
        let mut mob_coords_violet: Vec<Point> = Vec::default();

        // Reference colors
        let ref_color_pas_wrapped: [Option<u8>; 3] = config.passive_mobs_colors(); // Passive mobs 234, 234, 149
        let ref_color_agg_wrapped: [Option<u8>; 3] = config.aggressive_mobs_colors(); // Aggro mobs 179, 23, 23

        let ref_color_violet_wrapped: [Option<u8>; 3] = config.violet_mobs_colors(); // Aggro mobs 179, 23, 23
        let ref_color_pas: [u8; 3] = [
            ref_color_pas_wrapped[0].unwrap_or(234),
            ref_color_pas_wrapped[1].unwrap_or(234),
            ref_color_pas_wrapped[2].unwrap_or(149),
        ];
        let ref_color_agg: [u8; 3] = [
            ref_color_agg_wrapped[0].unwrap_or(179),
            ref_color_agg_wrapped[1].unwrap_or(23),
            ref_color_agg_wrapped[2].unwrap_or(23),
        ];
        let ref_color_violet: [u8; 3] = [
            ref_color_violet_wrapped[0].unwrap_or(182),
            ref_color_violet_wrapped[1].unwrap_or(144),
            ref_color_violet_wrapped[2].unwrap_or(146),
        ];

        // Collect pixel clouds
        struct MobPixel(u32, u32, TargetType);
        let (snd, recv) = sync_channel::<MobPixel>(4096);
        let image = self.image.as_ref().unwrap();
        image
            .enumerate_rows()
            .par_bridge()
            .for_each(move |(y, row)| {
                #[allow(clippy::absurd_extreme_comparisons)] // not always 0 (macOS)
                if y <= IGNORE_AREA_TOP || y > image.height() - IGNORE_AREA_BOTTOM {
                    return;
                }
                for (x, _, px) in row {
                    if px.0[3] != 255 {
                        return;
                    } else if x <= 250 && y <= 110 {
                        // avoid detect the health bar as a monster
                        continue;
                    }
                    if Self::pixel_matches(&px.0, &ref_color_pas, config.passive_tolerence()) {
                        drop(snd.send(MobPixel(x, y, TargetType::Mob(MobType::Passive))));
                    } else if Self::pixel_matches(
                        &px.0,
                        &ref_color_agg,
                        config.aggressive_tolerence(),
                    ) {
                        drop(snd.send(MobPixel(x, y, TargetType::Mob(MobType::Aggressive))));
                    } else if Self::pixel_matches(
                        &px.0,
                        &ref_color_violet,
                        config.violet_tolerence(),
                    ) {
                        drop(snd.send(MobPixel(x, y, TargetType::Mob(MobType::Violet))));
                    }
                }
            });
        while let Ok(px) = recv.recv() {
            match px.2 {
                TargetType::Mob(MobType::Passive) => mob_coords_pas.push(Point::new(px.0, px.1)),
                TargetType::Mob(MobType::Aggressive) => mob_coords_agg.push(Point::new(px.0, px.1)),
                TargetType::Mob(MobType::Violet) => mob_coords_violet.push(Point::new(px.0, px.1)),
                _ => unreachable!(),
            }
        }

        // Categorize mobs
        let mobs_pas = Self::merge_cloud_into_mobs(
            Some(config),
            &PointCloud::new(mob_coords_pas),
            TargetType::Mob(MobType::Passive),
        );
        let mobs_agg = Self::merge_cloud_into_mobs(
            Some(config),
            &PointCloud::new(mob_coords_agg),
            TargetType::Mob(MobType::Aggressive),
        );
        let _mobs_violet = Self::merge_cloud_into_mobs(
            Some(config),
            &PointCloud::new(mob_coords_violet),
            TargetType::Mob(MobType::Violet),
        );

        // Return all mobs
        Vec::from_iter(mobs_agg.into_iter().chain(mobs_pas))
    }

    pub fn identify_target_marker(&self, blue_target: bool) -> Option<Target> {
        let _timer = Timer::start_new("identify_target_marker");
        let mut coords = Vec::default();

        // Reference color
        let ref_color: Color = {
            if blue_target {
                // Color::new(164, 180, 226) //A4B4E1 -- blueish
                Color::new(131, 148, 205) //A4B4E1 -- blueish - more center of the arrow
            } else {
                Color::new(246, 90, 106) //F65A6A -- redish
            }
            //changed the Original colors (below), because they don't work in Azria
            // if !blank_target {
            //     Color::new(246, 90, 106) //F65A6A
            // } else {
            //     Color::new(164, 180, 226) //A4B4E1
            // }
        };

        // Collect pixel clouds
        let recv = self.pixel_detection(vec![ref_color], 0, 0, 0, 0, None);

        // // Receive points from channel
        while let Ok(point) = recv.recv() {
            coords.push(point);
        }

        // // Receive points from channel
        // loop {
        //     match recv.recv() {
        //         Ok(point) => {
        //             coords.push(point);
        //         }
        //         Err(std::sync::mpsc::RecvError) => {
        //             eprintln!("Error receiving data, channel is closed");
        //             // Channel is closed, break the loop
        //             break;
        //         }
        //         Err(err) => {
        //             eprintln!("Error receiving data: {}", err);
        //             // Handle other errors if needed
        //         }
        //     }
        // }

        // Identify target marker entities
        let target_markers =
            Self::merge_cloud_into_mobs(None, &PointCloud::new(coords), TargetType::TargetMarker);

        if !blue_target && target_markers.is_empty() {
            return self.identify_target_marker(true);
        }

        // Find biggest target marker
        target_markers.into_iter().max_by_key(|x| x.bounds.size())
    }
    pub fn get_target_marker_distance(&self, target: Target) -> i32 {
        let image = self.image.as_ref().unwrap();

        // Calculate middle point of player
        let mid_x = (image.width() / 2) as i32;
        let mid_y = (image.height() / 2) as i32;

        // Calculate 2D euclidian distances to player
        let point = target.bounds.get_lowest_center_point();

        (((mid_x - (point.x as i32)).pow(2) + (mid_y - (point.y as i32)).pow(2)) as f64).sqrt()
            as i32
    }
    /// Distance: `[0..=500]`
    pub fn find_closest_mob<'a>(
        &self,
        mobs: &'a [Target],
        //avoid_bounds: Option<&Bounds>,
        avoid_list: Option<&Vec<(Bounds, Instant, u128)>>,
        max_distance: i32,
        _logger: &Logger,
    ) -> Option<&'a Target> {
        let _timer = Timer::start_new("find_closest_mob");

        let image = self.image.as_ref().unwrap();

        // Calculate middle point of player
        let mid_x = (image.width() / 2) as i32;
        let mid_y = (image.height() / 2) as i32;

        // Calculate 2D euclidian distances to player
        let mut distances = Vec::default();
        for mob in mobs {
            let point = mob.get_attack_coords();
            let distance = (((mid_x - (point.x as i32)).pow(2) + (mid_y - (point.y as i32)).pow(2))
                as f64)
                .sqrt() as i32;
            distances.push((mob, distance));
        }

        // Sort by distance
        distances.sort_by_key(|&(_, distance)| distance);

        // Remove mobs that are too far away
        distances = distances
            .into_iter()
            .filter(|&(_, distance)| distance <= max_distance)
            .collect();

        if let Some(avoided_bounds) = avoid_list {
            // Try finding closest mob that's not the mob to be avoided
            if let Some((mob, _distance)) = distances.iter().find(|(mob, _distance)| {
                //*distance > 55
                let coords = mob.get_attack_coords();
                let mut result = true;
                for avoided_item in avoided_bounds {
                    if avoided_item.0.contains_point(&coords) {
                        //slog::debug!(logger, ""; "Avoided bounds" => avoided_item.0);
                        result = false;
                        break;
                    }
                }
                result // && *distance > 20
                       // let coords = mob.name_bounds.get_lowest_center_point();
                       // !avoid_bounds.grow_by(100).contains_point(&coords) && *distance > 200
            }) {
                Some(mob)
            } else {
                None
            }
        } else {
            // Return closest mob
            if let Some((mob, _distance)) = distances.first() {
                Some(*mob)
            } else {
                None
            }
        }
    }

    /// 检测队伍面板是否已打开
    /// 扫描屏幕区域 (152,357) → (183,372)（宽32×高16像素）
    /// 统计 RGB 值在 245-255 范围内的白色像素个数
    /// 若数量 > 5 则判定面板已打开
    pub fn is_party_panel_open(&self) -> bool {
        let image = match self.image.as_ref() {
            Some(img) => img,
            None => return false,
        };
        let (x_start, y_start) = (152u32, 357u32);
        let (x_end, y_end) = (183u32, 372u32);
        let mut white_count = 0u32;

        for y in y_start..=y_end {
            for x in x_start..=x_end {
                if x >= image.width() || y >= image.height() {
                    continue;
                }
                let pixel = image.get_pixel(x, y);
                if pixel[0] >= 245 && pixel[1] >= 245 && pixel[2] >= 245 {
                    white_count += 1;
                }
            }
        }
        white_count > 5
    }

    /// 获取指定坐标的像素颜色 (R, G, B)
    pub fn get_pixel_color(&self, x: u32, y: u32, logger: &Logger) -> Option<[u8; 3]> {
        let image = self.image.as_ref()?;
        let width = image.width();
        let height = image.height();
        if x >= width || y >= height {
            slog::debug!(logger, "get_pixel_color: 坐标越界";
                "请求" => format!("({},{})", x, y),
                "图像尺寸" => format!("{}x{}", width, height)
            );
            return None;
        }
        // 遍历找到对应像素
        for (py, row) in image.enumerate_rows() {
            if py == y {
                for (px, _pos, pixel) in row {
                    if px == x {
                        let color = [pixel.0[0], pixel.0[1], pixel.0[2]];
                        return Some(color);
                    }
                }
            }
        }
        None
    }

    /// 检测目标 Buff 区域是否已存在指定 Buff（遍历全部 16 个格子位置扫描）
    /// 使用色值差匹配：检测点之间的相对色值差，而非绝对色值
    /// 半透明图标受背景色影响，但检测点间的色值差保持稳定
    /// base_x, base_y: Buff 区域起点坐标
    /// 返回匹配到的格子编号 (0-15)，未找到返回 None
    pub fn is_buff_active(&self, points: &[crate::ipc::BuffDetectionPoint], tolerance: u8, base_x: u32, base_y: u32, logger: &Logger) -> Option<u8> {
        if points.is_empty() {
            return None;
        }

        // 计算期望色值差（以第一个点为基准）
        let expected_diffs = Self::compute_expected_diffs(points);

        // 遍历 16 个格子位置
        for grid_slot in 0..16u8 {
            // 获取所有检测点的实际颜色
            let mut actual_colors: Vec<Option<[u8; 3]>> = Vec::with_capacity(points.len());
            let mut all_valid = true;
            for point in points {
                let (abs_x, abs_y) = point.absolute_position_at(grid_slot, base_x, base_y);
                match self.get_pixel_color(abs_x, abs_y, logger) {
                    Some(color) => actual_colors.push(Some(color)),
                    None => { all_valid = false; break; }
                }
            }
            if !all_valid { continue; }

            // 匹配：单点用绝对颜色，多点用色值差
            let matches = if points.len() == 1 {
                let actual = actual_colors[0].unwrap();
                let expected = points[0].color;
                let dr = (actual[0] as i16 - expected[0] as i16).abs();
                let dg = (actual[1] as i16 - expected[1] as i16).abs();
                let db = (actual[2] as i16 - expected[2] as i16).abs();
                dr <= tolerance as i16 && dg <= tolerance as i16 && db <= tolerance as i16
            } else {
                Self::match_color_diffs(&actual_colors, &expected_diffs, tolerance)
            };

            if matches {
                return Some(grid_slot);
            }
        }
        None
    }

    /// 计算检测点之间的期望色值差（以第一个点为基准 A）
    /// 返回 Vec<(dR, dG, dB)> 即 B-A, C-A, ...
    fn compute_expected_diffs(points: &[crate::ipc::BuffDetectionPoint]) -> Vec<(i16, i16, i16)> {
        let base = points[0].color;
        points[1..].iter().map(|p| {
            (
                p.color[0] as i16 - base[0] as i16,
                p.color[1] as i16 - base[1] as i16,
                p.color[2] as i16 - base[2] as i16,
            )
        }).collect()
    }

    /// 比较实际色值差与期望色值差是否在容差范围内
    fn match_color_diffs(actual_colors: &[Option<[u8; 3]>], expected_diffs: &[(i16, i16, i16)], tolerance: u8) -> bool {
        let base = match actual_colors[0] {
            Some(c) => c,
            None => return false,
        };
        for (i, &(er, eg, eb)) in expected_diffs.iter().enumerate() {
            let actual = match actual_colors[i + 1] {
                Some(c) => c,
                None => return false,
            };
            let dr = actual[0] as i16 - base[0] as i16;
            let dg = actual[1] as i16 - base[1] as i16;
            let db = actual[2] as i16 - base[2] as i16;
            // 比较差值的差
            let diff_r = (dr - er).abs();
            let diff_g = (dg - eg).abs();
            let diff_b = (db - eb).abs();
            if diff_r > tolerance as i16 || diff_g > tolerance as i16 || diff_b > tolerance as i16 {
                return false;
            }
        }
        true
    }
}
