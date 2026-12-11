// ============================================================================
// ACE Browser - Passwords Commands
// ============================================================================

use crate::contracts::*;
use crate::db::models::CreatePasswordParams;
use crate::db::queries::*;
use crate::db::pool::get_pool;
use crate::AppHandle;
use tauri::State;
use uuid::Uuid;

#[tauri::command]
pub async fn get_passwords(app: AppHandle) -> Result<Vec<PasswordEntry>, String> {
    let pool = get_pool("normal").await.ok_or("Database not initialized")?;
    crate::db::queries::get_passwords(&pool).await.map_err(|e| e.to_string())
}

#[tauri::command]
pub async fn get_password(app: AppHandle, id: String) -> Result<Option<PasswordEntry>, String> {
    let pool = get_pool("normal").await.ok_or("Database not initialized")?;
    crate::db::queries::get_password(&pool, &id).await.map_err(|e| e.to_string()).map(|r| r.map(Into::into))
}

#[tauri::command]
pub async fn create_password(app: AppHandle, origin: String, username: String, password: String) -> Result<PasswordEntry, String> {
    let pool = get_pool("normal").await.ok_or("Database not initialized")?;

    let params = CreatePasswordParams {
        id: Uuid::new_v4().to_string(),
        origin,
        username,
        password, // Already encrypted base64
    };

    crate::db::queries::create_password(&pool, params).await.map_err(|e| e.to_string())
}

#[tauri::command]
pub async fn update_password(app: AppHandle, id: String, password: String) -> Result<Option<PasswordEntry>, String> {
    let pool = get_pool("normal").await.ok_or("Database not initialized")?;
    crate::db::queries::update_password(&pool, &id, &password).await.map_err(|e| e.to_string())
}

#[tauri::command]
pub async fn delete_password(app: AppHandle, id: String) -> Result<bool, String> {
    let pool = get_pool("normal").await.ok_or("Database not initialized")?;
    crate::db::queries::delete_password(&pool, &id).await.map_err(|e| e.to_string())
}