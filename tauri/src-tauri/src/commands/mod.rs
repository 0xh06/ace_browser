// ============================================================================
// ACE Browser - Commands Module
// Exports all Tauri commands
// ============================================================================

pub mod settings;
pub mod bookmarks;
pub mod history;
pub mod downloads;
pub mod passwords;
pub mod extensions;
pub mod shortcuts;
pub mod tabs;
pub mod oauth;
pub mod sync;
pub mod permissions;
pub mod sessions;
pub mod window;

// Re-export all commands for easy importing
pub use settings::*;
pub use bookmarks::*;
pub use history::*;
pub use downloads::*;
pub use passwords::*;
pub use extensions::*;
pub use shortcuts::*;
pub use tabs::*;
pub use oauth::*;
pub use sync::*;
pub use permissions::*;
pub use sessions::*;
pub use window::*;