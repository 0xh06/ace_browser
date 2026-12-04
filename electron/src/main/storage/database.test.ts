import { describe, expect, it, beforeEach, vi, afterEach, beforeAll } from 'vitest'
import * as fs from 'fs'

// Create mock statement
const createMockStmt = () => ({
  run: vi.fn().mockReturnValue({ changes: 1, lastInsertRowid: 1 }),
  get: vi.fn().mockReturnValue(undefined),
  all: vi.fn().mockReturnValue([]),
})

// Create mock database class constructor
let MockDbConstructor: any
let mockStmtInstance: any

const createMockDbClass = () => {
  mockStmtInstance = createMockStmt()

  const MockDbClass = function(this: any, path: string) {
    this.prepare = vi.fn().mockReturnValue(mockStmtInstance)
    this.exec = vi.fn()
    this.pragma = vi.fn()
    this.transaction = vi.fn((fn: Function) => fn)
    this.close = vi.fn()
    this._mockStmt = mockStmtInstance
    return this
  }

  return MockDbClass
}

// Mock better-sqlite3
vi.mock('better-sqlite3', () => {
  MockDbConstructor = createMockDbClass()
  return {
    default: MockDbConstructor,
    __getMockStmt: () => mockStmtInstance,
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

describe('Database Module', () => {
  let database: typeof import('../database')
  let mockDbInstance: any

  async function importDatabase() {
    vi.resetModules()
    const betterSqlite3 = await import('better-sqlite3')
    mockDbInstance = new betterSqlite3.default('/tmp/test.db')
    database = await import('../database')
  }

  beforeAll(async () => {
    await importDatabase()
  })

  beforeEach(() => {
    // Reset only statement mocks, not the database prepare mock
    mockStmtInstance.run.mockReset()
    mockStmtInstance.get.mockReset()
    mockStmtInstance.all.mockReset()
    mockStmtInstance.run.mockReturnValue({ changes: 1, lastInsertRowid: 1 })
    mockStmtInstance.get.mockReturnValue(undefined)
    mockStmtInstance.all.mockReturnValue([])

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

      expect(mockDbInstance.pragma).toHaveBeenCalledWith('journal_mode = WAL')
      expect(mockDbInstance.pragma).toHaveBeenCalledWith('foreign_keys = ON')
    })

    it('creates all tables and indexes', async () => {
      await importDatabase()
      database.initializeDatabase()

      const execCalls = mockDbInstance.exec.mock.calls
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

      expect(mockStmtInstance.prepare).toHaveBeenCalledWith(expect.stringContaining('INSERT OR IGNORE INTO bookmark_folders'))
      const insertFolderStmt = mockStmtInstance.prepare.mock.results.find(
        (r) => r.value && typeof r.value.run === 'function' && mockStmtInstance.prepare.mock.calls[mockStmtInstance.prepare.mock.results.indexOf(r)]?.[0]?.includes('bookmark_folders')
      )
      expect(insertFolderStmt).toBeDefined()
    })
  })

  describe('Bookmarks CRUD', () => {
    beforeEach(() => {
      mockStmtInstance.all.mockReturnValue([
        { id: '1', title: 'Test', url: 'https://example.com', folder_id: 'bookmarks-bar', order_index: 0, created_at: 1000, updated_at: 1000 },
      ])
      mockStmtInstance.get.mockReturnValue({ id: '1', title: 'Test', url: 'https://example.com', folder_id: 'bookmarks-bar', order_index: 0, created_at: 1000, updated_at: 1000 })
    })

    it('getAll returns all bookmarks ordered by order_index', () => {
      const result = database.bookmarks.getAll()

      expect(mockStmtInstance.prepare).toHaveBeenCalledWith('SELECT * FROM bookmarks ORDER BY order_index')
      expect(mockStmtInstance.all).toHaveBeenCalled()
      expect(result).toHaveLength(1)
    })

    it('getByFolder returns bookmarks for a specific folder', () => {
      const result = database.bookmarks.getByFolder('bookmarks-bar')

      expect(mockStmtInstance.prepare).toHaveBeenCalledWith('SELECT * FROM bookmarks WHERE folder_id = ? OR (folder_id IS NULL AND ? IS NULL) ORDER BY order_index')
      expect(mockStmtInstance.all).toHaveBeenCalledWith('bookmarks-bar', 'bookmarks-bar')
      expect(result).toHaveLength(1)
    })

    it('getByFolder returns bookmarks with null folder_id when folderId is null', () => {
      const result = database.bookmarks.getByFolder(null)

      expect(mockStmtInstance.all).toHaveBeenCalledWith(null, null)
      expect(result).toHaveLength(1)
    })

    it('get returns a single bookmark by id', () => {
      const result = database.bookmarks.get('1')

      expect(mockStmtInstance.prepare).toHaveBeenCalledWith('SELECT * FROM bookmarks WHERE id = ?')
      expect(mockStmtInstance.get).toHaveBeenCalledWith('1')
      expect(result).toEqual({ id: '1', title: 'Test', url: 'https://example.com', folder_id: 'bookmarks-bar', order_index: 0, created_at: 1000, updated_at: 1000 })
    })

    it('create inserts a new bookmark with timestamp', () => {
      database.bookmarks.create({ id: '2', title: 'New', url: 'https://new.com', folder_id: 'other-bookmarks', order_index: 1 })

      expect(mockStmtInstance.prepare).toHaveBeenCalledWith('INSERT INTO bookmarks (id, title, url, folder_id, order_index, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?)')
      expect(mockStmtInstance.run).toHaveBeenCalledWith('2', 'New', 'https://new.com', 'other-bookmarks', 1, expect.any(Number), expect.any(Number))
    })

    it('create uses defaults for optional fields', () => {
      database.bookmarks.create({ id: '3', title: 'Minimal', url: 'https://minimal.com' })

      expect(mockStmtInstance.run).toHaveBeenCalledWith('3', 'Minimal', 'https://minimal.com', null, 0, expect.any(Number), expect.any(Number))
    })

    it('update modifies specified fields and updates updated_at', () => {
      database.bookmarks.update('1', { title: 'Updated', url: 'https://updated.com' })

      expect(mockStmtInstance.prepare).toHaveBeenCalledWith('UPDATE bookmarks SET title = ?, url = ?, updated_at = ? WHERE id = ?')
      expect(mockStmtInstance.run).toHaveBeenCalledWith('Updated', 'https://updated.com', expect.any(Number), '1')
    })

    it('update with only folder_id works correctly', () => {
      database.bookmarks.update('1', { folder_id: 'mobile-bookmarks' })

      expect(mockStmtInstance.prepare).toHaveBeenCalledWith('UPDATE bookmarks SET folder_id = ?, updated_at = ? WHERE id = ?')
      expect(mockStmtInstance.run).toHaveBeenCalledWith('mobile-bookmarks', expect.any(Number), '1')
    })

    it('update with no changes does nothing', () => {
      database.bookmarks.update('1', {})

      expect(mockStmtInstance.prepare).not.toHaveBeenCalled()
      expect(mockStmtInstance.run).not.toHaveBeenCalled()
    })

    it('delete removes a bookmark by id', () => {
      database.bookmarks.delete('1')

      expect(mockStmtInstance.prepare).toHaveBeenCalledWith('DELETE FROM bookmarks WHERE id = ?')
      expect(mockStmtInstance.run).toHaveBeenCalledWith('1')
    })

    it('reorder updates order_index for multiple bookmarks in a transaction', () => {
      const updates = [{ id: '1', order_index: 2 }, { id: '2', order_index: 1 }]
      database.bookmarks.reorder(updates)

      expect(mockDbInstance.transaction).toHaveBeenCalled()
      expect(mockStmtInstance.prepare).toHaveBeenCalledWith('UPDATE bookmarks SET order_index = ?, updated_at = ? WHERE id = ?')
    })

    it('moveToFolder moves multiple bookmarks to a folder in a transaction', () => {
      database.bookmarks.moveToFolder(['1', '2'], 'other-bookmarks')

      expect(mockDbInstance.transaction).toHaveBeenCalled()
      expect(mockStmtInstance.prepare).toHaveBeenCalledWith('UPDATE bookmarks SET folder_id = ?, updated_at = ? WHERE id = ?')
    })

    it('moveToFolder with null folderId sets folder_id to NULL', () => {
      database.bookmarks.moveToFolder(['1'], null)

      expect(mockStmtInstance.run).toHaveBeenCalledWith(null, expect.any(Number), '1')
    })
  })

  describe('Bookmark Folders CRUD', () => {
    beforeEach(() => {
      mockStmtInstance.all.mockReturnValue([
        { id: 'bookmarks-bar', title: 'Barre de favoris', parent_id: null, order_index: 0, created_at: 1000 },
      ])
      mockStmtInstance.get.mockReturnValue({ id: 'bookmarks-bar', title: 'Barre de favoris', parent_id: null, order_index: 0, created_at: 1000 })
    })

    it('getAll returns all folders ordered by order_index', () => {
      const result = database.bookmarkFolders.getAll()

      expect(mockStmtInstance.prepare).toHaveBeenCalledWith('SELECT * FROM bookmark_folders ORDER BY order_index')
      expect(result).toHaveLength(1)
    })

    it('get returns a single folder by id', () => {
      const result = database.bookmarkFolders.get('bookmarks-bar')

      expect(mockStmtInstance.prepare).toHaveBeenCalledWith('SELECT * FROM bookmark_folders WHERE id = ?')
      expect(mockStmtInstance.get).toHaveBeenCalledWith('bookmarks-bar')
      expect(result).toEqual({ id: 'bookmarks-bar', title: 'Barre de favoris', parent_id: null, order_index: 0, created_at: 1000 })
    })

    it('create inserts a new folder with timestamp', () => {
      database.bookmarkFolders.create({ id: 'new-folder', title: 'New Folder', parent_id: 'bookmarks-bar', order_index: 1 })

      expect(mockStmtInstance.prepare).toHaveBeenCalledWith('INSERT INTO bookmark_folders (id, title, parent_id, order_index, created_at) VALUES (?, ?, ?, ?, ?)')
      expect(mockStmtInstance.run).toHaveBeenCalledWith('new-folder', 'New Folder', 'bookmarks-bar', 1, expect.any(Number))
    })

    it('create uses defaults for optional fields', () => {
      database.bookmarkFolders.create({ id: 'minimal', title: 'Minimal' })

      expect(mockStmtInstance.run).toHaveBeenCalledWith('minimal', 'Minimal', null, 0, expect.any(Number))
    })

    it('update modifies specified fields', () => {
      database.bookmarkFolders.update('bookmarks-bar', { title: 'Updated Title', order_index: 5 })

      expect(mockStmtInstance.prepare).toHaveBeenCalledWith('UPDATE bookmark_folders SET title = ?, order_index = ? WHERE id = ?')
      expect(mockStmtInstance.run).toHaveBeenCalledWith('Updated Title', 5, 'bookmarks-bar')
    })

    it('update with parent_id works correctly', () => {
      database.bookmarkFolders.update('bookmarks-bar', { parent_id: 'other-bookmarks' })

      expect(mockStmtInstance.prepare).toHaveBeenCalledWith('UPDATE bookmark_folders SET parent_id = ? WHERE id = ?')
      expect(mockStmtInstance.run).toHaveBeenCalledWith('other-bookmarks', 'bookmarks-bar')
    })

    it('update with no changes does nothing', () => {
      database.bookmarkFolders.update('bookmarks-bar', {})

      expect(mockStmtInstance.prepare).not.toHaveBeenCalled()
    })

    it('delete removes a folder by id', () => {
      database.bookmarkFolders.delete('bookmarks-bar')

      expect(mockStmtInstance.prepare).toHaveBeenCalledWith('DELETE FROM bookmark_folders WHERE id = ?')
      expect(mockStmtInstance.run).toHaveBeenCalledWith('bookmarks-bar')
    })
  })

  describe('History CRUD', () => {
    beforeEach(() => {
      mockStmtInstance.all.mockReturnValue([
        { id: '1', title: 'Test', url: 'https://example.com', visit_count: 5, last_visited_at: 1000, created_at: 500 },
      ])
      mockStmtInstance.get.mockReturnValue({ id: '1', title: 'Test', url: 'https://example.com', visit_count: 5, last_visited_at: 1000, created_at: 500 })
    })

    it('getAll returns history with pagination', () => {
      const result = database.history.getAll(100, 50)

      expect(mockStmtInstance.prepare).toHaveBeenCalledWith('SELECT * FROM history ORDER BY last_visited_at DESC LIMIT ? OFFSET ?')
      expect(mockStmtInstance.all).toHaveBeenCalledWith(100, 50)
      expect(result).toHaveLength(1)
    })

    it('getAll uses default pagination', () => {
      database.history.getAll()

      expect(mockStmtInstance.all).toHaveBeenCalledWith(1000, 0)
    })

    it('get returns a single history entry by id', () => {
      const result = database.history.get('1')

      expect(mockStmtInstance.prepare).toHaveBeenCalledWith('SELECT * FROM history WHERE id = ?')
      expect(mockStmtInstance.get).toHaveBeenCalledWith('1')
      expect(result).toEqual({ id: '1', title: 'Test', url: 'https://example.com', visit_count: 5, last_visited_at: 1000, created_at: 500 })
    })

    it('search finds history by title or url', () => {
      mockStmtInstance.all.mockReturnValue([{ id: '1', title: 'Test', url: 'https://example.com', visit_count: 1, last_visited_at: 1000, created_at: 500 }])

      const result = database.history.search('example', 20)

      expect(mockStmtInstance.prepare).toHaveBeenCalledWith('SELECT * FROM history WHERE title LIKE ? OR url LIKE ? ORDER BY last_visited_at DESC LIMIT ?')
      expect(mockStmtInstance.all).toHaveBeenCalledWith('%example%', '%example%', 20)
      expect(result).toHaveLength(1)
    })

    it('addOrUpdate inserts new entry or updates existing on URL conflict', () => {
      database.history.addOrUpdate({ id: '2', title: 'New', url: 'https://new.com' })

      expect(mockStmtInstance.prepare).toHaveBeenCalledWith(expect.stringContaining('INSERT INTO history'))
      expect(mockStmtInstance.prepare).toHaveBeenCalledWith(expect.stringContaining('ON CONFLICT(url) DO UPDATE'))
      expect(mockStmtInstance.run).toHaveBeenCalledWith('2', 'New', 'https://new.com', expect.any(Number), expect.any(Number))
    })

    it('remove deletes a history entry by id', () => {
      database.history.remove('1')

      expect(mockStmtInstance.prepare).toHaveBeenCalledWith('DELETE FROM history WHERE id = ?')
      expect(mockStmtInstance.run).toHaveBeenCalledWith('1')
    })

    it('clear deletes all history entries', () => {
      database.history.clear()

      expect(mockStmtInstance.prepare).toHaveBeenCalledWith('DELETE FROM history')
      expect(mockStmtInstance.run).toHaveBeenCalled()
    })

    it('getVisitCount returns visit count for a URL', () => {
      mockStmtInstance.get.mockReturnValue({ visit_count: 10 })

      const result = database.history.getVisitCount('https://example.com')

      expect(mockStmtInstance.prepare).toHaveBeenCalledWith('SELECT visit_count FROM history WHERE url = ?')
      expect(mockStmtInstance.get).toHaveBeenCalledWith('https://example.com')
      expect(result).toEqual({ visit_count: 10 })
    })
  })

  describe('Downloads CRUD', () => {
    beforeEach(() => {
      mockStmtInstance.all.mockReturnValue([
        { id: '1', filename: 'test.pdf', path: '/downloads/test.pdf', received_bytes: 100, total_bytes: 1000, state: 'progressing', resumable: 0, mime_type: 'application/pdf', referrer: 'https://example.com', start_time: 1000, end_time: null, error_message: null },
      ])
      mockStmtInstance.get.mockReturnValue({ id: '1', filename: 'test.pdf', path: '/downloads/test.pdf', received_bytes: 100, total_bytes: 1000, state: 'progressing', resumable: 0, mime_type: 'application/pdf', referrer: 'https://example.com', start_time: 1000, end_time: null, error_message: null })
    })

    it('getAll returns downloads with pagination', () => {
      const result = database.downloads.getAll(100, 10)

      expect(mockStmtInstance.prepare).toHaveBeenCalledWith('SELECT * FROM downloads ORDER BY start_time DESC LIMIT ? OFFSET ?')
      expect(mockStmtInstance.all).toHaveBeenCalledWith(100, 10)
      expect(result).toHaveLength(1)
    })

    it('get returns a single download by id', () => {
      const result = database.downloads.get('1')

      expect(mockStmtInstance.prepare).toHaveBeenCalledWith('SELECT * FROM downloads WHERE id = ?')
      expect(result).toEqual({ id: '1', filename: 'test.pdf', path: '/downloads/test.pdf', received_bytes: 100, total_bytes: 1000, state: 'progressing', resumable: 0, mime_type: 'application/pdf', referrer: 'https://example.com', start_time: 1000, end_time: null, error_message: null })
    })

    it('create inserts a new download with defaults', () => {
      database.downloads.create({ id: '2', filename: 'file.zip', path: '/downloads/file.zip', total_bytes: 5000, mime_type: 'application/zip', referrer: 'https://site.com' })

      expect(mockStmtInstance.prepare).toHaveBeenCalledWith('INSERT INTO downloads (id, filename, path, received_bytes, total_bytes, state, resumable, mime_type, referrer, start_time) VALUES (?, ?, ?, 0, ?, ?, 0, ?, ?, ?)')
      expect(mockStmtInstance.run).toHaveBeenCalledWith('2', 'file.zip', '/downloads/file.zip', 5000, 'progressing', 'application/zip', 'https://site.com', expect.any(Number))
    })

    it('create uses defaults for optional fields', () => {
      database.downloads.create({ id: '3', filename: 'minimal.txt', path: '/downloads/minimal.txt', total_bytes: 100 })

      expect(mockStmtInstance.run).toHaveBeenCalledWith('3', 'minimal.txt', '/downloads/minimal.txt', 100, 'progressing', null, null, expect.any(Number))
    })

    it('updateProgress updates received_bytes', () => {
      database.downloads.updateProgress('1', 500)

      expect(mockStmtInstance.prepare).toHaveBeenCalledWith('UPDATE downloads SET received_bytes = ?, updated_at = ? WHERE id = ?')
      expect(mockStmtInstance.run).toHaveBeenCalledWith(500, expect.any(Number), '1')
    })

    it('updateState updates state and optional end_time and error_message', () => {
      database.downloads.updateState('1', 'completed', 2000, undefined)

      expect(mockStmtInstance.prepare).toHaveBeenCalledWith('UPDATE downloads SET state = ?, updated_at = ?, end_time = ? WHERE id = ?')
      expect(mockStmtInstance.run).toHaveBeenCalledWith('completed', expect.any(Number), 2000, '1')
    })

    it('updateState with error message includes error_message', () => {
      database.downloads.updateState('1', 'interrupted', undefined, 'Network error')

      expect(mockStmtInstance.prepare).toHaveBeenCalledWith('UPDATE downloads SET state = ?, updated_at = ?, error_message = ? WHERE id = ?')
      expect(mockStmtInstance.run).toHaveBeenCalledWith('interrupted', expect.any(Number), 'Network error', '1')
    })

    it('updateResumable updates resumable flag', () => {
      database.downloads.updateResumable('1', true)

      expect(mockStmtInstance.prepare).toHaveBeenCalledWith('UPDATE downloads SET resumable = ?, updated_at = ? WHERE id = ?')
      expect(mockStmtInstance.run).toHaveBeenCalledWith(1, expect.any(Number), '1')
    })

    it('updateResumable with false sets resumable to 0', () => {
      database.downloads.updateResumable('1', false)

      expect(mockStmtInstance.run).toHaveBeenCalledWith(0, expect.any(Number), '1')
    })

    it('remove deletes a download by id', () => {
      database.downloads.remove('1')

      expect(mockStmtInstance.prepare).toHaveBeenCalledWith('DELETE FROM downloads WHERE id = ?')
      expect(mockStmtInstance.run).toHaveBeenCalledWith('1')
    })

    it('clearCompleted deletes only completed downloads', () => {
      database.downloads.clearCompleted()

      expect(mockStmtInstance.prepare).toHaveBeenCalledWith("DELETE FROM downloads WHERE state = 'completed'")
      expect(mockStmtInstance.run).toHaveBeenCalled()
    })
  })

  describe('Passwords CRUD', () => {
    beforeEach(() => {
      mockStmtInstance.all.mockReturnValue([
        { id: '1', origin: 'https://example.com', username: 'user', created_at: 1000 },
      ])
      mockStmtInstance.get.mockReturnValue({ id: '1', origin: 'https://example.com', username: 'user', password: 'encrypted', created_at: 1000, updated_at: 1000 })
    })

    it('getAll returns passwords without password field', () => {
      const result = database.passwords.getAll()

      expect(mockStmtInstance.prepare).toHaveBeenCalledWith('SELECT id, origin, username, created_at FROM passwords ORDER BY origin')
      expect(result).toHaveLength(1)
      expect(result[0]).not.toHaveProperty('password')
    })

    it('get returns a single password with all fields', () => {
      const result = database.passwords.get('1')

      expect(mockStmtInstance.prepare).toHaveBeenCalledWith('SELECT * FROM passwords WHERE id = ?')
      expect(result).toEqual({ id: '1', origin: 'https://example.com', username: 'user', password: 'encrypted', created_at: 1000, updated_at: 1000 })
    })

    it('getByOrigin returns all passwords for an origin', () => {
      mockStmtInstance.all.mockReturnValue([
        { id: '1', origin: 'https://example.com', username: 'user1', password: 'p1', created_at: 1000, updated_at: 1000 },
        { id: '2', origin: 'https://example.com', username: 'user2', password: 'p2', created_at: 2000, updated_at: 2000 },
      ])

      const result = database.passwords.getByOrigin('https://example.com')

      expect(mockStmtInstance.prepare).toHaveBeenCalledWith('SELECT * FROM passwords WHERE origin = ?')
      expect(mockStmtInstance.all).toHaveBeenCalledWith('https://example.com')
      expect(result).toHaveLength(2)
    })

    it('create inserts a new password with timestamps', () => {
      database.passwords.create({ id: '2', origin: 'https://new.com', username: 'newuser', password: 'encryptedpass' })

      expect(mockStmtInstance.prepare).toHaveBeenCalledWith('INSERT INTO passwords (id, origin, username, password, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?)')
      expect(mockStmtInstance.run).toHaveBeenCalledWith('2', 'https://new.com', 'newuser', 'encryptedpass', expect.any(Number), expect.any(Number))
    })

    it('update modifies specified fields and updates updated_at', () => {
      database.passwords.update('1', { username: 'updateduser', password: 'newencrypted' })

      expect(mockStmtInstance.prepare).toHaveBeenCalledWith('UPDATE passwords SET username = ?, password = ?, updated_at = ? WHERE id = ?')
      expect(mockStmtInstance.run).toHaveBeenCalledWith('updateduser', 'newencrypted', expect.any(Number), '1')
    })

    it('update with only origin works', () => {
      database.passwords.update('1', { origin: 'https://updated.com' })

      expect(mockStmtInstance.prepare).toHaveBeenCalledWith('UPDATE passwords SET origin = ?, updated_at = ? WHERE id = ?')
      expect(mockStmtInstance.run).toHaveBeenCalledWith('https://updated.com', expect.any(Number), '1')
    })

    it('update with no changes does nothing', () => {
      database.passwords.update('1', {})

      expect(mockStmtInstance.prepare).not.toHaveBeenCalled()
    })

    it('delete removes a password by id', () => {
      database.passwords.delete('1')

      expect(mockStmtInstance.prepare).toHaveBeenCalledWith('DELETE FROM passwords WHERE id = ?')
      expect(mockStmtInstance.run).toHaveBeenCalledWith('1')
    })
  })

  describe('Settings CRUD', () => {
    beforeEach(() => {
      mockStmtInstance.get.mockReturnValue({ value: 'test-value' })
      mockStmtInstance.all.mockReturnValue([
        { key: 'setting1', value: 'value1' },
        { key: 'setting2', value: 'value2' },
      ])
    })

    it('get returns value for a key', () => {
      const result = database.settings.get('setting1')

      expect(mockStmtInstance.prepare).toHaveBeenCalledWith('SELECT value FROM settings WHERE key = ?')
      expect(mockStmtInstance.get).toHaveBeenCalledWith('setting1')
      expect(result).toBe('test-value')
    })

    it('get returns undefined for non-existent key', () => {
      mockStmtInstance.get.mockReturnValue(undefined)

      const result = database.settings.get('nonexistent')

      expect(result).toBeUndefined()
    })

    it('getAll returns all settings as an object', () => {
      const result = database.settings.getAll()

      expect(mockStmtInstance.prepare).toHaveBeenCalledWith('SELECT key, value FROM settings')
      expect(result).toEqual({ setting1: 'value1', setting2: 'value2' })
    })

    it('set inserts or updates a setting', () => {
      database.settings.set('newkey', 'newvalue')

      expect(mockStmtInstance.prepare).toHaveBeenCalledWith(expect.stringContaining('INSERT INTO settings'))
      expect(mockStmtInstance.prepare).toHaveBeenCalledWith(expect.stringContaining('ON CONFLICT(key) DO UPDATE'))
      expect(mockStmtInstance.run).toHaveBeenCalledWith('newkey', 'newvalue', expect.any(Number))
    })

    it('setMultiple inserts or updates multiple settings in a transaction', () => {
      database.settings.setMultiple([{ key: 'k1', value: 'v1' }, { key: 'k2', value: 'v2' }])

      expect(mockDbInstance.transaction).toHaveBeenCalled()
      expect(mockStmtInstance.prepare).toHaveBeenCalledWith(expect.stringContaining('INSERT INTO settings'))
    })

    it('delete removes a setting by key', () => {
      database.settings.delete('setting1')

      expect(mockStmtInstance.prepare).toHaveBeenCalledWith('DELETE FROM settings WHERE key = ?')
      expect(mockStmtInstance.run).toHaveBeenCalledWith('setting1')
    })
  })

  describe('Extensions CRUD', () => {
    beforeEach(() => {
      mockStmtInstance.all.mockReturnValue([
        { id: 'ext1', name: 'Extension 1', version: '1.0.0', path: '/ext1', enabled: 1, manifest: '{}', installed_at: 1000, updated_at: 1000 },
      ])
      mockStmtInstance.get.mockReturnValue({ id: 'ext1', name: 'Extension 1', version: '1.0.0', path: '/ext1', enabled: 1, manifest: '{}', installed_at: 1000, updated_at: 1000 })
    })

    it('getAll returns all extensions ordered by name', () => {
      const result = database.extensions.getAll()

      expect(mockStmtInstance.prepare).toHaveBeenCalledWith('SELECT * FROM extensions ORDER BY name')
      expect(result).toHaveLength(1)
    })

    it('get returns a single extension by id', () => {
      const result = database.extensions.get('ext1')

      expect(mockStmtInstance.prepare).toHaveBeenCalledWith('SELECT * FROM extensions WHERE id = ?')
      expect(result).toEqual({ id: 'ext1', name: 'Extension 1', version: '1.0.0', path: '/ext1', enabled: 1, manifest: '{}', installed_at: 1000, updated_at: 1000 })
    })

    it('create inserts a new extension with defaults', () => {
      database.extensions.create({ id: 'ext2', name: 'Ext 2', version: '2.0.0', path: '/ext2', manifest: '{"name":"Ext 2"}', enabled: true })

      expect(mockStmtInstance.prepare).toHaveBeenCalledWith('INSERT INTO extensions (id, name, version, path, enabled, manifest, installed_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?)')
      expect(mockStmtInstance.run).toHaveBeenCalledWith('ext2', 'Ext 2', '2.0.0', '/ext2', 1, '{"name":"Ext 2"}', expect.any(Number), expect.any(Number))
    })

    it('create uses defaults for optional fields', () => {
      database.extensions.create({ id: 'ext3', name: 'Minimal', version: '1.0.0', path: '/ext3' })

      expect(mockStmtInstance.run).toHaveBeenCalledWith('ext3', 'Minimal', '1.0.0', '/ext3', 1, null, expect.any(Number), expect.any(Number))
    })

    it('update modifies specified fields', () => {
      database.extensions.update('ext1', { version: '1.1.0', enabled: false })

      expect(mockStmtInstance.prepare).toHaveBeenCalledWith('UPDATE extensions SET version = ?, enabled = ?, updated_at = ? WHERE id = ?')
      expect(mockStmtInstance.run).toHaveBeenCalledWith('1.1.0', 0, expect.any(Number), 'ext1')
    })

    it('update with manifest works', () => {
      database.extensions.update('ext1', { manifest: '{"name":"Updated"}' })

      expect(mockStmtInstance.prepare).toHaveBeenCalledWith('UPDATE extensions SET manifest = ?, updated_at = ? WHERE id = ?')
      expect(mockStmtInstance.run).toHaveBeenCalledWith('{"name":"Updated"}', expect.any(Number), 'ext1')
    })

    it('update with no changes does nothing', () => {
      database.extensions.update('ext1', {})

      expect(mockStmtInstance.prepare).not.toHaveBeenCalled()
    })

    it('delete removes an extension by id', () => {
      database.extensions.delete('ext1')

      expect(mockStmtInstance.prepare).toHaveBeenCalledWith('DELETE FROM extensions WHERE id = ?')
      expect(mockStmtInstance.run).toHaveBeenCalledWith('ext1')
    })

    it('toggleEnabled updates enabled state', () => {
      database.extensions.toggleEnabled('ext1', false)

      expect(mockStmtInstance.prepare).toHaveBeenCalledWith('UPDATE extensions SET enabled = ?, updated_at = ? WHERE id = ?')
      expect(mockStmtInstance.run).toHaveBeenCalledWith(0, expect.any(Number), 'ext1')
    })
  })

  describe('Shortcuts CRUD', () => {
    beforeEach(() => {
      mockStmtInstance.all.mockReturnValue([
        { id: '1', title: 'Shortcut 1', url: 'https://example.com', icon: 'icon.png', order_index: 0, created_at: 1000, updated_at: 1000 },
      ])
      mockStmtInstance.get.mockReturnValue({ id: '1', title: 'Shortcut 1', url: 'https://example.com', icon: 'icon.png', order_index: 0, created_at: 1000, updated_at: 1000 })
    })

    it('getAll returns all shortcuts ordered by order_index', () => {
      const result = database.shortcuts.getAll()

      expect(mockStmtInstance.prepare).toHaveBeenCalledWith('SELECT * FROM shortcuts ORDER BY order_index')
      expect(result).toHaveLength(1)
    })

    it('get returns a single shortcut by id', () => {
      const result = database.shortcuts.get('1')

      expect(mockStmtInstance.prepare).toHaveBeenCalledWith('SELECT * FROM shortcuts WHERE id = ?')
      expect(result).toEqual({ id: '1', title: 'Shortcut 1', url: 'https://example.com', icon: 'icon.png', order_index: 0, created_at: 1000, updated_at: 1000 })
    })

    it('create inserts a new shortcut with defaults', () => {
      database.shortcuts.create({ id: '2', title: 'New', url: 'https://new.com', icon: 'new.png', order_index: 1 })

      expect(mockStmtInstance.prepare).toHaveBeenCalledWith('INSERT INTO shortcuts (id, title, url, icon, order_index, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?)')
      expect(mockStmtInstance.run).toHaveBeenCalledWith('2', 'New', 'https://new.com', 'new.png', 1, expect.any(Number), expect.any(Number))
    })

    it('create uses defaults for optional fields', () => {
      database.shortcuts.create({ id: '3', title: 'Minimal', url: 'https://minimal.com' })

      expect(mockStmtInstance.run).toHaveBeenCalledWith('3', 'Minimal', 'https://minimal.com', null, 0, expect.any(Number), expect.any(Number))
    })

    it('update modifies specified fields', () => {
      database.shortcuts.update('1', { title: 'Updated', url: 'https://updated.com', order_index: 5 })

      expect(mockStmtInstance.prepare).toHaveBeenCalledWith('UPDATE shortcuts SET title = ?, url = ?, order_index = ?, updated_at = ? WHERE id = ?')
      expect(mockStmtInstance.run).toHaveBeenCalledWith('Updated', 'https://updated.com', 5, expect.any(Number), '1')
    })

    it('update with icon works', () => {
      database.shortcuts.update('1', { icon: 'new-icon.png' })

      expect(mockStmtInstance.prepare).toHaveBeenCalledWith('UPDATE shortcuts SET icon = ?, updated_at = ? WHERE id = ?')
      expect(mockStmtInstance.run).toHaveBeenCalledWith('new-icon.png', expect.any(Number), '1')
    })

    it('update with no changes does nothing', () => {
      database.shortcuts.update('1', {})

      expect(mockStmtInstance.prepare).not.toHaveBeenCalled()
    })

    it('updateFull updates all fields at once', () => {
      database.shortcuts.updateFull({ id: '1', title: 'Full', url: 'https://full.com', icon: 'full.png', order_index: 10 })

      expect(mockStmtInstance.prepare).toHaveBeenCalledWith('UPDATE shortcuts SET title = ?, url = ?, icon = ?, order_index = ?, updated_at = ? WHERE id = ?')
      expect(mockStmtInstance.run).toHaveBeenCalledWith('Full', 'https://full.com', 'full.png', 10, expect.any(Number), '1')
    })

    it('delete removes a shortcut by id', () => {
      database.shortcuts.delete('1')

      expect(mockStmtInstance.prepare).toHaveBeenCalledWith('DELETE FROM shortcuts WHERE id = ?')
      expect(mockStmtInstance.run).toHaveBeenCalledWith('1')
    })

    it('reorder updates order_index for multiple shortcuts in a transaction', () => {
      database.shortcuts.reorder([{ id: '1', order_index: 2 }, { id: '2', order_index: 1 }])

      expect(mockDbInstance.transaction).toHaveBeenCalled()
      expect(mockStmtInstance.prepare).toHaveBeenCalledWith('UPDATE shortcuts SET order_index = ?, updated_at = ? WHERE id = ?')
    })
  })

  describe('Tab Groups CRUD', () => {
    beforeEach(() => {
      mockStmtInstance.all.mockReturnValue([
        { id: 'group1', title: 'Group 1', color: 'blue', collapsed: 0, created_at: 1000, updated_at: 1000 },
      ])
      mockStmtInstance.get.mockReturnValue({ id: 'group1', title: 'Group 1', color: 'blue', collapsed: 0, created_at: 1000, updated_at: 1000 })
    })

    it('getAll returns all groups with their tabIds', () => {
      mockStmtInstance.all
        .mockReturnValueOnce([{ id: 'group1', title: 'Group 1', color: 'blue', collapsed: 0, created_at: 1000, updated_at: 1000 }])
        .mockReturnValueOnce([{ tab_id: 'tab1' }, { tab_id: 'tab2' }])

      const result = database.tabGroups.getAll()

      expect(mockStmtInstance.prepare).toHaveBeenCalledWith('SELECT * FROM tab_groups ORDER BY created_at')
      expect(mockStmtInstance.prepare).toHaveBeenCalledWith('SELECT tab_id FROM tab_group_members WHERE group_id = ? ORDER BY order_index')
      expect(result[0]).toHaveProperty('tabIds', ['tab1', 'tab2'])
    })

    it('get returns a single group with its tabIds', () => {
      mockStmtInstance.get.mockReturnValue({ id: 'group1', title: 'Group 1', color: 'blue', collapsed: 0, created_at: 1000, updated_at: 1000 })
      mockStmtInstance.all.mockReturnValue([{ tab_id: 'tab1' }])

      const result = database.tabGroups.get('group1')

      expect(mockStmtInstance.prepare).toHaveBeenCalledWith('SELECT * FROM tab_groups WHERE id = ?')
      expect(mockStmtInstance.get).toHaveBeenCalledWith('group1')
      expect(result).toHaveProperty('tabIds', ['tab1'])
    })

    it('get returns undefined for non-existent group', () => {
      mockStmtInstance.get.mockReturnValue(undefined)

      const result = database.tabGroups.get('nonexistent')

      expect(result).toBeUndefined()
    })

    it('create inserts a new tab group', () => {
      database.tabGroups.create({ id: 'group2', title: 'Group 2', color: 'red', collapsed: true })

      expect(mockStmtInstance.prepare).toHaveBeenCalledWith('INSERT INTO tab_groups (id, title, color, collapsed, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?)')
      expect(mockStmtInstance.run).toHaveBeenCalledWith('group2', 'Group 2', 'red', 1, expect.any(Number), expect.any(Number))
    })

    it('create uses default for collapsed', () => {
      database.tabGroups.create({ id: 'group3', title: 'Group 3', color: 'green' })

      expect(mockStmtInstance.run).toHaveBeenCalledWith('group3', 'Group 3', 'green', 0, expect.any(Number), expect.any(Number))
    })

    it('update modifies specified fields', () => {
      database.tabGroups.update('group1', { title: 'Updated', color: 'yellow', collapsed: true })

      expect(mockStmtInstance.prepare).toHaveBeenCalledWith('UPDATE tab_groups SET title = ?, color = ?, collapsed = ?, updated_at = ? WHERE id = ?')
      expect(mockStmtInstance.run).toHaveBeenCalledWith('Updated', 'yellow', 1, expect.any(Number), 'group1')
    })

    it('update with no changes does nothing', () => {
      database.tabGroups.update('group1', {})

      expect(mockStmtInstance.prepare).not.toHaveBeenCalled()
    })

    it('delete removes group and its members', () => {
      database.tabGroups.delete('group1')

      expect(mockStmtInstance.prepare).toHaveBeenCalledWith('DELETE FROM tab_group_members WHERE group_id = ?')
      expect(mockStmtInstance.run).toHaveBeenCalledWith('group1')
      expect(mockStmtInstance.prepare).toHaveBeenCalledWith('DELETE FROM tab_groups WHERE id = ?')
      expect(mockStmtInstance.run).toHaveBeenCalledWith('group1')
    })

    it('addTab adds a tab to a group', () => {
      database.tabGroups.addTab('group1', 'tab1', 0)

      expect(mockStmtInstance.prepare).toHaveBeenCalledWith('INSERT OR REPLACE INTO tab_group_members (tab_id, group_id, order_index) VALUES (?, ?, ?)')
      expect(mockStmtInstance.run).toHaveBeenCalledWith('tab1', 'group1', 0)
    })

    it('removeTab removes a tab from all groups', () => {
      database.tabGroups.removeTab('tab1')

      expect(mockStmtInstance.prepare).toHaveBeenCalledWith('DELETE FROM tab_group_members WHERE tab_id = ?')
      expect(mockStmtInstance.run).toHaveBeenCalledWith('tab1')
    })

    it('reorderTabs reorders tabs within a group in a transaction', () => {
      database.tabGroups.reorderTabs('group1', [{ tabId: 'tab1', order_index: 2 }, { tabId: 'tab2', order_index: 1 }])

      expect(mockDbInstance.transaction).toHaveBeenCalled()
      expect(mockStmtInstance.prepare).toHaveBeenCalledWith('UPDATE tab_group_members SET order_index = ? WHERE tab_id = ? AND group_id = ?')
    })

    it('setCollapsed updates collapsed state', () => {
      database.tabGroups.setCollapsed('group1', true)

      expect(mockStmtInstance.prepare).toHaveBeenCalledWith('UPDATE tab_groups SET collapsed = ?, updated_at = ? WHERE id = ?')
      expect(mockStmtInstance.run).toHaveBeenCalledWith(1, expect.any(Number), 'group1')
    })
  })

  describe('Recently Closed Tabs CRUD', () => {
    beforeEach(() => {
      mockStmtInstance.all.mockReturnValue([
        { id: 'tab1', title: 'Closed Tab', url: 'https://example.com', favicon: 'favicon.ico', group_id: 'group1', closed_at: 1000, tab_data: '{}' },
      ])
    })

    it('getAll returns recently closed tabs with limit', () => {
      const result = database.recentlyClosedTabs.getAll(5)

      expect(mockStmtInstance.prepare).toHaveBeenCalledWith('SELECT * FROM recently_closed_tabs ORDER BY closed_at DESC LIMIT ?')
      expect(mockStmtInstance.all).toHaveBeenCalledWith(5)
      expect(result).toHaveLength(1)
    })

    it('getAll uses default limit of 10', () => {
      database.recentlyClosedTabs.getAll()

      expect(mockStmtInstance.all).toHaveBeenCalledWith(10)
    })

    it('add inserts a closed tab and enforces limit of 50', () => {
      database.recentlyClosedTabs.add({ id: 'tab2', title: 'New Closed', url: 'https://new.com', favicon: 'new.ico', group_id: 'group2', tab_data: '{"data":"test"}' })

      expect(mockStmtInstance.prepare).toHaveBeenCalledWith('INSERT INTO recently_closed_tabs (id, title, url, favicon, group_id, closed_at, tab_data) VALUES (?, ?, ?, ?, ?, ?, ?)')
      expect(mockStmtInstance.run).toHaveBeenCalledWith('tab2', 'New Closed', 'https://new.com', 'new.ico', 'group2', expect.any(Number), '{"data":"test"}')
      // Check that cleanup query runs
      expect(mockStmtInstance.prepare).toHaveBeenCalledWith('DELETE FROM recently_closed_tabs WHERE id NOT IN (SELECT id FROM recently_closed_tabs ORDER BY closed_at DESC LIMIT 50)')
    })

    it('add uses defaults for optional fields', () => {
      database.recentlyClosedTabs.add({ id: 'tab3', title: 'Minimal', url: 'https://minimal.com' })

      expect(mockStmtInstance.run).toHaveBeenCalledWith('tab3', 'Minimal', 'https://minimal.com', null, null, expect.any(Number), null)
    })

    it('remove deletes a closed tab by id', () => {
      database.recentlyClosedTabs.remove('tab1')

      expect(mockStmtInstance.prepare).toHaveBeenCalledWith('DELETE FROM recently_closed_tabs WHERE id = ?')
      expect(mockStmtInstance.run).toHaveBeenCalledWith('tab1')
    })

    it('clear deletes all recently closed tabs', () => {
      database.recentlyClosedTabs.clear()

      expect(mockStmtInstance.prepare).toHaveBeenCalledWith('DELETE FROM recently_closed_tabs')
      expect(mockStmtInstance.run).toHaveBeenCalled()
    })
  })

  describe('Sessions CRUD', () => {
    beforeEach(() => {
      mockStmtInstance.all.mockReturnValue([
        { id: 'sess1', name: 'Session 1', data: '{"tabs":[]}', created_at: 1000, updated_at: 1000 },
      ])
      mockStmtInstance.get.mockReturnValue({ id: 'sess1', name: 'Session 1', data: '{"tabs":[]}', created_at: 1000, updated_at: 1000 })
    })

    it('getAll returns all sessions ordered by updated_at DESC', () => {
      const result = database.sessions.getAll()

      expect(mockStmtInstance.prepare).toHaveBeenCalledWith('SELECT * FROM sessions ORDER BY updated_at DESC')
      expect(result).toHaveLength(1)
    })

    it('get returns a single session by id', () => {
      const result = database.sessions.get('sess1')

      expect(mockStmtInstance.prepare).toHaveBeenCalledWith('SELECT * FROM sessions WHERE id = ?')
      expect(result).toEqual({ id: 'sess1', name: 'Session 1', data: '{"tabs":[]}', created_at: 1000, updated_at: 1000 })
    })

    it('create inserts a new session', () => {
      database.sessions.create({ id: 'sess2', name: 'Session 2', data: '{"tabs":[{"url":"https://example.com"}]}' })

      expect(mockStmtInstance.prepare).toHaveBeenCalledWith('INSERT INTO sessions (id, name, data, created_at, updated_at) VALUES (?, ?, ?, ?, ?)')
      expect(mockStmtInstance.run).toHaveBeenCalledWith('sess2', 'Session 2', '{"tabs":[{"url":"https://example.com"}]}', expect.any(Number), expect.any(Number))
    })

    it('create uses null for optional name', () => {
      database.sessions.create({ id: 'sess3', data: '{}' })

      expect(mockStmtInstance.run).toHaveBeenCalledWith('sess3', null, '{}', expect.any(Number), expect.any(Number))
    })

    it('update modifies specified fields', () => {
      database.sessions.update('sess1', { name: 'Updated', data: '{"tabs":[]}' })

      expect(mockStmtInstance.prepare).toHaveBeenCalledWith('UPDATE sessions SET name = ?, data = ?, updated_at = ? WHERE id = ?')
      expect(mockStmtInstance.run).toHaveBeenCalledWith('Updated', '{"tabs":[]}', expect.any(Number), 'sess1')
    })

    it('update with only name works', () => {
      database.sessions.update('sess1', { name: 'New Name' })

      expect(mockStmtInstance.prepare).toHaveBeenCalledWith('UPDATE sessions SET name = ?, updated_at = ? WHERE id = ?')
      expect(mockStmtInstance.run).toHaveBeenCalledWith('New Name', expect.any(Number), 'sess1')
    })

    it('update with no changes does nothing', () => {
      database.sessions.update('sess1', {})

      expect(mockStmtInstance.prepare).not.toHaveBeenCalled()
    })

    it('delete removes a session by id', () => {
      database.sessions.delete('sess1')

      expect(mockStmtInstance.prepare).toHaveBeenCalledWith('DELETE FROM sessions WHERE id = ?')
      expect(mockStmtInstance.run).toHaveBeenCalledWith('sess1')
    })
  })

  describe('OAuth Tokens CRUD', () => {
    beforeEach(() => {
      mockStmtInstance.get.mockReturnValue({ id: 'tok1', provider: 'google', access_token: 'access', refresh_token: 'refresh', expires_at: 2000, scope: 'email', user_id: '123', user_email: 'test@test.com', user_name: 'Test', user_picture: 'pic.png', created_at: 1000, updated_at: 1000 })
      mockStmtInstance.all.mockReturnValue([{ id: 'tok1', provider: 'google', access_token: 'access', refresh_token: 'refresh', expires_at: 2000, scope: 'email', user_id: '123', user_email: 'test@test.com', user_name: 'Test', user_picture: 'pic.png', created_at: 1000, updated_at: 1000 }])
    })

    it('getByProvider returns token for a provider', () => {
      const result = database.oauthTokens.getByProvider('google')

      expect(mockStmtInstance.prepare).toHaveBeenCalledWith('SELECT * FROM oauth_tokens WHERE provider = ?')
      expect(mockStmtInstance.get).toHaveBeenCalledWith('google')
      expect(result).toEqual({ id: 'tok1', provider: 'google', access_token: 'access', refresh_token: 'refresh', expires_at: 2000, scope: 'email', user_id: '123', user_email: 'test@test.com', user_name: 'Test', user_picture: 'pic.png', created_at: 1000, updated_at: 1000 })
    })

    it('getAll returns all tokens', () => {
      const result = database.oauthTokens.getAll()

      expect(mockStmtInstance.prepare).toHaveBeenCalledWith('SELECT * FROM oauth_tokens')
      expect(result).toHaveLength(1)
    })

    it('create inserts a new token with all fields', () => {
      database.oauthTokens.create({
        id: 'tok2',
        provider: 'github',
        access_token: 'gh_access',
        refresh_token: 'gh_refresh',
        expires_at: 3000,
        scope: 'repo',
        user_id: '456',
        user_email: 'gh@test.com',
        user_name: 'GitHub User',
        user_picture: 'gh.png',
      })

      expect(mockStmtInstance.prepare).toHaveBeenCalledWith(expect.stringContaining('INSERT INTO oauth_tokens'))
      expect(mockStmtInstance.run).toHaveBeenCalledWith('tok2', 'github', 'gh_access', 'gh_refresh', 3000, 'repo', '456', 'gh@test.com', 'GitHub User', 'gh.png', expect.any(Number), expect.any(Number))
    })

    it('create uses null for optional fields', () => {
      database.oauthTokens.create({ id: 'tok3', provider: 'minimal', access_token: 'min_access' })

      expect(mockStmtInstance.run).toHaveBeenCalledWith('tok3', 'minimal', 'min_access', null, null, null, null, null, null, null, expect.any(Number), expect.any(Number))
    })

    it('update modifies specified fields', () => {
      database.oauthTokens.update('tok1', { access_token: 'new_access', expires_at: 4000 })

      expect(mockStmtInstance.prepare).toHaveBeenCalledWith('UPDATE oauth_tokens SET access_token = ?, expires_at = ?, updated_at = ? WHERE id = ?')
      expect(mockStmtInstance.run).toHaveBeenCalledWith('new_access', 4000, expect.any(Number), 'tok1')
    })

    it('update with no changes does nothing', () => {
      database.oauthTokens.update('tok1', {})

      expect(mockStmtInstance.prepare).not.toHaveBeenCalled()
    })

    it('delete removes tokens for a provider', () => {
      database.oauthTokens.delete('google')

      expect(mockStmtInstance.prepare).toHaveBeenCalledWith('DELETE FROM oauth_tokens WHERE provider = ?')
      expect(mockStmtInstance.run).toHaveBeenCalledWith('google')
    })

    it('deleteAll removes all tokens', () => {
      database.oauthTokens.deleteAll()

      expect(mockStmtInstance.prepare).toHaveBeenCalledWith('DELETE FROM oauth_tokens')
      expect(mockStmtInstance.run).toHaveBeenCalled()
    })
  })

  describe('Sync Metadata CRUD', () => {
    beforeEach(() => {
      mockStmtInstance.get.mockReturnValue({ value: 'sync-value' })
      mockStmtInstance.all.mockReturnValue([
        { key: 'sync1', value: 'value1' },
        { key: 'sync2', value: 'value2' },
      ])
    })

    it('get returns value for a key', () => {
      const result = database.syncMetadata.get('sync1')

      expect(mockStmtInstance.prepare).toHaveBeenCalledWith('SELECT value FROM sync_metadata WHERE key = ?')
      expect(mockStmtInstance.get).toHaveBeenCalledWith('sync1')
      expect(result).toBe('sync-value')
    })

    it('get returns undefined for non-existent key', () => {
      mockStmtInstance.get.mockReturnValue(undefined)

      const result = database.syncMetadata.get('nonexistent')

      expect(result).toBeUndefined()
    })

    it('getAll returns all sync metadata as an object', () => {
      const result = database.syncMetadata.getAll()

      expect(mockStmtInstance.prepare).toHaveBeenCalledWith('SELECT key, value FROM sync_metadata')
      expect(result).toEqual({ sync1: 'value1', sync2: 'value2' })
    })

    it('set inserts or updates a sync metadata entry', () => {
      database.syncMetadata.set('newkey', 'newvalue')

      expect(mockStmtInstance.prepare).toHaveBeenCalledWith(expect.stringContaining('INSERT INTO sync_metadata'))
      expect(mockStmtInstance.prepare).toHaveBeenCalledWith(expect.stringContaining('ON CONFLICT(key) DO UPDATE'))
      expect(mockStmtInstance.run).toHaveBeenCalledWith('newkey', 'newvalue', expect.any(Number))
    })

    it('delete removes a sync metadata entry by key', () => {
      database.syncMetadata.delete('sync1')

      expect(mockStmtInstance.prepare).toHaveBeenCalledWith('DELETE FROM sync_metadata WHERE key = ?')
      expect(mockStmtInstance.run).toHaveBeenCalledWith('sync1')
    })
  })

  describe('Transaction Handling', () => {
    it('bookmarks.reorder uses transaction', () => {
      database.bookmarks.reorder([{ id: '1', order_index: 1 }])

      expect(mockDbInstance.transaction).toHaveBeenCalled()
    })

    it('bookmarks.moveToFolder uses transaction', () => {
      database.bookmarks.moveToFolder(['1'], 'folder1')

      expect(mockDbInstance.transaction).toHaveBeenCalled()
    })

    it('settings.setMultiple uses transaction', () => {
      database.settings.setMultiple([{ key: 'k1', value: 'v1' }])

      expect(mockDbInstance.transaction).toHaveBeenCalled()
    })

    it('shortcuts.reorder uses transaction', () => {
      database.shortcuts.reorder([{ id: '1', order_index: 1 }])

      expect(mockDbInstance.transaction).toHaveBeenCalled()
    })

    it('tabGroups.reorderTabs uses transaction', () => {
      database.tabGroups.reorderTabs('group1', [{ tabId: 'tab1', order_index: 1 }])

      expect(mockDbInstance.transaction).toHaveBeenCalled()
    })
  })

  describe('Error Handling and Edge Cases', () => {
    it('handles database errors gracefully in get operations', () => {
      mockStmtInstance.get.mockImplementation(() => { throw new Error('DB Error') })

      expect(() => database.bookmarks.get('1')).toThrow('DB Error')
    })

    it('handles database errors gracefully in write operations', () => {
      mockStmtInstance.run.mockImplementation(() => { throw new Error('Write Error') })

      expect(() => database.bookmarks.create({ id: '1', title: 'Test', url: 'https://test.com' })).toThrow('Write Error')
    })

    it('handles empty results correctly', () => {
      mockStmtInstance.all.mockReturnValue([])
      mockStmtInstance.get.mockReturnValue(undefined)

      expect(database.bookmarks.getAll()).toEqual([])
      expect(database.bookmarks.get('nonexistent')).toBeUndefined()
      expect(database.history.getAll()).toEqual([])
      expect(database.downloads.getAll()).toEqual([])
    })

    it('handles null folder_id correctly in bookmarks', () => {
      database.bookmarks.getByFolder(null)

      expect(mockStmtInstance.all).toHaveBeenCalledWith(null, null)
    })
  })

  describe('Index and Performance', () => {
    it('initializes all required indexes', async () => {
      await importDatabase()
      database.initializeDatabase()

      const execCalls = mockDbInstance.exec.mock.calls
      const sqlCalls = execCalls.map((call) => call[0])

      // Verify all indexes are created
      const expectedIndexes = [
        'idx_history_last_visited',
        'idx_history_url',
        'idx_bookmarks_folder',
        'idx_downloads_start_time',
        'idx_passwords_origin',
        'idx_recently_closed_closed_at',
      ]

      for (const indexName of expectedIndexes) {
        expect(sqlCalls.some((sql) => sql.includes(indexName))).toBe(true)
      }
    })
  })

  describe('Database Maintenance', () => {
    it('vacuum executes VACUUM command', () => {
      database.vacuum()

      expect(mockDbInstance.exec).toHaveBeenCalledWith('VACUUM')
    })

    it('close closes the database connection', () => {
      database.close()

      expect(mockDbInstance.close).toHaveBeenCalled()
    })

    it('exports db instance', () => {
      expect(database.db).toBe(mockDb)
    })
  })
})