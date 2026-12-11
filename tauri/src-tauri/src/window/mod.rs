// ============================================================================
// ACE Browser - Window Management
// WebviewWindow-based tab management (Tauri 2)
// ============================================================================

use tauri::{AppHandle, WebviewWindow, WebviewWindowBuilder, Manager};
use crate::contracts::WindowType;
use crate::state::AppState;
use std::sync::{Arc, RwLock};
use uuid::Uuid;

/// Create a new browser window (tab)
pub async fn create_tab(
    app: &AppHandle,
    title: String,
    url: Option<String>,
    window_type: Option<WindowType>,
) -> Result<String, String> {
    let tab_id = Uuid::new_v4().to_string();
    let window_label = format!("tab-{}", tab_id);

    let profile = window_type.unwrap_or(WindowType::Normal);

    let window = WebviewWindowBuilder::new(app, &window_label)
        .title(&title)
        .inner_size(1000.0, 700.0)
        .resizable(true)
        .build()
        .map_err(|e| format!("Failed to create window: {}", e))?;

    // Store profile in state
    if let Ok(state) = app.state::<Arc<RwLock<AppState>>>() {
        state.write().unwrap().set_profile(window_label.clone(), profile);
    }

    // Load initial URL by evaluating JavaScript (Tauri 2: no navigate method)
    let initial_url = url.unwrap_or_else(|| "https://example.com".to_string());
    window.eval(&format!("window.location.href = '{}';", initial_url))
        .await
        .map_err(|e| format!("Failed to navigate: {}", e))?;

    Ok(tab_id)
}

/// Close a browser window (tab)
pub fn close_tab(app: &AppHandle, tab_id: &str) -> Result<bool, String> {
    let window_label = format!("tab-{}", tab_id);
    if let Some(window) = app.get_webview_window(&window_label) {
        window.close().map_err(|e| e.to_string())?;
        Ok(true)
    } else {
        Err(format!("Tab {} not found", tab_id))
    }
}

/// Navigate a tab to a URL
pub async fn navigate_tab(app: &AppHandle, tab_id: &str, url: &str) -> Result<(), String> {
    let window_label = format!("tab-{}", tab_id);
    if let Some(window) = app.get_webview_window(&window_label) {
        window.eval(&format!("window.location.href = '{}';", url))
            .await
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
}

/// Reload a tab (Tauri 2: use eval instead of reload())
pub async fn reload_tab(app: &AppHandle, tab_id: &str) -> Result<(), String> {
    let window_label = format!("tab-{}", tab_id);
    if let Some(window) = app.get_webview_window(&window_label) {
        window.eval("location.reload();")
            .await
            .map_err(|e| format!("Reload failed: {}", e))?;
        Ok(())
    } else {
        Err(format!("Tab {} not found", tab_id))
    }
}

/// Go back in tab history
pub async fn go_back(app: &AppHandle, tab_id: &str) -> Result<(), String> {
    let window_label = format!("tab-{}", tab_id);
    if let Some(window) = app.get_webview_window(&window_label) {
        window.eval("window.history.goBack();")
            .await
            .map_err(|e| format!("Go back failed: {}", e))?;
        Ok(())
    } else {
        Err(format!("Tab {} not found", tab_id))
    }
}

/// Go forward in tab history
pub async fn go_forward(app: &AppHandle, tab_id: &str) -> Result<(), String> {
    let window_label = format!("tab-{}", tab_id);
    if let Some(window) = app.get_webview_window(&window_label) {
        window.eval("window.history.goForward();")
            .await
            .map_err(|e| format!("Go forward failed: {}", e))?;
        Ok(())
    } else {
        Err(format!("Tab {} not found", tab_id))
    }
}

/// Take screenshot of a tab (Tauri 2: use screenshot API if available)
pub async fn capture_screenshot(app: &AppHandle, tab_id: &str) -> Result<Vec<u8>, String> {
    let window_label = format!("tab-{}", tab_id);
    if let Some(window) = app.get_webview_window(&window_label) {
        // Tauri 2 WebviewWindow has a screenshot method
        window
            .screenshot()
            .await
            .map_err(|e| format!("Screenshot failed: {}", e))
    } else {
        Err(format!("Tab {} not found", tab_id))
    }
}

/// Get all tab IDs
pub fn get_all_tabs(app: &AppHandle) -> Vec<String> {
    app.webview_windows()
        .iter()
        .filter(|w| w.label().starts_with("tab-"))
        .map(|w| w.label().replace("tab-", ""))
        .collect()
}

/// Check if a tab exists
pub fn tab_exists(app: &AppHandle, tab_id: &str) -> bool {
    let window_label = format!("tab-{}", tab_id);
    app.get_webview_window(&window_label).is_some()
}

/// Get window by label (using Tauri 2 API)
pub fn get_window_by_label(app: &AppHandle, label: &str) -> Option<WebviewWindow> {
    app.get_webview_window(label)
}

/// Get the active window's current URL
pub fn get_active_window_url(app: &AppHandle) -> Option<String> {
    app.webview_windows()
        .iter()
        .find(|w| w.is_visible().unwrap_or(false))
        .and_then(|w| w.url().ok())
        .map(|u| u.to_string())
}