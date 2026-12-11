// ============================================================================
// ACE Browser - Permissions Commands
// ============================================================================

use crate::contracts::*;
use crate::db::models::CreatePermissionParams;
use crate::db::queries::*;
use crate::db::pool::get_pool;
use crate::AppHandle;
use tauri::State;
use uuid::Uuid;

#[tauri::command]
pub async fn get_permissions(app: AppHandle, origin: Option<String>) -> Result<Vec<PermissionEntry>, String> {
    let pool = get_pool("normal").await.ok_or("Database not initialized")?;
    crate::db::queries::get_permissions(&pool, origin.as_deref()).await.map_err(|e| e.to_string())
}

#[tauri::command]
pub async fn get_permission(app: AppHandle, origin: String, permission: String) -> Result<Option<PermissionEntry>, String> {
    let pool = get_pool("normal").await.ok_or("Database not initialized")?;
    crate::db::queries::get_permission(&pool, &origin, &permission).await.map_err(|e| e.to_string())
}

#[tauri::command]
pub async fn set_permission(app: AppHandle, origin: String, permission: PermissionType, granted: bool) -> Result<PermissionEntry, String> {
    let pool = get_pool("normal").await.ok_or("Database not initialized")?;

    let params = CreatePermissionParams {
        id: Uuid::new_v4().to_string(),
        origin,
        permission,
        granted,
    };

    crate::db::queries::set_permission(&pool, params).await.map_err(|e| e.to_string())
}

#[tauri::command]
pub async fn delete_permission(app: AppHandle, origin: String, permission: String) -> Result<bool, String> {
    let pool = get_pool("normal").await.ok_or("Database not initialized")?;
    crate::db::queries::delete_permission(&pool, &origin, &permission).await.map_err(|e| e.to_string())
}

#[tauri::command]
pub async fn clear_origin_permissions(app: AppHandle, origin: String) -> Result<u64, String> {
    let pool = get_pool("normal").await.ok_or("Database not initialized")?;
    crate::db::queries::clear_origin_permissions(&pool, &origin).await.map_err(|e| e.to_string())
}