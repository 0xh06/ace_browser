// ============================================================================
// ACE Browser - Sessions Commands
// ============================================================================

use crate::contracts::*;
use crate::db::queries::*;
use crate::db::pool::get_pool;
use tauri::AppHandle;

#[tauri::command]
pub async fn get_sessions(app: AppHandle) -> Result<Vec<Session>, String> {
    let pool = get_pool("normal").await.ok_or("Database not initialized")?;
    get_sessions(&pool).await.map_err(|e| e.to_string())
}

#[tauri::command]
pub async fn get_session(app: AppHandle, id: String) -> Result<Option<Session>, String> {
    let pool = get_pool("normal").await.ok_or("Database not initialized")?;
    get_session_by_id(&pool, &id).await.map_err(|e| e.to_string())
}

#[tauri::command]
pub async fn create_session(app: AppHandle, id: String, data: String) -> Result<Session, String> {
    let pool = get_pool("normal").await.ok_or("Database not initialized")?;
    create_session(&pool, CreateSessionParams { id, data }).await.map_err(|e| e.to_string())
}

#[tauri::command]
pub async fn update_session(app: AppHandle, id: String, data: String) -> Result<Option<Session>, String> {
    let pool = get_pool("normal").await.ok_or("Database not initialized")?;
    update_session(&pool, &id, &data).await.map_err(|e| e.to_string())
}

#[tauri::command]
pub async fn delete_session(app: AppHandle, id: String) -> Result<bool, String> {
    let pool = get_pool("normal").await.ok_or("Database not initialized")?;
    delete_session(&pool, &id).await.map_err(|e| e.to_string())
}