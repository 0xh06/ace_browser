-- ============================================================================
-- ACE Browser - Database Schema (SQLite)
-- Mirrors electron/src/main/storage/database.ts exactly
-- Run via sqlx migrate or tauri-plugin-sql
-- ============================================================================

PRAGMA foreign_keys = ON;
PRAGMA journal_mode = WAL;
PRAGMA synchronous = NORMAL;
PRAGMA cache_size = -32768; -- 32MB
PRAGMA temp_store = MEMORY;
PRAGMA mmap_size = 268435456; -- 256MB
PRAGMA page_size = 4096;

-- ============================================================================
-- SETTINGS
-- ============================================================================

CREATE TABLE IF NOT EXISTS settings (
    key TEXT PRIMARY KEY NOT NULL,
    value TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_settings_key ON settings(key);

-- ============================================================================
-- BOOKMARKS
-- ============================================================================

CREATE TABLE IF NOT EXISTS bookmark_folders (
    id TEXT PRIMARY KEY NOT NULL,
    title TEXT NOT NULL,
    parent_id TEXT REFERENCES bookmark_folders(id) ON DELETE CASCADE,
    order_index INTEGER NOT NULL DEFAULT 0,
    created_at INTEGER NOT NULL DEFAULT (strftime('%s', 'now') * 1000)
);

CREATE INDEX IF NOT EXISTS idx_bookmark_folders_parent ON bookmark_folders(parent_id);
CREATE INDEX IF NOT EXISTS idx_bookmark_folders_order ON bookmark_folders(order_index);

CREATE TABLE IF NOT EXISTS bookmarks (
    id TEXT PRIMARY KEY NOT NULL,
    title TEXT NOT NULL,
    url TEXT NOT NULL,
    folder_id TEXT REFERENCES bookmark_folders(id) ON DELETE SET NULL,
    order_index INTEGER NOT NULL DEFAULT 0,
    created_at INTEGER NOT NULL DEFAULT (strftime('%s', 'now') * 1000)
);

CREATE INDEX IF NOT EXISTS idx_bookmarks_folder ON bookmarks(folder_id);
CREATE INDEX IF NOT EXISTS idx_bookmarks_url ON bookmarks(url);
CREATE INDEX IF NOT EXISTS idx_bookmarks_order ON bookmarks(order_index);

-- ============================================================================
-- HISTORY
-- ============================================================================

CREATE TABLE IF NOT EXISTS history (
    id TEXT PRIMARY KEY NOT NULL,
    title TEXT NOT NULL,
    url TEXT NOT NULL,
    last_visited_at INTEGER NOT NULL,
    visit_count INTEGER NOT NULL DEFAULT 1,
    window_type TEXT NOT NULL DEFAULT 'normal' CHECK (window_type IN ('normal', 'private'))
);

CREATE INDEX IF NOT EXISTS idx_history_last_visited ON history(last_visited_at DESC);
CREATE INDEX IF NOT EXISTS idx_history_url ON history(url);
CREATE INDEX IF NOT EXISTS idx_history_window_type ON history(window_type);

-- ============================================================================
-- DOWNLOADS
-- ============================================================================

CREATE TABLE IF NOT EXISTS downloads (
    id TEXT PRIMARY KEY NOT NULL,
    filename TEXT NOT NULL,
    path TEXT NOT NULL,
    url TEXT NOT NULL,
    referrer TEXT,
    mime_type TEXT,
    received_bytes INTEGER NOT NULL DEFAULT 0,
    total_bytes INTEGER NOT NULL DEFAULT 0,
    state TEXT NOT NULL DEFAULT 'progressing' CHECK (state IN ('progressing', 'completed', 'cancelled', 'interrupted')),
    start_time INTEGER NOT NULL,
    end_time INTEGER,
    error TEXT,
    window_type TEXT NOT NULL DEFAULT 'normal' CHECK (window_type IN ('normal', 'private'))
);

CREATE INDEX IF NOT EXISTS idx_downloads_state ON downloads(state);
CREATE INDEX IF NOT EXISTS idx_downloads_start_time ON downloads(start_time DESC);
CREATE INDEX IF NOT EXISTS idx_downloads_window_type ON downloads(window_type);

-- ============================================================================
-- PASSWORDS (encrypted)
-- ============================================================================

CREATE TABLE IF NOT EXISTS passwords (
    id TEXT PRIMARY KEY NOT NULL,
    origin TEXT NOT NULL,
    username TEXT NOT NULL,
    password TEXT NOT NULL, -- base64 encrypted
    created_at INTEGER NOT NULL DEFAULT (strftime('%s', 'now') * 1000),
    updated_at INTEGER NOT NULL DEFAULT (strftime('%s', 'now') * 1000),
    UNIQUE(origin, username)
);

CREATE INDEX IF NOT EXISTS idx_passwords_origin ON passwords(origin);

-- ============================================================================
-- EXTENSIONS
-- ============================================================================

CREATE TABLE IF NOT EXISTS extensions (
    id TEXT PRIMARY KEY NOT NULL,
    name TEXT NOT NULL,
    version TEXT NOT NULL,
    path TEXT NOT NULL,
    enabled INTEGER NOT NULL DEFAULT 1 CHECK (enabled IN (0, 1)),
    manifest TEXT, -- JSON
    permissions TEXT, -- JSON array
    created_at INTEGER NOT NULL DEFAULT (strftime('%s', 'now') * 1000),
    updated_at INTEGER NOT NULL DEFAULT (strftime('%s', 'now') * 1000)
);

CREATE INDEX IF NOT EXISTS idx_extensions_enabled ON extensions(enabled);

-- ============================================================================
-- SHORTCUTS (New Tab Page)
-- ============================================================================

CREATE TABLE IF NOT EXISTS shortcuts (
    id TEXT PRIMARY KEY NOT NULL,
    title TEXT NOT NULL,
    url TEXT NOT NULL,
    icon TEXT,
    order_index INTEGER NOT NULL DEFAULT 0,
    created_at INTEGER NOT NULL DEFAULT (strftime('%s', 'now') * 1000),
    updated_at INTEGER NOT NULL DEFAULT (strftime('%s', 'now') * 1000)
);

CREATE INDEX IF NOT EXISTS idx_shortcuts_order ON shortcuts(order_index);

-- ============================================================================
-- TAB GROUPS
-- ============================================================================

CREATE TABLE IF NOT EXISTS tab_groups (
    id TEXT PRIMARY KEY NOT NULL,
    title TEXT NOT NULL,
    color TEXT NOT NULL,
    collapsed INTEGER NOT NULL DEFAULT 0 CHECK (collapsed IN (0, 1)),
    tab_ids TEXT NOT NULL DEFAULT '[]', -- JSON array
    window_id TEXT NOT NULL,
    created_at INTEGER NOT NULL DEFAULT (strftime('%s', 'now') * 1000),
    updated_at INTEGER NOT NULL DEFAULT (strftime('%s', 'now') * 1000)
);

CREATE INDEX IF NOT EXISTS idx_tab_groups_window ON tab_groups(window_id);

-- ============================================================================
-- RECENTLY CLOSED TABS
-- ============================================================================

CREATE TABLE IF NOT EXISTS recently_closed_tabs (
    id TEXT PRIMARY KEY NOT NULL,
    title TEXT NOT NULL,
    url TEXT NOT NULL,
    favicon TEXT,
    group_id TEXT,
    closed_at INTEGER NOT NULL,
    window_type TEXT NOT NULL DEFAULT 'normal' CHECK (window_type IN ('normal', 'private'))
);

CREATE INDEX IF NOT EXISTS idx_recently_closed_closed_at ON recently_closed_tabs(closed_at DESC);

-- ============================================================================
-- SESSIONS (for session restore)
-- ============================================================================

CREATE TABLE IF NOT EXISTS sessions (
    id TEXT PRIMARY KEY NOT NULL,
    data TEXT NOT NULL, -- JSON BrowserSnapshot
    created_at INTEGER NOT NULL DEFAULT (strftime('%s', 'now') * 1000),
    updated_at INTEGER NOT NULL DEFAULT (strftime('%s', 'now') * 1000)
);

CREATE INDEX IF NOT EXISTS idx_sessions_updated ON sessions(updated_at DESC);

-- ============================================================================
-- OAUTH TOKENS
-- ============================================================================

CREATE TABLE IF NOT EXISTS oauth_tokens (
    id TEXT PRIMARY KEY NOT NULL,
    provider TEXT NOT NULL UNIQUE,
    access_token TEXT NOT NULL,
    refresh_token TEXT,
    expires_at INTEGER,
    scope TEXT,
    user_id TEXT,
    user_email TEXT,
    user_name TEXT,
    user_picture TEXT,
    created_at INTEGER NOT NULL DEFAULT (strftime('%s', 'now') * 1000),
    updated_at INTEGER NOT NULL DEFAULT (strftime('%s', 'now') * 1000)
);

CREATE INDEX IF NOT EXISTS idx_oauth_tokens_provider ON oauth_tokens(provider);

-- ============================================================================
-- SYNC METADATA
-- ============================================================================

CREATE TABLE IF NOT EXISTS sync_metadata (
    key TEXT PRIMARY KEY NOT NULL,
    value TEXT NOT NULL,
    updated_at INTEGER NOT NULL DEFAULT (strftime('%s', 'now') * 1000)
);

-- ============================================================================
-- PERMISSIONS
-- ============================================================================

CREATE TABLE IF NOT EXISTS permissions (
    id TEXT PRIMARY KEY NOT NULL,
    origin TEXT NOT NULL,
    permission TEXT NOT NULL CHECK (permission IN ('media', 'geolocation', 'notifications', 'clipboard-read', 'clipboard-sanitized-write')),
    granted INTEGER NOT NULL CHECK (granted IN (0, 1)), -- 1 = allow, 0 = block (ask = no row)
    created_at INTEGER NOT NULL DEFAULT (strftime('%s', 'now') * 1000),
    updated_at INTEGER NOT NULL DEFAULT (strftime('%s', 'now') * 1000),
    UNIQUE(origin, permission)
);

CREATE INDEX IF NOT EXISTS idx_permissions_origin ON permissions(origin);
CREATE INDEX IF NOT EXISTS idx_permissions_origin_permission ON permissions(origin, permission);

-- ============================================================================
-- TRIGGERS FOR updated_at
-- ============================================================================

CREATE TRIGGER IF NOT EXISTS update_bookmark_folders_updated_at
AFTER UPDATE ON bookmark_folders
BEGIN
    UPDATE bookmark_folders SET updated_at = strftime('%s', 'now') * 1000 WHERE id = NEW.id;
END;

CREATE TRIGGER IF NOT EXISTS update_bookmarks_updated_at
AFTER UPDATE ON bookmarks
BEGIN
    UPDATE bookmarks SET updated_at = strftime('%s', 'now') * 1000 WHERE id = NEW.id;
END;

CREATE TRIGGER IF NOT EXISTS update_extensions_updated_at
AFTER UPDATE ON extensions
BEGIN
    UPDATE extensions SET updated_at = strftime('%s', 'now') * 1000 WHERE id = NEW.id;
END;

CREATE TRIGGER IF NOT EXISTS update_shortcuts_updated_at
AFTER UPDATE ON shortcuts
BEGIN
    UPDATE shortcuts SET updated_at = strftime('%s', 'now') * 1000 WHERE id = NEW.id;
END;

CREATE TRIGGER IF NOT EXISTS update_tab_groups_updated_at
AFTER UPDATE ON tab_groups
BEGIN
    UPDATE tab_groups SET updated_at = strftime('%s', 'now') * 1000 WHERE id = NEW.id;
END;

CREATE TRIGGER IF NOT EXISTS update_oauth_tokens_updated_at
AFTER UPDATE ON oauth_tokens
BEGIN
    UPDATE oauth_tokens SET updated_at = strftime('%s', 'now') * 1000 WHERE id = NEW.id;
END;

CREATE TRIGGER IF NOT EXISTS update_permissions_updated_at
AFTER UPDATE ON permissions
BEGIN
    UPDATE permissions SET updated_at = strftime('%s', 'now') * 1000 WHERE id = NEW.id;
END;

-- ============================================================================
-- VIEWS FOR COMMON QUERIES
-- ============================================================================

-- Bookmarks with folder info
CREATE VIEW IF NOT EXISTS bookmarks_with_folders AS
SELECT
    b.id,
    b.title,
    b.url,
    b.folder_id,
    b.order_index,
    b.created_at,
    f.title as folder_title,
    f.parent_id as folder_parent_id
FROM bookmarks b
LEFT JOIN bookmark_folders f ON b.folder_id = f.id;

-- History with visit count
CREATE VIEW IF NOT EXISTS history_detailed AS
SELECT
    h.*,
    CASE h.window_type WHEN 'private' THEN 1 ELSE 0 END as is_private
FROM history h;

-- Downloads with progress percentage
CREATE VIEW IF NOT EXISTS downloads_with_progress AS
SELECT
    d.*,
    CASE
        WHEN d.total_bytes > 0 THEN CAST(d.received_bytes * 100.0 / d.total_bytes AS INTEGER)
        ELSE 0
    END as progress_percent
FROM downloads d;

-- Tab groups with tab count
CREATE VIEW IF NOT EXISTS tab_groups_with_count AS
SELECT
    tg.*,
    json_array_length(tg.tab_ids) as tab_count
FROM tab_groups tg;

-- ============================================================================
-- DEFAULT SETTINGS (insert on first run)
-- ============================================================================

INSERT OR IGNORE INTO settings (key, value) VALUES
('theme', 'system'),
('searchEngine', 'google'),
('homePage', 'browser://newtab'),
('showBookmarksBar', 'true'),
('clearDataOnExit', 'false'),
('httpsOnly', 'false'),
('density', 'normal'),
('accentColor', '#3b82f6'),
('verticalTabs', 'false'),
('adaptiveToolbar', 'false'),
('focusMode', 'false'),
('readerModeEnabled', 'true'),
('reducedMotion', 'false'),
('highContrast', 'false'),
('sidebarOpen', 'false'),
('sidebarView', 'bookmarks'),
('ntpBackground', '{"type":"gradient","value":"linear-gradient(135deg, #1e293b 0%, #0f172a 100%)","position":"center","size":"cover"}');