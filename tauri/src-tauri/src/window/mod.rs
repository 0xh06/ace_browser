// ============================================================================
// ACE Browser - Window Management
// WebviewWindow-based tab management (Tauri 2)
// ============================================================================

use crate::AppHandle;
use tauri::{Manager, WebviewUrl, WebviewWindow, WebviewWindowBuilder};
use crate::contracts::WindowType;
use crate::state::AppState;
use std::sync::{Arc, RwLock};
use uuid::Uuid;

/// Create a new browser window (tab) - external facing
pub async fn create_tab(
    app: &AppHandle,
    title: String,
    url: Option<String>,
    window_type: Option<WindowType>,
) -> Result<String, String> {
    let tab_id = Uuid::new_v4().to_string();
    let window_label = format!("tab-{}", tab_id);
    create_tab_internal(app, &window_label, &title, url, window_type).await
}

/// Create a new browser window (tab) - internal with pre-generated ID
pub async fn create_tab_internal(
    app: &AppHandle,
    window_label: &str,
    title: &str,
    url: Option<String>,
    window_type: Option<WindowType>,
) -> Result<String, String> {
    let profile = window_type.unwrap_or(WindowType::Normal);

    let window = WebviewWindowBuilder::new(app, window_label, WebviewUrl::App("index.html".into()))
        .title(title)
        .inner_size(1000.0, 700.0)
        .resizable(true)
        .build()
        .map_err(|e| format!("Failed to create window: {}", e))?;

    // Store profile in state
    let state = app.state::<Arc<RwLock<AppState>>>();
    state.write().unwrap().set_profile(window_label.to_string(), profile);

    // Load initial URL by evaluating JavaScript (Tauri 2: no navigate method)
    let initial_url = url.unwrap_or_else(|| "https://example.com".to_string());
    window.eval(&format!("window.location.href = '{}';", initial_url))
        .map_err(|e| format!("Failed to navigate: {}", e))?;

    // Return the tab ID (without "tab-" prefix)
    Ok(window_label.strip_prefix("tab-").unwrap_or(window_label).to_string())
}

/// Close a browser window (tab) - external facing
pub fn close_tab(app: &AppHandle, tab_id: &str) -> Result<bool, String> {
    close_tab_internal(app, tab_id)
}

/// Close a browser window (tab) - internal
pub fn close_tab_internal(app: &AppHandle, tab_id: &str) -> Result<bool, String> {
    let window_label = format!("tab-{}", tab_id);
    if let Some(window) = app.get_webview_window(&window_label) {
        window.close().map_err(|e| e.to_string())?;
        Ok(true)
    } else {
        Err(format!("Tab {} not found", tab_id))
    }
}

/// Navigate a tab to a URL - external facing
pub async fn navigate_tab(app: &AppHandle, tab_id: String, url: String) -> Result<(), String> {
    navigate_tab_internal(app, &tab_id, &url).await
}

/// Navigate a tab to a URL - internal
pub async fn navigate_tab_internal(app: &AppHandle, tab_id: &str, url: &str) -> Result<(), String> {
    let window_label = format!("tab-{}", tab_id);
    if let Some(window) = app.get_webview_window(&window_label) {
        window.eval(&format!("window.location.href = '{}';", url))
            .map_err(|e| format!("Navigation failed: {}", e))?;
        Ok(())
    } else {
        Err(format!("Tab {} not found", tab_id))
    }
}

/// Get current URL of a tab
pub fn get_tab_url(app: &AppHandle, tab_id: &str) -> Option<String> {
    let window_label = format!("tab-{}", tab_id);
    app.get_webview_window(&window_label)
        .and_then(|w| w.url().ok())
        .map(|u| u.to_string())
}

/// Get current URL of a tab - internal (returns Option<String>)
pub fn get_tab_url_internal(app: &AppHandle, tab_id: &str) -> Option<String> {
    get_tab_url(app, tab_id)
}

/// Reload a tab (Tauri 2: use eval instead of reload())
pub async fn reload_tab(app: &AppHandle, tab_id: &str) -> Result<(), String> {
    reload_tab_internal(app, tab_id).await
}

/// Reload a tab - internal
pub async fn reload_tab_internal(app: &AppHandle, tab_id: &str) -> Result<(), String> {
    let window_label = format!("tab-{}", tab_id);
    if let Some(window) = app.get_webview_window(&window_label) {
        window.eval("location.reload();")
            .map_err(|e| format!("Reload failed: {}", e))?;
        Ok(())
    } else {
        Err(format!("Tab {} not found", tab_id))
    }
}

/// Go back in tab history
pub async fn go_back(app: &AppHandle, tab_id: &str) -> Result<(), String> {
    go_back_internal(app, tab_id).await
}

/// Go back in tab history - internal
pub async fn go_back_internal(app: &AppHandle, tab_id: &str) -> Result<(), String> {
    let window_label = format!("tab-{}", tab_id);
    if let Some(window) = app.get_webview_window(&window_label) {
        window.eval("window.history.goBack();")
            .map_err(|e| format!("Go back failed: {}", e))?;
        Ok(())
    } else {
        Err(format!("Tab {} not found", tab_id))
    }
}

/// Go forward in tab history
pub async fn go_forward(app: &AppHandle, tab_id: &str) -> Result<(), String> {
    go_forward_internal(app, tab_id).await
}

/// Go forward in tab history - internal
pub async fn go_forward_internal(app: &AppHandle, tab_id: &str) -> Result<(), String> {
    let window_label = format!("tab-{}", tab_id);
    if let Some(window) = app.get_webview_window(&window_label) {
        window.eval("window.history.goForward();")
            .map_err(|e| format!("Go forward failed: {}", e))?;
        Ok(())
    } else {
        Err(format!("Tab {} not found", tab_id))
    }
}

/// Take screenshot of a tab (Tauri 2: use screenshot API if available)
pub async fn capture_screenshot(app: &AppHandle, tab_id: &str) -> Result<Vec<u8>, String> {
    capture_screenshot_internal(app, tab_id).await
}

/// Take screenshot of a tab - internal
pub async fn capture_screenshot_internal(app: &AppHandle, tab_id: &str) -> Result<Vec<u8>, String> {
    let window_label = format!("tab-{}", tab_id);
    if app.get_webview_window(&window_label).is_some() {
        Err("Screenshot capture is not supported by this Tauri runtime".to_string())
    } else {
        Err(format!("Tab {} not found", tab_id))
    }
}

/// Get all tab IDs
pub fn get_all_tabs(app: &AppHandle) -> Vec<String> {
    get_all_tabs_internal(app)
}

/// Get all tab IDs - internal
pub fn get_all_tabs_internal(app: &AppHandle) -> Vec<String> {
    app.webview_windows()
        .values()
        .filter(|w| w.label().starts_with("tab-"))
        .map(|w| w.label().replace("tab-", ""))
        .collect()
}

/// Check if a tab exists
pub fn tab_exists(app: &AppHandle, tab_id: &str) -> bool {
    tab_exists_internal(app, tab_id)
}

/// Check if a tab exists - internal
pub fn tab_exists_internal(app: &AppHandle, tab_id: &str) -> bool {
    let window_label = format!("tab-{}", tab_id);
    app.get_webview_window(&window_label).is_some()
}

/// Get window by label (using Tauri 2 API)
pub fn get_window_by_label(app: &AppHandle, label: &str) -> Option<WebviewWindow<tauri::Wry>> {
    app.get_webview_window(label)
}

/// Get the active window's current URL
pub fn get_active_window_url(app: &AppHandle) -> Option<String> {
    app.webview_windows()
        .values()
        .find(|w| w.is_visible().unwrap_or(false))
        .and_then(|w| w.url().ok())
        .map(|u| u.to_string())
}