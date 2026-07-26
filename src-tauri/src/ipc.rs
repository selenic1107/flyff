mod bot_config;
mod frontend_info;

pub use self::{
    bot_config::{BotConfig, BotMode, BuffDetectionPoint, FarmingConfig, ShoutConfig, SlotType, SupportConfig},
    frontend_info::FrontendInfo,
};
