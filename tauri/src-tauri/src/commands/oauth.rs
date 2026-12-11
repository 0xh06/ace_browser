// ============================================================================
// ACE Browser - OAuth Commands
// ============================================================================

use crate::contracts::*;
use crate::db::models::CreateOAuthTokenParams;
use crate::db::queries::*;
use crate::db::pool::get_pool;
use crate::AppHandle;
use tauri::State;
use uuid::Uuid;

#[tauri::command]
pub async fn get_oauth_token(app: AppHandle, provider: String) -> Result<Option<OAuthToken>, String> {
    let pool = get_pool("normal").await.ok_or("Database not initialized")?;
    crate::db::queries::get_oauth_token(&pool, &provider).await.map_err(|e| e.to_string())
}

#[tauri::command]
pub async fn get_all_oauth_tokens(app: AppHandle) -> Result<Vec<OAuthToken>, String> {
    let pool = get_pool("normal").await.ok_or("Database not initialized")?;
    crate::db::queries::get_all_oauth_tokens(&pool).await.map_err(|e| e.to_string())
}

#[tauri::command]
pub async fn set_oauth_token(app: AppHandle, provider: String, access_token: String, refresh_token: Option<String>, expires_at: Option<i64>, scope: Option<String>, user_id: Option<String>, user_email: Option<String>, user_name: Option<String>, user_picture: Option<String>) -> Result<OAuthToken, String> {
    let pool = get_pool("normal").await.ok_or("Database not initialized")?;

    let params = CreateOAuthTokenParams {
        id: Uuid::new_v4().to_string(),
        provider,
        access_token,
        refresh_token,
        expires_at,
        scope,
        user_id,
        user_email,
        user_name,
        user_picture,
    };

    crate::db::queries::set_oauth_token(&pool, params).await.map_err(|e| e.to_string())
}

#[tauri::command]
pub async fn delete_oauth_token(app: AppHandle, provider: String) -> Result<bool, String> {
    let pool = get_pool("normal").await.ok_or("Database not initialized")?;
    crate::db::queries::delete_oauth_token(&pool, &provider).await.map_err(|e| e.to_string())
}