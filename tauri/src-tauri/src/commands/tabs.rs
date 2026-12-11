// ============================================================================
// ACE Browser - Tab Groups Commands
// ============================================================================

use crate::contracts::*;
use crate::db::models::{CreateTabGroupParams, CreateRecentlyClosedTabParams};
use crate::db::queries::*;
use crate::db::pool::{get_pool, get_private_pool_conn};
use crate::AppHandle;
use tauri::{Manager, State};
use uuid::Uuid;

/// Get all tab groups for a specific window
#[tauri::command]
pub async fn get_tab_groups(app: AppHandle, window_id: String) -> Result<Vec<TabGroup>, String> {
    let pool = get_pool("normal").await.ok_or("Database not initialized")?;
    crate::db::queries::get_tab_groups(&pool, &window_id).await.map_err(|e| e.to_string())
}

/// Get all tab groups (system-wide)
#[tauri::command]
pub async fn get_all_tab_groups(app: AppHandle) -> Result<Vec<TabGroup>, String> {
    let pool = get_pool("normal").await.ok_or("Database not initialized")?;
    get_all_tab_groups_db(&pool).await.map_err(|e| e.to_string())
}

/// Get tab groups for a specific window (including private profile)
#[tauri::command]
pub async fn get_tab_groups_for_window(app: AppHandle, window_id: String, is_private: bool) -> Result<Vec<TabGroup>, String> {
    let pool = if is_private {
        get_private_pool_conn().await.ok_or("Private database not initialized")?
    } else {
        get_pool("normal").await.ok_or("Database not initialized")?
    };
    crate::db::queries::get_tab_groups(&pool, &window_id).await.map_err(|e| e.to_string())
}

#[tauri::command]
pub async fn get_tab_group(app: AppHandle, id: String) -> Result<Option<TabGroup>, String> {
    let pool = get_pool("normal").await.ok_or("Database not initialized")?;
    crate::db::queries::get_tab_group(&pool, &id).await.map_err(|e| e.to_string())
}

/// Create a new tab group. If no window_id is provided, uses the active window.
#[tauri::command]
pub async fn create_tab_group(
    app: AppHandle,
    title: String,
    color: String,
    window_id: Option<String>,
    tab_ids: Option<Vec<String>>,
) -> Result<TabGroup, String> {
    let pool = get_pool("normal").await.ok_or("Database not initialized")?;

    // Get active window ID if not provided
    let win_id = window_id
        .or_else(|| app.webview_windows()
            .values()
            .filter(|w| w.label().starts_with("tab-"))
            .filter(|w| w.is_visible().unwrap_or(false))
            .map(|w| w.label().replace("tab-", ""))
            .next())
        .unwrap_or_else(|| {
            // Fallback: create a new random window_id
            Uuid::new_v4().to_string()
        });

    let params = CreateTabGroupParams {
        id: Uuid::new_v4().to_string(),
        title,
        color,
        collapsed: false,
        tab_ids: serde_json::to_string(&tab_ids.unwrap_or_default()).unwrap_or_else(|_| "[]".to_string()),
        window_id: win_id,
    };

    crate::db::queries::create_tab_group(&pool, params).await.map_err(|e| e.to_string())
}

#[tauri::command]
pub async fn update_tab_group(
    app: AppHandle,
    id: String,
    title: Option<String>,
    color: Option<String>,
    collapsed: Option<bool>,
    tab_ids: Option<Vec<String>>,
) -> Result<Option<TabGroup>, String> {
    let pool = get_pool("normal").await.ok_or("Database not initialized")?;

    let json_tab_ids = tab_ids.map(|t| serde_json::to_string(&t).unwrap_or_else(|_| "[]".to_string()));
    crate::db::queries::update_tab_group(&pool, &id, title.as_deref(), color.as_deref(), collapsed, json_tab_ids.as_deref()).await.map_err(|e| e.to_string())
}

#[tauri::command]
pub async fn delete_tab_group(app: AppHandle, id: String) -> Result<bool, String> {
    let pool = get_pool("normal").await.ok_or("Database not initialized")?;
    crate::db::queries::delete_tab_group(&pool, &id).await.map_err(|e| e.to_string())
}

// ============================================================================
// Recently Closed Tabs Commands
// ============================================================================

#[tauri::command]
pub async fn get_recently_closed_tabs(app: AppHandle, limit: Option<i64>, window_type: Option<WindowType>) -> Result<Vec<RecentlyClosedTab>, String> {
    let pool = get_pool("normal").await.ok_or("Database not initialized")?;
    crate::db::queries::get_recently_closed_tabs(&pool, limit.unwrap_or(50), window_type).await.map_err(|e| e.to_string())
}

#[tauri::command]
pub async fn add_recently_closed_tab(app: AppHandle, title: String, url: String, favicon: Option<String>, group_id: Option<String>, window_type: Option<WindowType>) -> Result<RecentlyClosedTab, String> {
    let pool = get_pool("normal").await.ok_or("Database not initialized")?;

    let params = CreateRecentlyClosedTabParams {
        id: Uuid::new_v4().to_string(),
        title,
        url,
        favicon,
        group_id,
        closed_at: chrono::Utc::now().timestamp_millis(),
        window_type: window_type.unwrap_or(WindowType::Normal),
    };

    crate::db::queries::add_recently_closed_tab(&pool, params).await.map_err(|e| e.to_string())
}

#[tauri::command]
pub async fn delete_recently_closed_tab(app: AppHandle, id: String) -> Result<bool, String> {
    let pool = get_pool("normal").await.ok_or("Database not initialized")?;
    crate::db::queries::delete_recently_closed_tab(&pool, &id).await.map_err(|e| e.to_string())
}

#[tauri::command]
pub async fn clear_recently_closed_tabs(app: AppHandle, window_type: Option<WindowType>) -> Result<u64, String> {
    let pool = get_pool("normal").await.ok_or("Database not initialized")?;
    crate::db::queries::clear_recently_closed_tabs(&pool, window_type).await.map_err(|e| e.to_string())
}