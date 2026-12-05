import { describe, expect, it, beforeEach, vi, afterEach, beforeAll } from 'vitest'
import * as fs from 'fs'

// Use vi.hoisted() to define mocks OUTSIDE vi.mock factory so they persist across vi.resetModules() calls
const { mockStmt, mockDb } = vi.hoisted(() => {
  const mockStmt = {
    run: vi.fn().mockReturnValue({ changes: 1, lastInsertRowid: 1 }),
    get: vi.fn().mockReturnValue(undefined),
    all: vi.fn().mockReturnValue([]),
  }

  const mockDb = {
    prepare: vi.fn().mockReturnValue(mockStmt),
    exec: vi.fn(),
    pragma: vi.fn(),
    transaction: vi.fn((fn) => fn),
    close: vi.fn(),
    _mockStmt: mockStmt,
  }

  return { mockStmt, mockDb }
})

// Mock better-sqlite3 with singleton pattern (using hoisted mocks)
vi.mock('better-sqlite3', () => {
  class MockDatabase {
    constructor() {
      return mockDb
    }
  }

  return {
    default: MockDatabase,
    __mockDb: mockDb,
  }
})

// Mock electron.app
vi.mock('electron', () => ({
  app: {
    getPath: vi.fn(() => '/tmp/test-user-data'),
  },
}))

// Mock fs
vi.mock('fs', () => ({
  existsSync: vi.fn(() => false),
  mkdirSync: vi.fn(),
}))

// Mock path - use forward slashes for cross-platform consistency
vi.mock('path', () => ({
  join: vi.fn((...args) => args.join('/')),
}))

// Mock node:crypto for randomUUID (if used by database.ts)
vi.mock('node:crypto', () => ({
  randomUUID: vi.fn(() => 'mock-uuid-' + Math.random().toString(36).slice(2)),
}))

describe('Database Module', () => {
  let database: typeof import('../database')

  async function importDatabase() {
    vi.resetModules()
    database = await import('../database')
  }

  beforeAll(async () => {
    await importDatabase()
  })

  beforeEach(async () => {
    // Re-import database module to ensure clean state with mocks reset
    await importDatabase()

    // Reset statement mocks
    mockStmt.run.mockReset()
    mockStmt.get.mockReset()
    mockStmt.all.mockReset()
    mockStmt.run.mockReturnValue({ changes: 1, lastInsertRowid: 1 })
    mockStmt.get.mockReturnValue(undefined)
    mockStmt.all.mockReturnValue([])

    // Reset database-level mocks
    mockDb.exec.mockReset()
    mockDb.pragma.mockReset()
    mockDb.transaction.mockReset()
    mockDb.close.mockReset()
    mockDb.prepare.mockReset()
    mockDb.prepare.mockReturnValue(mockStmt)
    mockDb.transaction.mockImplementation((fn: Function) => fn)

    // Reset fs mocks
    vi.mocked(fs.existsSync).mockReturnValue(false)
    vi.mocked(fs.mkdirSync).mockReset()
  })

  afterEach(() => {
    vi.resetModules()
  })

  describe('Database Initialization', () => {
    it('creates data directory if it does not exist', async () => {
      vi.mocked(fs.existsSync).mockReturnValue(false)
      await importDatabase()
      database.initializeDatabase()

      expect(fs.mkdirSync).toHaveBeenCalledWith('/tmp/test-user-data/database', { recursive: true })
    })

    it('does not create data directory if it already exists', async () => {
      vi.mocked(fs.existsSync).mockReturnValue(true)
      await importDatabase()
      database.initializeDatabase()

      expect(fs.mkdirSync).not.toHaveBeenCalled()
    })

    it('enables WAL mode and foreign keys', async () => {
      await importDatabase()
      database.initializeDatabase()

      expect(mockDb.pragma).toHaveBeenCalledWith('journal_mode = WAL')
      expect(mockDb.pragma).toHaveBeenCalledWith('foreign_keys = ON')
    })

    it('creates all tables and indexes', async () => {
      await importDatabase()
      database.initializeDatabase()

      const execCalls = mockDb.exec.mock.calls
      const sqlCalls = execCalls.map((call) => call[0])

      // Tables
      expect(sqlCalls.some((sql) => sql.includes('CREATE TABLE IF NOT EXISTS bookmarks'))).toBe(true)
      expect(sqlCalls.some((sql) => sql.includes('CREATE TABLE IF NOT EXISTS bookmark_folders'))).toBe(true)
      expect(sqlCalls.some((sql) => sql.includes('CREATE TABLE IF NOT EXISTS history'))).toBe(true)
      expect(sqlCalls.some((sql) => sql.includes('CREATE TABLE IF NOT EXISTS downloads'))).toBe(true)
      expect(sqlCalls.some((sql) => sql.includes('CREATE TABLE IF NOT EXISTS passwords'))).toBe(true)
      expect(sqlCalls.some((sql) => sql.includes('CREATE TABLE IF NOT EXISTS settings'))).toBe(true)
      expect(sqlCalls.some((sql) => sql.includes('CREATE TABLE IF NOT EXISTS extensions'))).toBe(true)
      expect(sqlCalls.some((sql) => sql.includes('CREATE TABLE IF NOT EXISTS shortcuts'))).toBe(true)
      expect(sqlCalls.some((sql) => sql.includes('CREATE TABLE IF NOT EXISTS tab_groups'))).toBe(true)
      expect(sqlCalls.some((sql) => sql.includes('CREATE TABLE IF NOT EXISTS tab_group_members'))).toBe(true)
      expect(sqlCalls.some((sql) => sql.includes('CREATE TABLE IF NOT EXISTS recently_closed_tabs'))).toBe(true)
      expect(sqlCalls.some((sql) => sql.includes('CREATE TABLE IF NOT EXISTS sessions'))).toBe(true)
      expect(sqlCalls.some((sql) => sql.includes('CREATE TABLE IF NOT EXISTS oauth_tokens'))).toBe(true)
      expect(sqlCalls.some((sql) => sql.includes('CREATE TABLE IF NOT EXISTS sync_metadata'))).toBe(true)

      // Indexes
      expect(sqlCalls.some((sql) => sql.includes('CREATE INDEX IF NOT EXISTS idx_history_last_visited'))).toBe(true)
      expect(sqlCalls.some((sql) => sql.includes('CREATE INDEX IF NOT EXISTS idx_history_url'))).toBe(true)
      expect(sqlCalls.some((sql) => sql.includes('CREATE INDEX IF NOT EXISTS idx_bookmarks_folder'))).toBe(true)
      expect(sqlCalls.some((sql) => sql.includes('CREATE INDEX IF NOT EXISTS idx_downloads_start_time'))).toBe(true)
      expect(sqlCalls.some((sql) => sql.includes('CREATE INDEX IF NOT EXISTS idx_passwords_origin'))).toBe(true)
      expect(sqlCalls.some((sql) => sql.includes('CREATE INDEX IF NOT EXISTS idx_recently_closed_closed_at'))).toBe(true)
    })

    it('inserts default bookmark folders', async () => {
      await importDatabase()
      database.initializeDatabase()

      expect(mockDb.prepare).toHaveBeenCalledWith(expect.stringContaining('INSERT OR IGNORE INTO bookmark_folders'))
      // Find the prepare call for bookmark_folders insert
      const prepareCalls = mockDb.prepare.mock.calls
      const insertCall = prepareCalls.find((call) => call[0]?.includes('bookmark_folders'))
      expect(insertCall).toBeDefined()
    })
  })

  describe('Bookmarks CRUD', () => {
    beforeEach(() => {
      mockStmt.all.mockReturnValue([
        { id: '1', title: 'Test', url: 'https://example.com', folder_id: 'bookmarks-bar', order_index: 0, created_at: 1000, updated_at: 1000 },
      ])
      mockStmt.get.mockReturnValue({ id: '1', title: 'Test', url: 'https://example.com', folder_id: 'bookmarks-bar', order_index: 0, created_at: 1000, updated_at: 1000 })
    })

    it('getAll returns all bookmarks ordered by order_index', () => {
      const result = database.bookmarks.getAll()

      expect(mockDb.prepare).toHaveBeenCalledWith('SELECT * FROM bookmarks ORDER BY order_index')
      expect(mockStmt.all).toHaveBeenCalled()
      expect(result).toHaveLength(1)
    })

    it('getByFolder returns bookmarks for a specific folder', () => {
      const result = database.bookmarks.getByFolder('bookmarks-bar')

      expect(mockDb.prepare).toHaveBeenCalledWith('SELECT * FROM bookmarks WHERE folder_id = ? OR (folder_id IS NULL AND ? IS NULL) ORDER BY order_index')
      expect(mockStmt.all).toHaveBeenCalledWith('bookmarks-bar', 'bookmarks-bar')
      expect(result).toHaveLength(1)
    })

    it('getByFolder returns bookmarks with null folder_id when folderId is null', () => {
      const result = database.bookmarks.getByFolder(null)

      expect(mockStmt.all).toHaveBeenCalledWith(null, null)
      expect(result).toHaveLength(1)
    })

    it('get returns a single bookmark by id', () => {
      const result = database.bookmarks.get('1')

      expect(mockDb.prepare).toHaveBeenCalledWith('SELECT * FROM bookmarks WHERE id = ?')
      expect(mockStmt.get).toHaveBeenCalledWith('1')
      expect(result).toEqual({ id: '1', title: 'Test', url: 'https://example.com', folder_id: 'bookmarks-bar', order_index: 0, created_at: 1000, updated_at: 1000 })
    })

    it('create inserts a new bookmark with timestamp', () => {
      database.bookmarks.create({ id: '2', title: 'New', url: 'https://new.com', folder_id: 'other-bookmarks', order_index: 1 })

      expect(mockDb.prepare).toHaveBeenCalledWith('INSERT INTO bookmarks (id, title, url, folder_id, order_index, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?)')
      expect(mockStmt.run).toHaveBeenCalledWith('2', 'New', 'https://new.com', 'other-bookmarks', 1, expect.any(Number), expect.any(Number))
    })

    it('update modifies specified fields and updates updated_at', () => {
      database.bookmarks.update('1', { title: 'Updated', url: 'https://updated.com' })

      expect(mockDb.prepare).toHaveBeenCalledWith('UPDATE bookmarks SET title = ?, url = ?, updated_at = ? WHERE id = ?')
      expect(mockStmt.run).toHaveBeenCalledWith('Updated', 'https://updated.com', expect.any(Number), '1')
    })

    it('update with only folder_id works correctly', () => {
      database.bookmarks.update('1', { folder_id: 'other-bookmarks' })

      expect(mockDb.prepare).toHaveBeenCalledWith('UPDATE bookmarks SET folder_id = ?, updated_at = ? WHERE id = ?')
      expect(mockStmt.run).toHaveBeenCalledWith('other-bookmarks', expect.any(Number), '1')
    })

    it('update with no changes does nothing', () => {
      database.bookmarks.update('1', {})

      expect(mockDb.prepare).not.toHaveBeenCalled()
      expect(mockStmt.run).not.toHaveBeenCalled()
    })

    it('delete removes a bookmark by id', () => {
      database.bookmarks.delete('1')

      expect(mockDb.prepare).toHaveBeenCalledWith('DELETE FROM bookmarks WHERE id = ?')
      expect(mockStmt.run).toHaveBeenCalledWith('1')
    })

    it('reorder updates order_index for multiple bookmarks in a transaction', () => {
      database.bookmarks.reorder([
        { id: '1', order_index: 0 },
        { id: '2', order_index: 1 },
      ])

      expect(mockDb.prepare).toHaveBeenCalledWith('UPDATE bookmarks SET order_index = ?, updated_at = ? WHERE id = ?')
      expect(mockStmt.run).toHaveBeenCalledTimes(2)
      expect(mockDb.transaction).toHaveBeenCalled()
    })

    it('moveToFolder moves multiple bookmarks to a folder in a transaction', () => {
      database.bookmarks.moveToFolder(['1', '2'], 'other-bookmarks')

      expect(mockDb.prepare).toHaveBeenCalledWith('UPDATE bookmarks SET folder_id = ?, updated_at = ? WHERE id = ?')
      expect(mockStmt.run).toHaveBeenCalledTimes(2)
      expect(mockDb.transaction).toHaveBeenCalled()
    })
  })

  describe('Bookmark Folders CRUD', () => {
    beforeEach(() => {
      mockStmt.all.mockReturnValue([
        { id: 'bookmarks-bar', title: 'Bookmarks Bar', parent_id: null, order_index: 0, created_at: 1000 },
      ])
      mockStmt.get.mockReturnValue({ id: 'bookmarks-bar', title: 'Bookmarks Bar', parent_id: null, order_index: 0, created_at: 1000 })
    })

    it('getAll returns all folders ordered by order_index', () => {
      const result = database.bookmarkFolders.getAll()

      expect(mockDb.prepare).toHaveBeenCalledWith('SELECT * FROM bookmark_folders ORDER BY order_index')
      expect(mockStmt.all).toHaveBeenCalled()
      expect(result).toHaveLength(1)
    })

    it('get returns a single folder by id', () => {
      const result = database.bookmarkFolders.get('bookmarks-bar')

      expect(mockDb.prepare).toHaveBeenCalledWith('SELECT * FROM bookmark_folders WHERE id = ?')
      expect(mockStmt.get).toHaveBeenCalledWith('bookmarks-bar')
      expect(result).toEqual({ id: 'bookmarks-bar', title: 'Bookmarks Bar', parent_id: null, order_index: 0, created_at: 1000 })
    })

    it('create inserts a new folder with timestamp', () => {
      database.bookmarkFolders.create({ id: 'new-folder', title: 'New Folder', parent_id: 'bookmarks-bar', order_index: 1 })

      expect(mockDb.prepare).toHaveBeenCalledWith('INSERT INTO bookmark_folders (id, title, parent_id, order_index, created_at) VALUES (?, ?, ?, ?, ?)')
      expect(mockStmt.run).toHaveBeenCalledWith('new-folder', 'New Folder', 'bookmarks-bar', 1, expect.any(Number))
    })

    it('update modifies specified fields', () => {
      database.bookmarkFolders.update('bookmarks-bar', { title: 'Updated Title' })

      expect(mockDb.prepare).toHaveBeenCalledWith('UPDATE bookmark_folders SET title = ?, updated_at = ? WHERE id = ?')
      expect(mockStmt.run).toHaveBeenCalledWith('Updated Title', expect.any(Number), 'bookmarks-bar')
    })

    it('update with parent_id works correctly', () => {
      database.bookmarkFolders.update('bookmarks-bar', { parent_id: 'other' })

      expect(mockDb.prepare).toHaveBeenCalledWith('UPDATE bookmark_folders SET parent_id = ?, updated_at = ? WHERE id = ?')
      expect(mockStmt.run).toHaveBeenCalledWith('other', expect.any(Number), 'bookmarks-bar')
    })

    it('update with no changes does nothing', () => {
      database.bookmarkFolders.update('bookmarks-bar', {})

      expect(mockDb.prepare).not.toHaveBeenCalled()
      expect(mockStmt.run).not.toHaveBeenCalled()
    })

    it('delete removes a folder by id', () => {
      database.bookmarkFolders.delete('bookmarks-bar')

      expect(mockDb.prepare).toHaveBeenCalledWith('DELETE FROM bookmark_folders WHERE id = ?')
      expect(mockStmt.run).toHaveBeenCalledWith('bookmarks-bar')
    })
  })

  describe('History CRUD', () => {
    beforeEach(() => {
      mockStmt.all.mockReturnValue([
        { id: '1', title: 'Test', url: 'https://example.com', visit_count: 1, last_visited_at: 1000 },
      ])
      mockStmt.get.mockReturnValue({ id: '1', title: 'Test', url: 'https://example.com', visit_count: 1, last_visited_at: 1000 })
    })

    it('getAll returns history with pagination', () => {
      const result = database.history.getAll(10, 0)

      expect(mockDb.prepare).toHaveBeenCalledWith('SELECT * FROM history ORDER BY last_visited_at DESC LIMIT ? OFFSET ?')
      expect(mockStmt.all).toHaveBeenCalledWith(10, 0)
      expect(result).toHaveLength(1)
    })

    it('get returns a single history entry by id', () => {
      const result = database.history.get('1')

      expect(mockDb.prepare).toHaveBeenCalledWith('SELECT * FROM history WHERE id = ?')
      expect(mockStmt.get).toHaveBeenCalledWith('1')
      expect(result).toEqual({ id: '1', title: 'Test', url: 'https://example.com', visit_count: 1, last_visited_at: 1000 })
    })

    it('search finds history by title or url', () => {
      const result = database.history.search('example')

      expect(mockDb.prepare).toHaveBeenCalledWith('SELECT * FROM history WHERE title LIKE ? OR url LIKE ? ORDER BY last_visited_at DESC LIMIT ?')
      expect(mockStmt.all).toHaveBeenCalledWith('%example%', '%example%', 50)
      expect(result).toHaveLength(1)
    })

    it('addOrUpdate inserts new entry or updates existing on URL conflict', () => {
      database.history.addOrUpdate({ id: '2', title: 'New', url: 'https://new.com' })

      expect(mockDb.prepare).toHaveBeenCalledWith(`
      INSERT INTO history (id, title, url, visit_count, last_visited_at, created_at)
      VALUES (?, ?, ?, 1, ?, ?)
      ON CONFLICT(url) DO UPDATE SET
        title = excluded.title,
        visit_count = visit_count + 1,
        last_visited_at = excluded.last_visited_at
    `)
      expect(mockStmt.run).toHaveBeenCalledWith('2', 'New', 'https://new.com', expect.any(Number), expect.any(Number))
    })

    it('remove deletes a history entry by id', () => {
      database.history.remove('1')

      expect(mockDb.prepare).toHaveBeenCalledWith('DELETE FROM history WHERE id = ?')
      expect(mockStmt.run).toHaveBeenCalledWith('1')
    })

    it('clear deletes all history entries', () => {
      database.history.clear()

      expect(mockDb.prepare).toHaveBeenCalledWith('DELETE FROM history')
      expect(mockStmt.run).toHaveBeenCalled()
    })

    it('getVisitCount returns visit count for a URL', () => {
      mockStmt.get.mockReturnValue({ visit_count: 5 })
      const result = database.history.getVisitCount('https://example.com')

      expect(mockDb.prepare).toHaveBeenCalledWith('SELECT visit_count FROM history WHERE url = ?')
      expect(mockStmt.get).toHaveBeenCalledWith('https://example.com')
      expect(result).toEqual({ visit_count: 5 })
    })
  })

  describe('Downloads CRUD', () => {
    beforeEach(() => {
      mockStmt.all.mockReturnValue([
        { id: '1', filename: 'test.pdf', path: '/downloads/test.pdf', received_bytes: 500, total_bytes: 1000, state: 'in_progress', mime_type: 'application/pdf', referrer: 'https://example.com', start_time: 1000, end_time: null, error_message: null },
      ])
      mockStmt.get.mockReturnValue({ id: '1', filename: 'test.pdf', path: '/downloads/test.pdf', received_bytes: 500, total_bytes: 1000, state: 'in_progress', mime_type: 'application/pdf', referrer: 'https://example.com', start_time: 1000, end_time: null, error_message: null })
    })

    it('getAll returns downloads with pagination', () => {
      const result = database.downloads.getAll(10, 0)

      expect(mockDb.prepare).toHaveBeenCalledWith('SELECT * FROM downloads ORDER BY start_time DESC LIMIT ? OFFSET ?')
      expect(mockStmt.all).toHaveBeenCalledWith(10, 0)
      expect(result).toHaveLength(1)
    })

    it('get returns a single download by id', () => {
      const result = database.downloads.get('1')

      expect(mockDb.prepare).toHaveBeenCalledWith('SELECT * FROM downloads WHERE id = ?')
      expect(mockStmt.get).toHaveBeenCalledWith('1')
      expect(result).toEqual({ id: '1', filename: 'test.pdf', path: '/downloads/test.pdf', received_bytes: 500, total_bytes: 1000, state: 'in_progress', mime_type: 'application/pdf', referrer: 'https://example.com', start_time: 1000, end_time: null, error_message: null })
    })

    it('create inserts a new download with defaults', () => {
      database.downloads.create({ id: '2', filename: 'new.pdf', path: '/downloads/new.pdf', total_bytes: 2000, mime_type: 'application/pdf', referrer: 'https://example.com' })

      expect(mockDb.prepare).toHaveBeenCalledWith('INSERT INTO downloads (id, filename, path, received_bytes, total_bytes, state, resumable, mime_type, referrer, start_time) VALUES (?, ?, ?, 0, ?, ?, 0, ?, ?, ?)')
      expect(mockStmt.run).toHaveBeenCalledWith('2', 'new.pdf', '/downloads/new.pdf', 2000, 'progressing', 'application/pdf', 'https://example.com', expect.any(Number))
    })

    it('updateProgress updates received_bytes', () => {
      database.downloads.updateProgress('1', 750)

      expect(mockDb.prepare).toHaveBeenCalledWith('UPDATE downloads SET received_bytes = ?, updated_at = ? WHERE id = ?')
      expect(mockStmt.run).toHaveBeenCalledWith(750, expect.any(Number), '1')
    })

    it('updateState updates state and optional end_time and error_message', () => {
      database.downloads.updateState('1', 'completed', 2000)

      expect(mockDb.prepare).toHaveBeenCalledWith('UPDATE downloads SET state = ?, updated_at = ?, end_time = ? WHERE id = ?')
      expect(mockStmt.run).toHaveBeenCalledWith('completed', expect.any(Number), 2000, '1')
    })

    it('updateState with error message includes error_message', () => {
      database.downloads.updateState('1', 'cancelled', 2000, 'Network error')

      expect(mockStmt.run).toHaveBeenCalledWith('cancelled', expect.any(Number), 2000, 'Network error', '1')
    })

    it('updateResumable updates resumable flag', () => {
      database.downloads.updateResumable('1', true)

      expect(mockDb.prepare).toHaveBeenCalledWith('UPDATE downloads SET resumable = ?, updated_at = ? WHERE id = ?')
      expect(mockStmt.run).toHaveBeenCalledWith(1, expect.any(Number), '1')
    })

    it('remove deletes a download by id', () => {
      database.downloads.remove('1')

      expect(mockDb.prepare).toHaveBeenCalledWith('DELETE FROM downloads WHERE id = ?')
      expect(mockStmt.run).toHaveBeenCalledWith('1')
    })

    it('clearCompleted deletes only completed downloads', () => {
      database.downloads.clearCompleted()

      expect(mockDb.prepare).toHaveBeenCalledWith("DELETE FROM downloads WHERE state = 'completed'")
      expect(mockStmt.run).toHaveBeenCalled()
    })
  })

  describe('Passwords CRUD', () => {
    beforeEach(() => {
      mockStmt.all.mockReturnValue([
        { id: '1', origin: 'https://example.com', username: 'user', created_at: 1000 },
      ])
      mockStmt.get.mockReturnValue({ id: '1', origin: 'https://example.com', username: 'user', password: 'encrypted', created_at: 1000 })
    })

    it('getAll returns passwords without password field', () => {
      const result = database.passwords.getAll()

      expect(mockDb.prepare).toHaveBeenCalledWith('SELECT id, origin, username, created_at FROM passwords ORDER BY origin')
      expect(mockStmt.all).toHaveBeenCalled()
      expect(result).toHaveLength(1)
      expect(result[0]).not.toHaveProperty('password')
    })

    it('get returns a single password with all fields', () => {
      const result = database.passwords.get('1')

      expect(mockDb.prepare).toHaveBeenCalledWith('SELECT * FROM passwords WHERE id = ?')
      expect(mockStmt.get).toHaveBeenCalledWith('1')
      expect(result).toEqual({ id: '1', origin: 'https://example.com', username: 'user', password: 'encrypted', created_at: 1000 })
    })

    it('getByOrigin returns all passwords for an origin', () => {
      const result = database.passwords.getByOrigin('https://example.com')

      expect(mockDb.prepare).toHaveBeenCalledWith('SELECT * FROM passwords WHERE origin = ?')
      expect(mockStmt.all).toHaveBeenCalledWith('https://example.com')
      expect(result).toHaveLength(1)
    })

    it('create inserts a new password with timestamps', () => {
      database.passwords.create({ id: '2', origin: 'https://new.com', username: 'newuser', password: 'encrypted' })

      expect(mockDb.prepare).toHaveBeenCalledWith('INSERT INTO passwords (id, origin, username, password, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?)')
      expect(mockStmt.run).toHaveBeenCalledWith('2', 'https://new.com', 'newuser', 'encrypted', expect.any(Number), expect.any(Number))
    })

    it('update modifies specified fields and updates updated_at', () => {
      database.passwords.update('1', { username: 'updated' })

      expect(mockDb.prepare).toHaveBeenCalledWith('UPDATE passwords SET username = ?, updated_at = ? WHERE id = ?')
      expect(mockStmt.run).toHaveBeenCalledWith('updated', expect.any(Number), '1')
    })

    it('update with only origin works', () => {
      database.passwords.update('1', { origin: 'https://updated.com' })

      expect(mockDb.prepare).toHaveBeenCalledWith('UPDATE passwords SET origin = ?, updated_at = ? WHERE id = ?')
      expect(mockStmt.run).toHaveBeenCalledWith('https://updated.com', expect.any(Number), '1')
    })

    it('update with no changes does nothing', () => {
      database.passwords.update('1', {})

      expect(mockDb.prepare).not.toHaveBeenCalled()
      expect(mockStmt.run).not.toHaveBeenCalled()
    })

    it('delete removes a password by id', () => {
      database.passwords.delete('1')

      expect(mockDb.prepare).toHaveBeenCalledWith('DELETE FROM passwords WHERE id = ?')
      expect(mockStmt.run).toHaveBeenCalledWith('1')
    })
  })

  describe('Settings CRUD', () => {
    beforeEach(() => {
      mockStmt.all.mockReturnValue([
        { key: 'theme', value: 'dark' },
        { key: 'language', value: 'en' },
      ])
      mockStmt.get.mockReturnValue({ key: 'theme', value: 'dark' })
    })

    it('get returns value for a key', () => {
      const result = database.settings.get('theme')

      expect(mockDb.prepare).toHaveBeenCalledWith('SELECT value FROM settings WHERE key = ?')
      expect(mockStmt.get).toHaveBeenCalledWith('theme')
      expect(result).toBe('dark')
    })

    it('getAll returns all settings as an object', () => {
      const result = database.settings.getAll()

      expect(mockDb.prepare).toHaveBeenCalledWith('SELECT key, value FROM settings')
      expect(mockStmt.all).toHaveBeenCalled()
      expect(result).toEqual({ theme: 'dark', language: 'en' })
    })

    it('set inserts or updates a setting', () => {
      database.settings.set('theme', 'light')

      expect(mockDb.prepare).toHaveBeenCalledWith(`
      INSERT INTO settings (key, value, updated_at) VALUES (?, ?, ?)
      ON CONFLICT(key) DO UPDATE SET value = excluded.value, updated_at = excluded.updated_at
    `)
      expect(mockStmt.run).toHaveBeenCalledWith('theme', 'light', expect.any(Number))
    })

    it('setMultiple inserts or updates multiple settings in a transaction', () => {
      database.settings.setMultiple([{ key: 'theme', value: 'light' }, { key: 'language', value: 'fr' }])

      expect(mockDb.prepare).toHaveBeenCalledWith(
        expect.stringContaining('INSERT INTO settings (key, value, updated_at) VALUES (?, ?, ?)')
      )
      expect(mockDb.prepare).toHaveBeenCalledWith(
        expect.stringContaining('ON CONFLICT(key) DO UPDATE SET value = excluded.value, updated_at = excluded.updated_at')
      )
      expect(mockStmt.run).toHaveBeenCalledTimes(2)
      expect(mockDb.transaction).toHaveBeenCalled()
    })

    it('delete removes a setting by key', () => {
      database.settings.delete('theme')

      expect(mockDb.prepare).toHaveBeenCalledWith('DELETE FROM settings WHERE key = ?')
      expect(mockStmt.run).toHaveBeenCalledWith('theme')
    })
  })

  describe('Extensions CRUD', () => {
    beforeEach(() => {
      mockStmt.all.mockReturnValue([
        { id: 'ext-1', name: 'Test Extension', version: '1.0.0', path: '/ext', enabled: 1, manifest: '{}', installed_at: 1000, updated_at: 1000 },
      ])
      mockStmt.get.mockReturnValue({ id: 'ext-1', name: 'Test Extension', version: '1.0.0', path: '/ext', enabled: 1, manifest: '{}' })
    })

    it('getAll returns all extensions ordered by name', () => {
      const result = database.extensions.getAll()

      expect(mockDb.prepare).toHaveBeenCalledWith('SELECT * FROM extensions ORDER BY name')
      expect(mockStmt.all).toHaveBeenCalled()
      expect(result).toHaveLength(1)
    })

    it('get returns a single extension by id', () => {
      const result = database.extensions.get('ext-1')

      expect(mockDb.prepare).toHaveBeenCalledWith('SELECT * FROM extensions WHERE id = ?')
      expect(mockStmt.get).toHaveBeenCalledWith('ext-1')
      expect(result).toEqual({ id: 'ext-1', name: 'Test Extension', version: '1.0.0', path: '/ext', enabled: 1, manifest: '{}' })
    })

    it('create inserts a new extension with defaults', () => {
      database.extensions.create({ id: 'ext-2', name: 'New Extension', version: '1.0.0', path: '/ext2' })

      expect(mockDb.prepare).toHaveBeenCalledWith('INSERT INTO extensions (id, name, version, path, enabled, manifest, installed_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?)')
      expect(mockStmt.run).toHaveBeenCalledWith('ext-2', 'New Extension', '1.0.0', '/ext2', 0, null, expect.any(Number), expect.any(Number))
    })

    it('create uses defaults for optional fields', () => {
      database.extensions.create({ id: 'ext-3', name: 'Minimal', version: '1.0.0', path: '/ext3', manifest: '{"name": "Minimal"}' })

      expect(mockStmt.run).toHaveBeenCalledWith('ext-3', 'Minimal', '1.0.0', '/ext3', 0, '{"name": "Minimal"}', expect.any(Number), expect.any(Number))
    })

    it('update modifies specified fields', () => {
      database.extensions.update('ext-1', { name: 'Updated', version: '2.0.0' })

      expect(mockDb.prepare).toHaveBeenCalledWith('UPDATE extensions SET name = ?, version = ?, updated_at = ? WHERE id = ?')
      expect(mockStmt.run).toHaveBeenCalledWith('Updated', '2.0.0', expect.any(Number), 'ext-1')
    })

    it('update with manifest works', () => {
      database.extensions.update('ext-1', { manifest: '{"updated": true}' })

      expect(mockDb.prepare).toHaveBeenCalledWith('UPDATE extensions SET manifest = ?, updated_at = ? WHERE id = ?')
      expect(mockStmt.run).toHaveBeenCalledWith('{"updated": true}', expect.any(Number), 'ext-1')
    })

    it('update with no changes does nothing', () => {
      database.extensions.update('ext-1', {})

      expect(mockDb.prepare).not.toHaveBeenCalled()
      expect(mockStmt.run).not.toHaveBeenCalled()
    })

    it('delete removes an extension by id', () => {
      database.extensions.delete('ext-1')

      expect(mockDb.prepare).toHaveBeenCalledWith('DELETE FROM extensions WHERE id = ?')
      expect(mockStmt.run).toHaveBeenCalledWith('ext-1')
    })

    it('toggleEnabled updates enabled state', () => {
      database.extensions.toggleEnabled('ext-1', false)

      expect(mockDb.prepare).toHaveBeenCalledWith('UPDATE extensions SET enabled = ?, updated_at = ? WHERE id = ?')
      expect(mockStmt.run).toHaveBeenCalledWith(0, expect.any(Number), 'ext-1')
    })
  })

  describe('Shortcuts CRUD', () => {
    beforeEach(() => {
      mockStmt.all.mockReturnValue([
        { id: '1', title: 'Shortcut', url: 'https://example.com', icon: 'icon.png', order_index: 0 },
      ])
      mockStmt.get.mockReturnValue({ id: '1', title: 'Shortcut', url: 'https://example.com', icon: 'icon.png', order_index: 0 })
    })

    it('getAll returns all shortcuts ordered by order_index', () => {
      const result = database.shortcuts.getAll()

      expect(mockDb.prepare).toHaveBeenCalledWith('SELECT * FROM shortcuts ORDER BY order_index')
      expect(mockStmt.all).toHaveBeenCalled()
      expect(result).toHaveLength(1)
    })

    it('get returns a single shortcut by id', () => {
      const result = database.shortcuts.get('1')

      expect(mockDb.prepare).toHaveBeenCalledWith('SELECT * FROM shortcuts WHERE id = ?')
      expect(mockStmt.get).toHaveBeenCalledWith('1')
      expect(result).toEqual({ id: '1', title: 'Shortcut', url: 'https://example.com', icon: 'icon.png', order_index: 0 })
    })

    it('create inserts a new shortcut', () => {
      database.shortcuts.create({ id: '2', title: 'New', url: 'https://new.com', icon: 'new.png', order_index: 1 })

      expect(mockDb.prepare).toHaveBeenCalledWith('INSERT INTO shortcuts (id, title, url, icon, order_index, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?)')
      expect(mockStmt.run).toHaveBeenCalledWith('2', 'New', 'https://new.com', 'new.png', 1, expect.any(Number), expect.any(Number))
    })

    it('update modifies specified fields', () => {
      database.shortcuts.update('1', { title: 'Updated', url: 'https://updated.com' })

      expect(mockDb.prepare).toHaveBeenCalledWith('UPDATE shortcuts SET title = ?, url = ?, updated_at = ? WHERE id = ?')
      expect(mockStmt.run).toHaveBeenCalledWith('Updated', 'https://updated.com', expect.any(Number), '1')
    })

    it('updateFull updates all fields', () => {
      database.shortcuts.updateFull({ id: '1', title: 'Full', url: 'https://full.com', icon: 'full.png', order_index: 5 })

      expect(mockDb.prepare).toHaveBeenCalledWith('UPDATE shortcuts SET title = ?, url = ?, icon = ?, order_index = ?, updated_at = ? WHERE id = ?')
      expect(mockStmt.run).toHaveBeenCalledWith('Full', 'https://full.com', 'full.png', 5, expect.any(Number), '1')
    })

    it('delete removes a shortcut by id', () => {
      database.shortcuts.delete('1')

      expect(mockDb.prepare).toHaveBeenCalledWith('DELETE FROM shortcuts WHERE id = ?')
      expect(mockStmt.run).toHaveBeenCalledWith('1')
    })

    it('reorder updates order_index for multiple shortcuts', () => {
      database.shortcuts.reorder([
        { id: '1', order_index: 0 },
        { id: '2', order_index: 1 },
      ])

      expect(mockDb.prepare).toHaveBeenCalledWith('UPDATE shortcuts SET order_index = ?, updated_at = ? WHERE id = ?')
      expect(mockStmt.run).toHaveBeenCalledTimes(2)
    })
  })

  describe('Tab Groups CRUD', () => {
    beforeEach(() => {
      // Default: empty array for tab_ids queries (when no tabs exist)
      mockStmt.all.mockReturnValue([])
      mockStmt.get.mockReturnValue({ id: 'group-1', title: 'Group', color: 'blue', collapsed: 0, created_at: 1000, updated_at: 1000 })
    })

    it('getAll returns all groups', () => {
      // Setup mock to return group data for the groups query
      mockStmt.all.mockReturnValueOnce([
        { id: 'group-1', title: 'Group', color: 'blue', collapsed: 0, created_at: 1000, updated_at: 1000 },
      ])
      const result = database.tabGroups.getAll()

      expect(mockDb.prepare).toHaveBeenCalledWith('SELECT * FROM tab_groups ORDER BY created_at')
      expect(mockDb.prepare).toHaveBeenCalledWith('SELECT tab_id FROM tab_group_members WHERE group_id = ? ORDER BY order_index')
      expect(mockStmt.all).toHaveBeenCalled()
      expect(result).toHaveLength(1)
      expect(result[0].tabIds).toEqual([])
    })

    it('get returns a single group by id', () => {
      const result = database.tabGroups.get('group-1')

      expect(mockDb.prepare).toHaveBeenCalledWith('SELECT * FROM tab_groups WHERE id = ?')
      expect(mockDb.prepare).toHaveBeenCalledWith('SELECT tab_id FROM tab_group_members WHERE group_id = ? ORDER BY order_index')
      expect(mockStmt.get).toHaveBeenCalledWith('group-1')
      expect(result).toEqual({ id: 'group-1', title: 'Group', color: 'blue', collapsed: 0, created_at: 1000, updated_at: 1000, tabIds: [] })
    })

    it('create inserts a new group', () => {
      database.tabGroups.create({ id: 'group-2', title: 'New Group', color: 'red', collapsed: false })

      expect(mockDb.prepare).toHaveBeenCalledWith('INSERT INTO tab_groups (id, title, color, collapsed, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?)')
      expect(mockStmt.run).toHaveBeenCalledWith('group-2', 'New Group', 'red', 0, expect.any(Number), expect.any(Number))
    })

    it('update modifies specified fields', () => {
      database.tabGroups.update('group-1', { title: 'Updated', color: 'green' })

      expect(mockDb.prepare).toHaveBeenCalledWith('UPDATE tab_groups SET title = ?, color = ?, collapsed = ?, updated_at = ? WHERE id = ?')
      expect(mockStmt.run).toHaveBeenCalledWith('Updated', 'green', 0, expect.any(Number), 'group-1')
    })

    it('delete removes a group by id', () => {
      database.tabGroups.delete('group-1')

      // First deletes from tab_group_members, then from tab_groups
      expect(mockDb.prepare).toHaveBeenCalledWith('DELETE FROM tab_group_members WHERE group_id = ?')
      expect(mockDb.prepare).toHaveBeenCalledWith('DELETE FROM tab_groups WHERE id = ?')
      expect(mockStmt.run).toHaveBeenCalledTimes(2)
    })

    it('addTab adds a tab to a group', () => {
      database.tabGroups.addTab('group-1', 'tab3', 2)

      expect(mockDb.prepare).toHaveBeenCalledWith('INSERT OR REPLACE INTO tab_group_members (tab_id, group_id, order_index) VALUES (?, ?, ?)')
      expect(mockStmt.run).toHaveBeenCalledWith('tab3', 'group-1', 2)
    })

    it('removeTab removes a tab from a group', () => {
      database.tabGroups.removeTab('tab1')

      expect(mockDb.prepare).toHaveBeenCalledWith('DELETE FROM tab_group_members WHERE tab_id = ?')
      expect(mockStmt.run).toHaveBeenCalledWith('tab1')
    })

    it('reorderTabs reorders tabs in a group', () => {
      database.tabGroups.reorderTabs('group-1', [{ tabId: 'tab1', order_index: 1 }, { tabId: 'tab2', order_index: 0 }])

      expect(mockDb.prepare).toHaveBeenCalledWith('UPDATE tab_group_members SET order_index = ? WHERE tab_id = ? AND group_id = ?')
      expect(mockStmt.run).toHaveBeenCalledTimes(2)
      expect(mockDb.transaction).toHaveBeenCalled()
    })

    it('setCollapsed updates collapsed state', () => {
      database.tabGroups.setCollapsed('group-1', true)

      expect(mockDb.prepare).toHaveBeenCalledWith('UPDATE tab_groups SET collapsed = ?, updated_at = ? WHERE id = ?')
      expect(mockStmt.run).toHaveBeenCalledWith(1, expect.any(Number), 'group-1')
    })
  })

  describe('Recently Closed Tabs CRUD', () => {
    beforeEach(() => {
      mockStmt.all.mockReturnValue([
        { id: 'tab-1', title: 'Closed Tab', url: 'https://example.com', favicon: 'favicon.ico', group_id: 'group-1', closed_at: 1000, tab_data: null },
      ])
      mockStmt.get.mockReturnValue({ id: 'tab-1', title: 'Closed Tab', url: 'https://example.com', favicon: 'favicon.ico', group_id: 'group-1', closed_at: 1000, tab_data: null })
    })

    it('getAll returns all recently closed tabs', () => {
      const result = database.recentlyClosedTabs.getAll()

      expect(mockDb.prepare).toHaveBeenCalledWith('SELECT * FROM recently_closed_tabs ORDER BY closed_at DESC LIMIT ?')
      expect(mockStmt.all).toHaveBeenCalledWith(10)
      expect(result).toHaveLength(1)
    })

    it('add inserts a new recently closed tab', () => {
      database.recentlyClosedTabs.add({ id: 'tab-2', title: 'New', url: 'https://new.com', favicon: 'new.ico', group_id: 'group-1' })

      expect(mockDb.prepare).toHaveBeenCalledWith('INSERT INTO recently_closed_tabs (id, title, url, favicon, group_id, closed_at, tab_data) VALUES (?, ?, ?, ?, ?, ?, ?)')
      expect(mockStmt.run).toHaveBeenCalledWith('tab-2', 'New', 'https://new.com', 'new.ico', 'group-1', expect.any(Number), null)
      expect(mockDb.prepare).toHaveBeenCalledWith('DELETE FROM recently_closed_tabs WHERE id NOT IN (SELECT id FROM recently_closed_tabs ORDER BY closed_at DESC LIMIT 50)')
    })

    it('remove removes a tab by id', () => {
      database.recentlyClosedTabs.remove('tab-1')

      expect(mockDb.prepare).toHaveBeenCalledWith('DELETE FROM recently_closed_tabs WHERE id = ?')
      expect(mockStmt.run).toHaveBeenCalledWith('tab-1')
    })

    it('clear removes all recently closed tabs', () => {
      database.recentlyClosedTabs.clear()

      expect(mockDb.prepare).toHaveBeenCalledWith('DELETE FROM recently_closed_tabs')
      expect(mockStmt.run).toHaveBeenCalled()
    })
  })

  describe('Sessions CRUD', () => {
    beforeEach(() => {
      mockStmt.all.mockReturnValue([
        { id: 'session-1', name: 'Session', data: '["tab1"]', created_at: 1000, updated_at: 1000 },
      ])
      mockStmt.get.mockReturnValue({ id: 'session-1', name: 'Session', data: '["tab1"]', created_at: 1000, updated_at: 1000 })
    })

    it('getAll returns all sessions', () => {
      const result = database.sessions.getAll()

      expect(mockDb.prepare).toHaveBeenCalledWith('SELECT * FROM sessions ORDER BY updated_at DESC')
      expect(mockStmt.all).toHaveBeenCalled()
      expect(result).toHaveLength(1)
    })

    it('get returns a single session by id', () => {
      const result = database.sessions.get('session-1')

      expect(mockDb.prepare).toHaveBeenCalledWith('SELECT * FROM sessions WHERE id = ?')
      expect(mockStmt.get).toHaveBeenCalledWith('session-1')
      expect(result).toEqual({ id: 'session-1', name: 'Session', data: '["tab1"]', created_at: 1000, updated_at: 1000 })
    })

    it('create inserts a new session', () => {
      database.sessions.create({ id: 'session-2', name: 'New', data: '["tab2"]' })

      expect(mockDb.prepare).toHaveBeenCalledWith('INSERT INTO sessions (id, name, data, created_at, updated_at) VALUES (?, ?, ?, ?, ?)')
      expect(mockStmt.run).toHaveBeenCalledWith('session-2', 'New', '["tab2"]', expect.any(Number), expect.any(Number))
    })

    it('update modifies specified fields', () => {
      database.sessions.update('session-1', { data: '["tab1","tab2"]' })

      expect(mockDb.prepare).toHaveBeenCalledWith('UPDATE sessions SET name = ?, data = ?, updated_at = ? WHERE id = ?')
      expect(mockStmt.run).toHaveBeenCalledWith(null, '["tab1","tab2"]', expect.any(Number), 'session-1')
    })

    it('delete removes a session by id', () => {
      database.sessions.delete('session-1')

      expect(mockDb.prepare).toHaveBeenCalledWith('DELETE FROM sessions WHERE id = ?')
      expect(mockStmt.run).toHaveBeenCalledWith('session-1')
    })
  })

  describe('OAuth Tokens CRUD', () => {
    beforeEach(() => {
      mockStmt.all.mockReturnValue([
        { id: '1', provider: 'google', access_token: 'token', refresh_token: 'refresh', expires_at: 2000, scope: 'email', user_id: '123', user_email: 'test@test.com', user_name: 'Test', user_picture: 'pic.png', created_at: 1000, updated_at: 1000 },
      ])
      mockStmt.get.mockReturnValue({ id: '1', provider: 'google', access_token: 'token', refresh_token: 'refresh', expires_at: 2000, scope: 'email', user_id: '123', user_email: 'test@test.com', user_name: 'Test', user_picture: 'pic.png', created_at: 1000, updated_at: 1000 })
    })

    it('getByProvider returns token for provider', () => {
      const result = database.oauthTokens.getByProvider('google')

      expect(mockDb.prepare).toHaveBeenCalledWith('SELECT * FROM oauth_tokens WHERE provider = ?')
      expect(mockStmt.get).toHaveBeenCalledWith('google')
      expect(result).toEqual({ id: '1', provider: 'google', access_token: 'token', refresh_token: 'refresh', expires_at: 2000, scope: 'email', user_id: '123', user_email: 'test@test.com', user_name: 'Test', user_picture: 'pic.png', created_at: 1000, updated_at: 1000 })
    })

    it('getAll returns all tokens', () => {
      const result = database.oauthTokens.getAll()

      expect(mockDb.prepare).toHaveBeenCalledWith('SELECT * FROM oauth_tokens')
      expect(mockStmt.all).toHaveBeenCalled()
      expect(result).toHaveLength(1)
    })

    it('create inserts a new token', () => {
      database.oauthTokens.create({ id: '2', provider: 'github', access_token: 'token2', refresh_token: 'refresh2', expires_at: 3000, scope: 'repo', user_id: '456', user_email: 'test2@test.com', user_name: 'Test2', user_picture: 'pic2.png' })

      expect(mockDb.prepare).toHaveBeenCalledWith(`INSERT INTO oauth_tokens (id, provider, access_token, refresh_token, expires_at, scope, user_id, user_email, user_name, user_picture, created_at, updated_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`)
      expect(mockStmt.run).toHaveBeenCalledWith('2', 'github', 'token2', 'refresh2', 3000, 'repo', '456', 'test2@test.com', 'Test2', 'pic2.png', expect.any(Number), expect.any(Number))
    })

    it('update modifies specified fields', () => {
      database.oauthTokens.update('1', { access_token: 'new-token', expires_at: 4000 })

      expect(mockDb.prepare).toHaveBeenCalledWith('UPDATE oauth_tokens SET access_token = ?, expires_at = ?, updated_at = ? WHERE id = ?')
      expect(mockStmt.run).toHaveBeenCalledWith('new-token', 4000, expect.any(Number), '1')
    })

    it('delete removes a token by provider', () => {
      database.oauthTokens.delete('google')

      expect(mockDb.prepare).toHaveBeenCalledWith('DELETE FROM oauth_tokens WHERE provider = ?')
      expect(mockStmt.run).toHaveBeenCalledWith('google')
    })

    it('deleteAll removes all tokens', () => {
      database.oauthTokens.deleteAll()

      expect(mockDb.prepare).toHaveBeenCalledWith('DELETE FROM oauth_tokens')
      expect(mockStmt.run).toHaveBeenCalled()
    })
  })

  describe('Sync Metadata CRUD', () => {
    beforeEach(() => {
      mockStmt.all.mockReturnValue([
        { key: 'last_sync', value: '1000', updated_at: 1000 },
      ])
      mockStmt.get.mockReturnValue({ key: 'last_sync', value: '1000', updated_at: 1000 })
    })

    it('get returns value for a key', () => {
      const result = database.syncMetadata.get('last_sync')

      expect(mockDb.prepare).toHaveBeenCalledWith('SELECT value FROM sync_metadata WHERE key = ?')
      expect(mockStmt.get).toHaveBeenCalledWith('last_sync')
      expect(result).toBe('1000')
    })

    it('getAll returns all metadata', () => {
      const result = database.syncMetadata.getAll()

      expect(mockDb.prepare).toHaveBeenCalledWith('SELECT key, value FROM sync_metadata')
      expect(mockStmt.all).toHaveBeenCalled()
      expect(result).toEqual({ last_sync: '1000' })
    })

    it('set inserts or updates a key', () => {
      database.syncMetadata.set('last_sync', '2000')

      expect(mockDb.prepare).toHaveBeenCalledWith(expect.stringContaining('INSERT INTO sync_metadata'))
      expect(mockDb.prepare).toHaveBeenCalledWith(expect.stringContaining('ON CONFLICT(key) DO UPDATE'))
      expect(mockStmt.run).toHaveBeenCalledWith('last_sync', '2000', expect.any(Number))
    })

    it('delete removes a key', () => {
      database.syncMetadata.delete('last_sync')

      expect(mockDb.prepare).toHaveBeenCalledWith('DELETE FROM sync_metadata WHERE key = ?')
      expect(mockStmt.run).toHaveBeenCalledWith('last_sync')
    })
  })

  describe('Database Maintenance', () => {
    beforeEach(async () => {
      // Re-import to get fresh module after vi.resetModules() in afterEach
      await importDatabase()
    })

    it('vacuum executes VACUUM command', () => {
      database.vacuum()
      expect(mockDb.exec).toHaveBeenCalledWith('VACUUM')
    })

    it('close closes the database connection', () => {
      database.close()
      expect(mockDb.close).toHaveBeenCalled()
    })

    it('exports db instance', () => {
      expect(database.db).toBe(mockDb)
    })
  })
})