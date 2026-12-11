// ============================================================================
// ACE Browser - Downloads Commands
// ============================================================================

use crate::contracts::*;
use crate::db::queries::*;
use crate::db::pool::get_pool;
use tauri::{AppHandle, State};
use uuid::Uuid;

#[tauri::command]
pub async fn get_downloads(app: AppHandle, window_type: Option<WindowType>) -> Result<Vec<DownloadEntry>, String> {
    let pool = get_pool("normal").await.ok_or("Database not initialized")?;
    get_downloads(&pool, window_type).await.map_err(|e| e.to_string())
}

#[tauri::command]
pub async fn get_download(app: AppHandle, id: String) -> Result<Option<DownloadEntry>, String> {
    let pool = get_pool("normal").await.ok_or("Database not initialized")?;
    get_download(&pool, &id).await.map_err(|e| e.to_string())
}

#[tauri::command]
pub async fn create_download(app: AppHandle, filename: String, path: String, url: String, referrer: Option<String>, mime_type: Option<String>, total_bytes: Option<i64>, window_type: Option<WindowType>) -> Result<DownloadEntry, String> {
    let pool = get_pool("normal").await.ok_or("Database not initialized")?;

    let params = CreateDownloadParams {
        id: Uuid::new_v4().to_string(),
        filename,
        path,
        url,
        referrer,
        mime_type,
        total_bytes: total_bytes.unwrap_or(0),
        window_type: window_type.unwrap_or(WindowType::Normal),
    };

    create_download(&pool, params).await.map_err(|e| e.to_string())
}

#[tauri::command]
pub async fn update_download_progress(app: AppHandle, id: String, received_bytes: i64, total_bytes: Option<i64>) -> Result<Option<DownloadEntry>, String> {
    let pool = get_pool("normal").await.ok_or("Database not initialized")?;
    update_download_progress(&pool, &id, received_bytes, total_bytes).await.map_err(|e| e.to_string())
}

#[tauri::command]
pub async fn complete_download(app: AppHandle, id: String, path: Option<String>) -> Result<Option<DownloadEntry>, String> {
    let pool = get_pool("normal").await.ok_or("Database not initialized")?;
    complete_download(&pool, &id, path.as_deref()).await.map_err(|e| e.to_string())
}

#[tauri::command]
pub async fn cancel_download(app: AppHandle, id: String) -> Result<Option<DownloadEntry>, String> {
    let pool = get_pool("normal").await.ok_or("Database not initialized")?;
    cancel_download(&pool, &id).await.map_err(|e| e.to_string())
}

#[tauri::command]
pub async fn interrupt_download(app: AppHandle, id: String, error: String) -> Result<Option<DownloadEntry>, String> {
    let pool = get_pool("normal").await.ok_or("Database not initialized")?;
    interrupt_download(&pool, &id, &error).await.map_err(|e| e.to_string())
}

#[tauri::command]
pub async fn delete_download(app: AppHandle, id: String) -> Result<bool, String> {
    let pool = get_pool("normal").await.ok_or("Database not initialized")?;
    delete_download(&pool, &id).await.map_err(|e| e.to_string())
}

#[tauri::command]
pub async fn clear_downloads(app: AppHandle, window_type: Option<WindowType>) -> Result<u64, String> {
    let pool = get_pool("normal").await.ok_or("Database not initialized")?;
    clear_downloads(&pool, window_type).await.map_err(|e| e.to_string())
}

// Private window downloads
#[tauri::command]
pub async fn get_private_downloads(app: AppHandle) -> Result<Vec<DownloadEntry>, String> {
    let pool = get_pool("private").await.ok_or("Private database not initialized")?;
    get_downloads(&pool, Some(WindowType::Private)).await.map_err(|e| e.to_string())
}

#[tauri::command]
pub async fn create_private_download(app: AppHandle, filename: String, path: String, url: String, referrer: Option<String>, mime_type: Option<String>, total_bytes: Option<i64>) -> Result<DownloadEntry, String> {
    let pool = get_pool("private").await.ok_or("Private database not initialized")?;

    let params = CreateDownloadParams {
        id: Uuid::new_v4().to_string(),
        filename,
        path,
        url,
        referrer,
        mime_type,
        total_bytes: total_bytes.unwrap_or(0),
        window_type: WindowType::Private,
    };

    create_download(&pool, params).await.map_err(|e| e.to_string())
}