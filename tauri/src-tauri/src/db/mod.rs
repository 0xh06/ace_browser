// ============================================================================
// ACE Browser - Database Layer (SQLx + SQLite)
// ============================================================================

pub mod models;
pub mod queries;
pub mod pool;

use crate::contracts::*;
use sqlx::{
    SqlitePool,
    sqlite::{SqliteConnectOptions, SqliteJournalMode, SqlitePoolOptions, SqliteSynchronous},
};
use std::path::{Path, PathBuf};
use crate::AppHandle;
use tauri::Manager;

pub use pool::*;
pub use queries::*;

fn sqlite_options(db_path: &Path) -> SqliteConnectOptions {
    SqliteConnectOptions::new()
        .filename(db_path)
        .create_if_missing(true)
        .foreign_keys(true)
        .journal_mode(SqliteJournalMode::Wal)
        .synchronous(SqliteSynchronous::Normal)
        .pragma("cache_size", "-32768")
        .pragma("temp_store", "MEMORY")
        .pragma("mmap_size", "268435456")
}

/// Initialize database connection pool
pub async fn init_db(app_handle: &AppHandle) -> Result<SqlitePool, sqlx::Error> {
    let app_dir = app_handle
        .path()
        .app_data_dir()
        .expect("Failed to get app data directory");

    std::fs::create_dir_all(&app_dir).expect("Failed to create app data directory");

    let db_path = app_dir.join("ace.db");

    let pool = SqlitePoolOptions::new()
        .max_connections(5)
        .connect_with(sqlite_options(&db_path))
        .await?;

    // Run migrations
    sqlx::migrate!("./migrations").run(&pool).await?;

    Ok(pool)
}

/// Get database path for a specific profile (normal/private)
pub fn get_profile_db_path(app_handle: &AppHandle, profile: &str) -> PathBuf {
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
pub async fn init_profile_db(app_handle: &AppHandle, profile: &str) -> Result<SqlitePool, sqlx::Error> {
    let db_path = get_profile_db_path(app_handle, profile);

    let pool = SqlitePoolOptions::new()
        .max_connections(3)
        .connect_with(sqlite_options(&db_path))
        .await?;

    sqlx::migrate!("./migrations").run(&pool).await?;

    Ok(pool)
}