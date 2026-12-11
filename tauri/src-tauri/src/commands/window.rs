// ============================================================================
// ACE Browser - Window/Tab Management Commands
// ============================================================================

use crate::contracts::{WindowType, TabInfo};
use crate::window;
use crate::AppHandle;
use tauri::Manager;

/// Create a new tab (window)
#[tauri::command]
pub async fn create_tab(
    app: AppHandle,
    tab_id: String,
    url: String,
    window_type: Option<WindowType>,
) -> Result<String, String> {
    let title = format!("ACE - {}", tab_id);
    let window_label = format!("tab-{}", tab_id);

    window::create_tab_internal(&app, &window_label, &title, Some(url), window_type).await
        .map(|s| s)
        .or_else(|e| Err(e))
}

/// Close a tab (window)
#[tauri::command]
pub async fn close_tab(app: AppHandle, tab_id: String) -> Result<bool, String> {
    window::close_tab_internal(&app, &tab_id)
}

/// Navigate a tab to a URL
#[tauri::command]
pub async fn navigate_tab(app: AppHandle, tab_id: String, url: String) -> Result<(), String> {
    window::navigate_tab_internal(&app, &tab_id, &url).await
}

/// Reload a tab
#[tauri::command]
pub async fn reload_tab(app: AppHandle, tab_id: String) -> Result<(), String> {
    window::reload_tab_internal(&app, &tab_id).await
}

/// Go back in tab history
#[tauri::command]
pub async fn go_back(app: AppHandle, tab_id: String) -> Result<(), String> {
    window::go_back_internal(&app, &tab_id).await
}

/// Go forward in tab history
#[tauri::command]
pub async fn go_forward(app: AppHandle, tab_id: String) -> Result<(), String> {
    window::go_forward_internal(&app, &tab_id).await
}

/// Get current URL of a tab
#[tauri::command]
pub async fn get_tab_url(app: AppHandle, tab_id: String) -> Result<Option<String>, String> {
    Ok(window::get_tab_url_internal(&app, &tab_id))
}

/// Get all tab IDs
#[tauri::command]
pub fn get_all_tabs(app: AppHandle) -> Vec<String> {
    window::get_all_tabs_internal(&app)
}

/// Check if a tab exists
#[tauri::command]
pub fn tab_exists(app: AppHandle, tab_id: String) -> bool {
    window::tab_exists_internal(&app, &tab_id)
}

/// Capture screenshot of a tab
#[tauri::command]
pub async fn capture_screenshot(app: AppHandle, tab_id: String) -> Result<Vec<u8>, String> {
    window::capture_screenshot_internal(&app, &tab_id).await
}