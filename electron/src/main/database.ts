import Database from 'better-sqlite3'
import { app } from 'electron'
import * as path from 'path'
import * as fs from 'fs'

// Type definitions for better-sqlite3
interface DatabaseRow {
  [key: string]: unknown
}

// Ensure the data directory exists
const dataDir = path.join(app.getPath('userData'), 'database')
if (!fs.existsSync(dataDir)) {
  fs.mkdirSync(dataDir, { recursive: true })
}

const dbPath = path.join(dataDir, 'browser.db')
const db = new Database(dbPath)

// Enable WAL mode for better concurrency
db.pragma('journal_mode = WAL')
db.pragma('foreign_keys = ON')

// Initialize schema
export function initializeDatabase(): void {
  // Bookmarks table
  db.exec(`
    CREATE TABLE IF NOT EXISTS bookmarks (
      id TEXT PRIMARY KEY,
      title TEXT NOT NULL,
      url TEXT NOT NULL,
      folder_id TEXT,
      order_index INTEGER DEFAULT 0,
      created_at INTEGER NOT NULL,
      updated_at INTEGER NOT NULL,
      FOREIGN KEY (folder_id) REFERENCES bookmark_folders(id) ON DELETE SET NULL
    )
  `)

  // Bookmark folders table
  db.exec(`
    CREATE TABLE IF NOT EXISTS bookmark_folders (
      id TEXT PRIMARY KEY,
      title TEXT NOT NULL,
      parent_id TEXT,
      order_index INTEGER DEFAULT 0,
      created_at INTEGER NOT NULL,
      FOREIGN KEY (parent_id) REFERENCES bookmark_folders(id) ON DELETE CASCADE
    )
  `)

  // History table
  db.exec(`
    CREATE TABLE IF NOT EXISTS history (
      id TEXT PRIMARY KEY,
      title TEXT NOT NULL,
      url TEXT NOT NULL,
      visit_count INTEGER DEFAULT 1,
      last_visited_at INTEGER NOT NULL,
      created_at INTEGER NOT NULL,
      UNIQUE(url)
    )
  `)

  // Downloads table
  db.exec(`
    CREATE TABLE IF NOT EXISTS downloads (
      id TEXT PRIMARY KEY,
      filename TEXT NOT NULL,
      path TEXT NOT NULL,
      received_bytes INTEGER DEFAULT 0,
      total_bytes INTEGER DEFAULT 0,
      state TEXT NOT NULL,
      resumable INTEGER DEFAULT 0,
      mime_type TEXT,
      referrer TEXT,
      start_time INTEGER NOT NULL,
      end_time INTEGER,
      error_message TEXT
    )
  `)

  // Passwords table (encrypted at rest)
  db.exec(`
    CREATE TABLE IF NOT EXISTS passwords (
      id TEXT PRIMARY KEY,
      origin TEXT NOT NULL,
      username TEXT NOT NULL,
      password TEXT NOT NULL,
      created_at INTEGER NOT NULL,
      updated_at INTEGER NOT NULL
    )
  `)

  // Settings table
  db.exec(`
    CREATE TABLE IF NOT EXISTS settings (
      key TEXT PRIMARY KEY,
      value TEXT NOT NULL,
      updated_at INTEGER NOT NULL
    )
  `)

  // Extensions table
  db.exec(`
    CREATE TABLE IF NOT EXISTS extensions (
      id TEXT PRIMARY KEY,
      name TEXT NOT NULL,
      version TEXT NOT NULL,
      path TEXT NOT NULL,
      enabled INTEGER DEFAULT 1,
      manifest TEXT,
      installed_at INTEGER NOT NULL,
      updated_at INTEGER
    )
  `)

  // Shortcuts table
  db.exec(`
    CREATE TABLE IF NOT EXISTS shortcuts (
      id TEXT PRIMARY KEY,
      title TEXT NOT NULL,
      url TEXT NOT NULL,
      icon TEXT,
      order_index INTEGER DEFAULT 0,
      created_at INTEGER NOT NULL,
      updated_at INTEGER NOT NULL
    )
  `)

  // Tab groups table
  db.exec(`
    CREATE TABLE IF NOT EXISTS tab_groups (
      id TEXT PRIMARY KEY,
      title TEXT NOT NULL,
      color TEXT NOT NULL,
      collapsed INTEGER DEFAULT 0,
      created_at INTEGER NOT NULL,
      updated_at INTEGER NOT NULL
    )
  `)

  // Tab group memberships
  db.exec(`
    CREATE TABLE IF NOT EXISTS tab_group_members (
      tab_id TEXT NOT NULL,
      group_id TEXT NOT NULL,
      order_index INTEGER DEFAULT 0,
      PRIMARY KEY (tab_id, group_id),
      FOREIGN KEY (group_id) REFERENCES tab_groups(id) ON DELETE CASCADE
    )
  `)

  // Recently closed tabs
  db.exec(`
    CREATE TABLE IF NOT EXISTS recently_closed_tabs (
      id TEXT PRIMARY KEY,
      title TEXT NOT NULL,
      url TEXT NOT NULL,
      favicon TEXT,
      group_id TEXT,
      closed_at INTEGER NOT NULL,
      tab_data TEXT
    )
  `)

  // Sessions table (for sync)
  db.exec(`
    CREATE TABLE IF NOT EXISTS sessions (
      id TEXT PRIMARY KEY,
      name TEXT,
      data TEXT NOT NULL,
      created_at INTEGER NOT NULL,
      updated_at INTEGER NOT NULL
    )
  `)

  // OAuth tokens table (for Google sign-in)
  db.exec(`
    CREATE TABLE IF NOT EXISTS oauth_tokens (
      id TEXT PRIMARY KEY,
      provider TEXT NOT NULL,
      access_token TEXT NOT NULL,
      refresh_token TEXT,
      expires_at INTEGER,
      scope TEXT,
      user_id TEXT,
      user_email TEXT,
      user_name TEXT,
      user_picture TEXT,
      created_at INTEGER NOT NULL,
      updated_at INTEGER NOT NULL
    )
  `)

  // Sync metadata table
  db.exec(`
    CREATE TABLE IF NOT EXISTS sync_metadata (
      key TEXT PRIMARY KEY,
      value TEXT NOT NULL,
      updated_at INTEGER NOT NULL
    )
  `)

  // Create indexes for better query performance
  db.exec(`
    CREATE INDEX IF NOT EXISTS idx_history_last_visited ON history(last_visited_at DESC)
  `)
  db.exec(`
    CREATE INDEX IF NOT EXISTS idx_history_url ON history(url)
  `)
  db.exec(`
    CREATE INDEX IF NOT EXISTS idx_bookmarks_folder ON bookmarks(folder_id)
  `)
  db.exec(`
    CREATE INDEX IF NOT EXISTS idx_downloads_start_time ON downloads(start_time DESC)
  `)
  db.exec(`
    CREATE INDEX IF NOT EXISTS idx_passwords_origin ON passwords(origin)
  `)
  db.exec(`
    CREATE INDEX IF NOT EXISTS idx_recently_closed_closed_at ON recently_closed_tabs(closed_at DESC)
  `)

  // Insert default folders
  const defaultFolders = [
    { id: 'bookmarks-bar', title: 'Barre de favoris', parent_id: null, order_index: 0, created_at: Date.now() },
    { id: 'other-bookmarks', title: 'Autres favoris', parent_id: null, order_index: 1, created_at: Date.now() },
    { id: 'mobile-bookmarks', title: 'Favoris mobile', parent_id: null, order_index: 2, created_at: Date.now() },
  ]

  const insertFolder = db.prepare(`
    INSERT OR IGNORE INTO bookmark_folders (id, title, parent_id, order_index, created_at)
    VALUES (?, ?, ?, ?, ?)
  `)

  for (const folder of defaultFolders) {
    insertFolder.run(folder.id, folder.title, folder.parent_id, folder.order_index, folder.created_at)
  }
}

// Bookmarks
export const bookmarks = {
  getAll: (): DatabaseRow[] => db.prepare('SELECT * FROM bookmarks ORDER BY order_index').all() as DatabaseRow[],
  getByFolder: (folderId: string | null): DatabaseRow[] => db.prepare('SELECT * FROM bookmarks WHERE folder_id = ? OR (folder_id IS NULL AND ? IS NULL) ORDER BY order_index').all(folderId, folderId) as DatabaseRow[],
  get: (id: string): DatabaseRow | undefined => db.prepare('SELECT * FROM bookmarks WHERE id = ?').get(id) as DatabaseRow | undefined,
  create: (bookmark: { id: string; title: string; url: string; folder_id?: string; order_index?: number }): void => {
    const now = Date.now()
    db.prepare('INSERT INTO bookmarks (id, title, url, folder_id, order_index, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?)')
      .run(bookmark.id, bookmark.title, bookmark.url, bookmark.folder_id || null, bookmark.order_index || 0, now, now)
  },
  update: (id: string, updates: { title?: string; url?: string; folder_id?: string; order_index?: number }): void => {
    const fields: string[] = []
    const values: unknown[] = []
    if (updates.title !== undefined) { fields.push('title = ?'); values.push(updates.title) }
    if (updates.url !== undefined) { fields.push('url = ?'); values.push(updates.url) }
    if (updates.folder_id !== undefined) { fields.push('folder_id = ?'); values.push(updates.folder_id) }
    if (updates.order_index !== undefined) { fields.push('order_index = ?'); values.push(updates.order_index) }
    fields.push('updated_at = ?')
    values.push(Date.now())
    values.push(id)
    if (fields.length > 1) {
      db.prepare(`UPDATE bookmarks SET ${fields.join(', ')} WHERE id = ?`).run(...values)
    }
  },
  delete: (id: string): void => { db.prepare('DELETE FROM bookmarks WHERE id = ?').run(id) },
  reorder: (updates: { id: string; order_index: number }[]): void => {
    const stmt = db.prepare('UPDATE bookmarks SET order_index = ?, updated_at = ? WHERE id = ?')
    const tx = db.transaction((items: { id: string; order_index: number }[]) => {
      const now = Date.now()
      for (const item of items) {
        stmt.run(item.order_index, now, item.id)
      }
    })
    tx(updates)
  },
  moveToFolder: (bookmarkIds: string[], folderId: string | null): void => {
    const stmt = db.prepare('UPDATE bookmarks SET folder_id = ?, updated_at = ? WHERE id = ?')
    const tx = db.transaction((items: string[]) => {
      const now = Date.now()
      for (const id of items) {
        stmt.run(folderId, now, id)
      }
    })
    tx(bookmarkIds)
  },
}

// Bookmark Folders
export const bookmarkFolders = {
  getAll: () => db.prepare('SELECT * FROM bookmark_folders ORDER BY order_index').all(),
  get: (id: string) => db.prepare('SELECT * FROM bookmark_folders WHERE id = ?').get(id),
  create: (folder: { id: string; title: string; parent_id?: string; order_index?: number }) => {
    const now = Date.now()
    db.prepare('INSERT INTO bookmark_folders (id, title, parent_id, order_index, created_at) VALUES (?, ?, ?, ?, ?)')
      .run(folder.id, folder.title, folder.parent_id || null, folder.order_index || 0, now)
  },
  update: (id: string, updates: { title?: string; parent_id?: string; order_index?: number }) => {
    const fields: string[] = []
    const values: any[] = []
    if (updates.title !== undefined) { fields.push('title = ?'); values.push(updates.title) }
    if (updates.parent_id !== undefined) { fields.push('parent_id = ?'); values.push(updates.parent_id) }
    if (updates.order_index !== undefined) { fields.push('order_index = ?'); values.push(updates.order_index) }
    if (fields.length > 0) {
      values.push(id)
      db.prepare(`UPDATE bookmark_folders SET ${fields.join(', ')} WHERE id = ?`).run(...values)
    }
  },
  delete: (id: string) => db.prepare('DELETE FROM bookmark_folders WHERE id = ?').run(id),
}

// History
export const history = {
  getAll: (limit = 1000, offset = 0) => db.prepare('SELECT * FROM history ORDER BY last_visited_at DESC LIMIT ? OFFSET ?').all(limit, offset),
  get: (id: string) => db.prepare('SELECT * FROM history WHERE id = ?').get(id),
  search: (query: string, limit = 50) => db.prepare('SELECT * FROM history WHERE title LIKE ? OR url LIKE ? ORDER BY last_visited_at DESC LIMIT ?').all(`%${query}%`, `%${query}%`, limit),
  addOrUpdate: (entry: { id: string; title: string; url: string }) => {
    const now = Date.now()
    db.prepare(`
      INSERT INTO history (id, title, url, visit_count, last_visited_at, created_at)
      VALUES (?, ?, ?, 1, ?, ?)
      ON CONFLICT(url) DO UPDATE SET
        title = excluded.title,
        visit_count = visit_count + 1,
        last_visited_at = excluded.last_visited_at
    `).run(entry.id, entry.title, entry.url, now, now)
  },
  remove: (id: string) => db.prepare('DELETE FROM history WHERE id = ?').run(id),
  clear: () => db.prepare('DELETE FROM history').run(),
  getVisitCount: (url: string) => db.prepare('SELECT visit_count FROM history WHERE url = ?').get(url),
}

// Downloads
export const downloads = {
  getAll: (limit = 500, offset = 0) => db.prepare('SELECT * FROM downloads ORDER BY start_time DESC LIMIT ? OFFSET ?').all(limit, offset),
  get: (id: string) => db.prepare('SELECT * FROM downloads WHERE id = ?').get(id),
  create: (download: { id: string; filename: string; path: string; total_bytes: number; mime_type?: string; referrer?: string }) => {
    const now = Date.now()
    db.prepare('INSERT INTO downloads (id, filename, path, received_bytes, total_bytes, state, resumable, mime_type, referrer, start_time) VALUES (?, ?, ?, 0, ?, ?, 0, ?, ?, ?)')
      .run(download.id, download.filename, download.path, download.total_bytes, 'progressing', download.mime_type || null, download.referrer || null, now)
  },
  updateProgress: (id: string, receivedBytes: number) => {
    db.prepare('UPDATE downloads SET received_bytes = ?, updated_at = ? WHERE id = ?').run(receivedBytes, Date.now(), id)
  },
  updateState: (id: string, state: 'progressing' | 'paused' | 'completed' | 'cancelled' | 'interrupted', endTime?: number, errorMessage?: string) => {
    const fields = ['state = ?', 'updated_at = ?']
    const values: any[] = [state, Date.now()]
    if (endTime) { fields.push('end_time = ?'); values.push(endTime) }
    if (errorMessage) { fields.push('error_message = ?'); values.push(errorMessage) }
    values.push(id)
    db.prepare(`UPDATE downloads SET ${fields.join(', ')} WHERE id = ?`).run(...values)
  },
  updateResumable: (id: string, resumable: boolean) => {
    db.prepare('UPDATE downloads SET resumable = ?, updated_at = ? WHERE id = ?').run(resumable ? 1 : 0, Date.now(), id)
  },
  remove: (id: string) => db.prepare('DELETE FROM downloads WHERE id = ?').run(id),
  clearCompleted: () => db.prepare("DELETE FROM downloads WHERE state = 'completed'").run(),
}

// Passwords
export const passwords = {
  getAll: () => db.prepare('SELECT id, origin, username, created_at FROM passwords ORDER BY origin').all(),
  get: (id: string) => db.prepare('SELECT * FROM passwords WHERE id = ?').get(id),
  getByOrigin: (origin: string) => db.prepare('SELECT * FROM passwords WHERE origin = ?').all(origin),
  create: (password: { id: string; origin: string; username: string; password: string }) => {
    const now = Date.now()
    db.prepare('INSERT INTO passwords (id, origin, username, password, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?)')
      .run(password.id, password.origin, password.username, password.password, now, now)
  },
  update: (id: string, updates: { origin?: string; username?: string; password?: string }) => {
    const fields: string[] = []
    const values: any[] = []
    if (updates.origin !== undefined) { fields.push('origin = ?'); values.push(updates.origin) }
    if (updates.username !== undefined) { fields.push('username = ?'); values.push(updates.username) }
    if (updates.password !== undefined) { fields.push('password = ?'); values.push(updates.password) }
    fields.push('updated_at = ?')
    values.push(Date.now())
    values.push(id)
    if (fields.length > 1) {
      db.prepare(`UPDATE passwords SET ${fields.join(', ')} WHERE id = ?`).run(...values)
    }
  },
  delete: (id: string) => db.prepare('DELETE FROM passwords WHERE id = ?').run(id),
}

// Settings
export const settings = {
  get: (key: string): string | undefined => {
    const row = db.prepare('SELECT value FROM settings WHERE key = ?').get(key) as DatabaseRow | undefined
    return row?.value as string | undefined
  },
  getAll: (): Record<string, string> => {
    const rows = db.prepare('SELECT key, value FROM settings').all() as DatabaseRow[]
    return rows.reduce((acc: Record<string, string>, row: DatabaseRow) => { acc[row.key as string] = row.value as string; return acc }, {})
  },
  set: (key: string, value: string): void => {
    const now = Date.now()
    db.prepare(`
      INSERT INTO settings (key, value, updated_at) VALUES (?, ?, ?)
      ON CONFLICT(key) DO UPDATE SET value = excluded.value, updated_at = excluded.updated_at
    `).run(key, value, now)
  },
  setMultiple: (entries: { key: string; value: string }[]): void => {
    const stmt = db.prepare(`
      INSERT INTO settings (key, value, updated_at) VALUES (?, ?, ?)
      ON CONFLICT(key) DO UPDATE SET value = excluded.value, updated_at = excluded.updated_at
    `)
    const tx = db.transaction((items: { key: string; value: string }[]) => {
      const now = Date.now()
      for (const item of items) {
        stmt.run(item.key, item.value, now)
      }
    })
    tx(entries)
  },
  delete: (key: string): void => { db.prepare('DELETE FROM settings WHERE key = ?').run(key) },
}

// Extensions
export const extensions = {
  getAll: () => db.prepare('SELECT * FROM extensions ORDER BY name').all(),
  get: (id: string) => db.prepare('SELECT * FROM extensions WHERE id = ?').get(id),
  create: (ext: { id: string; name: string; version: string; path: string; manifest?: string; enabled?: boolean }) => {
    const now = Date.now()
    db.prepare('INSERT INTO extensions (id, name, version, path, enabled, manifest, installed_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?)')
      .run(ext.id, ext.name, ext.version, ext.path, ext.enabled ? 1 : 0, ext.manifest || null, now, now)
  },
  update: (id: string, updates: { name?: string; version?: string; path?: string; enabled?: boolean; manifest?: string }) => {
    const fields: string[] = []
    const values: any[] = []
    if (updates.name !== undefined) { fields.push('name = ?'); values.push(updates.name) }
    if (updates.version !== undefined) { fields.push('version = ?'); values.push(updates.version) }
    if (updates.path !== undefined) { fields.push('path = ?'); values.push(updates.path) }
    if (updates.enabled !== undefined) { fields.push('enabled = ?'); values.push(updates.enabled ? 1 : 0) }
    if (updates.manifest !== undefined) { fields.push('manifest = ?'); values.push(updates.manifest) }
    fields.push('updated_at = ?')
    values.push(Date.now())
    values.push(id)
    if (fields.length > 1) {
      db.prepare(`UPDATE extensions SET ${fields.join(', ')} WHERE id = ?`).run(...values)
    }
  },
  delete: (id: string) => db.prepare('DELETE FROM extensions WHERE id = ?').run(id),
  toggleEnabled: (id: string, enabled: boolean) => {
    db.prepare('UPDATE extensions SET enabled = ?, updated_at = ? WHERE id = ?').run(enabled ? 1 : 0, Date.now(), id)
  },
}

// Shortcuts
export const shortcuts = {
  getAll: () => db.prepare('SELECT * FROM shortcuts ORDER BY order_index').all(),
  get: (id: string) => db.prepare('SELECT * FROM shortcuts WHERE id = ?').get(id),
  create: (shortcut: { id: string; title: string; url: string; icon?: string; order_index?: number }) => {
    const now = Date.now()
    db.prepare('INSERT INTO shortcuts (id, title, url, icon, order_index, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?)')
      .run(shortcut.id, shortcut.title, shortcut.url, shortcut.icon || null, shortcut.order_index || 0, now, now)
  },
  update: (id: string, updates: { title?: string; url?: string; icon?: string; order_index?: number }) => {
    const fields: string[] = []
    const values: any[] = []
    if (updates.title !== undefined) { fields.push('title = ?'); values.push(updates.title) }
    if (updates.url !== undefined) { fields.push('url = ?'); values.push(updates.url) }
    if (updates.icon !== undefined) { fields.push('icon = ?'); values.push(updates.icon) }
    if (updates.order_index !== undefined) { fields.push('order_index = ?'); values.push(updates.order_index) }
    fields.push('updated_at = ?')
    values.push(Date.now())
    values.push(id)
    if (fields.length > 1) {
      db.prepare(`UPDATE shortcuts SET ${fields.join(', ')} WHERE id = ?`).run(...values)
    }
  },
  updateFull: (shortcut: { id: string; title: string; url: string; icon?: string; order_index: number }) => {
    const now = Date.now()
    db.prepare('UPDATE shortcuts SET title = ?, url = ?, icon = ?, order_index = ?, updated_at = ? WHERE id = ?')
      .run(shortcut.title, shortcut.url, shortcut.icon || null, shortcut.order_index, now, shortcut.id)
  },
  delete: (id: string) => db.prepare('DELETE FROM shortcuts WHERE id = ?').run(id),
  reorder: (updates: { id: string; order_index: number }[]) => {
    const stmt = db.prepare('UPDATE shortcuts SET order_index = ?, updated_at = ? WHERE id = ?')
    const tx = db.transaction((items) => {
      const now = Date.now()
      for (const item of items) {
        stmt.run(item.order_index, now, item.id)
      }
    })
    tx(updates)
  },
}

// Tab Groups
export const tabGroups = {
  getAll: () => {
    const groups = db.prepare('SELECT * FROM tab_groups ORDER BY created_at').all() as DatabaseRow[]
    for (const group of groups) {
      const tabIds = db.prepare('SELECT tab_id FROM tab_group_members WHERE group_id = ? ORDER BY order_index').all(group.id) as DatabaseRow[]
      (group as DatabaseRow & { tabIds: string[] }).tabIds = tabIds.map((r: DatabaseRow) => r.tab_id as string)
    }
    return groups
  },
  get: (id: string) => {
    const group = db.prepare('SELECT * FROM tab_groups WHERE id = ?').get(id) as DatabaseRow | undefined
    if (group) {
      const tabIds = db.prepare('SELECT tab_id FROM tab_group_members WHERE group_id = ? ORDER BY order_index').all(group.id) as DatabaseRow[]
      (group as DatabaseRow & { tabIds: string[] }).tabIds = tabIds.map((r: DatabaseRow) => r.tab_id as string)
    }
    return group
  },
  create: (group: { id: string; title: string; color: string; collapsed?: boolean }) => {
    const now = Date.now()
    db.prepare('INSERT INTO tab_groups (id, title, color, collapsed, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?)')
      .run(group.id, group.title, group.color, group.collapsed ? 1 : 0, now, now)
  },
  update: (id: string, updates: { title?: string; color?: string; collapsed?: boolean }) => {
    const fields: string[] = []
    const values: any[] = []
    if (updates.title !== undefined) { fields.push('title = ?'); values.push(updates.title) }
    if (updates.color !== undefined) { fields.push('color = ?'); values.push(updates.color) }
    if (updates.collapsed !== undefined) { fields.push('collapsed = ?'); values.push(updates.collapsed ? 1 : 0) }
    fields.push('updated_at = ?')
    values.push(Date.now())
    values.push(id)
    if (fields.length > 1) {
      db.prepare(`UPDATE tab_groups SET ${fields.join(', ')} WHERE id = ?`).run(...values)
    }
  },
  delete: (id: string) => {
    db.prepare('DELETE FROM tab_group_members WHERE group_id = ?').run(id)
    db.prepare('DELETE FROM tab_groups WHERE id = ?').run(id)
  },
  addTab: (groupId: string, tabId: string, orderIndex: number) => {
    db.prepare('INSERT OR REPLACE INTO tab_group_members (tab_id, group_id, order_index) VALUES (?, ?, ?)').run(tabId, groupId, orderIndex)
  },
  removeTab: (tabId: string) => {
    db.prepare('DELETE FROM tab_group_members WHERE tab_id = ?').run(tabId)
  },
  reorderTabs: (groupId: string, updates: { tabId: string; order_index: number }[]) => {
    const stmt = db.prepare('UPDATE tab_group_members SET order_index = ? WHERE tab_id = ? AND group_id = ?')
    const tx = db.transaction((items) => {
      for (const item of items) {
        stmt.run(item.order_index, item.tabId, groupId)
      }
    })
    tx(updates)
  },
  setCollapsed: (id: string, collapsed: boolean) => {
    db.prepare('UPDATE tab_groups SET collapsed = ?, updated_at = ? WHERE id = ?').run(collapsed ? 1 : 0, Date.now(), id)
  },
}

// Recently Closed Tabs
export const recentlyClosedTabs = {
  getAll: (limit = 10) => db.prepare('SELECT * FROM recently_closed_tabs ORDER BY closed_at DESC LIMIT ?').all(limit),
  add: (tab: { id: string; title: string; url: string; favicon?: string; group_id?: string; tab_data?: string }) => {
    const now = Date.now()
    db.prepare('INSERT INTO recently_closed_tabs (id, title, url, favicon, group_id, closed_at, tab_data) VALUES (?, ?, ?, ?, ?, ?, ?)')
      .run(tab.id, tab.title, tab.url, tab.favicon || null, tab.group_id || null, now, tab.tab_data || null)
    // Keep only last 50
    db.prepare('DELETE FROM recently_closed_tabs WHERE id NOT IN (SELECT id FROM recently_closed_tabs ORDER BY closed_at DESC LIMIT 50)').run()
  },
  remove: (id: string) => db.prepare('DELETE FROM recently_closed_tabs WHERE id = ?').run(id),
  clear: () => db.prepare('DELETE FROM recently_closed_tabs').run(),
}

// Sessions (for sync)
export const sessions = {
  getAll: () => db.prepare('SELECT * FROM sessions ORDER BY updated_at DESC').all(),
  get: (id: string) => db.prepare('SELECT * FROM sessions WHERE id = ?').get(id),
  create: (session: { id: string; name?: string; data: string }) => {
    const now = Date.now()
    db.prepare('INSERT INTO sessions (id, name, data, created_at, updated_at) VALUES (?, ?, ?, ?, ?)')
      .run(session.id, session.name || null, session.data, now, now)
  },
  update: (id: string, updates: { name?: string; data?: string }) => {
    const fields: string[] = []
    const values: any[] = []
    if (updates.name !== undefined) { fields.push('name = ?'); values.push(updates.name) }
    if (updates.data !== undefined) { fields.push('data = ?'); values.push(updates.data) }
    fields.push('updated_at = ?')
    values.push(Date.now())
    values.push(id)
    if (fields.length > 1) {
      db.prepare(`UPDATE sessions SET ${fields.join(', ')} WHERE id = ?`).run(...values)
    }
  },
  delete: (id: string) => db.prepare('DELETE FROM sessions WHERE id = ?').run(id),
}

// OAuth Tokens (for Google sign-in and sync)
export const oauthTokens = {
  getByProvider: (provider: string) => db.prepare('SELECT * FROM oauth_tokens WHERE provider = ?').get(provider),
  getAll: () => db.prepare('SELECT * FROM oauth_tokens').all(),
  create: (token: { id: string; provider: string; access_token: string; refresh_token?: string; expires_at?: number; scope?: string; user_id?: string; user_email?: string; user_name?: string; user_picture?: string }) => {
    const now = Date.now()
    db.prepare(`INSERT INTO oauth_tokens (id, provider, access_token, refresh_token, expires_at, scope, user_id, user_email, user_name, user_picture, created_at, updated_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`)
      .run(token.id, token.provider, token.access_token, token.refresh_token || null, token.expires_at || null, token.scope || null, token.user_id || null, token.user_email || null, token.user_name || null, token.user_picture || null, now, now)
  },
  update: (id: string, updates: { access_token?: string; refresh_token?: string; expires_at?: number; scope?: string; user_id?: string; user_email?: string; user_name?: string; user_picture?: string }) => {
    const fields: string[] = []
    const values: any[] = []
    if (updates.access_token !== undefined) { fields.push('access_token = ?'); values.push(updates.access_token) }
    if (updates.refresh_token !== undefined) { fields.push('refresh_token = ?'); values.push(updates.refresh_token) }
    if (updates.expires_at !== undefined) { fields.push('expires_at = ?'); values.push(updates.expires_at) }
    if (updates.scope !== undefined) { fields.push('scope = ?'); values.push(updates.scope) }
    if (updates.user_id !== undefined) { fields.push('user_id = ?'); values.push(updates.user_id) }
    if (updates.user_email !== undefined) { fields.push('user_email = ?'); values.push(updates.user_email) }
    if (updates.user_name !== undefined) { fields.push('user_name = ?'); values.push(updates.user_name) }
    if (updates.user_picture !== undefined) { fields.push('user_picture = ?'); values.push(updates.user_picture) }
    fields.push('updated_at = ?')
    values.push(Date.now())
    values.push(id)
    if (fields.length > 1) {
      db.prepare(`UPDATE oauth_tokens SET ${fields.join(', ')} WHERE id = ?`).run(...values)
    }
  },
  delete: (provider: string) => db.prepare('DELETE FROM oauth_tokens WHERE provider = ?').run(provider),
  deleteAll: () => db.prepare('DELETE FROM oauth_tokens').run(),
}

// Sync Metadata
export const syncMetadata = {
  get: (key: string): string | undefined => {
    const row = db.prepare('SELECT value FROM sync_metadata WHERE key = ?').get(key) as DatabaseRow | undefined
    return row?.value as string | undefined
  },
  getAll: (): Record<string, string> => {
    const rows = db.prepare('SELECT key, value FROM sync_metadata').all() as DatabaseRow[]
    return rows.reduce((acc: Record<string, string>, row: DatabaseRow) => { acc[row.key as string] = row.value as string; return acc }, {})
  },
  set: (key: string, value: string): void => {
    const now = Date.now()
    db.prepare(`
      INSERT INTO sync_metadata (key, value, updated_at) VALUES (?, ?, ?)
      ON CONFLICT(key) DO UPDATE SET value = excluded.value, updated_at = excluded.updated_at
    `).run(key, value, now)
  },
  delete: (key: string): void => { db.prepare('DELETE FROM sync_metadata WHERE key = ?').run(key) },
}

// Database maintenance
export function vacuum(): void {
  db.exec('VACUUM')
}

export function close(): void {
  db.close()
}

export { db }