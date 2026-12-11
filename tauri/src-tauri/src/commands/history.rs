// ============================================================================
// ACE Browser - History Commands
// ============================================================================

use crate::contracts::*;
use crate::db::models::CreateHistoryParams;
use crate::db::queries::*;
use crate::db::pool::get_pool;
use crate::AppHandle;
use tauri::State;
use uuid::Uuid;

#[tauri::command]
pub async fn get_history(app: AppHandle, limit: Option<i64>, offset: Option<i64>, window_type: Option<WindowType>) -> Result<Vec<HistoryEntry>, String> {
    let pool = get_pool("normal").await.ok_or("Database not initialized")?;
    crate::db::queries::get_history(&pool, limit.unwrap_or(100), offset.unwrap_or(0), window_type).await.map_err(|e| e.to_string())
}

#[tauri::command]
pub async fn add_history_entry(app: AppHandle, title: String, url: String, visited_at: Option<i64>, window_type: Option<WindowType>) -> Result<HistoryEntry, String> {
    let pool = get_pool("normal").await.ok_or("Database not initialized")?;

    let params = CreateHistoryParams {
        id: Uuid::new_v4().to_string(),
        title,
        url,
        visited_at: visited_at.unwrap_or_else(|| chrono::Utc::now().timestamp_millis()),
        window_type: window_type.unwrap_or(WindowType::Normal),
    };

    crate::db::queries::add_history_entry(&pool, params).await.map_err(|e| e.to_string())
}

#[tauri::command]
pub async fn delete_history_entry(app: AppHandle, id: String) -> Result<bool, String> {
    let pool = get_pool("normal").await.ok_or("Database not initialized")?;
    crate::db::queries::delete_history_entry(&pool, &id).await.map_err(|e| e.to_string())
}

#[tauri::command]
pub async fn clear_history(app: AppHandle, window_type: Option<WindowType>) -> Result<u64, String> {
    let pool = get_pool("normal").await.ok_or("Database not initialized")?;
    crate::db::queries::clear_history(&pool, window_type).await.map_err(|e| e.to_string())
}

#[tauri::command]
pub async fn search_history(app: AppHandle, query: String, limit: Option<i64>, window_type: Option<WindowType>) -> Result<Vec<HistoryEntry>, String> {
    let pool = get_pool("normal").await.ok_or("Database not initialized")?;
    crate::db::queries::search_history(&pool, &query, limit.unwrap_or(50), window_type).await.map_err(|e| e.to_string())
}

// For private window history
#[tauri::command]
pub async fn get_private_history(app: AppHandle, limit: Option<i64>, offset: Option<i64>) -> Result<Vec<HistoryEntry>, String> {
    let pool = get_pool("private").await.ok_or("Private database not initialized")?;
    crate::db::queries::get_history(&pool, limit.unwrap_or(100), offset.unwrap_or(0), Some(WindowType::Private)).await.map_err(|e| e.to_string())
}

#[tauri::command]
pub async fn add_private_history_entry(app: AppHandle, title: String, url: String, visited_at: Option<i64>) -> Result<HistoryEntry, String> {
    let pool = get_pool("private").await.ok_or("Private database not initialized")?;

    let params = CreateHistoryParams {
        id: Uuid::new_v4().to_string(),
        title,
        url,
        visited_at: visited_at.unwrap_or_else(|| chrono::Utc::now().timestamp_millis()),
        window_type: WindowType::Private,
    };

    crate::db::queries::add_history_entry(&pool, params).await.map_err(|e| e.to_string())
}

#[tauri::command]
pub async fn clear_private_history(app: AppHandle) -> Result<u64, String> {
    let pool = get_pool("private").await.ok_or("Private database not initialized")?;
    crate::db::queries::clear_history(&pool, Some(WindowType::Private)).await.map_err(|e| e.to_string())
}