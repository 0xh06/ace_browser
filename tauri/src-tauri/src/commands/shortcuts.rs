// ============================================================================
// ACE Browser - Shortcuts Commands (New Tab Page)
// ============================================================================

use crate::contracts::*;
use crate::db::models::CreateShortcutParams;
use crate::db::queries::*;
use crate::db::pool::get_pool;
use crate::AppHandle;
use tauri::State;
use uuid::Uuid;

#[tauri::command]
pub async fn get_shortcuts(app: AppHandle) -> Result<Vec<ShortcutEntry>, String> {
    let pool = get_pool("normal").await.ok_or("Database not initialized")?;
    crate::db::queries::get_shortcuts(&pool).await.map_err(|e| e.to_string())
}

#[tauri::command]
pub async fn get_shortcut(app: AppHandle, id: String) -> Result<Option<ShortcutEntry>, String> {
    let pool = get_pool("normal").await.ok_or("Database not initialized")?;
    crate::db::queries::get_shortcut(&pool, &id).await.map_err(|e| e.to_string())
}

#[tauri::command]
pub async fn create_shortcut(app: AppHandle, title: String, url: String, icon: Option<String>, order_index: Option<i64>) -> Result<ShortcutEntry, String> {
    let pool = get_pool("normal").await.ok_or("Database not initialized")?;

    let order = if let Some(idx) = order_index {
        idx
    } else {
        let shortcuts = crate::db::queries::get_shortcuts(&pool).await.map_err(|e| e.to_string())?;
        shortcuts.len() as i64
    };

    let params = CreateShortcutParams {
        id: Uuid::new_v4().to_string(),
        title,
        url,
        icon,
        order_index: order,
    };

    crate::db::queries::create_shortcut(&pool, params).await.map_err(|e| e.to_string())
}

#[tauri::command]
pub async fn update_shortcut(app: AppHandle, id: String, title: Option<String>, url: Option<String>, icon: Option<Option<String>>, order_index: Option<i64>) -> Result<Option<ShortcutEntry>, String> {
    let pool = get_pool("normal").await.ok_or("Database not initialized")?;
    let icon = icon.as_ref().map(|value| value.as_deref());
    crate::db::queries::update_shortcut(&pool, &id, title.as_deref(), url.as_deref(), icon, order_index).await.map_err(|e| e.to_string())
}

#[tauri::command]
pub async fn delete_shortcut(app: AppHandle, id: String) -> Result<bool, String> {
    let pool = get_pool("normal").await.ok_or("Database not initialized")?;
    crate::db::queries::delete_shortcut(&pool, &id).await.map_err(|e| e.to_string())
}

#[tauri::command]
pub async fn reorder_shortcuts(app: AppHandle, shortcut_ids: Vec<String>) -> Result<(), String> {
    let pool = get_pool("normal").await.ok_or("Database not initialized")?;
    crate::db::queries::reorder_shortcuts(&pool, &shortcut_ids).await.map_err(|e| e.to_string())
}