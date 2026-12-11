// ============================================================================
// ACE Browser - Database Models (SQLx)
// Maps directly to contracts.rs and migrations
// ============================================================================

use crate::contracts::*;
use serde::{Deserialize, Serialize};
use sqlx::FromRow;

// --- Settings ---

#[derive(Debug, Clone, FromRow, Serialize, Deserialize)]
pub struct SettingsRow {
    pub key: String,
    pub value: String,
}

// --- Bookmarks ---

#[derive(Debug, Clone, FromRow, Serialize, Deserialize)]
pub struct BookmarkRow {
    pub id: String,
    pub title: String,
    pub url: String,
    pub folder_id: Option<String>,
    pub order_index: i64,
    pub created_at: i64,
}

#[derive(Debug, Clone, FromRow, Serialize, Deserialize)]
pub struct BookmarkFolderRow {
    pub id: String,
    pub title: String,
    pub parent_id: Option<String>,
    pub order_index: i64,
    pub created_at: i64,
}

// --- History ---

#[derive(Debug, Clone, FromRow, Serialize, Deserialize)]
pub struct HistoryRow {
    pub id: String,
    pub title: String,
    pub url: String,
    pub last_visited_at: i64,
    pub visit_count: i64,
    pub window_type: String,
}

// --- Downloads ---

#[derive(Debug, Clone, FromRow, Serialize, Deserialize)]
pub struct DownloadRow {
    pub id: String,
    pub filename: String,
    pub path: String,
    pub url: String,
    pub referrer: Option<String>,
    pub mime_type: Option<String>,
    pub received_bytes: i64,
    pub total_bytes: i64,
    pub state: String,
    pub start_time: i64,
    pub end_time: Option<i64>,
    pub error: Option<String>,
    pub window_type: String,
}

// --- Passwords ---

#[derive(Debug, Clone, FromRow, Serialize, Deserialize)]
pub struct PasswordRow {
    pub id: String,
    pub origin: String,
    pub username: String,
    pub password: String, // base64 encrypted
    pub created_at: i64,
    pub updated_at: i64,
}

// --- Extensions ---

#[derive(Debug, Clone, FromRow, Serialize, Deserialize)]
pub struct ExtensionRow {
    pub id: String,
    pub name: String,
    pub version: String,
    pub path: String,
    pub enabled: i64,
    pub manifest: Option<String>, // JSON
    pub permissions: Option<String>, // JSON array
    pub created_at: i64,
    pub updated_at: i64,
}

// --- Shortcuts ---

#[derive(Debug, Clone, FromRow, Serialize, Deserialize)]
pub struct ShortcutRow {
    pub id: String,
    pub title: String,
    pub url: String,
    pub icon: Option<String>,
    pub order_index: i64,
    pub created_at: i64,
    pub updated_at: i64,
}

// --- Tab Groups ---

#[derive(Debug, Clone, FromRow, Serialize, Deserialize)]
pub struct TabGroupRow {
    pub id: String,
    pub title: String,
    pub color: String,
    pub collapsed: i64,
    pub tab_ids: String, // JSON array
    pub window_id: String,
    pub created_at: i64,
    pub updated_at: i64,
}

// --- Recently Closed Tabs ---

#[derive(Debug, Clone, FromRow, Serialize, Deserialize)]
pub struct RecentlyClosedTabRow {
    pub id: String,
    pub title: String,
    pub url: String,
    pub favicon: Option<String>,
    pub group_id: Option<String>,
    pub closed_at: i64,
    pub window_type: String,
}

// --- Sessions ---

#[derive(Debug, Clone, FromRow, Serialize, Deserialize)]
pub struct SessionRow {
    pub id: String,
    pub data: String, // JSON BrowserSnapshot
    pub created_at: i64,
    pub updated_at: i64,
}

// --- OAuth Tokens ---

#[derive(Debug, Clone, FromRow, Serialize, Deserialize)]
pub struct OAuthTokenRow {
    pub id: String,
    pub provider: String,
    pub access_token: String,
    pub refresh_token: Option<String>,
    pub expires_at: Option<i64>,
    pub scope: Option<String>,
    pub user_id: Option<String>,
    pub user_email: Option<String>,
    pub user_name: Option<String>,
    pub user_picture: Option<String>,
    pub created_at: i64,
    pub updated_at: i64,
}

// --- Sync Metadata ---

#[derive(Debug, Clone, FromRow, Serialize, Deserialize)]
pub struct SyncMetadataRow {
    pub key: String,
    pub value: String,
    pub updated_at: i64,
}

// --- Permissions ---

#[derive(Debug, Clone, FromRow, Serialize, Deserialize)]
pub struct PermissionRow {
    pub id: String,
    pub origin: String,
    pub permission: String,
    pub granted: i64,
    pub created_at: i64,
    pub updated_at: i64,
}

// --- Conversion helpers ---

impl From<BookmarkRow> for Bookmark {
    fn from(row: BookmarkRow) -> Self {
        Self {
            id: row.id,
            title: row.title,
            url: row.url,
            folder_id: row.folder_id,
            order_index: row.order_index,
            created_at: row.created_at,
        }
    }
}

impl From<BookmarkFolderRow> for BookmarkFolder {
    fn from(row: BookmarkFolderRow) -> Self {
        Self {
            id: row.id,
            title: row.title,
            parent_id: row.parent_id,
            order_index: row.order_index,
            created_at: row.created_at,
        }
    }
}

impl From<HistoryRow> for HistoryEntry {
    fn from(row: HistoryRow) -> Self {
        Self {
            id: row.id,
            title: row.title,
            url: row.url,
            visited_at: row.last_visited_at,
            visit_count: row.visit_count,
            window_type: match row.window_type.as_str() {
                "private" => WindowType::Private,
                _ => WindowType::Normal,
            },
        }
    }
}

impl From<DownloadRow> for DownloadEntry {
    fn from(row: DownloadRow) -> Self {
        Self {
            id: row.id,
            filename: row.filename,
            path: row.path,
            url: row.url,
            referrer: row.referrer,
            mime_type: row.mime_type,
            received_bytes: row.received_bytes,
            total_bytes: row.total_bytes,
            state: match row.state.as_str() {
                "completed" => DownloadState::Completed,
                "cancelled" => DownloadState::Cancelled,
                "interrupted" => DownloadState::Interrupted,
                _ => DownloadState::Progressing,
            },
            start_time: row.start_time,
            end_time: row.end_time,
            error: row.error,
            window_type: match row.window_type.as_str() {
                "private" => WindowType::Private,
                _ => WindowType::Normal,
            },
        }
    }
}

impl From<PasswordRow> for PasswordEntry {
    fn from(row: PasswordRow) -> Self {
        Self {
            id: row.id,
            origin: row.origin,
            username: row.username,
            created_at: row.created_at,
            updated_at: row.updated_at,
        }
    }
}

impl From<ExtensionRow> for ExtensionEntry {
    fn from(row: ExtensionRow) -> Self {
        let manifest = row.manifest.and_then(|m| serde_json::from_str(&m).ok());
        let permissions = row.permissions.and_then(|p| serde_json::from_str(&p).ok());
        Self {
            id: row.id,
            name: row.name,
            version: row.version,
            path: row.path,
            enabled: row.enabled == 1,
            manifest,
            permissions,
        }
    }
}

impl From<ShortcutRow> for ShortcutEntry {
    fn from(row: ShortcutRow) -> Self {
        Self {
            id: row.id,
            title: row.title,
            url: row.url,
            icon: row.icon,
            order_index: row.order_index,
            created_at: Some(row.created_at),
            updated_at: Some(row.updated_at),
        }
    }
}

impl From<TabGroupRow> for TabGroup {
    fn from(row: TabGroupRow) -> Self {
        let tab_ids: Vec<String> = serde_json::from_str(&row.tab_ids).unwrap_or_default();
        Self {
            id: row.id,
            title: row.title,
            color: row.color,
            collapsed: row.collapsed == 1,
            tab_ids,
            window_id: row.window_id,
            created_at: row.created_at,
            updated_at: row.updated_at,
        }
    }
}

impl From<RecentlyClosedTabRow> for RecentlyClosedTab {
    fn from(row: RecentlyClosedTabRow) -> Self {
        Self {
            id: row.id,
            title: row.title,
            url: row.url,
            favicon: row.favicon,
            group_id: row.group_id,
            closed_at: row.closed_at,
            window_type: match row.window_type.as_str() {
                "private" => WindowType::Private,
                _ => WindowType::Normal,
            },
        }
    }
}

impl From<OAuthTokenRow> for OAuthToken {
    fn from(row: OAuthTokenRow) -> Self {
        Self {
            id: row.id,
            provider: row.provider,
            access_token: row.access_token,
            refresh_token: row.refresh_token,
            expires_at: row.expires_at,
            scope: row.scope,
            user_id: row.user_id,
            user_email: row.user_email,
            user_name: row.user_name,
            user_picture: row.user_picture,
            created_at: Some(row.created_at),
            updated_at: Some(row.updated_at),
        }
    }
}

impl From<SyncMetadataRow> for SyncMetadata {
    fn from(row: SyncMetadataRow) -> Self {
        Self {
            key: row.key,
            value: row.value,
            updated_at: row.updated_at,
        }
    }
}

impl From<PermissionRow> for PermissionEntry {
    fn from(row: PermissionRow) -> Self {
        Self {
            origin: row.origin,
            permission: match row.permission.as_str() {
                "media" => PermissionType::Media,
                "geolocation" => PermissionType::Geolocation,
                "notifications" => PermissionType::Notifications,
                "clipboard-read" => PermissionType::ClipboardRead,
                "clipboard-sanitized-write" => PermissionType::ClipboardSanitizedWrite,
                _ => PermissionType::Media,
            },
            granted: row.granted == 1,
            created_at: row.created_at,
            updated_at: row.updated_at,
        }
    }
}

impl From<SessionRow> for Session {
    fn from(row: SessionRow) -> Self {
        Self {
            id: row.id,
            data: row.data,
            created_at: Some(row.created_at),
            updated_at: Some(row.updated_at),
        }
    }
}

// --- Insert/Update parameter structs ---

#[derive(Debug, Clone)]
pub struct CreateBookmarkParams {
    pub id: String,
    pub title: String,
    pub url: String,
    pub folder_id: Option<String>,
    pub order_index: i64,
}

#[derive(Debug, Clone)]
pub struct CreateBookmarkFolderParams {
    pub id: String,
    pub title: String,
    pub parent_id: Option<String>,
    pub order_index: i64,
}

#[derive(Debug, Clone)]
pub struct CreateHistoryParams {
    pub id: String,
    pub title: String,
    pub url: String,
    pub visited_at: i64,
    pub window_type: WindowType,
}

#[derive(Debug, Clone)]
pub struct CreateDownloadParams {
    pub id: String,
    pub filename: String,
    pub path: String,
    pub url: String,
    pub referrer: Option<String>,
    pub mime_type: Option<String>,
    pub total_bytes: i64,
    pub window_type: WindowType,
}

#[derive(Debug, Clone)]
pub struct CreatePasswordParams {
    pub id: String,
    pub origin: String,
    pub username: String,
    pub password: String, // encrypted base64
}

#[derive(Debug, Clone)]
pub struct CreateExtensionParams {
    pub id: String,
    pub name: String,
    pub version: String,
    pub path: String,
    pub enabled: bool,
    pub manifest: Option<String>,
    pub permissions: Option<String>,
}

#[derive(Debug, Clone)]
pub struct CreateShortcutParams {
    pub id: String,
    pub title: String,
    pub url: String,
    pub icon: Option<String>,
    pub order_index: i64,
}

#[derive(Debug, Clone)]
pub struct CreateTabGroupParams {
    pub id: String,
    pub title: String,
    pub color: String,
    pub collapsed: bool,
    pub tab_ids: String, // JSON
    pub window_id: String,
}

#[derive(Debug, Clone)]
pub struct CreateRecentlyClosedTabParams {
    pub id: String,
    pub title: String,
    pub url: String,
    pub favicon: Option<String>,
    pub group_id: Option<String>,
    pub closed_at: i64,
    pub window_type: WindowType,
}

#[derive(Debug, Clone)]
pub struct CreateOAuthTokenParams {
    pub id: String,
    pub provider: String,
    pub access_token: String,
    pub refresh_token: Option<String>,
    pub expires_at: Option<i64>,
    pub scope: Option<String>,
    pub user_id: Option<String>,
    pub user_email: Option<String>,
    pub user_name: Option<String>,
    pub user_picture: Option<String>,
}

#[derive(Debug, Clone)]
pub struct CreatePermissionParams {
    pub id: String,
    pub origin: String,
    pub permission: PermissionType,
    pub granted: bool,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct CreateSessionParams {
    pub id: String,
    pub data: String,
}