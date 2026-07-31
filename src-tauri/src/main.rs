#![cfg_attr(all(not(debug_assertions), target_os = "windows"), windows_subsystem = "windows")]

mod behavior;
mod data;
mod image_analyzer;
mod ipc;
mod movement;
mod platform;
mod utils;

use std::{ fs, io, os::windows::process, path::{ Path, PathBuf }, sync::Arc, sync::atomic::{ AtomicBool, Ordering as AtomicOrdering }, sync::Mutex, time::Duration };

use guard::guard;
use ipc::FrontendInfo;
use libscreenshot::WindowCaptureProvider;
use parking_lot::RwLock;
use slog::{ Drain, Level, Logger, Record };
use tauri::{ LogicalSize, Manager, Size, Window };

use crate::{
    behavior::{ Behavior, FarmingBehavior, ShoutBehavior, SupportBehavior },
    image_analyzer::ImageAnalyzer,
    data::AliveState,
    ipc::{ BotConfig, BotMode },
    movement::MovementAccessor,
    platform::{ eval_send_key, KeyMode },
    utils::Timer,
};

// Global flag for client window move tracking
static CLIENT_MOVE_TRACKING_ENABLED: AtomicBool = AtomicBool::new(false);

// Global log buffer for frontend display
struct LogBuffer {
    entries: Vec<String>,
    max_size: usize,
}

impl LogBuffer {
    fn new(max_size: usize) -> Self {
        Self {
            entries: Vec::new(),
            max_size,
        }
    }

    fn push(&mut self, entry: String) {
        if self.entries.len() >= self.max_size {
            self.entries.remove(0);
        }
        self.entries.push(entry);
    }
}

static LOG_BUFFER: Mutex<Option<LogBuffer>> = Mutex::new(None);

struct AppState {
    logger: Logger,
}

fn main() {
    // Generate tauri context
    let context = tauri::generate_context!();
    let neuz_version = context
        .config()
        .package.version.clone()
        .unwrap_or_else(|| "unknown".to_string());

    // Setup logging
    let sentry_options = sentry::ClientOptions {
        release: Some(std::borrow::Cow::from(format!("v{}", neuz_version))),
        server_name: Some(std::borrow::Cow::from(format!("neuz v{}", neuz_version))),
        ..Default::default()
    };
    let _sentry = sentry::init((
        "https://ce726b0d4b634de8a44ab5564bc924fe@o1322474.ingest.sentry.io/6579555",
        sentry_options,
    ));
    let drain = {
        let decorator = slog_term::TermDecorator::new().stdout().build();
        let drain = slog_term::CompactFormat
            ::new(decorator)
            .build()
            .filter_level(Level::Trace)
            .fuse();
        
        // Wrap with custom drain that also stores logs for frontend
        struct FrontendDrain<D: Drain> {
            inner: D,
        }
        
        impl<D: Drain<Ok = (), Err = E>, E> Drain for FrontendDrain<D> {
            type Ok = ();
            type Err = E;
            
            fn log(&self, record: &Record, values: &slog::OwnedKVList) -> Result<Self::Ok, Self::Err> {
                // Store in buffer (without timestamp)
                let msg = format!("{}", record.msg());
                if let Ok(mut buffer) = LOG_BUFFER.lock() {
                    if let Some(buf) = buffer.as_mut() {
                        buf.push(msg);
                    }
                }
                self.inner.log(record, values)
            }
        }
        
        // Initialize log buffer
        if let Ok(mut buffer) = LOG_BUFFER.lock() {
            *buffer = Some(LogBuffer::new(100));
        }
        
        let frontend_drain = FrontendDrain { inner: drain };
        slog_async::Async::new(frontend_drain).chan_size(8192).build().fuse()
    };
    let drain = sentry_slog::SentryDrain::new(drain).fuse();
    let logger = Logger::root(drain.fuse(), slog::o!());

    // Build app
    tauri::Builder
        ::default()
        // .menu(tauri::Menu::os_default(&context.package_info().name))
        .manage(AppState { logger })
        .invoke_handler(
            tauri::generate_handler![
                start_bot,
                create_window,
                get_profiles,
                create_profile,
                remove_profile,
                rename_profile,
                copy_profile,
                reset_profile,
                focus_client,
                toggle_main_size,
                capture_game_window,
                show_buff_area,
                hide_buff_area,
                get_client_window_position,
                set_main_window_position,
                enable_client_move_tracking,
                disable_client_move_tracking,
                get_recent_logs,
                toggle_buff_overlay,
                save_default_config
            ]
        )
        .run(context)
        .expect("error while running tauri application");
}

#[tauri::command]
fn toggle_main_size(
    size: [u32; 2],
    should_not_toggle: Option<bool>,
    _state: tauri::State<AppState>,
    app_handle: tauri::AppHandle
) -> bool {
    let window = app_handle.get_window("main").unwrap();
    let win_size = window.inner_size();
    if win_size.is_err() {
        return false;
    }
    let win_size = win_size.unwrap();

    let default_width = 700;
    let default_height = 760;

    let min_width = size[0];
    let min_height = size[1];

    fn resize_window(window: Window, width: u32, height: u32, should_not_toggle: Option<bool>) {
        if !should_not_toggle.unwrap_or(false) {
            drop(window.set_size(LogicalSize { width, height }));
        }
    }

    if win_size.width == min_width && win_size.height == min_height {
        resize_window(window, default_width, default_height, should_not_toggle);
        false
    } else {
        resize_window(window, min_width, min_height, should_not_toggle);
        true
    }
}

#[tauri::command]
fn focus_client(_state: tauri::State<AppState>, app_handle: tauri::AppHandle) {
    let window = app_handle.get_window("client");
    drop(window.clone().unwrap().unminimize());
    drop(window.unwrap().set_focus());
}

#[tauri::command]
fn get_profiles(_state: tauri::State<AppState>, app_handle: tauri::AppHandle) -> Vec<String> {
    drop(
        fs::create_dir(
            format!(
                r"{}\",
                app_handle.path_resolver().app_data_dir().unwrap().to_string_lossy()
            ).clone()
        )
    );
    let paths = fs
        ::read_dir(
            format!(r"{}\", app_handle.path_resolver().app_data_dir().unwrap().to_string_lossy())
        )
        .unwrap();
    let mut profiles = vec![];

    for entry in paths.flatten() {
        if entry.file_name().to_str().unwrap().starts_with("profile_") {
            profiles.push(String::from(entry.file_name().to_str().unwrap()));
        }
    }
    if profiles.is_empty() {
        drop(
            fs::create_dir(
                format!(
                    r"{}\profile_DEFAULT",
                    app_handle.path_resolver().app_data_dir().unwrap().to_string_lossy()
                ).clone()
            )
        );
        profiles.push("profile_DEFAULT".to_string());
    }

    profiles
}

fn copy_dir_all(src: impl AsRef<Path>, dst: impl AsRef<Path>) -> io::Result<()> {
    fs::create_dir_all(&dst)?;
    for entry in fs::read_dir(src)? {
        let entry = entry?;
        let ty = entry.file_type()?;
        if ty.is_dir() {
            copy_dir_all(entry.path(), dst.as_ref().join(entry.file_name()))?;
        } else {
            fs::copy(entry.path(), dst.as_ref().join(entry.file_name()))?;
        }
    }
    Ok(())
}
fn config_folder_path(app_handle: &tauri::AppHandle, profile_id: &String) -> String {
    format!(
        r"{}\profile_{}",
        app_handle.path_resolver().app_data_dir().unwrap().to_string_lossy(),
        profile_id
    )
}
fn config_file_path(app_handle: &tauri::AppHandle, profile_id: &String) -> String {
    format!(
        r"{}\.botconfig_{}",
        app_handle.path_resolver().app_data_dir().unwrap().to_string_lossy(),
        profile_id
    )
}
#[tauri::command]
fn copy_profile(
    profile_id: String,
    new_profile_id: String,
    _state: tauri::State<AppState>,
    app_handle: tauri::AppHandle
) {
    drop(
        fs::copy(
            config_file_path(&app_handle, &profile_id),
            config_file_path(&app_handle, &new_profile_id).clone()
        )
    );
    drop(
        copy_dir_all(
            config_folder_path(&app_handle, &profile_id),
            config_folder_path(&app_handle, &new_profile_id)
        )
    );
}

#[tauri::command]
fn create_profile(
    profile_id: String,
    _state: tauri::State<AppState>,
    app_handle: tauri::AppHandle
) {
    drop(fs::create_dir(config_folder_path(&app_handle, &profile_id)));
}

#[tauri::command]
fn remove_profile(
    profile_id: String,
    _state: tauri::State<AppState>,
    app_handle: tauri::AppHandle
) {
    drop(fs::remove_dir_all(config_folder_path(&app_handle, &profile_id)));
    drop(fs::remove_file(config_file_path(&app_handle, &profile_id)));
}

#[tauri::command]
fn rename_profile(
    profile_id: String,
    new_profile_id: String,
    _state: tauri::State<AppState>,
    app_handle: tauri::AppHandle
) {
    drop(
        fs::rename(
            config_folder_path(&app_handle, &profile_id),
            config_folder_path(&app_handle, &new_profile_id)
        )
    );
    drop(
        fs::rename(
            config_folder_path(&app_handle, &profile_id),
            config_folder_path(&app_handle, &new_profile_id).clone()
        )
    );
}

#[tauri::command]
fn reset_profile(profile_id: String, _state: tauri::State<AppState>, app_handle: tauri::AppHandle) {
    drop(fs::remove_dir_all(config_folder_path(&app_handle, &profile_id)));
    drop(fs::remove_file(config_file_path(&app_handle, &profile_id).clone()));
    drop(fs::create_dir(config_folder_path(&app_handle, &profile_id).clone()));
}

#[tauri::command]
async fn create_window(profile_id: String, app_handle: tauri::AppHandle) {
    let window = tauri::WindowBuilder
        ::new(
            &app_handle,
            "client",
            tauri::WindowUrl::External("https://ffcli.ruiwoo.cn/".parse().unwrap())
        )
        .data_directory(
            PathBuf::from(
                format!(
                    r"{}\profile_{}",
                    app_handle.path_resolver().app_data_dir().unwrap().to_string_lossy(),
                    profile_id
                )
            )
        )
        //.resizable(false)
        .center()
        .inner_size(800.0, 600.0)
        .title(format!("{} | Flyff 飞飞", profile_id))
        .build()
        .unwrap();
    drop(window.show());
    // window.open_devtools();

    let main_window = app_handle.get_window("main").unwrap();
    drop(main_window.set_title(format!("{} Neuz | MadrigalStreetCartel", profile_id).as_str()));
    //window.once_global("tauri://close-requested", move |_| app_handle.restart());
}
#[tauri::command]
fn capture_game_window(app_handle: tauri::AppHandle) -> Result<String, String> {
    let window = app_handle.get_window("client")
        .ok_or("游戏窗口未找到")?;
    let window_id = platform::get_window_id(&window).unwrap_or(0);
    if window_id == 0 {
        return Err("无法获取游戏窗口ID".into());
    }

    let provider = libscreenshot::get_window_capture_provider()
        .ok_or("无法创建截图提供者")?;
    let img = provider.capture_window(window_id)
        .map_err(|e| format!("截图失败: {:?}", e))?;

    let width = img.width();
    let height = img.height();

    // 收集 RGBA 像素数据
    let mut rgba_data: Vec<u8> = Vec::with_capacity((width * height * 4) as usize);
    for (_y, row) in img.enumerate_rows() {
        for (_x, _pos, px) in row {
            rgba_data.extend_from_slice(&px.0);
        }
    }

    // 编码为 PNG
    let rgba_image = image::RgbaImage::from_raw(width, height, rgba_data)
        .ok_or("创建图像失败")?;
    let mut png_bytes: Vec<u8> = Vec::new();
    let mut cursor = std::io::Cursor::new(&mut png_bytes);
    image::DynamicImage::ImageRgba8(rgba_image)
        .write_to(&mut cursor, image::ImageOutputFormat::Png)
        .map_err(|e| format!("PNG编码失败: {}", e))?;

    // Base64 编码
    let b64 = base64_encode(&png_bytes);
    Ok(format!("data:image/png;base64,{}", b64))
}

#[tauri::command]
fn show_buff_area(app_handle: tauri::AppHandle, buff_area_x: Option<u32>, buff_area_y: Option<u32>) {
    if let Some(window) = app_handle.get_window("client") {
        let bx = buff_area_x.unwrap_or(306);
        let by = buff_area_y.unwrap_or(74);
        drop(window.eval(format!("showBuffArea({}, {})", bx, by).as_str()));
    }
}

#[tauri::command]
fn hide_buff_area(app_handle: tauri::AppHandle) {
    if let Some(window) = app_handle.get_window("client") {
        drop(window.eval("hideBuffArea()"));
    }
}

fn base64_encode(data: &[u8]) -> String {
    const CHARS: &[u8] = b"ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/";
    let mut result = String::with_capacity((data.len() + 2) / 3 * 4);
    for chunk in data.chunks(3) {
        let b0 = chunk[0] as u32;
        let b1 = if chunk.len() > 1 { chunk[1] as u32 } else { 0 };
        let b2 = if chunk.len() > 2 { chunk[2] as u32 } else { 0 };
        let triple = (b0 << 16) | (b1 << 8) | b2;
        result.push(CHARS[((triple >> 18) & 0x3F) as usize] as char);
        result.push(CHARS[((triple >> 12) & 0x3F) as usize] as char);
        if chunk.len() > 1 { result.push(CHARS[((triple >> 6) & 0x3F) as usize] as char); }
        else { result.push('='); }
        if chunk.len() > 2 { result.push(CHARS[(triple & 0x3F) as usize] as char); }
        else { result.push('='); }
    }
    result
}

fn should_disconnect_on_death(config: &BotConfig) -> bool {
    return match config.mode().unwrap() {
        BotMode::Farming => config.farming_config().on_death_disconnect(),
        BotMode::Support => config.support_config().on_death_disconnect(),
        BotMode::AutoShout => true,
    };
}

#[tauri::command]
fn start_bot(profile_id: String, state: tauri::State<AppState>, app_handle: tauri::AppHandle) {
    let logger = state.logger.clone();
    let config_path = format!(
        r"{}\.botconfig_{}",
        app_handle.path_resolver().app_data_dir().unwrap().to_string_lossy(),
        profile_id
    ).clone();

    std::thread::spawn(move || {
        let logger = logger.clone();

        let mut last_config_change_id = 0;
        let config: Arc<RwLock<BotConfig>> = Arc::new(
            RwLock::new(BotConfig::deserialize_or_default(config_path))
        );

        // Listen for config changes from the UI
        let local_config = config.clone();
        let logger_botconfig_c2s = logger.clone();

        app_handle.listen_global("bot_config_c2s", move |e| {
            slog::trace!(logger_botconfig_c2s, "收到配置变更"; "event_payload" => e.payload());
            if let Some(payload) = e.payload() {
                match serde_json::from_str::<BotConfig>(payload) {
                    Ok(new_config) => {
                        *local_config.write() = new_config.changed();
                    }
                    Err(e) => {
                        slog::error!(logger_botconfig_c2s, "解析配置变更失败"; "error" => e.to_string(), "error_payload" => payload);
                    }
                }
            }
        });

        // Listen for bot activation state
        let local_config = config.clone();
        app_handle.listen_global("toggle_bot", move |_| {
            local_config.write().toggle_active();
        });

        let send_config = |config: &BotConfig| {
            drop(app_handle.emit_all("bot_config_s2c", config) as Result<(), _>)
        };

        let send_info = |config: &FrontendInfo| {
            drop(app_handle.emit_all("bot_info_s2c", config) as Result<(), _>)
        };

        // Wait a second for frontend to become ready
        std::thread::sleep(Duration::from_secs(1));

        // Send initial config to frontend
        send_config(&config.read());

        let window = app_handle.get_window("client").unwrap();
        let eval_js = include_str!("./platform/eval.js");

        #[cfg(dev)]
        let eval_js = eval_js.replace("$env.DEBUG", "true");
        #[cfg(not(dev))]
        let eval_js = eval_js.replace("$env.DEBUG", "false");
        drop(window.eval(&eval_js));

        let mut image_analyzer: ImageAnalyzer = ImageAnalyzer::new(&window);
        image_analyzer.window_id = platform::get_window_id(&window).unwrap_or(0);

        // Create movement accessor
        let movement = MovementAccessor::new(window.clone() /*&accessor*/);

        // Instantiate behaviors
        let mut farming_behavior = FarmingBehavior::new(&logger, &movement, &window);
        let mut shout_behavior = ShoutBehavior::new(&logger, &movement, &window);
        let mut support_behavior = SupportBehavior::new(&logger, &movement, &window);

        let mut last_mode: Option<BotMode> = None;
        let mut last_is_running: Option<bool> = None;
        // 上一次"喊话应并行运行"状态（others_enabled && mode != AutoShout），None 表示未初始化/已停止
        let mut last_shout_running: Option<bool> = None;
        let mut frontend_info: Arc<RwLock<FrontendInfo>> = Arc::new(
            RwLock::new(FrontendInfo::deserialize_or_default())
        );
        send_info(&frontend_info.read());
        // Enter main loop
        loop {
            let timer = Timer::start_new("main_loop");
            let config = &*config.read();
            let mut frontend_info_mut = *frontend_info.read();

            // Send changed config to frontend if needed
            if last_config_change_id == 0 || config.change_id() > last_config_change_id {
                config.serialize(
                    format!(
                        r"{}\.botconfig_{}",
                        app_handle.path_resolver().app_data_dir().unwrap().to_string_lossy(),
                        profile_id
                    ).clone()
                );
                send_config(config);
                last_config_change_id = config.change_id();

                // Update behaviors
                farming_behavior.update(config);
                shout_behavior.update(config);
                support_behavior.update(config);

                // Make sure an operation mode is set
                guard!(let Some(mode) = config.mode() else {
                    std::thread::sleep(std::time::Duration::from_millis(100));
                    timer.silence();
                    continue;
                });

                // Interupt the current behavior if the bot is stopped
                if !config.is_running() {
                    if let Some(last_is_running_value) = last_is_running.as_mut() {
                        if *last_is_running_value {
                            match mode {
                                BotMode::Farming => farming_behavior.interupt(config),
                                BotMode::Support => support_behavior.interupt(config),
                                BotMode::AutoShout => shout_behavior.interupt(config),
                            }
                            // 停止时若喊话并行运行中，一并停止，防止下次启动残留旧状态
                            if last_shout_running == Some(true) {
                                shout_behavior.interupt(config);
                            }
                            last_shout_running = None;
                            last_is_running = None;
                        }
                        if !window.is_resizable().unwrap() {
                            drop(window.set_resizable(true));
                        }
                    }
                    // continue so mode changes are handled only when running
                    std::thread::sleep(std::time::Duration::from_millis(100));
                    timer.silence();
                    continue;
                }

                // Check if mode is different from last mode
                // 先在 match 前保存 mode 判断，match 会 move 掉 mode
                let mode_is_autoshout = mode == BotMode::AutoShout;
                if let Some(last_mode_value) = last_mode.as_mut() {
                    if &mode != last_mode_value {
                        slog::info!(logger, "模式已切换"; "旧模式" => last_mode_value.to_string(), "新模式" => mode.to_string());

                        // Stop the last behavior
                        match last_mode_value {
                            BotMode::Farming => farming_behavior.stop(config),
                            BotMode::Support => support_behavior.stop(config),
                            BotMode::AutoShout => shout_behavior.stop(config),
                        }

                        // Start the current behavior
                        match mode {
                            BotMode::Farming => farming_behavior.start(config),
                            BotMode::Support => support_behavior.start(config),
                            BotMode::AutoShout => shout_behavior.start(config),
                        }
                        last_mode = None;
                    }
                }

                // "其他"（喊话）并行运行状态管理：必须在模式切换之后执行，确保 stop/start 顺序正确
                // AutoShout 模式由上方模式切换管理，此处只处理其他模式的并行喊话
                let want_shout = config.others_enabled() && !mode_is_autoshout;
                if last_shout_running != Some(want_shout) {
                    if want_shout {
                        slog::debug!(logger, "并行喊话已启用");
                        shout_behavior.start(config);
                    } else {
                        shout_behavior.stop(config);
                    }
                    last_shout_running = Some(want_shout);
                }

                if !config.farming_config().is_stop_fighting() {
                    drop(
                        window.set_size(
                            Size::Logical(LogicalSize {
                                width: 800.0,
                                height: 600.0,
                            })
                        )
                    );
                    drop(window.set_resizable(false));
                }
            }

            // Client window is closed
            if window.is_resizable().is_err() {
                #[cfg(dev)]
                std::process::exit(0);
                #[cfg(not(dev))]
                app_handle.restart();

                break;
            }

            if !config.is_running() {
                std::thread::sleep(std::time::Duration::from_millis(100));
                timer.silence();
                continue;
            }

            frontend_info_mut.set_is_running(true);

            // Capture client window
            image_analyzer.capture_window(&logger);

            // Try capturing the window contents
            if image_analyzer.image_is_some() {
                // Update stats
                image_analyzer.client_stats.update(&image_analyzer.clone(), &logger);

                // Run the current behavior
                guard!(let Some(mode) = config.mode() else { continue; });

                //Regardless if it's alive or not, if the bot is inactive should be dcd
                if frontend_info_mut.is_afk_ready_to_disconnect() {
                    app_handle.exit(0);
                    return;
                }
                let is_alive = image_analyzer.client_stats.is_alive;
                let return_earlier = match is_alive {
                    AliveState::StatsTrayClosed => true,
                    AliveState::Alive => {
                        if !frontend_info_mut.is_alive() {
                            frontend_info_mut.set_is_alive(true);
                            let should_disconnect = should_disconnect_on_death(config);
                            if !should_disconnect {
                                // close chat after beign rez
                                eval_send_key(&window, "Escape", KeyMode::Press);
                                std::thread::sleep(Duration::from_millis(1000));
                            }
                        }
                        false
                    }
                    AliveState::Dead => {
                        if frontend_info_mut.is_alive() {
                            let should_disconnect = should_disconnect_on_death(config);
                            if should_disconnect {
                                app_handle.exit(0);
                            }

                            frontend_info_mut.set_is_alive(false);
                            frontend_info = Arc::new(RwLock::new(frontend_info_mut));
                            // Send infos to frontend
                            send_info(&frontend_info.read());
                        } else {
                            eval_send_key(&window, "Enter", KeyMode::Press);
                            std::thread::sleep(Duration::from_millis(500));
                        }
                        true
                    }
                };

                if return_earlier {
                    std::thread::sleep(std::time::Duration::from_millis(10));
                    timer.silence();
                    continue;
                }

                // "其他"（喊话）并行执行标记：勾选了其他且当前模式不是纯喊话
                let others_parallel = config.others_enabled() && mode != BotMode::AutoShout;
                match mode {
                    BotMode::Farming => {
                        farming_behavior.run_iteration(
                            &mut frontend_info_mut,
                            config,
                            &mut image_analyzer
                        );
                    }
                    BotMode::AutoShout => {
                        shout_behavior.run_iteration(
                            &mut frontend_info_mut,
                            config,
                            &mut image_analyzer
                        );
                    }
                    BotMode::Support => {
                        support_behavior.run_iteration(
                            &mut frontend_info_mut,
                            config,
                            &mut image_analyzer
                        );
                    }
                }
                // 同一 tick 内追加执行喊话（间隔检查在 shout_behavior 内部）
                if others_parallel {
                    shout_behavior.run_iteration(
                        &mut frontend_info_mut,
                        config,
                        &mut image_analyzer
                    );
                }
                frontend_info = Arc::new(RwLock::new(frontend_info_mut));
                // Send infos to frontend
                send_info(&frontend_info.read());
            }

            // Update last mode
            last_mode = config.mode();
            last_is_running = Some(config.is_running());
        }
    });
}

#[tauri::command]
fn get_client_window_position(app_handle: tauri::AppHandle) -> Result<(i32, i32), String> {
    let window = app_handle.get_window("client")
        .ok_or("游戏窗口未找到")?;
    let position = window.outer_position()
        .map_err(|e| format!("获取窗口位置失败: {:?}", e))?;
    Ok((position.x, position.y))
}

#[tauri::command]
fn set_main_window_position(x: i32, y: i32, app_handle: tauri::AppHandle) -> Result<(), String> {
    let window = app_handle.get_window("main")
        .ok_or("主窗口未找到")?;
    window.set_position(tauri::PhysicalPosition::new(x, y))
        .map_err(|e| format!("设置窗口位置失败: {:?}", e))?;
    Ok(())
}

#[tauri::command]
fn enable_client_move_tracking(app_handle: tauri::AppHandle) -> Result<(), String> {
    CLIENT_MOVE_TRACKING_ENABLED.store(true, AtomicOrdering::SeqCst);
    
    let client_window = app_handle.get_window("client")
        .ok_or("游戏窗口未找到")?;
    let main_window = app_handle.get_window("main")
        .ok_or("主窗口未找到")?;
    
    // Get initial positions
    let client_pos = client_window.outer_position()
        .map_err(|e| format!("获取游戏窗口位置失败: {:?}", e))?;
    let client_size = client_window.outer_size()
        .map_err(|e| format!("获取游戏窗口大小失败: {:?}", e))?;
    let main_size = main_window.outer_size()
        .map_err(|e| format!("获取主窗口大小失败: {:?}", e))?;
    
    // Position main window to the right of client window
    let new_x = client_pos.x + client_size.width as i32;
    let new_y = client_pos.y;
    
    drop(main_window.set_position(tauri::PhysicalPosition::new(new_x, new_y)));
    
    // Start listening for client window move events
    let app_handle_clone = app_handle.clone();
    client_window.on_window_event(move |event| {
        if let tauri::WindowEvent::Moved(position) = event {
            if CLIENT_MOVE_TRACKING_ENABLED.load(AtomicOrdering::SeqCst) {
                if let Some(main_win) = app_handle_clone.get_window("main") {
                    if let Some(client_win) = app_handle_clone.get_window("client") {
                        if let Ok(client_size) = client_win.outer_size() {
                            let new_x = position.x + client_size.width as i32;
                            let new_y = position.y;
                            drop(main_win.set_position(tauri::PhysicalPosition::new(new_x, new_y)));
                        }
                    }
                }
            }
        }
    });
    
    Ok(())
}

#[tauri::command]
fn disable_client_move_tracking() -> Result<(), String> {
    CLIENT_MOVE_TRACKING_ENABLED.store(false, AtomicOrdering::SeqCst);
    Ok(())
}

#[tauri::command]
fn get_recent_logs() -> Vec<String> {
    if let Ok(buffer) = LOG_BUFFER.lock() {
        if let Some(buf) = buffer.as_ref() {
            return buf.entries.clone();
        }
    }
    Vec::new()
}

#[tauri::command]
fn toggle_buff_overlay(app_handle: tauri::AppHandle, show: bool, buff_area_x: Option<u32>, buff_area_y: Option<u32>) {
    if let Some(window) = app_handle.get_window("client") {
        if show {
            let bx = buff_area_x.unwrap_or(306);
            let by = buff_area_y.unwrap_or(74);
            drop(window.eval(format!("showBuffArea({}, {})", bx, by).as_str()));
        } else {
            drop(window.eval("hideBuffArea()"));
        }
    }
}

/// 将当前账号配置保存为默认模板
#[tauri::command]
fn save_default_config(profile_id: String, app_handle: tauri::AppHandle) -> Result<(), String> {
    let source = config_file_path(&app_handle, &profile_id);
    let dest = format!(
        r"{}\.botconfig_default",
        app_handle.path_resolver().app_data_dir().unwrap().to_string_lossy()
    );
    std::fs::copy(&source, &dest).map_err(|e| format!("保存默认模板失败: {}", e))?;
    Ok(())
}
