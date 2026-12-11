// ============================================================================
// ACE Browser - Shortcuts Commands (New Tab Page)
// ============================================================================

use crate::contracts::*;
use crate::db::queries::*;
use crate::db::pool::get_pool;
use tauri::{AppHandle, State};
use uuid::Uuid;

#[tauri::command]
pub async fn get_shortcuts(app: AppHandle) -> Result<Vec<ShortcutEntry>, String> {
    let pool = get_pool("normal").await.ok_or("Database not initialized")?;
    get_shortcuts(&pool).await.map_err(|e| e.to_string())
}

#[tauri::command]
pub async fn get_shortcut(app: AppHandle, id: String) -> Result<Option<ShortcutEntry>, String> {
    let pool = get_pool("normal").await.ok_or("Database not initialized")?;
    get_shortcut(&pool, &id).await.map_err(|e| e.to_string())
}

#[tauri::command]
pub async fn create_shortcut(app: AppHandle, title: String, url: String, icon: Option<String>, order_index: Option<i32>) -> Result<ShortcutEntry, String> {
    let pool = get_pool("normal").await.ok_or("Database not initialized")?;

    let order = if let Some(idx) = order_index {
        idx
    } else {
        let shortcuts = get_shortcuts(&pool).await.map_err(|e| e.to_string())?;
        shortcuts.len() as i32
    };

    let params = CreateShortcutParams {
        id: Uuid::new_v4().to_string(),
        title,
        url,
        icon,
        order_index: order,
    };

    create_shortcut(&pool, params).await.map_err(|e| e.to_string())
}

#[tauri::command]
pub async fn update_shortcut(app: AppHandle, id: String, title: Option<String>, url: Option<String>, icon: Option<Option<String>>, order_index: Option<i32>) -> Result<Option<ShortcutEntry>, String> {
    let pool = get_pool("normal").await.ok_or("Database not initialized")?;
    update_shortcut(&pool, &id, title.as_deref(), url.as_deref(), icon, order_index).await.map_err(|e| e.to_string())
}

#[tauri::command]
pub async fn delete_shortcut(app: AppHandle, id: String) -> Result<bool, String> {
    let pool = get_pool("normal").await.ok_or("Database not initialized")?;
    delete_shortcut(&pool, &id).await.map_err(|e| e.to_string())
}

#[tauri::command]
pub async fn reorder_shortcuts(app: AppHandle, shortcut_ids: Vec<String>) -> Result<(), String> {
    let pool = get_pool("normal").await.ok_or("Database not initialized")?;
    reorder_shortcuts(&pool, &shortcut_ids).await.map_err(|e| e.to_string())
}