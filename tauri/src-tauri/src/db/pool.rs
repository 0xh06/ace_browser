// ============================================================================
// ACE Browser - Database Connection Pool Management
// ============================================================================

use once_cell::sync::OnceCell;
use sqlx::SqlitePool;
use std::sync::Arc;
use tokio::sync::RwLock;

static MAIN_POOL: OnceCell<Arc<RwLock<Option<SqlitePool>>>> = OnceCell::new();
static PRIVATE_POOL: OnceCell<Arc<RwLock<Option<SqlitePool>>>> = OnceCell::new();

pub fn get_main_pool() -> Arc<RwLock<Option<SqlitePool>>> {
    MAIN_POOL.get_or_init(|| Arc::new(RwLock::new(None))).clone()
}

pub fn get_private_pool() -> Arc<RwLock<Option<SqlitePool>>> {
    PRIVATE_POOL.get_or_init(|| Arc::new(RwLock::new(None))).clone()
}

pub async fn set_main_pool(pool: SqlitePool) {
    let pool_ref = get_main_pool();
    *pool_ref.write().await = Some(pool);
}

pub async fn set_private_pool(pool: SqlitePool) {
    let pool_ref = get_private_pool();
    *pool_ref.write().await = Some(pool);
}

pub async fn get_main_pool_conn() -> Option<SqlitePool> {
    get_main_pool().read().await.clone()
}

pub async fn get_private_pool_conn() -> Option<SqlitePool> {
    get_private_pool().read().await.clone()
}

/// Get pool for a specific profile (normal or private)
pub async fn get_pool(profile: &str) -> Option<SqlitePool> {
    match profile {
        "private" => get_private_pool_conn().await,
        _ => get_main_pool_conn().await,
    }
}