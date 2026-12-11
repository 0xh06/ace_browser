// ============================================================================
// ACE Browser - Database Queries (SQLx)
// All queries are compile-time checked against the schema
// ============================================================================

use crate::contracts::*;
use crate::db::models::*;
use crate::db::pool::get_pool;
use sqlx::{query, query_as, query_scalar, SqlitePool};
use std::collections::HashMap;
use uuid::Uuid;

// ============================================================================
// SETTINGS
// ============================================================================

pub async fn get_setting(pool: &SqlitePool, key: &str) -> Result<Option<String>, sqlx::Error> {
    query_scalar!("SELECT value FROM settings WHERE key = ?", key)
        .fetch_optional(pool)
        .await
}

pub async fn set_setting(pool: &SqlitePool, key: &str, value: &str) -> Result<(), sqlx::Error> {
    query!(
        "INSERT INTO settings (key, value) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value = ?",
        key,
        value,
        value
    )
    .execute(pool)
    .await?;
    Ok(())
}

pub async fn get_all_settings(pool: &SqlitePool) -> Result<Vec<SettingsRow>, sqlx::Error> {
    query_as!(SettingsRow, "SELECT key, value FROM settings ORDER BY key")
        .fetch_all(pool)
        .await
}

// ============================================================================
// BOOKMARKS
// ============================================================================

pub async fn get_bookmarks(pool: &SqlitePool, folder_id: Option<&str>) -> Result<Vec<Bookmark>, sqlx::Error> {
    let rows = if let Some(fid) = folder_id {
        query_as!(BookmarkRow, "SELECT id, title, url, folder_id, order_index, created_at FROM bookmarks WHERE folder_id = ? ORDER BY order_index", fid)
            .fetch_all(pool)
            .await?
    } else {
        query_as!(BookmarkRow, "SELECT id, title, url, folder_id, order_index, created_at FROM bookmarks WHERE folder_id IS NULL ORDER BY order_index")
            .fetch_all(pool)
            .await?
    };
    Ok(rows.into_iter().map(Into::into).collect())
}

pub async fn get_bookmark(pool: &SqlitePool, id: &str) -> Result<Option<Bookmark>, sqlx::Error> {
    query_as!(BookmarkRow, "SELECT id, title, url, folder_id, order_index, created_at FROM bookmarks WHERE id = ?", id)
        .fetch_optional(pool)
        .await
        .map(|r| r.map(Into::into))
}

pub async fn create_bookmark(pool: &SqlitePool, params: CreateBookmarkParams) -> Result<Bookmark, sqlx::Error> {
    let created_at = chrono::Utc::now().timestamp_millis();
    query!(
        "INSERT INTO bookmarks (id, title, url, folder_id, order_index, created_at) VALUES (?, ?, ?, ?, ?, ?)",
        params.id,
        params.title,
        params.url,
        params.folder_id,
        params.order_index,
        created_at
    )
    .execute(pool)
    .await?;
    get_bookmark(pool, &params.id).await.map(|r| r.unwrap())
}

pub async fn update_bookmark(pool: &SqlitePool, id: &str, title: Option<&str>, url: Option<&str>, folder_id: Option<Option<&str>>, order_index: Option<i64>) -> Result<Option<Bookmark>, sqlx::Error> {
    let current = get_bookmark(pool, id).await?;
    if current.is_none() {
        return Ok(None);
    }
    let current = current.unwrap();

    let new_title = title.unwrap_or(&current.title);
    let new_url = url.unwrap_or(&current.url);
    let new_folder_id = folder_id.unwrap_or(current.folder_id.as_deref());
    let new_order = order_index.unwrap_or(current.order_index);

    query!(
        "UPDATE bookmarks SET title = ?, url = ?, folder_id = ?, order_index = ? WHERE id = ?",
        new_title,
        new_url,
        new_folder_id,
        new_order,
        id
    )
    .execute(pool)
    .await?;

    get_bookmark(pool, id).await
}

pub async fn delete_bookmark(pool: &SqlitePool, id: &str) -> Result<bool, sqlx::Error> {
    let result = query!("DELETE FROM bookmarks WHERE id = ?", id)
        .execute(pool)
        .await?;
    Ok(result.rows_affected() > 0)
}

pub async fn reorder_bookmarks(pool: &SqlitePool, bookmark_ids: &[String]) -> Result<(), sqlx::Error> {
    let mut tx = pool.begin().await?;
    for (index, id) in bookmark_ids.iter().enumerate() {
        let order_index = index as i64;
        query!("UPDATE bookmarks SET order_index = ? WHERE id = ?", order_index, id)
            .execute(&mut *tx)
            .await?;
    }
    tx.commit().await?;
    Ok(())
}

// --- Bookmark Folders ---

pub async fn get_bookmark_folders(pool: &SqlitePool, parent_id: Option<&str>) -> Result<Vec<BookmarkFolder>, sqlx::Error> {
    let rows = if let Some(pid) = parent_id {
        query_as!(BookmarkFolderRow, "SELECT id, title, parent_id, order_index, created_at FROM bookmark_folders WHERE parent_id = ? ORDER BY order_index", pid)
            .fetch_all(pool)
            .await?
    } else {
        query_as!(BookmarkFolderRow, "SELECT id, title, parent_id, order_index, created_at FROM bookmark_folders WHERE parent_id IS NULL ORDER BY order_index")
            .fetch_all(pool)
            .await?
    };
    Ok(rows.into_iter().map(Into::into).collect())
}

pub async fn get_all_bookmark_folders(pool: &SqlitePool) -> Result<Vec<BookmarkFolder>, sqlx::Error> {
    query_as!(BookmarkFolderRow, "SELECT id, title, parent_id, order_index, created_at FROM bookmark_folders ORDER BY order_index")
        .fetch_all(pool)
        .await
        .map(|r| r.into_iter().map(Into::into).collect())
}

pub async fn get_bookmark_folder(pool: &SqlitePool, id: &str) -> Result<Option<BookmarkFolder>, sqlx::Error> {
    query_as!(BookmarkFolderRow, "SELECT id, title, parent_id, order_index, created_at FROM bookmark_folders WHERE id = ?", id)
        .fetch_optional(pool)
        .await
        .map(|r| r.map(Into::into))
}

pub async fn create_bookmark_folder(pool: &SqlitePool, params: CreateBookmarkFolderParams) -> Result<BookmarkFolder, sqlx::Error> {
    let created_at = chrono::Utc::now().timestamp_millis();
    query!(
        "INSERT INTO bookmark_folders (id, title, parent_id, order_index, created_at) VALUES (?, ?, ?, ?, ?)",
        params.id,
        params.title,
        params.parent_id,
        params.order_index,
        created_at
    )
    .execute(pool)
    .await?;
    get_bookmark_folder(pool, &params.id).await.map(|r| r.unwrap())
}

pub async fn update_bookmark_folder(pool: &SqlitePool, id: &str, title: Option<&str>, parent_id: Option<Option<&str>>, order_index: Option<i64>) -> Result<Option<BookmarkFolder>, sqlx::Error> {
    let current = get_bookmark_folder(pool, id).await?;
    if current.is_none() {
        return Ok(None);
    }
    let current = current.unwrap();

    let new_title = title.unwrap_or(&current.title);
    let new_parent_id = parent_id.unwrap_or(current.parent_id.as_deref());
    let new_order = order_index.unwrap_or(current.order_index);

    query!(
        "UPDATE bookmark_folders SET title = ?, parent_id = ?, order_index = ? WHERE id = ?",
        new_title,
        new_parent_id,
        new_order,
        id
    )
    .execute(pool)
    .await?;

    get_bookmark_folder(pool, id).await
}

pub async fn delete_bookmark_folder(pool: &SqlitePool, id: &str) -> Result<bool, sqlx::Error> {
    let result = query!("DELETE FROM bookmark_folders WHERE id = ?", id)
        .execute(pool)
        .await?;
    Ok(result.rows_affected() > 0)
}

// ============================================================================
// HISTORY
// ============================================================================

pub async fn get_history(pool: &SqlitePool, limit: i64, offset: i64, window_type: Option<WindowType>) -> Result<Vec<HistoryEntry>, sqlx::Error> {
    let window_str = window_type.map(|w| match w { WindowType::Private => "private", _ => "normal" }).unwrap_or("normal");

    let rows = query_as!(
        HistoryRow,
        "SELECT id, title, url, last_visited_at, visit_count, window_type FROM history WHERE window_type = ? ORDER BY last_visited_at DESC LIMIT ? OFFSET ?",
        window_str,
        limit,
        offset
    )
    .fetch_all(pool)
    .await?;
    Ok(rows.into_iter().map(Into::into).collect())
}

pub async fn add_history_entry(pool: &SqlitePool, params: CreateHistoryParams) -> Result<HistoryEntry, sqlx::Error> {
    let window_type = match params.window_type { WindowType::Private => "private", _ => "normal" };
    // Try to update existing entry first
    let existing = query_as!(HistoryRow, "SELECT id, title, url, last_visited_at, visit_count, window_type FROM history WHERE url = ? AND window_type = ?",
        params.url,
        window_type
    )
    .fetch_optional(pool)
    .await?;

    if let Some(row) = existing {
        let new_count = row.visit_count + 1;
        query!(
            "UPDATE history SET title = ?, last_visited_at = ?, visit_count = ? WHERE id = ?",
            params.title,
            params.visited_at,
            new_count,
            row.id
        )
        .execute(pool)
        .await?;
        get_history_entry(pool, &row.id).await.map(|r| r.unwrap())
    } else {
        query!(
            "INSERT INTO history (id, title, url, last_visited_at, visit_count, window_type) VALUES (?, ?, ?, ?, 1, ?)",
            params.id,
            params.title,
            params.url,
            params.visited_at,
            window_type
        )
        .execute(pool)
        .await?;
        get_history_entry(pool, &params.id).await.map(|r| r.unwrap())
    }
}

pub async fn get_history_entry(pool: &SqlitePool, id: &str) -> Result<Option<HistoryEntry>, sqlx::Error> {
    query_as!(HistoryRow, "SELECT id, title, url, last_visited_at, visit_count, window_type FROM history WHERE id = ?", id)
        .fetch_optional(pool)
        .await
        .map(|r| r.map(Into::into))
}

pub async fn delete_history_entry(pool: &SqlitePool, id: &str) -> Result<bool, sqlx::Error> {
    let result = query!("DELETE FROM history WHERE id = ?", id)
        .execute(pool)
        .await?;
    Ok(result.rows_affected() > 0)
}

pub async fn clear_history(pool: &SqlitePool, window_type: Option<WindowType>) -> Result<u64, sqlx::Error> {
    let window_str = window_type.map(|w| match w { WindowType::Private => "private", _ => "normal" });
    let result = if let Some(ws) = window_str {
        query!("DELETE FROM history WHERE window_type = ?", ws)
            .execute(pool)
            .await?
    } else {
        query!("DELETE FROM history")
            .execute(pool)
            .await?
    };
    Ok(result.rows_affected())
}

pub async fn search_history(pool: &SqlitePool, query_str: &str, limit: i64, window_type: Option<WindowType>) -> Result<Vec<HistoryEntry>, sqlx::Error> {
    let window_str = window_type.map(|w| match w { WindowType::Private => "private", _ => "normal" }).unwrap_or("normal");
    let pattern = format!("%{}%", query_str);

    let rows = query_as!(
        HistoryRow,
        "SELECT id, title, url, last_visited_at, visit_count, window_type FROM history WHERE window_type = ? AND (title LIKE ? OR url LIKE ?) ORDER BY last_visited_at DESC LIMIT ?",
        window_str,
        pattern,
        pattern,
        limit
    )
    .fetch_all(pool)
    .await?;
    Ok(rows.into_iter().map(Into::into).collect())
}

// ============================================================================
// DOWNLOADS
// ============================================================================

pub async fn get_downloads(pool: &SqlitePool, window_type: Option<WindowType>) -> Result<Vec<DownloadEntry>, sqlx::Error> {
    let window_str = window_type.map(|w| match w { WindowType::Private => "private", _ => "normal" }).unwrap_or("normal");

    let rows = query_as!(
        DownloadRow,
        "SELECT id, filename, path, url, referrer, mime_type, received_bytes, total_bytes, state, start_time, end_time, error, window_type FROM downloads WHERE window_type = ? ORDER BY start_time DESC",
        window_str
    )
    .fetch_all(pool)
    .await?;
    Ok(rows.into_iter().map(Into::into).collect())
}

pub async fn get_download(pool: &SqlitePool, id: &str) -> Result<Option<DownloadEntry>, sqlx::Error> {
    query_as!(DownloadRow, "SELECT id, filename, path, url, referrer, mime_type, received_bytes, total_bytes, state, start_time, end_time, error, window_type FROM downloads WHERE id = ?", id)
        .fetch_optional(pool)
        .await
        .map(|r| r.map(Into::into))
}

pub async fn create_download(pool: &SqlitePool, params: CreateDownloadParams) -> Result<DownloadEntry, sqlx::Error> {
    let start_time = chrono::Utc::now().timestamp_millis();
    let window_type = match params.window_type { WindowType::Private => "private", _ => "normal" };
    query!(
        "INSERT INTO downloads (id, filename, path, url, referrer, mime_type, received_bytes, total_bytes, state, start_time, window_type) VALUES (?, ?, ?, ?, ?, ?, 0, ?, 'progressing', ?, ?)",
        params.id,
        params.filename,
        params.path,
        params.url,
        params.referrer,
        params.mime_type,
        params.total_bytes,
        start_time,
        window_type
    )
    .execute(pool)
    .await?;
    get_download(pool, &params.id).await.map(|r| r.unwrap())
}

pub async fn update_download_progress(pool: &SqlitePool, id: &str, received_bytes: i64, total_bytes: Option<i64>) -> Result<Option<DownloadEntry>, sqlx::Error> {
    if let Some(total) = total_bytes {
        query!(
            "UPDATE downloads SET received_bytes = ?, total_bytes = ? WHERE id = ?",
            received_bytes,
            total,
            id
        )
        .execute(pool)
        .await?;
    } else {
        query!(
            "UPDATE downloads SET received_bytes = ? WHERE id = ?",
            received_bytes,
            id
        )
        .execute(pool)
        .await?;
    }
    get_download(pool, id).await
}

pub async fn complete_download(pool: &SqlitePool, id: &str, path: Option<&str>) -> Result<Option<DownloadEntry>, sqlx::Error> {
    let now = chrono::Utc::now().timestamp_millis();
    if let Some(p) = path {
        query!(
            "UPDATE downloads SET state = 'completed', end_time = ?, path = ? WHERE id = ?",
            now,
            p,
            id
        )
        .execute(pool)
        .await?;
    } else {
        query!(
            "UPDATE downloads SET state = 'completed', end_time = ? WHERE id = ?",
            now,
            id
        )
        .execute(pool)
        .await?;
    }
    get_download(pool, id).await
}

pub async fn cancel_download(pool: &SqlitePool, id: &str) -> Result<Option<DownloadEntry>, sqlx::Error> {
    let now = chrono::Utc::now().timestamp_millis();
    query!(
        "UPDATE downloads SET state = 'cancelled', end_time = ? WHERE id = ?",
        now,
        id
    )
    .execute(pool)
    .await?;
    get_download(pool, id).await
}

pub async fn interrupt_download(pool: &SqlitePool, id: &str, error: &str) -> Result<Option<DownloadEntry>, sqlx::Error> {
    let now = chrono::Utc::now().timestamp_millis();
    query!(
        "UPDATE downloads SET state = 'interrupted', end_time = ?, error = ? WHERE id = ?",
        now,
        error,
        id
    )
    .execute(pool)
    .await?;
    get_download(pool, id).await
}

pub async fn delete_download(pool: &SqlitePool, id: &str) -> Result<bool, sqlx::Error> {
    let result = query!("DELETE FROM downloads WHERE id = ?", id)
        .execute(pool)
        .await?;
    Ok(result.rows_affected() > 0)
}

pub async fn clear_downloads(pool: &SqlitePool, window_type: Option<WindowType>) -> Result<u64, sqlx::Error> {
    let window_str = window_type.map(|w| match w { WindowType::Private => "private", _ => "normal" });
    let result = if let Some(ws) = window_str {
        query!("DELETE FROM downloads WHERE window_type = ?", ws)
            .execute(pool)
            .await?
    } else {
        query!("DELETE FROM downloads")
            .execute(pool)
            .await?
    };
    Ok(result.rows_affected())
}

// ============================================================================
// PASSWORDS
// ============================================================================

pub async fn get_passwords(pool: &SqlitePool) -> Result<Vec<PasswordEntry>, sqlx::Error> {
    let rows = query_as!(PasswordRow, "SELECT id, origin, username, password, created_at, updated_at FROM passwords ORDER BY origin")
        .fetch_all(pool)
        .await?;
    Ok(rows.into_iter().map(Into::into).collect())
}

pub async fn get_password(pool: &SqlitePool, id: &str) -> Result<Option<PasswordRow>, sqlx::Error> {
    query_as!(PasswordRow, "SELECT id, origin, username, password, created_at, updated_at FROM passwords WHERE id = ?", id)
        .fetch_optional(pool)
        .await
}

pub async fn get_password_by_origin(pool: &SqlitePool, origin: &str, username: &str) -> Result<Option<PasswordRow>, sqlx::Error> {
    query_as!(PasswordRow, "SELECT id, origin, username, password, created_at, updated_at FROM passwords WHERE origin = ? AND username = ?", origin, username)
        .fetch_optional(pool)
        .await
}

pub async fn create_password(pool: &SqlitePool, params: CreatePasswordParams) -> Result<PasswordEntry, sqlx::Error> {
    let now = chrono::Utc::now().timestamp_millis();
    query!(
        "INSERT INTO passwords (id, origin, username, password, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?)",
        params.id,
        params.origin,
        params.username,
        params.password,
        now,
        now
    )
    .execute(pool)
    .await?;
    let row = get_password(pool, &params.id).await?;
    Ok(row.unwrap().into())
}

pub async fn update_password(pool: &SqlitePool, id: &str, password: &str) -> Result<Option<PasswordEntry>, sqlx::Error> {
    let now = chrono::Utc::now().timestamp_millis();
    query!(
        "UPDATE passwords SET password = ?, updated_at = ? WHERE id = ?",
        password,
        now,
        id
    )
    .execute(pool)
    .await?;
    get_password(pool, id).await.map(|r| r.map(Into::into))
}

pub async fn delete_password(pool: &SqlitePool, id: &str) -> Result<bool, sqlx::Error> {
    let result = query!("DELETE FROM passwords WHERE id = ?", id)
        .execute(pool)
        .await?;
    Ok(result.rows_affected() > 0)
}

// ============================================================================
// EXTENSIONS
// ============================================================================

pub async fn get_extensions(pool: &SqlitePool) -> Result<Vec<ExtensionEntry>, sqlx::Error> {
    let rows = query_as!(ExtensionRow, "SELECT id, name, version, path, enabled, manifest, permissions, created_at, updated_at FROM extensions ORDER BY name")
        .fetch_all(pool)
        .await?;
    Ok(rows.into_iter().map(Into::into).collect())
}

pub async fn get_extension(pool: &SqlitePool, id: &str) -> Result<Option<ExtensionEntry>, sqlx::Error> {
    query_as!(ExtensionRow, "SELECT id, name, version, path, enabled, manifest, permissions, created_at, updated_at FROM extensions WHERE id = ?", id)
        .fetch_optional(pool)
        .await
        .map(|r| r.map(Into::into))
}

pub async fn create_extension(pool: &SqlitePool, params: CreateExtensionParams) -> Result<ExtensionEntry, sqlx::Error> {
    let now = chrono::Utc::now().timestamp_millis();
    let enabled = params.enabled as i64;
    query!(
        "INSERT INTO extensions (id, name, version, path, enabled, manifest, permissions, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)",
        params.id,
        params.name,
        params.version,
        params.path,
        enabled,
        params.manifest,
        params.permissions,
        now,
        now
    )
    .execute(pool)
    .await?;
    get_extension(pool, &params.id).await.map(|r| r.unwrap())
}

pub async fn update_extension(pool: &SqlitePool, id: &str, enabled: Option<bool>, manifest: Option<&str>, permissions: Option<&str>) -> Result<Option<ExtensionEntry>, sqlx::Error> {
    let current = get_extension(pool, id).await?;
    if current.is_none() {
        return Ok(None);
    }

    let mut query_parts = vec!["UPDATE extensions SET updated_at = ?".to_string()];
    let mut bindings: Vec<Box<dyn sqlx::Encode<'_, sqlx::Sqlite> + Send + Sync>> = vec![Box::new(chrono::Utc::now().timestamp_millis())];

    if let Some(e) = enabled {
        query_parts.push("enabled = ?".to_string());
        bindings.push(Box::new(e as i32));
    }
    if let Some(m) = manifest {
        query_parts.push("manifest = ?".to_string());
        bindings.push(Box::new(m.to_string()));
    }
    if let Some(p) = permissions {
        query_parts.push("permissions = ?".to_string());
        bindings.push(Box::new(p.to_string()));
    }

    query_parts.push("WHERE id = ?".to_string());
    bindings.push(Box::new(id.to_string()));

    // This is a bit tricky with dynamic queries - use a simpler approach
    let enabled_val = enabled.map(|e| e as i32);
    let updated_at = chrono::Utc::now().timestamp_millis();
    query!(
        "UPDATE extensions SET enabled = COALESCE(?, enabled), manifest = COALESCE(?, manifest), permissions = COALESCE(?, permissions), updated_at = ? WHERE id = ?",
        enabled_val,
        manifest,
        permissions,
        updated_at,
        id
    )
    .execute(pool)
    .await?;

    get_extension(pool, id).await
}

pub async fn delete_extension(pool: &SqlitePool, id: &str) -> Result<bool, sqlx::Error> {
    let result = query!("DELETE FROM extensions WHERE id = ?", id)
        .execute(pool)
        .await?;
    Ok(result.rows_affected() > 0)
}

// ============================================================================
// SHORTCUTS
// ============================================================================

pub async fn get_shortcuts(pool: &SqlitePool) -> Result<Vec<ShortcutEntry>, sqlx::Error> {
    let rows = query_as!(ShortcutRow, "SELECT id, title, url, icon, order_index, created_at, updated_at FROM shortcuts ORDER BY order_index")
        .fetch_all(pool)
        .await?;
    Ok(rows.into_iter().map(Into::into).collect())
}

pub async fn get_shortcut(pool: &SqlitePool, id: &str) -> Result<Option<ShortcutEntry>, sqlx::Error> {
    query_as!(ShortcutRow, "SELECT id, title, url, icon, order_index, created_at, updated_at FROM shortcuts WHERE id = ?", id)
        .fetch_optional(pool)
        .await
        .map(|r| r.map(Into::into))
}

pub async fn create_shortcut(pool: &SqlitePool, params: CreateShortcutParams) -> Result<ShortcutEntry, sqlx::Error> {
    let now = chrono::Utc::now().timestamp_millis();
    query!(
        "INSERT INTO shortcuts (id, title, url, icon, order_index, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?)",
        params.id,
        params.title,
        params.url,
        params.icon,
        params.order_index,
        now,
        now
    )
    .execute(pool)
    .await?;
    get_shortcut(pool, &params.id).await.map(|r| r.unwrap())
}

pub async fn update_shortcut(pool: &SqlitePool, id: &str, title: Option<&str>, url: Option<&str>, icon: Option<Option<&str>>, order_index: Option<i64>) -> Result<Option<ShortcutEntry>, sqlx::Error> {
    let current = get_shortcut(pool, id).await?;
    if current.is_none() {
        return Ok(None);
    }
    let current = current.unwrap();

    let new_title = title.unwrap_or(&current.title);
    let new_url = url.unwrap_or(&current.url);
    let new_icon = icon.unwrap_or(current.icon.as_deref());
    let new_order = order_index.unwrap_or(current.order_index);
    let updated_at = chrono::Utc::now().timestamp_millis();

    query!(
        "UPDATE shortcuts SET title = ?, url = ?, icon = ?, order_index = ?, updated_at = ? WHERE id = ?",
        new_title,
        new_url,
        new_icon,
        new_order,
        updated_at,
        id
    )
    .execute(pool)
    .await?;

    get_shortcut(pool, id).await
}

pub async fn delete_shortcut(pool: &SqlitePool, id: &str) -> Result<bool, sqlx::Error> {
    let result = query!("DELETE FROM shortcuts WHERE id = ?", id)
        .execute(pool)
        .await?;
    Ok(result.rows_affected() > 0)
}

pub async fn reorder_shortcuts(pool: &SqlitePool, shortcut_ids: &[String]) -> Result<(), sqlx::Error> {
    let mut tx = pool.begin().await?;
    for (index, id) in shortcut_ids.iter().enumerate() {
        let order_index = index as i64;
        let updated_at = chrono::Utc::now().timestamp_millis();
        query!("UPDATE shortcuts SET order_index = ?, updated_at = ? WHERE id = ?", order_index, updated_at, id)
            .execute(&mut *tx)
            .await?;
    }
    tx.commit().await?;
    Ok(())
}

// ============================================================================
// TAB GROUPS
// ============================================================================

pub async fn get_tab_groups(pool: &SqlitePool, window_id: &str) -> Result<Vec<TabGroup>, sqlx::Error> {
    let rows = query_as!(TabGroupRow, "SELECT id, title, color, collapsed, tab_ids, window_id, created_at, updated_at FROM tab_groups WHERE window_id = ? ORDER BY created_at", window_id)
        .fetch_all(pool)
        .await?;
    Ok(rows.into_iter().map(Into::into).collect())
}

pub async fn get_all_tab_groups_db(pool: &SqlitePool) -> Result<Vec<TabGroup>, sqlx::Error> {
    let rows = query_as!(TabGroupRow, "SELECT id, title, color, collapsed, tab_ids, window_id, created_at, updated_at FROM tab_groups ORDER BY created_at")
        .fetch_all(pool)
        .await?;
    Ok(rows.into_iter().map(Into::into).collect())
}

pub async fn get_tab_group(pool: &SqlitePool, id: &str) -> Result<Option<TabGroup>, sqlx::Error> {
    query_as!(TabGroupRow, "SELECT id, title, color, collapsed, tab_ids, window_id, created_at, updated_at FROM tab_groups WHERE id = ?", id)
        .fetch_optional(pool)
        .await
        .map(|r| r.map(Into::into))
}

pub async fn create_tab_group(pool: &SqlitePool, params: CreateTabGroupParams) -> Result<TabGroup, sqlx::Error> {
    let now = chrono::Utc::now().timestamp_millis();
    let collapsed = params.collapsed as i64;
    query!(
        "INSERT INTO tab_groups (id, title, color, collapsed, tab_ids, window_id, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?)",
        params.id,
        params.title,
        params.color,
        collapsed,
        params.tab_ids,
        params.window_id,
        now,
        now
    )
    .execute(pool)
    .await?;
    get_tab_group(pool, &params.id).await.map(|r| r.unwrap())
}

pub async fn update_tab_group(pool: &SqlitePool, id: &str, title: Option<&str>, color: Option<&str>, collapsed: Option<bool>, tab_ids: Option<&str>) -> Result<Option<TabGroup>, sqlx::Error> {
    let current = get_tab_group(pool, id).await?;
    if current.is_none() {
        return Ok(None);
    }
    let current = current.unwrap();

    let new_title = title.unwrap_or(&current.title);
    let new_color = color.unwrap_or(&current.color);
    let new_collapsed = collapsed.unwrap_or(current.collapsed);
    let new_tab_ids = tab_ids
        .map(str::to_owned)
        .unwrap_or_else(|| serde_json::to_string(&current.tab_ids).unwrap_or_default());
    let collapsed = new_collapsed as i64;
    let updated_at = chrono::Utc::now().timestamp_millis();

    query!(
        "UPDATE tab_groups SET title = ?, color = ?, collapsed = ?, tab_ids = ?, updated_at = ? WHERE id = ?",
        new_title,
        new_color,
        collapsed,
        new_tab_ids,
        updated_at,
        id
    )
    .execute(pool)
    .await?;

    get_tab_group(pool, id).await
}

pub async fn delete_tab_group(pool: &SqlitePool, id: &str) -> Result<bool, sqlx::Error> {
    let result = query!("DELETE FROM tab_groups WHERE id = ?", id)
        .execute(pool)
        .await?;
    Ok(result.rows_affected() > 0)
}

// ============================================================================
// RECENTLY CLOSED TABS
// ============================================================================

pub async fn get_recently_closed_tabs(pool: &SqlitePool, limit: i64, window_type: Option<WindowType>) -> Result<Vec<RecentlyClosedTab>, sqlx::Error> {
    let window_str = window_type.map(|w| match w { WindowType::Private => "private", _ => "normal" }).unwrap_or("normal");

    let rows = query_as!(
        RecentlyClosedTabRow,
        "SELECT id, title, url, favicon, group_id, closed_at, window_type FROM recently_closed_tabs WHERE window_type = ? ORDER BY closed_at DESC LIMIT ?",
        window_str,
        limit
    )
    .fetch_all(pool)
    .await?;
    Ok(rows.into_iter().map(Into::into).collect())
}

pub async fn add_recently_closed_tab(pool: &SqlitePool, params: CreateRecentlyClosedTabParams) -> Result<RecentlyClosedTab, sqlx::Error> {
    let window_type = match params.window_type { WindowType::Private => "private", _ => "normal" };
    query!(
        "INSERT INTO recently_closed_tabs (id, title, url, favicon, group_id, closed_at, window_type) VALUES (?, ?, ?, ?, ?, ?, ?)",
        params.id,
        params.title,
        params.url,
        params.favicon,
        params.group_id,
        params.closed_at,
        window_type
    )
    .execute(pool)
    .await?;

    // Enforce limit (keep only last 50)
    query!(
        "DELETE FROM recently_closed_tabs WHERE window_type = ? AND id NOT IN (SELECT id FROM recently_closed_tabs WHERE window_type = ? ORDER BY closed_at DESC LIMIT 50)",
        window_type,
        window_type
    )
    .execute(pool)
    .await?;

    // Fetch the created entry
    query_as!(RecentlyClosedTabRow, "SELECT id, title, url, favicon, group_id, closed_at, window_type FROM recently_closed_tabs WHERE id = ?", params.id)
        .fetch_one(pool)
        .await
        .map(Into::into)
}

pub async fn delete_recently_closed_tab(pool: &SqlitePool, id: &str) -> Result<bool, sqlx::Error> {
    let result = query!("DELETE FROM recently_closed_tabs WHERE id = ?", id)
        .execute(pool)
        .await?;
    Ok(result.rows_affected() > 0)
}

pub async fn clear_recently_closed_tabs(pool: &SqlitePool, window_type: Option<WindowType>) -> Result<u64, sqlx::Error> {
    let window_str = window_type.map(|w| match w { WindowType::Private => "private", _ => "normal" });
    let result = if let Some(ws) = window_str {
        query!("DELETE FROM recently_closed_tabs WHERE window_type = ?", ws)
            .execute(pool)
            .await?
    } else {
        query!("DELETE FROM recently_closed_tabs")
            .execute(pool)
            .await?
    };
    Ok(result.rows_affected())
}

// ============================================================================
// SESSIONS
// ============================================================================

/// Get all sessions from the database (internal query function)
pub async fn fetch_sessions(pool: &SqlitePool) -> Result<Vec<Session>, sqlx::Error> {
    let rows = query_as!(SessionRow, "SELECT id, data, created_at, updated_at FROM sessions ORDER BY updated_at DESC")
        .fetch_all(pool)
        .await?;
    Ok(rows.into_iter().map(Into::into).collect())
}

/// Get a session by ID from the database (internal query function)
pub async fn fetch_session_by_id(pool: &SqlitePool, id: &str) -> Result<Option<Session>, sqlx::Error> {
    query_as!(SessionRow, "SELECT id, data, created_at, updated_at FROM sessions WHERE id = ?", id)
        .fetch_optional(pool)
        .await
        .map(|r| r.map(Into::into))
}

/// Create a new session in the database (internal query function)
pub async fn create_session_record(pool: &SqlitePool, params: crate::db::models::CreateSessionParams) -> Result<Session, sqlx::Error> {
    let now = chrono::Utc::now().timestamp_millis();
    query!(
        "INSERT INTO sessions (id, data, created_at, updated_at) VALUES (?, ?, ?, ?)",
        params.id,
        params.data,
        now,
        now
    )
    .execute(pool)
    .await?;
    fetch_session_by_id(pool, &params.id).await.map(|r| r.unwrap())
}

/// Update a session in the database (internal query function)
pub async fn update_session_record(pool: &SqlitePool, id: &str, data: &str) -> Result<Option<Session>, sqlx::Error> {
    let now = chrono::Utc::now().timestamp_millis();
    let result = query!("UPDATE sessions SET data = ?, updated_at = ? WHERE id = ?", data, now, id)
        .execute(pool)
        .await?;
    if result.rows_affected() > 0 {
        fetch_session_by_id(pool, id).await
    } else {
        Ok(None)
    }
}

/// Delete a session from the database (internal query function)
pub async fn delete_session_record(pool: &SqlitePool, id: &str) -> Result<bool, sqlx::Error> {
    let result = query!("DELETE FROM sessions WHERE id = ?", id)
        .execute(pool)
        .await?;
    Ok(result.rows_affected() > 0)
}

// ============================================================================
// OAUTH TOKENS
// ============================================================================

pub async fn get_oauth_token(pool: &SqlitePool, provider: &str) -> Result<Option<OAuthToken>, sqlx::Error> {
    query_as!(OAuthTokenRow, "SELECT id, provider, access_token, refresh_token, expires_at, scope, user_id, user_email, user_name, user_picture, created_at, updated_at FROM oauth_tokens WHERE provider = ?", provider)
        .fetch_optional(pool)
        .await
        .map(|r| r.map(Into::into))
}

pub async fn get_all_oauth_tokens(pool: &SqlitePool) -> Result<Vec<OAuthToken>, sqlx::Error> {
    query_as!(OAuthTokenRow, "SELECT id, provider, access_token, refresh_token, expires_at, scope, user_id, user_email, user_name, user_picture, created_at, updated_at FROM oauth_tokens")
        .fetch_all(pool)
        .await
        .map(|r| r.into_iter().map(Into::into).collect())
}

pub async fn set_oauth_token(pool: &SqlitePool, params: CreateOAuthTokenParams) -> Result<OAuthToken, sqlx::Error> {
    let now = chrono::Utc::now().timestamp_millis();
    query!(
        "INSERT INTO oauth_tokens (id, provider, access_token, refresh_token, expires_at, scope, user_id, user_email, user_name, user_picture, created_at, updated_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
         ON CONFLICT(provider) DO UPDATE SET
           access_token = ?, refresh_token = ?, expires_at = ?, scope = ?, user_id = ?, user_email = ?, user_name = ?, user_picture = ?, updated_at = ?",
        params.id,
        params.provider,
        params.access_token,
        params.refresh_token,
        params.expires_at,
        params.scope,
        params.user_id,
        params.user_email,
        params.user_name,
        params.user_picture,
        now,
        now,
        params.access_token,
        params.refresh_token,
        params.expires_at,
        params.scope,
        params.user_id,
        params.user_email,
        params.user_name,
        params.user_picture,
        now
    )
    .execute(pool)
    .await?;
    get_oauth_token(pool, &params.provider).await.map(|r| r.unwrap())
}

pub async fn delete_oauth_token(pool: &SqlitePool, provider: &str) -> Result<bool, sqlx::Error> {
    let result = query!("DELETE FROM oauth_tokens WHERE provider = ?", provider)
        .execute(pool)
        .await?;
    Ok(result.rows_affected() > 0)
}

// ============================================================================
// SYNC METADATA
// ============================================================================

pub async fn get_sync_metadata(pool: &SqlitePool) -> Result<HashMap<String, String>, sqlx::Error> {
    let rows = query_as!(SyncMetadataRow, "SELECT key, value, updated_at FROM sync_metadata")
        .fetch_all(pool)
        .await?;
    let mut map = HashMap::new();
    for row in rows {
        map.insert(row.key, row.value);
    }
    Ok(map)
}

pub async fn set_sync_metadata(pool: &SqlitePool, key: &str, value: &str) -> Result<(), sqlx::Error> {
    let now = chrono::Utc::now().timestamp_millis();
    query!(
        "INSERT INTO sync_metadata (key, value, updated_at) VALUES (?, ?, ?) ON CONFLICT(key) DO UPDATE SET value = ?, updated_at = ?",
        key,
        value,
        now,
        value,
        now
    )
    .execute(pool)
    .await?;
    Ok(())
}

pub async fn delete_sync_metadata(pool: &SqlitePool, key: &str) -> Result<bool, sqlx::Error> {
    let result = query!("DELETE FROM sync_metadata WHERE key = ?", key)
        .execute(pool)
        .await?;
    Ok(result.rows_affected() > 0)
}

// ============================================================================
// PERMISSIONS
// ============================================================================

pub async fn get_permissions(pool: &SqlitePool, origin: Option<&str>) -> Result<Vec<PermissionEntry>, sqlx::Error> {
    let rows = if let Some(orig) = origin {
        query_as!(PermissionRow, "SELECT id, origin, permission, granted, created_at, updated_at FROM permissions WHERE origin = ?", orig)
            .fetch_all(pool)
            .await?
    } else {
        query_as!(PermissionRow, "SELECT id, origin, permission, granted, created_at, updated_at FROM permissions")
            .fetch_all(pool)
            .await?
    };
    Ok(rows.into_iter().map(Into::into).collect())
}

pub async fn get_permission(pool: &SqlitePool, origin: &str, permission: &str) -> Result<Option<PermissionEntry>, sqlx::Error> {
    query_as!(PermissionRow, "SELECT id, origin, permission, granted, created_at, updated_at FROM permissions WHERE origin = ? AND permission = ?", origin, permission)
        .fetch_optional(pool)
        .await
        .map(|r| r.map(Into::into))
}

pub async fn set_permission(pool: &SqlitePool, params: CreatePermissionParams) -> Result<PermissionEntry, sqlx::Error> {
    let now = chrono::Utc::now().timestamp_millis();
    let perm_str = match params.permission {
        PermissionType::Media => "media",
        PermissionType::Geolocation => "geolocation",
        PermissionType::Notifications => "notifications",
        PermissionType::ClipboardRead => "clipboard-read",
        PermissionType::ClipboardSanitizedWrite => "clipboard-sanitized-write",
    };
    let granted = params.granted as i64;
    query!(
        "INSERT INTO permissions (id, origin, permission, granted, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?) ON CONFLICT(origin, permission) DO UPDATE SET granted = ?, updated_at = ?",
        params.id,
        params.origin,
        perm_str,
        granted,
        now,
        now,
        granted,
        now
    )
    .execute(pool)
    .await?;

    query_as!(PermissionRow, "SELECT id, origin, permission, granted, created_at, updated_at FROM permissions WHERE origin = ? AND permission = ?", params.origin, perm_str)
        .fetch_one(pool)
        .await
        .map(Into::into)
}

pub async fn delete_permission(pool: &SqlitePool, origin: &str, permission: &str) -> Result<bool, sqlx::Error> {
    let result = query!("DELETE FROM permissions WHERE origin = ? AND permission = ?", origin, permission)
        .execute(pool)
        .await?;
    Ok(result.rows_affected() > 0)
}

pub async fn clear_origin_permissions(pool: &SqlitePool, origin: &str) -> Result<u64, sqlx::Error> {
    let result = query!("DELETE FROM permissions WHERE origin = ?", origin)
        .execute(pool)
        .await?;
    Ok(result.rows_affected())
}