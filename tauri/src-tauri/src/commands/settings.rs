// ============================================================================
// ACE Browser - Settings Commands
// ============================================================================

use crate::contracts::*;
use crate::db::queries::*;
use crate::db::pool::get_pool;
use crate::AppHandle;
use tauri::State;

#[tauri::command]
pub async fn get_settings(app: AppHandle) -> Result<Vec<SettingsEntry>, String> {
    let pool = get_pool("normal").await.ok_or("Database not initialized")?;
    let rows = get_all_settings(&pool).await.map_err(|e| e.to_string())?;
    Ok(rows.into_iter().map(|r| SettingsEntry { key: r.key, value: r.value }).collect())
}

#[tauri::command]
pub async fn get_setting(app: AppHandle, key: String) -> Result<Option<String>, String> {
    let pool = get_pool("normal").await.ok_or("Database not initialized")?;
    crate::db::queries::get_setting(&pool, &key).await.map_err(|e| e.to_string())
}

#[tauri::command]
pub async fn set_setting(app: AppHandle, key: String, value: String) -> Result<(), String> {
    let pool = get_pool("normal").await.ok_or("Database not initialized")?;
    crate::db::queries::set_setting(&pool, &key, &value).await.map_err(|e| e.to_string())
}