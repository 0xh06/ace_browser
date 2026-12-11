// ============================================================================
// ACE Browser - Sync Metadata Commands
// ============================================================================

use crate::contracts::*;
use crate::db::queries::*;
use crate::db::pool::get_pool;
use crate::AppHandle;
use tauri::State;
use std::collections::HashMap;

#[tauri::command]
pub async fn get_sync_metadata(app: AppHandle) -> Result<HashMap<String, String>, String> {
    let pool = get_pool("normal").await.ok_or("Database not initialized")?;
    crate::db::queries::get_sync_metadata(&pool).await.map_err(|e| e.to_string())
}

#[tauri::command]
pub async fn set_sync_metadata(app: AppHandle, key: String, value: String) -> Result<(), String> {
    let pool = get_pool("normal").await.ok_or("Database not initialized")?;
    crate::db::queries::set_sync_metadata(&pool, &key, &value).await.map_err(|e| e.to_string())
}

#[tauri::command]
pub async fn delete_sync_metadata(app: AppHandle, key: String) -> Result<bool, String> {
    let pool = get_pool("normal").await.ok_or("Database not initialized")?;
    crate::db::queries::delete_sync_metadata(&pool, &key).await.map_err(|e| e.to_string())
}