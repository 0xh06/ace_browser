// ============================================================================
// ACE Browser - Extensions Commands
// ============================================================================

use crate::contracts::*;
use crate::db::models::CreateExtensionParams;
use crate::db::queries::*;
use crate::db::pool::get_pool;
use crate::AppHandle;
use tauri::State;
use uuid::Uuid;

#[tauri::command]
pub async fn get_extensions(app: AppHandle) -> Result<Vec<ExtensionEntry>, String> {
    let pool = get_pool("normal").await.ok_or("Database not initialized")?;
    crate::db::queries::get_extensions(&pool).await.map_err(|e| e.to_string())
}

#[tauri::command]
pub async fn get_extension(app: AppHandle, id: String) -> Result<Option<ExtensionEntry>, String> {
    let pool = get_pool("normal").await.ok_or("Database not initialized")?;
    crate::db::queries::get_extension(&pool, &id).await.map_err(|e| e.to_string())
}

#[tauri::command]
pub async fn create_extension(app: AppHandle, name: String, version: String, path: String, enabled: Option<bool>, manifest: Option<String>, permissions: Option<String>) -> Result<ExtensionEntry, String> {
    let pool = get_pool("normal").await.ok_or("Database not initialized")?;

    let params = CreateExtensionParams {
        id: Uuid::new_v4().to_string(),
        name,
        version,
        path,
        enabled: enabled.unwrap_or(true),
        manifest,
        permissions,
    };

    crate::db::queries::create_extension(&pool, params).await.map_err(|e| e.to_string())
}

#[tauri::command]
pub async fn update_extension(app: AppHandle, id: String, enabled: Option<bool>, manifest: Option<String>, permissions: Option<String>) -> Result<Option<ExtensionEntry>, String> {
    let pool = get_pool("normal").await.ok_or("Database not initialized")?;
    crate::db::queries::update_extension(&pool, &id, enabled, manifest.as_deref(), permissions.as_deref()).await.map_err(|e| e.to_string())
}

#[tauri::command]
pub async fn delete_extension(app: AppHandle, id: String) -> Result<bool, String> {
    let pool = get_pool("normal").await.ok_or("Database not initialized")?;
    crate::db::queries::delete_extension(&pool, &id).await.map_err(|e| e.to_string())
}