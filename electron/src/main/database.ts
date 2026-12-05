import Database from 'better-sqlite3'
import { app } from 'electron'
import * as path from 'path'
import * as fs from 'fs'
import { randomUUID } from 'node:crypto'
import type { OAuthToken } from '../shared/contracts'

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
    db.prepare('INSERT INTO bookmarks (id, title, url, folder_id, order_index, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?)').run(bookmark.id, bookmark.title, bookmark.url, bookmark.folder_id || null, bookmark.order_index || 0, now, now)
  },
  update: (id: string, updates: { title?: string; url?: string; folder_id?: string; order_index?: number }): void => {
    const fields: string[] = []
    const values: unknown[] = []
    if (updates.title !== undefined) { fields.push('title = ?'); values.push(updates.title) }
    if (updates.url !== undefined) { fields.push('url = ?'); values.push(updates.url) }
    if (updates.folder_id !== undefined) { fields.push('folder_id = ?'); values.push(updates.folder_id) }
    if (updates.order_index !== undefined) { fields.push('order_index = ?'); values.push(updates.order_index) }
    if (fields.length === 0) return
    fields.push('updated_at = ?')
    values.push(Date.now())
    values.push(id)
    db.prepare(`UPDATE bookmarks SET ${fields.join(', ')} WHERE id = ?`).run(...values)
  },
  delete: (id: string): void => { db.prepare('DELETE FROM bookmarks WHERE id = ?').run(id) },
  reorder: (updates: { id: string; order_index: number }[]): void => {
    const tx = db.transaction((items: { id: string; order_index: number }[]) => {
      const now = Date.now()
      for (const item of items) {
        db.prepare('UPDATE bookmarks SET order_index = ?, updated_at = ? WHERE id = ?').run(item.order_index, now, item.id)
      }
    })
    tx(updates)
  },
  moveToFolder: (bookmarkIds: string[], folderId: string | null): void => {
    const tx = db.transaction((items: string[]) => {
      const now = Date.now()
      for (const id of items) {
        db.prepare('UPDATE bookmarks SET folder_id = ?, updated_at = ? WHERE id = ?').run(folderId, now, id)
      }
    })
    tx(bookmarkIds)
  },
}

// Bookmark Folders
export const bookmarkFolders = {
  getAll: () => db.prepare('SELECT * FROM bookmark_folders ORDER BY order_index').all() as DatabaseRow[],
  get: (id: string) => db.prepare('SELECT * FROM bookmark_folders WHERE id = ?').get(id) as DatabaseRow | undefined,
  create: (folder: { id: string; title: string; parent_id?: string; order_index?: number }) => {
    const now = Date.now()
    db.prepare('INSERT INTO bookmark_folders (id, title, parent_id, order_index, created_at) VALUES (?, ?, ?, ?, ?)').run(folder.id, folder.title, folder.parent_id || null, folder.order_index || 0, now)
  },
  update: (id: string, updates: { title?: string; parent_id?: string; order_index?: number }) => {
    const fields: string[] = []
    const values: unknown[] = []
    if (updates.title !== undefined) { fields.push('title = ?'); values.push(updates.title) }
    if (updates.parent_id !== undefined) { fields.push('parent_id = ?'); values.push(updates.parent_id) }
    if (updates.order_index !== undefined) { fields.push('order_index = ?'); values.push(updates.order_index) }
    if (fields.length === 0) return
    fields.push('updated_at = ?')
    values.push(Date.now())
    values.push(id)
    db.prepare(`UPDATE bookmark_folders SET ${fields.join(', ')} WHERE id = ?`).run(...values)
  },
  delete: (id: string) => { db.prepare('DELETE FROM bookmark_folders WHERE id = ?').run(id) },
}

// History
export const history = {
  getAll: (limit = 1000, offset = 0): DatabaseRow[] => db.prepare('SELECT * FROM history ORDER BY last_visited_at DESC LIMIT ? OFFSET ?').all(limit, offset) as DatabaseRow[],
  get: (id: string): DatabaseRow | undefined => db.prepare('SELECT * FROM history WHERE id = ?').get(id) as DatabaseRow | undefined,
  search: (query: string, limit = 50): DatabaseRow[] => db.prepare('SELECT * FROM history WHERE title LIKE ? OR url LIKE ? ORDER BY last_visited_at DESC LIMIT ?').all(`%${query}%`, `%${query}%`, limit) as DatabaseRow[],
  addOrUpdate: (entry: { id: string; title: string; url: string }): void => {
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
  remove: (id: string): void => { db.prepare('DELETE FROM history WHERE id = ?').run(id) },
  clear: (): void => { db.prepare('DELETE FROM history').run() },
  getVisitCount: (url: string): { visit_count: number } | undefined => db.prepare('SELECT visit_count FROM history WHERE url = ?').get(url) as { visit_count: number } | undefined,
}

// Downloads
export const downloads = {
  getAll: (limit = 500, offset = 0): DatabaseRow[] => db.prepare('SELECT * FROM downloads ORDER BY start_time DESC LIMIT ? OFFSET ?').all(limit, offset) as DatabaseRow[],
  get: (id: string): DatabaseRow | undefined => db.prepare('SELECT * FROM downloads WHERE id = ?').get(id) as DatabaseRow | undefined,
  create: (download: { id: string; filename: string; path: string; total_bytes: number; mime_type?: string; referrer?: string }): void => {
    const now = Date.now()
    db.prepare('INSERT INTO downloads (id, filename, path, received_bytes, total_bytes, state, resumable, mime_type, referrer, start_time) VALUES (?, ?, ?, 0, ?, ?, 0, ?, ?, ?)').run(download.id, download.filename, download.path, download.total_bytes, 'progressing', download.mime_type || null, download.referrer || null, now)
  },
  updateProgress: (id: string, receivedBytes: number): void => {
    db.prepare('UPDATE downloads SET received_bytes = ?, updated_at = ? WHERE id = ?').run(receivedBytes, Date.now(), id)
  },
  updateState: (id: string, state: 'progressing' | 'paused' | 'completed' | 'cancelled' | 'interrupted', endTime?: number, errorMessage?: string): void => {
    const fields: string[] = ['state = ?', 'updated_at = ?']
    const values: unknown[] = [state, Date.now()]
    if (endTime) { fields.push('end_time = ?'); values.push(endTime) }
    if (errorMessage) { fields.push('error_message = ?'); values.push(errorMessage) }
    values.push(id)
    db.prepare(`UPDATE downloads SET ${fields.join(', ')} WHERE id = ?`).run(...values)
  },
  updateResumable: (id: string, resumable: boolean): void => {
    db.prepare('UPDATE downloads SET resumable = ?, updated_at = ? WHERE id = ?').run(resumable ? 1 : 0, Date.now(), id)
  },
  remove: (id: string): void => { db.prepare('DELETE FROM downloads WHERE id = ?').run(id) },
  clearCompleted: (): void => { db.prepare("DELETE FROM downloads WHERE state = 'completed'").run() },
}

// Passwords
export const passwords = {
  getAll: (): DatabaseRow[] => db.prepare('SELECT id, origin, username, created_at FROM passwords ORDER BY origin').all() as DatabaseRow[],
  get: (id: string): DatabaseRow | undefined => db.prepare('SELECT * FROM passwords WHERE id = ?').get(id) as DatabaseRow | undefined,
  getByOrigin: (origin: string): DatabaseRow[] => db.prepare('SELECT * FROM passwords WHERE origin = ?').all(origin) as DatabaseRow[],
  create: (password: { id: string; origin: string; username: string; password: string }): void => {
    const now = Date.now()
    db.prepare('INSERT INTO passwords (id, origin, username, password, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?)').run(password.id, password.origin, password.username, password.password, now, now)
  },
  update: (id: string, updates: { origin?: string; username?: string; password?: string }): void => {
    const fields: string[] = []
    const values: unknown[] = []
    if (updates.origin !== undefined) { fields.push('origin = ?'); values.push(updates.origin) }
    if (updates.username !== undefined) { fields.push('username = ?'); values.push(updates.username) }
    if (updates.password !== undefined) { fields.push('password = ?'); values.push(updates.password) }
    if (fields.length === 0) return
    fields.push('updated_at = ?')
    values.push(Date.now())
    values.push(id)
    db.prepare(`UPDATE passwords SET ${fields.join(', ')} WHERE id = ?`).run(...values)
  },
  delete: (id: string): void => { db.prepare('DELETE FROM passwords WHERE id = ?').run(id) },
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
    const tx = db.transaction((items: { key: string; value: string }[]) => {
      const now = Date.now()
      for (const item of items) {
        db.prepare(`
          INSERT INTO settings (key, value, updated_at) VALUES (?, ?, ?)
          ON CONFLICT(key) DO UPDATE SET value = excluded.value, updated_at = excluded.updated_at
        `).run(item.key, item.value, now)
      }
    })
    tx(entries)
  },
  delete: (key: string): void => { db.prepare('DELETE FROM settings WHERE key = ?').run(key) },
}

// Extensions
export const extensions = {
  getAll: (): DatabaseRow[] => db.prepare('SELECT * FROM extensions ORDER BY name').all() as DatabaseRow[],
  get: (id: string): DatabaseRow | undefined => db.prepare('SELECT * FROM extensions WHERE id = ?').get(id) as DatabaseRow | undefined,
  create: (ext: { id: string; name: string; version: string; path: string; manifest?: string; enabled?: boolean }): void => {
    const now = Date.now()
    db.prepare('INSERT INTO extensions (id, name, version, path, enabled, manifest, installed_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?)').run(ext.id, ext.name, ext.version, ext.path, ext.enabled ? 1 : 0, ext.manifest || null, now, now)
  },
  update: (id: string, updates: { name?: string; version?: string; path?: string; enabled?: boolean; manifest?: string }): void => {
    const fields: string[] = []
    const values: unknown[] = []
    if (updates.name !== undefined) { fields.push('name = ?'); values.push(updates.name) }
    if (updates.version !== undefined) { fields.push('version = ?'); values.push(updates.version) }
    if (updates.path !== undefined) { fields.push('path = ?'); values.push(updates.path) }
    if (updates.enabled !== undefined) { fields.push('enabled = ?'); values.push(updates.enabled ? 1 : 0) }
    if (updates.manifest !== undefined) { fields.push('manifest = ?'); values.push(updates.manifest) }
    if (fields.length === 0) return
    fields.push('updated_at = ?')
    values.push(Date.now())
    values.push(id)
    db.prepare(`UPDATE extensions SET ${fields.join(', ')} WHERE id = ?`).run(...values)
  },
  delete: (id: string): void => { db.prepare('DELETE FROM extensions WHERE id = ?').run(id) },
  toggleEnabled: (id: string, enabled: boolean): void => {
    db.prepare('UPDATE extensions SET enabled = ?, updated_at = ? WHERE id = ?').run(enabled ? 1 : 0, Date.now(), id)
  },
}

// Shortcuts
export const shortcuts = {
  getAll: (): DatabaseRow[] => db.prepare('SELECT * FROM shortcuts ORDER BY order_index').all() as DatabaseRow[],
  get: (id: string): DatabaseRow | undefined => db.prepare('SELECT * FROM shortcuts WHERE id = ?').get(id) as DatabaseRow | undefined,
  create: (shortcut: { id: string; title: string; url: string; icon?: string; order_index?: number }): void => {
    const now = Date.now()
    db.prepare('INSERT INTO shortcuts (id, title, url, icon, order_index, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?)').run(shortcut.id, shortcut.title, shortcut.url, shortcut.icon || null, shortcut.order_index || 0, now, now)
  },
  update: (id: string, updates: { title?: string; url?: string; icon?: string; order_index?: number }): void => {
    const fields: string[] = []
    const values: unknown[] = []
    if (updates.title !== undefined) { fields.push('title = ?'); values.push(updates.title) }
    if (updates.url !== undefined) { fields.push('url = ?'); values.push(updates.url) }
    if (updates.icon !== undefined) { fields.push('icon = ?'); values.push(updates.icon) }
    if (updates.order_index !== undefined) { fields.push('order_index = ?'); values.push(updates.order_index) }
    if (fields.length === 0) return
    fields.push('updated_at = ?')
    values.push(Date.now())
    values.push(id)
    db.prepare(`UPDATE shortcuts SET ${fields.join(', ')} WHERE id = ?`).run(...values)
  },
  updateFull: (shortcut: { id: string; title: string; url: string; icon?: string; order_index: number }): void => {
    const now = Date.now()
    db.prepare('UPDATE shortcuts SET title = ?, url = ?, icon = ?, order_index = ?, updated_at = ? WHERE id = ?').run(shortcut.title, shortcut.url, shortcut.icon || null, shortcut.order_index, now, shortcut.id)
  },
  delete: (id: string): void => { db.prepare('DELETE FROM shortcuts WHERE id = ?').run(id) },
  reorder: (updates: { id: string; order_index: number }[]): void => {
    const tx = db.transaction((items: { id: string; order_index: number }[]) => {
      const now = Date.now()
      for (const item of items) {
        db.prepare('UPDATE shortcuts SET order_index = ?, updated_at = ? WHERE id = ?').run(item.order_index, now, item.id)
      }
    })
    tx(updates)
  },
}

// Tab Groups
export const tabGroups = {
  getAll: (): (DatabaseRow & { tabIds: string[] })[] => {
    const groups = db.prepare('SELECT * FROM tab_groups ORDER BY created_at').all() as (DatabaseRow & { tabIds: string[] })[]
    for (const group of groups) {
      const tabIds = db.prepare('SELECT tab_id FROM tab_group_members WHERE group_id = ? ORDER BY order_index').all(group.id) as DatabaseRow[]
      group.tabIds = tabIds.map((r: DatabaseRow) => r.tab_id as string)
    }
    return groups
  },
  get: (id: string): (DatabaseRow & { tabIds: string[] }) | undefined => {
    const group = db.prepare('SELECT * FROM tab_groups WHERE id = ?').get(id) as (DatabaseRow & { tabIds: string[] }) | undefined
    if (group) {
      const tabIds = db.prepare('SELECT tab_id FROM tab_group_members WHERE group_id = ? ORDER BY order_index').all(id) as DatabaseRow[]
      group.tabIds = tabIds.map((r: DatabaseRow) => r.tab_id as string)
    }
    return group
  },
  create: (group: { id: string; title: string; color: string; collapsed?: boolean }): void => {
    const now = Date.now()
    db.prepare('INSERT INTO tab_groups (id, title, color, collapsed, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?)').run(group.id, group.title, group.color, group.collapsed ? 1 : 0, now, now)
  },
  update: (id: string, updates: { title?: string; color?: string; collapsed?: boolean }): void => {
    if (updates.title !== undefined || updates.color !== undefined || updates.collapsed !== undefined) {
      const now = Date.now()
      const collapsed = updates.collapsed !== undefined ? (updates.collapsed ? 1 : 0) : 0
      db.prepare('UPDATE tab_groups SET title = ?, color = ?, collapsed = ?, updated_at = ? WHERE id = ?').run(
        updates.title ?? '',
        updates.color ?? '',
        collapsed,
        now,
        id
      )
    }
  },
  delete: (id: string): void => {
    db.prepare('DELETE FROM tab_group_members WHERE group_id = ?').run(id)
    db.prepare('DELETE FROM tab_groups WHERE id = ?').run(id)
  },
  addTab: (groupId: string, tabId: string, orderIndex: number): void => {
    db.prepare('INSERT OR REPLACE INTO tab_group_members (tab_id, group_id, order_index) VALUES (?, ?, ?)').run(tabId, groupId, orderIndex)
  },
  removeTab: (tabId: string): void => {
    db.prepare('DELETE FROM tab_group_members WHERE tab_id = ?').run(tabId)
  },
  reorderTabs: (groupId: string, updates: { tabId: string; order_index: number }[]): void => {
    const tx = db.transaction((items: { tabId: string; order_index: number }[]) => {
      for (const item of items) {
        db.prepare('UPDATE tab_group_members SET order_index = ? WHERE tab_id = ? AND group_id = ?').run(item.order_index, item.tabId, groupId)
      }
    })
    tx(updates)
  },
  setCollapsed: (id: string, collapsed: boolean): void => {
    db.prepare('UPDATE tab_groups SET collapsed = ?, updated_at = ? WHERE id = ?').run(collapsed ? 1 : 0, Date.now(), id)
  },
}

// Recently Closed Tabs
export const recentlyClosedTabs = {
  getAll: (limit = 10): DatabaseRow[] => db.prepare('SELECT * FROM recently_closed_tabs ORDER BY closed_at DESC LIMIT ?').all(limit) as DatabaseRow[],
  add: (tab: { id: string; title: string; url: string; favicon?: string; group_id?: string; tab_data?: string }): void => {
    const now = Date.now()
    db.prepare('INSERT INTO recently_closed_tabs (id, title, url, favicon, group_id, closed_at, tab_data) VALUES (?, ?, ?, ?, ?, ?, ?)').run(tab.id, tab.title, tab.url, tab.favicon || null, tab.group_id || null, now, tab.tab_data || null)
    // Keep only last 50
    db.prepare('DELETE FROM recently_closed_tabs WHERE id NOT IN (SELECT id FROM recently_closed_tabs ORDER BY closed_at DESC LIMIT 50)').run()
  },
  remove: (id: string): void => { db.prepare('DELETE FROM recently_closed_tabs WHERE id = ?').run(id) },
  clear: (): void => { db.prepare('DELETE FROM recently_closed_tabs').run() },
}

// Sessions (for sync)
export const sessions = {
  getAll: (): DatabaseRow[] => db.prepare('SELECT * FROM sessions ORDER BY updated_at DESC').all() as DatabaseRow[],
  get: (id: string): DatabaseRow | undefined => db.prepare('SELECT * FROM sessions WHERE id = ?').get(id) as DatabaseRow | undefined,
  create: (session: { id: string; name?: string; data: string }): void => {
    const now = Date.now()
    db.prepare('INSERT INTO sessions (id, name, data, created_at, updated_at) VALUES (?, ?, ?, ?, ?)').run(session.id, session.name || null, session.data, now, now)
  },
  update: (id: string, updates: { name?: string; data?: string }): void => {
    if (updates.name !== undefined || updates.data !== undefined) {
      const now = Date.now()
      db.prepare('UPDATE sessions SET name = ?, data = ?, updated_at = ? WHERE id = ?').run(updates.name ?? null, updates.data ?? '', now, id)
    }
  },
  delete: (id: string): void => { db.prepare('DELETE FROM sessions WHERE id = ?').run(id) },
}

// OAuth Tokens (for Google sign-in and sync)
export const oauthTokens = {
  getByProvider: (provider: string): OAuthToken | undefined => {
    const row = db.prepare('SELECT * FROM oauth_tokens WHERE provider = ?').get(provider) as DatabaseRow | undefined
    if (!row) return undefined
    return row as unknown as OAuthToken
  },
  getAll: (): OAuthToken[] => {
    const rows = db.prepare('SELECT * FROM oauth_tokens').all() as DatabaseRow[]
    return rows.map(row => row as unknown as OAuthToken)
  },
  create: (token: OAuthToken): void => {
    const now = Date.now()
    db.prepare(`INSERT INTO oauth_tokens (id, provider, access_token, refresh_token, expires_at, scope, user_id, user_email, user_name, user_picture, created_at, updated_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`).run(token.id, token.provider, token.access_token, token.refresh_token || null, token.expires_at || null, token.scope || null, token.user_id || null, token.user_email || null, token.user_name || null, token.user_picture || null, now, now)
  },
  update: (id: string, updates: Partial<OAuthToken>): void => {
    const fields: string[] = []
    const values: unknown[] = []
    if (updates.access_token !== undefined) { fields.push('access_token = ?'); values.push(updates.access_token) }
    if (updates.refresh_token !== undefined) { fields.push('refresh_token = ?'); values.push(updates.refresh_token) }
    if (updates.expires_at !== undefined) { fields.push('expires_at = ?'); values.push(updates.expires_at) }
    if (updates.scope !== undefined) { fields.push('scope = ?'); values.push(updates.scope) }
    if (updates.user_id !== undefined) { fields.push('user_id = ?'); values.push(updates.user_id) }
    if (updates.user_email !== undefined) { fields.push('user_email = ?'); values.push(updates.user_email) }
    if (updates.user_name !== undefined) { fields.push('user_name = ?'); values.push(updates.user_name) }
    if (updates.user_picture !== undefined) { fields.push('user_picture = ?'); values.push(updates.user_picture) }
    if (fields.length === 0) return
    fields.push('updated_at = ?')
    values.push(Date.now())
    values.push(id)
    db.prepare(`UPDATE oauth_tokens SET ${fields.join(', ')} WHERE id = ?`).run(...values)
  },
  delete: (provider: string): void => { db.prepare('DELETE FROM oauth_tokens WHERE provider = ?').run(provider) },
  deleteAll: (): void => { db.prepare('DELETE FROM oauth_tokens').run() },
}

// Permissions table
db.exec(`
  CREATE TABLE IF NOT EXISTS permissions (
    id TEXT PRIMARY KEY,
    origin TEXT NOT NULL,
    permission TEXT NOT NULL,
    granted INTEGER NOT NULL,
    created_at INTEGER NOT NULL,
    updated_at INTEGER NOT NULL,
    UNIQUE(origin, permission)
  )
`)

db.exec(`
  CREATE INDEX IF NOT EXISTS idx_permissions_origin ON permissions(origin)
`)

// Permissions
export const permissions = {
  getAll: (): DatabaseRow[] => db.prepare('SELECT * FROM permissions ORDER BY origin').all() as DatabaseRow[],
  getByOrigin: (origin: string): DatabaseRow[] => db.prepare('SELECT * FROM permissions WHERE origin = ?').all(origin) as DatabaseRow[],
  get: (origin: string, permission: string): DatabaseRow | undefined => db.prepare('SELECT * FROM permissions WHERE origin = ? AND permission = ?').get(origin, permission) as DatabaseRow | undefined,
  set: (origin: string, permission: string, granted: boolean): void => {
    const now = Date.now()
    db.prepare(`
      INSERT INTO permissions (id, origin, permission, granted, created_at, updated_at)
      VALUES (?, ?, ?, ?, ?, ?)
      ON CONFLICT(origin, permission) DO UPDATE SET
        granted = excluded.granted,
        updated_at = excluded.updated_at
    `).run(randomUUID(), origin, permission, granted ? 1 : 0, now, now)
  },
  delete: (origin: string, permission?: string): void => {
    if (permission) {
      db.prepare('DELETE FROM permissions WHERE origin = ? AND permission = ?').run(origin, permission)
    } else {
      db.prepare('DELETE FROM permissions WHERE origin = ?').run(origin)
    }
  },
  clearAll: (): void => { db.prepare('DELETE FROM permissions').run() },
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