// ============================================================================
// ACE Browser - Sessions Commands
// ============================================================================

use crate::contracts::*;
use crate::db::models::CreateSessionParams;
use crate::db::queries::{fetch_sessions, fetch_session_by_id, create_session_record, update_session_record, delete_session_record};
use crate::db::pool::get_pool;
use crate::AppHandle;

#[tauri::command]
pub async fn get_sessions(app: AppHandle) -> Result<Vec<Session>, String> {
    let pool = get_pool("normal").await.ok_or("Database not initialized")?;
    fetch_sessions(&pool).await.map_err(|e| e.to_string())
}

#[tauri::command]
pub async fn get_session(app: AppHandle, id: String) -> Result<Option<Session>, String> {
    let pool = get_pool("normal").await.ok_or("Database not initialized")?;
    fetch_session_by_id(&pool, &id).await.map_err(|e| e.to_string())
}

#[tauri::command]
pub async fn create_session(app: AppHandle, id: String, data: String) -> Result<Session, String> {
    let pool = get_pool("normal").await.ok_or("Database not initialized")?;
    create_session_record(&pool, CreateSessionParams { id, data }).await.map_err(|e| e.to_string())
}

#[tauri::command]
pub async fn update_session(app: AppHandle, id: String, data: String) -> Result<Option<Session>, String> {
    let pool = get_pool("normal").await.ok_or("Database not initialized")?;
    update_session_record(&pool, &id, &data).await.map_err(|e| e.to_string())
}

#[tauri::command]
pub async fn delete_session(app: AppHandle, id: String) -> Result<bool, String> {
    let pool = get_pool("normal").await.ok_or("Database not initialized")?;
    delete_session_record(&pool, &id).await.map_err(|e| e.to_string())
}