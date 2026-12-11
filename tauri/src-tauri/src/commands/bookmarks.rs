// ============================================================================
// ACE Browser - Bookmarks Commands
// ============================================================================

use crate::contracts::*;
use crate::db::models::{CreateBookmarkParams, CreateBookmarkFolderParams};
use crate::db::queries::*;
use crate::db::pool::get_pool;
use crate::AppHandle;
use tauri::State;
use uuid::Uuid;

#[tauri::command]
pub async fn get_bookmarks(app: AppHandle, folder_id: Option<String>) -> Result<Vec<Bookmark>, String> {
    let pool = get_pool("normal").await.ok_or("Database not initialized")?;
    crate::db::queries::get_bookmarks(&pool, folder_id.as_deref()).await.map_err(|e| e.to_string())
}

#[tauri::command]
pub async fn get_bookmark(app: AppHandle, id: String) -> Result<Option<Bookmark>, String> {
    let pool = get_pool("normal").await.ok_or("Database not initialized")?;
    crate::db::queries::get_bookmark(&pool, &id).await.map_err(|e| e.to_string())
}

#[tauri::command]
pub async fn create_bookmark(app: AppHandle, title: String, url: String, folder_id: Option<String>, order_index: Option<i64>) -> Result<Bookmark, String> {
    let pool = get_pool("normal").await.ok_or("Database not initialized")?;

    // Get next order index if not provided
    let order = if let Some(idx) = order_index {
        idx
    } else {
        let bookmarks = crate::db::queries::get_bookmarks(&pool, folder_id.as_deref()).await.map_err(|e| e.to_string())?;
        bookmarks.len() as i64
    };

    let params = CreateBookmarkParams {
        id: Uuid::new_v4().to_string(),
        title,
        url,
        folder_id,
        order_index: order,
    };

    crate::db::queries::create_bookmark(&pool, params).await.map_err(|e| e.to_string())
}

#[tauri::command]
pub async fn update_bookmark(app: AppHandle, id: String, title: Option<String>, url: Option<String>, folder_id: Option<Option<String>>, order_index: Option<i64>) -> Result<Option<Bookmark>, String> {
    let pool = get_pool("normal").await.ok_or("Database not initialized")?;
    let folder_id = folder_id.as_ref().map(|folder| folder.as_deref());
    crate::db::queries::update_bookmark(&pool, &id, title.as_deref(), url.as_deref(), folder_id, order_index).await.map_err(|e| e.to_string())
}

#[tauri::command]
pub async fn delete_bookmark(app: AppHandle, id: String) -> Result<bool, String> {
    let pool = get_pool("normal").await.ok_or("Database not initialized")?;
    crate::db::queries::delete_bookmark(&pool, &id).await.map_err(|e| e.to_string())
}

#[tauri::command]
pub async fn reorder_bookmarks(app: AppHandle, bookmark_ids: Vec<String>) -> Result<(), String> {
    let pool = get_pool("normal").await.ok_or("Database not initialized")?;
    crate::db::queries::reorder_bookmarks(&pool, &bookmark_ids).await.map_err(|e| e.to_string())
}

// --- Bookmark Folders ---

#[tauri::command]
pub async fn get_bookmark_folders(app: AppHandle, parent_id: Option<String>) -> Result<Vec<BookmarkFolder>, String> {
    let pool = get_pool("normal").await.ok_or("Database not initialized")?;
    crate::db::queries::get_bookmark_folders(&pool, parent_id.as_deref()).await.map_err(|e| e.to_string())
}

#[tauri::command]
pub async fn get_all_bookmark_folders(app: AppHandle) -> Result<Vec<BookmarkFolder>, String> {
    let pool = get_pool("normal").await.ok_or("Database not initialized")?;
    crate::db::queries::get_all_bookmark_folders(&pool).await.map_err(|e| e.to_string())
}

#[tauri::command]
pub async fn get_bookmark_folder(app: AppHandle, id: String) -> Result<Option<BookmarkFolder>, String> {
    let pool = get_pool("normal").await.ok_or("Database not initialized")?;
    crate::db::queries::get_bookmark_folder(&pool, &id).await.map_err(|e| e.to_string())
}

#[tauri::command]
pub async fn create_bookmark_folder(app: AppHandle, title: String, parent_id: Option<String>, order_index: Option<i64>) -> Result<BookmarkFolder, String> {
    let pool = get_pool("normal").await.ok_or("Database not initialized")?;

    let order = if let Some(idx) = order_index {
        idx
    } else {
        let folders = crate::db::queries::get_bookmark_folders(&pool, parent_id.as_deref()).await.map_err(|e| e.to_string())?;
        folders.len() as i64
    };

    let params = CreateBookmarkFolderParams {
        id: Uuid::new_v4().to_string(),
        title,
        parent_id,
        order_index: order,
    };

    crate::db::queries::create_bookmark_folder(&pool, params).await.map_err(|e| e.to_string())
}

#[tauri::command]
pub async fn update_bookmark_folder(app: AppHandle, id: String, title: Option<String>, parent_id: Option<Option<String>>, order_index: Option<i64>) -> Result<Option<BookmarkFolder>, String> {
    let pool = get_pool("normal").await.ok_or("Database not initialized")?;
    let parent_id = parent_id.as_ref().map(|parent| parent.as_deref());
    crate::db::queries::update_bookmark_folder(&pool, &id, title.as_deref(), parent_id, order_index).await.map_err(|e| e.to_string())
}

#[tauri::command]
pub async fn delete_bookmark_folder(app: AppHandle, id: String) -> Result<bool, String> {
    let pool = get_pool("normal").await.ok_or("Database not initialized")?;
    crate::db::queries::delete_bookmark_folder(&pool, &id).await.map_err(|e| e.to_string())
}