// ============================================================================
// ACE Browser - Database Layer (SQLx + SQLite)
// ============================================================================

pub mod models;
pub mod queries;
pub mod pool;

use crate::contracts::*;
use sqlx::{SqlitePool, sqlite::SqlitePoolOptions};
use std::path::PathBuf;
use tauri::Manager;

pub use pool::*;
pub use queries::*;

/// Initialize database connection pool
pub async fn init_db(app_handle: &tauri::AppHandle) -> Result<SqlitePool, sqlx::Error> {
    let app_dir = app_handle
        .path()
        .app_data_dir()
        .expect("Failed to get app data directory");

    std::fs::create_dir_all(&app_dir).expect("Failed to create app data directory");

    let db_path = app_dir.join("ace.db");
    let db_url = format!("sqlite://{}?mode=rwc", db_path.display());

    let pool = SqlitePoolOptions::new()
        .max_connections(5)
        .connect(&db_url)
        .await?;

    // Run migrations
    sqlx::migrate!("./migrations").run(&pool).await?;

    Ok(pool)
}

/// Get database path for a specific profile (normal/private)
pub fn get_profile_db_path(app_handle: &tauri::AppHandle, profile: &str) -> PathBuf {
    let app_dir = app_handle
        .path()
        .app_data_dir()
        .expect("Failed to get app data directory");

    if profile == "private" {
        app_dir.join("ace-private.db")
    } else {
        app_dir.join("ace.db")
    }
}

/// Initialize a profile-specific database
pub async fn init_profile_db(app_handle: &tauri::AppHandle, profile: &str) -> Result<SqlitePool, sqlx::Error> {
    let db_path = get_profile_db_path(app_handle, profile);
    let db_url = format!("sqlite://{}?mode=rwc", db_path.display());

    let pool = SqlitePoolOptions::new()
        .max_connections(3)
        .connect(&db_url)
        .await?;

    sqlx::migrate!("./migrations").run(&pool).await?;

    Ok(pool)
}