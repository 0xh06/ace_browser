import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest'

// Mock better-sqlite3
vi.mock('better-sqlite3', () => {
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

  // Return a class that can be used with new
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

// Mock electron modules
vi.mock('electron', () => ({
  app: {
    getPath: vi.fn().mockReturnValue('/mock/userData'),
  },
  safeStorage: {
    isEncryptionAvailable: vi.fn().mockReturnValue(true),
    encryptString: vi.fn().mockReturnValue(Buffer.from('encrypted')),
    decryptString: vi.fn().mockReturnValue('decrypted'),
  } as unknown as typeof import('electron').safeStorage,
}))

// Mock fs
vi.mock('fs', () => ({
  existsSync: vi.fn(() => true),
  mkdirSync: vi.fn(),
}))

// Mock path
vi.mock('path', () => ({
  join: vi.fn((...args) => args.join('/')),
}))

// Mock crypto
vi.mock('node:crypto', () => ({
  randomUUID: vi.fn(() => 'mock-uuid-' + Math.random().toString(36).slice(2)),
}))

// Mock database module before importing store
vi.mock('../database', () => ({
  initializeDatabase: vi.fn(),
  syncMetadata: {
    get: vi.fn(),
    getAll: vi.fn(),
    set: vi.fn(),
    delete: vi.fn(),
  },
  settings: {
    get: vi.fn(() => ({})),
    getAll: vi.fn(() => ({})),
    set: vi.fn(),
    setMultiple: vi.fn(),
    delete: vi.fn(),
  },
  bookmarks: {
    getAll: vi.fn(() => []),
    getByFolder: vi.fn(() => []),
    get: vi.fn(),
    create: vi.fn(),
    update: vi.fn(),
    delete: vi.fn(),
    reorder: vi.fn(),
    moveToFolder: vi.fn(),
  },
  bookmarkFolders: {
    getAll: vi.fn(() => []),
    get: vi.fn(),
    create: vi.fn(),
    update: vi.fn(),
    delete: vi.fn(),
  },
  history: {
    getAll: vi.fn(() => []),
    get: vi.fn(),
    search: vi.fn(() => []),
    addOrUpdate: vi.fn(),
    remove: vi.fn(),
    clear: vi.fn(),
    getVisitCount: vi.fn(),
  },
  downloads: {
    getAll: vi.fn(() => []),
    get: vi.fn(),
    create: vi.fn(),
    updateProgress: vi.fn(),
    updateState: vi.fn(),
    remove: vi.fn(),
    clearCompleted: vi.fn(),
  },
  extensions: {
    getAll: vi.fn(() => []),
    get: vi.fn(),
    create: vi.fn(),
    update: vi.fn(),
    delete: vi.fn(),
    toggleEnabled: vi.fn(),
  },
  shortcuts: {
    getAll: vi.fn(() => []),
    get: vi.fn(),
    create: vi.fn(),
    update: vi.fn(),
    updateFull: vi.fn(),
    delete: vi.fn(),
    reorder: vi.fn(),
  },
  tabGroups: {
    getAll: vi.fn(() => []),
    get: vi.fn(),
    create: vi.fn(),
    update: vi.fn(),
    delete: vi.fn(),
    addTab: vi.fn(),
    removeTab: vi.fn(),
    reorderTabs: vi.fn(),
    setCollapsed: vi.fn(),
  },
  recentlyClosedTabs: {
    getAll: vi.fn(() => []),
    add: vi.fn(),
    remove: vi.fn(),
    clear: vi.fn(),
  },
  passwords: {
    getAll: vi.fn(() => []),
    get: vi.fn(),
    getByOrigin: vi.fn(() => []),
    create: vi.fn(),
    delete: vi.fn(),
  },
  oauthTokens: {
    getByProvider: vi.fn(),
    getAll: vi.fn(() => []),
    create: vi.fn(),
    update: vi.fn(),
    delete: vi.fn(),
    deleteAll: vi.fn(),
  },
  vacuum: vi.fn(),
  close: vi.fn(),
}))

// Also mock './database' for dynamic require in vacuum() method (source has bug: uses './database' instead of '../database')
vi.mock('./database', () => ({
  initializeDatabase: vi.fn(),
  syncMetadata: {
    get: vi.fn(),
    getAll: vi.fn(),
    set: vi.fn(),
    delete: vi.fn(),
  },
  settings: {
    get: vi.fn(() => ({})),
    getAll: vi.fn(() => ({})),
    set: vi.fn(),
    setMultiple: vi.fn(),
    delete: vi.fn(),
  },
  bookmarks: {
    getAll: vi.fn(() => []),
    getByFolder: vi.fn(() => []),
    get: vi.fn(),
    create: vi.fn(),
    update: vi.fn(),
    delete: vi.fn(),
    reorder: vi.fn(),
    moveToFolder: vi.fn(),
  },
  bookmarkFolders: {
    getAll: vi.fn(() => []),
    get: vi.fn(),
    create: vi.fn(),
    update: vi.fn(),
    delete: vi.fn(),
  },
  history: {
    getAll: vi.fn(() => []),
    get: vi.fn(),
    search: vi.fn(() => []),
    addOrUpdate: vi.fn(),
    remove: vi.fn(),
    clear: vi.fn(),
    getVisitCount: vi.fn(),
  },
  downloads: {
    getAll: vi.fn(() => []),
    get: vi.fn(),
    create: vi.fn(),
    updateProgress: vi.fn(),
    updateState: vi.fn(),
    remove: vi.fn(),
    clearCompleted: vi.fn(),
  },
  extensions: {
    getAll: vi.fn(() => []),
    get: vi.fn(),
    create: vi.fn(),
    update: vi.fn(),
    delete: vi.fn(),
    toggleEnabled: vi.fn(),
  },
  shortcuts: {
    getAll: vi.fn(() => []),
    get: vi.fn(),
    create: vi.fn(),
    update: vi.fn(),
    updateFull: vi.fn(),
    delete: vi.fn(),
    reorder: vi.fn(),
  },
  tabGroups: {
    getAll: vi.fn(() => []),
    get: vi.fn(),
    create: vi.fn(),
    update: vi.fn(),
    delete: vi.fn(),
    addTab: vi.fn(),
    removeTab: vi.fn(),
    reorderTabs: vi.fn(),
    setCollapsed: vi.fn(),
  },
  recentlyClosedTabs: {
    getAll: vi.fn(() => []),
    add: vi.fn(),
    remove: vi.fn(),
    clear: vi.fn(),
  },
  passwords: {
    getAll: vi.fn(() => []),
    get: vi.fn(),
    getByOrigin: vi.fn(() => []),
    create: vi.fn(),
    delete: vi.fn(),
  },
  oauthTokens: {
    getByProvider: vi.fn(),
    getAll: vi.fn(() => []),
    create: vi.fn(),
    update: vi.fn(),
    delete: vi.fn(),
    deleteAll: vi.fn(),
  },
  vacuum: vi.fn(),
  close: vi.fn(),
}))

// Import after mocks are set up
import { BrowserStore, browserStore } from '../store-sqlite'
import * as database from '../database'
import { safeStorage } from 'electron'

describe('BrowserStore', () => {
  let store: BrowserStore

  beforeEach(() => {
    vi.clearAllMocks()
    store = new BrowserStore()
  })

  afterEach(() => {
    vi.clearAllMocks()
  })

  describe('initialization', () => {
    it('should initialize database on first access', async () => {
      await store.load()
      expect(database.initializeDatabase).toHaveBeenCalled()
    })

    it('should not reinitialize database on subsequent calls', async () => {
      await store.load()
      vi.clearAllMocks()
      await store.load()
      expect(database.initializeDatabase).not.toHaveBeenCalled()
    })

    it('should call settings.getAll on load to prime cache', async () => {
      const mockSettingsGetAll = vi.fn(() => ({}))
      database.settings.getAll = mockSettingsGetAll

      await store.load()
      expect(mockSettingsGetAll).toHaveBeenCalled()
    })
  })

  describe('settings getter', () => {
    it('should return default settings when database is empty', () => {
      database.settings.getAll = vi.fn(() => ({}))

      const settingsResult = store.settings

      expect(settingsResult.theme).toBe('system')
      expect(settingsResult.searchEngine).toBe('google')
      expect(settingsResult.homePage).toBe('browser://newtab')
      expect(settingsResult.showBookmarksBar).toBe(true)
      expect(settingsResult.clearDataOnExit).toBe(false)
      expect(settingsResult.httpsOnly).toBe(false)
      expect(settingsResult.density).toBe('normal')
      expect(settingsResult.accentColor).toBe('#3b82f6')
      expect(settingsResult.verticalTabs).toBe(false)
      expect(settingsResult.adaptiveToolbar).toBe(false)
      expect(settingsResult.focusMode).toBe(false)
      expect(settingsResult.readerModeEnabled).toBe(true)
      expect(settingsResult.reducedMotion).toBe(false)
      expect(settingsResult.highContrast).toBe(false)
      expect(settingsResult.sidebarOpen).toBe(false)
      expect(settingsResult.sidebarView).toBe('bookmarks')
      expect(settingsResult.ntpBackground).toEqual({
        type: 'gradient',
        value: 'linear-gradient(135deg, #1e293b 0%, #0f172a 100%)',
        position: 'center',
        size: 'cover',
      })
    })

    it('should override defaults with database values', () => {
      database.settings.getAll = vi.fn(() => ({
        theme: 'dark',
        searchEngine: 'duckduckgo',
        homePage: 'https://example.com',
        showBookmarksBar: 'false',
        clearDataOnExit: 'true',
        httpsOnly: 'true',
        density: 'compact',
        accentColor: '#ff0000',
        verticalTabs: 'true',
        adaptiveToolbar: 'true',
        focusMode: 'true',
        readerModeEnabled: 'false',
        reducedMotion: 'true',
        highContrast: 'true',
        sidebarOpen: 'true',
        sidebarView: 'bookmarks',
        ntpBackground: JSON.stringify({ type: 'solid', value: '#fff' }),
      }))

      const settingsResult = store.settings

      expect(settingsResult.theme).toBe('dark')
      expect(settingsResult.searchEngine).toBe('duckduckgo')
      expect(settingsResult.homePage).toBe('https://example.com')
      expect(settingsResult.showBookmarksBar).toBe(false)
      expect(settingsResult.clearDataOnExit).toBe(true)
      expect(settingsResult.httpsOnly).toBe(true)
      expect(settingsResult.density).toBe('compact')
      expect(settingsResult.accentColor).toBe('#ff0000')
      expect(settingsResult.verticalTabs).toBe(true)
      expect(settingsResult.adaptiveToolbar).toBe(true)
      expect(settingsResult.focusMode).toBe(true)
      expect(settingsResult.readerModeEnabled).toBe(false)
      expect(settingsResult.reducedMotion).toBe(true)
      expect(settingsResult.highContrast).toBe(true)
      expect(settingsResult.sidebarOpen).toBe(true)
      expect(settingsResult.sidebarView).toBe('bookmarks')
      expect(settingsResult.ntpBackground).toEqual({ type: 'solid', value: '#fff' })
    })

    it('should handle invalid JSON in ntpBackground gracefully', () => {
      database.settings.getAll = vi.fn(() => ({
        ntpBackground: 'invalid-json',
      }))

      const settingsResult = store.settings

      // Should keep default
      expect(settingsResult.ntpBackground.type).toBe('gradient')
    })

    it('should ignore unknown settings keys', () => {
      database.settings.getAll = vi.fn(() => ({
        unknownKey: 'value',
      }))

      const settingsResult = store.settings

      // Should not throw and should return defaults
      expect(settingsResult.theme).toBe('system')
    })
  })

  describe('bookmarks getter', () => {
    it('should return empty array when no bookmarks', () => {
      database.bookmarks.getAll = vi.fn(() => [])

      const bookmarksResult = store.bookmarks

      expect(bookmarksResult).toEqual([])
    })

    it('should map database rows to Bookmark interface', () => {
      database.bookmarks.getAll = vi.fn(() => [
        { id: '1', title: 'Test', url: 'https://test.com' },
        { id: '2', title: 'Example', url: 'https://example.com' },
      ])

      const bookmarksResult = store.bookmarks

      expect(bookmarksResult).toEqual([
        { id: '1', title: 'Test', url: 'https://test.com' },
        { id: '2', title: 'Example', url: 'https://example.com' },
      ])
    })
  })

  describe('bookmarkFoldersData getter', () => {
    it('should return all bookmark folders', () => {
      database.bookmarkFolders.getAll = vi.fn(() => [
        { id: '1', title: 'Folder 1', parent_id: null, order_index: 0 },
        { id: '2', title: 'Folder 2', parent_id: '1', order_index: 1 },
      ])

      const folders = store.bookmarkFoldersData

      expect(folders).toEqual([
        { id: '1', title: 'Folder 1', parent_id: null, order_index: 0 },
        { id: '2', title: 'Folder 2', parent_id: '1', order_index: 1 },
      ])
    })
  })

  describe('history getter', () => {
    it('should return empty array when no history', () => {
      database.history.getAll = vi.fn(() => [])

      const historyResult = store.history

      expect(historyResult).toEqual([])
    })

    it('should map database rows to HistoryEntry interface', () => {
      database.history.getAll = vi.fn(() => [
        { id: '1', title: 'Test', url: 'https://test.com', last_visited_at: 1000 },
        { id: '2', title: 'Example', url: 'https://example.com', last_visited_at: 2000 },
      ])

      const historyResult = store.history

      expect(historyResult).toEqual([
        { id: '1', title: 'Test', url: 'https://test.com', visitedAt: 1000 },
        { id: '2', title: 'Example', url: 'https://example.com', visitedAt: 2000 },
      ])
    })
  })

  describe('downloads getter', () => {
    it('should return empty array when no downloads', () => {
      database.downloads.getAll = vi.fn(() => [])

      const downloadsResult = store.downloads

      expect(downloadsResult).toEqual([])
    })

    it('should map database rows to DownloadEntry interface', () => {
      database.downloads.getAll = vi.fn(() => [
        {
          id: '1',
          filename: 'test.pdf',
          path: '/downloads/test.pdf',
          received_bytes: 500,
          total_bytes: 1000,
          state: 'progressing',
          mime_type: 'application/pdf',
          referrer: 'https://example.com',
        },
      ])

      const downloadsResult = store.downloads

      expect(downloadsResult).toEqual([
        {
          id: '1',
          filename: 'test.pdf',
          path: '/downloads/test.pdf',
          receivedBytes: 500,
          totalBytes: 1000,
          state: 'progressing',
          mimeType: 'application/pdf',
          referrer: 'https://example.com',
        },
      ])
    })
  })

  describe('extensions getter', () => {
    it('should return empty array when no extensions', () => {
      database.extensions.getAll = vi.fn(() => [])

      const extensionsResult = store.extensions

      expect(extensionsResult).toEqual([])
    })

    it('should map database rows to ExtensionEntry interface', () => {
      database.extensions.getAll = vi.fn(() => [
        { id: '1', name: 'Test Ext', version: '1.0.0', path: '/ext', enabled: 1 },
        { id: '2', name: 'Another', version: '2.0.0', path: '/ext2', enabled: 0 },
      ])

      const extensionsResult = store.extensions

      expect(extensionsResult).toEqual([
        { id: '1', name: 'Test Ext', version: '1.0.0', path: '/ext', enabled: true },
        { id: '2', name: 'Another', version: '2.0.0', path: '/ext2', enabled: false },
      ])
    })
  })

  describe('shortcuts getter', () => {
    it('should return empty array when no shortcuts', () => {
      database.shortcuts.getAll = vi.fn(() => [])

      const shortcutsResult = store.shortcuts

      expect(shortcutsResult).toEqual([])
    })

    it('should map database rows to ShortcutEntry interface', () => {
      database.shortcuts.getAll = vi.fn(() => [
        { id: '1', title: 'Test', url: 'https://test.com', icon: 'icon.png', order_index: 0 },
      ])

      const shortcutsResult = store.shortcuts

      expect(shortcutsResult).toEqual([
        { id: '1', title: 'Test', url: 'https://test.com', icon: 'icon.png', orderIndex: 0 },
      ])
    })
  })

  describe('tabGroups getter', () => {
    it('should return empty array when no tab groups', () => {
      database.tabGroups.getAll = vi.fn(() => [])

      const tabGroupsResult = store.tabGroups

      expect(tabGroupsResult).toEqual([])
    })

    it('should map database rows to TabGroup interface with tabIds', () => {
      database.tabGroups.getAll = vi.fn(() => [
        { id: '1', title: 'Group 1', color: 'red', collapsed: 0, tabIds: ['tab1', 'tab2'] },
      ])

      const tabGroupsResult = store.tabGroups

      expect(tabGroupsResult).toEqual([
        { id: '1', title: 'Group 1', color: 'red', collapsed: false, tabIds: ['tab1', 'tab2'] },
      ])
    })
  })

  describe('recentlyClosedTabs getter', () => {
    it('should return empty array when no recently closed tabs', () => {
      database.recentlyClosedTabs.getAll = vi.fn(() => [])

      const tabs = store.recentlyClosedTabs

      expect(tabs).toEqual([])
    })

    it('should map database rows to RecentlyClosedTab interface', () => {
      database.recentlyClosedTabs.getAll = vi.fn(() => [
        { id: '1', title: 'Closed Tab', url: 'https://test.com', favicon: 'favicon.ico', group_id: 'group1', closed_at: 1000 },
      ])

      const tabs = store.recentlyClosedTabs

      expect(tabs).toEqual([
        { id: '1', title: 'Closed Tab', url: 'https://test.com', favicon: 'favicon.ico', groupId: 'group1', closedAt: 1000 },
      ])
    })
  })

  describe('setTheme', () => {
    it('should call updateSetting with theme key', async () => {
      const updateSettingSpy = vi.spyOn(store, 'updateSetting').mockResolvedValue()

      await store.setTheme('dark')

      expect(updateSettingSpy).toHaveBeenCalledWith('theme', 'dark')
    })
  })

  describe('setSearchEngine', () => {
    it('should call updateSetting with searchEngine key', async () => {
      const updateSettingSpy = vi.spyOn(store, 'updateSetting').mockResolvedValue()

      await store.setSearchEngine('brave')

      expect(updateSettingSpy).toHaveBeenCalledWith('searchEngine', 'brave')
    })
  })

  describe('setHomePage', () => {
    it('should call updateSetting with homePage key', async () => {
      const updateSettingSpy = vi.spyOn(store, 'updateSetting').mockResolvedValue()

      await store.setHomePage('https://example.com')

      expect(updateSettingSpy).toHaveBeenCalledWith('homePage', 'https://example.com')
    })
  })

  describe('setSetting', () => {
    it('should stringify object values', async () => {
      const updateSettingSpy = vi.spyOn(store, 'updateSetting').mockResolvedValue()

      await store.setSetting('ntpBackground', { type: 'solid', value: '#fff' } as any)

      expect(updateSettingSpy).toHaveBeenCalledWith('ntpBackground', '{"type":"solid","value":"#fff"}')
    })

    it('should convert boolean to string', async () => {
      const updateSettingSpy = vi.spyOn(store, 'updateSetting').mockResolvedValue()

      await store.setSetting('showBookmarksBar', true as any)

      expect(updateSettingSpy).toHaveBeenCalledWith('showBookmarksBar', 'true')
    })

    it('should convert string values directly', async () => {
      const updateSettingSpy = vi.spyOn(store, 'updateSetting').mockResolvedValue()

      await store.setSetting('theme', 'dark' as any)

      expect(updateSettingSpy).toHaveBeenCalledWith('theme', 'dark')
    })
  })

  describe('updateSetting', () => {
    it('should call settings.set with key and value', async () => {
      database.settings.set = vi.fn()

      await store.updateSetting('testKey', 'testValue')

      expect(database.settings.set).toHaveBeenCalledWith('testKey', 'testValue')
    })
  })

  describe('addHistory', () => {
    it('should not add history for non-http/https URLs', async () => {
      database.history.addOrUpdate = vi.fn()

      await store.addHistory('Test', 'browser://newtab')
      await store.addHistory('Test', 'file:///etc/passwd')
      await store.addHistory('Test', 'javascript:alert(1)')

      expect(database.history.addOrUpdate).not.toHaveBeenCalled()
    })

    it('should add history for http URLs', async () => {
      database.history.addOrUpdate = vi.fn()

      await store.addHistory('Test', 'http://example.com')

      expect(database.history.addOrUpdate).toHaveBeenCalledWith(
        expect.objectContaining({
          id: expect.any(String),
          title: 'Test',
          url: 'http://example.com',
        })
      )
    })

    it('should add history for https URLs', async () => {
      database.history.addOrUpdate = vi.fn()

      await store.addHistory('Test', 'https://example.com')

      expect(database.history.addOrUpdate).toHaveBeenCalledWith(
        expect.objectContaining({
          id: expect.any(String),
          title: 'Test',
          url: 'https://example.com',
        })
      )
    })

    it('should use URL as title when title is empty', async () => {
      database.history.addOrUpdate = vi.fn()

      await store.addHistory('', 'https://example.com')

      expect(database.history.addOrUpdate).toHaveBeenCalledWith(
        expect.objectContaining({
          title: 'https://example.com',
        })
      )
    })
  })

  describe('clearHistory', () => {
    it('should call history.clear', async () => {
      database.history.clear = vi.fn()

      await store.clearHistory()

      expect(database.history.clear).toHaveBeenCalled()
    })
  })

  describe('removeHistoryEntry', () => {
    it('should call history.remove with id', async () => {
      database.history.remove = vi.fn()

      await store.removeHistoryEntry('test-id')

      expect(database.history.remove).toHaveBeenCalledWith('test-id')
    })
  })

  describe('addBookmark', () => {
    it('should not add duplicate bookmarks', async () => {
      database.bookmarks.getAll = vi.fn(() => [{ url: 'https://example.com' }])
      database.bookmarks.create = vi.fn()

      await store.addBookmark('Test', 'https://example.com')

      expect(database.bookmarks.create).not.toHaveBeenCalled()
    })

    it('should create bookmark when URL does not exist', async () => {
      database.bookmarks.getAll = vi.fn(() => [])
      database.bookmarks.create = vi.fn()

      await store.addBookmark('Test', 'https://example.com', 'folder-id')

      expect(database.bookmarks.create).toHaveBeenCalledWith(
        expect.objectContaining({
          id: expect.any(String),
          title: 'Test',
          url: 'https://example.com',
          folder_id: 'folder-id',
          order_index: 0,
        })
      )
    })

    it('should use URL as title when title is empty', async () => {
      database.bookmarks.getAll = vi.fn(() => [])
      database.bookmarks.create = vi.fn()

      await store.addBookmark('', 'https://example.com')

      expect(database.bookmarks.create).toHaveBeenCalledWith(
        expect.objectContaining({
          title: 'https://example.com',
        })
      )
    })
  })

  describe('removeBookmark', () => {
    it('should call bookmarks.delete with id', async () => {
      database.bookmarks.delete = vi.fn()

      await store.removeBookmark('test-id')

      expect(database.bookmarks.delete).toHaveBeenCalledWith('test-id')
    })
  })

  describe('updateBookmark', () => {
    it('should call bookmarks.update with id and updates', async () => {
      database.bookmarks.update = vi.fn()

      await store.updateBookmark('test-id', { title: 'New Title', url: 'https://new.com' })

      expect(database.bookmarks.update).toHaveBeenCalledWith('test-id', { title: 'New Title', url: 'https://new.com' })
    })
  })

  describe('reorderBookmarks', () => {
    it('should call bookmarks.reorder with updates', async () => {
      database.bookmarks.reorder = vi.fn()

      await store.reorderBookmarks([{ id: '1', order_index: 0 }, { id: '2', order_index: 1 }])

      expect(database.bookmarks.reorder).toHaveBeenCalledWith([{ id: '1', order_index: 0 }, { id: '2', order_index: 1 }])
    })
  })

  describe('moveBookmarksToFolder', () => {
    it('should call bookmarks.moveToFolder with bookmarkIds and folderId', async () => {
      database.bookmarks.moveToFolder = vi.fn()

      await store.moveBookmarksToFolder(['id1', 'id2'], 'folder-id')

      expect(database.bookmarks.moveToFolder).toHaveBeenCalledWith(['id1', 'id2'], 'folder-id')
    })

    it('should accept null folderId', async () => {
      database.bookmarks.moveToFolder = vi.fn()

      await store.moveBookmarksToFolder(['id1'], null)

      expect(database.bookmarks.moveToFolder).toHaveBeenCalledWith(['id1'], null)
    })
  })

  describe('Bookmark Folders', () => {
    describe('createBookmarkFolder', () => {
      it('should call bookmarkFolders.create', async () => {
        database.bookmarkFolders.create = vi.fn()

        await store.createBookmarkFolder({ id: '1', title: 'Folder', parent_id: 'parent', order_index: 0 })

        expect(database.bookmarkFolders.create).toHaveBeenCalledWith({ id: '1', title: 'Folder', parent_id: 'parent', order_index: 0 })
      })
    })

    describe('updateBookmarkFolder', () => {
      it('should call bookmarkFolders.update', async () => {
        database.bookmarkFolders.update = vi.fn()

        await store.updateBookmarkFolder('1', { title: 'New Title' })

        expect(database.bookmarkFolders.update).toHaveBeenCalledWith('1', { title: 'New Title' })
      })
    })

    describe('deleteBookmarkFolder', () => {
      it('should call bookmarkFolders.delete', async () => {
        database.bookmarkFolders.delete = vi.fn()

        await store.deleteBookmarkFolder('1')

        expect(database.bookmarkFolders.delete).toHaveBeenCalledWith('1')
      })
    })
  })

  describe('Downloads', () => {
    describe('saveDownload', () => {
      it('should call downloads.create with mapped properties', async () => {
        database.downloads.create = vi.fn()

        await store.saveDownload({
          id: '1',
          filename: 'test.pdf',
          path: '/downloads/test.pdf',
          totalBytes: 1000,
          mimeType: 'application/pdf',
          referrer: 'https://example.com',
        } as any)

        expect(database.downloads.create).toHaveBeenCalledWith(
          expect.objectContaining({
            id: '1',
            filename: 'test.pdf',
            path: '/downloads/test.pdf',
            total_bytes: 1000,
            mime_type: 'application/pdf',
            referrer: 'https://example.com',
          })
        )
      })
    })

    describe('updateDownload', () => {
      it('should call downloads.updateProgress and updateState', async () => {
        database.downloads.updateProgress = vi.fn()
        database.downloads.updateState = vi.fn()

        await store.updateDownload({
          id: '1',
          receivedBytes: 500,
          state: 'progressing',
        } as any)

        expect(database.downloads.updateProgress).toHaveBeenCalledWith('1', 500)
        expect(database.downloads.updateState).toHaveBeenCalledWith('1', 'progressing')
      })
    })

    describe('completeDownload', () => {
      it('should call downloads.updateProgress and updateState with completed', async () => {
        database.downloads.updateProgress = vi.fn()
        database.downloads.updateState = vi.fn()

        await store.completeDownload('1', 1000, 1234567890)

        expect(database.downloads.updateProgress).toHaveBeenCalledWith('1', 1000)
        expect(database.downloads.updateState).toHaveBeenCalledWith('1', 'completed', 1234567890)
      })
    })

    describe('removeDownload', () => {
      it('should call downloads.remove', async () => {
        database.downloads.remove = vi.fn()

        await store.removeDownload('1')

        expect(database.downloads.remove).toHaveBeenCalledWith('1')
      })
    })

    describe('clearCompletedDownloads', () => {
      it('should call downloads.clearCompleted', async () => {
        database.downloads.clearCompleted = vi.fn()

        await store.clearCompletedDownloads()

        expect(database.downloads.clearCompleted).toHaveBeenCalled()
      })
    })
  })

  describe('Extensions', () => {
    describe('addExtension', () => {
      it('should call extensions.create', async () => {
        database.extensions.create = vi.fn()

        await store.addExtension({
          id: '1',
          name: 'Test',
          version: '1.0.0',
          path: '/path',
          enabled: true,
        } as any)

        expect(database.extensions.create).toHaveBeenCalledWith(
          expect.objectContaining({
            id: '1',
            name: 'Test',
            version: '1.0.0',
            path: '/path',
            enabled: true,
          })
        )
      })
    })

    describe('updateExtension', () => {
      it('should call extensions.update', async () => {
        database.extensions.update = vi.fn()

        await store.updateExtension('1', { name: 'Updated', enabled: false })

        expect(database.extensions.update).toHaveBeenCalledWith('1', { name: 'Updated', enabled: false })
      })
    })

    describe('removeExtension', () => {
      it('should call extensions.delete', async () => {
        database.extensions.delete = vi.fn()

        await store.removeExtension('1')

        expect(database.extensions.delete).toHaveBeenCalledWith('1')
      })
    })

    describe('toggleExtension', () => {
      it('should call extensions.toggleEnabled', async () => {
        database.extensions.toggleEnabled = vi.fn()

        await store.toggleExtension('1', false)

        expect(database.extensions.toggleEnabled).toHaveBeenCalledWith('1', false)
      })
    })
  })

  describe('Passwords', () => {
    describe('listPasswords', () => {
      it('should return mapped passwords without password field', () => {
        database.passwords.getAll = vi.fn(() => [
          { id: '1', origin: 'https://example.com', username: 'user', created_at: 1000 },
        ])

        const passwordsResult = store.listPasswords()

        expect(passwordsResult).toEqual([
          { id: '1', origin: 'https://example.com', username: 'user', createdAt: 1000 },
        ])
      })
    })

    describe('addPassword', () => {
      it('should throw if encryption is not available', async () => {
        safeStorage.isEncryptionAvailable.mockReturnValueOnce(false)

        await expect(store.addPassword('https://example.com', 'user', 'pass'))
          .rejects.toThrow('Le chiffrement système est indisponible.')
      })

      it('should encrypt password and create entry', async () => {
        database.passwords.getByOrigin = vi.fn(() => [])
        database.passwords.create = vi.fn()

        await store.addPassword('https://example.com', 'user', 'pass')

        expect(safeStorage.encryptString).toHaveBeenCalledWith('pass')
        expect(database.passwords.create).toHaveBeenCalledWith(
          expect.objectContaining({
            id: expect.any(String),
            origin: 'https://example.com',
            username: 'user',
            password: 'ZW5jcnlwdGVk', // base64 of 'encrypted'
          })
        )
      })

      it('should update existing entry if same origin and username', async () => {
        database.passwords.getByOrigin = vi.fn(() => [{ id: 'existing-id', username: 'user' }])
        database.passwords.create = vi.fn()

        await store.addPassword('https://example.com', 'user', 'newpass')

        expect(database.passwords.create).toHaveBeenCalledWith(
          expect.objectContaining({
            id: 'existing-id',
          })
        )
      })
    })

    describe('revealPassword', () => {
      it('should throw if encryption is not available', () => {
        safeStorage.isEncryptionAvailable.mockReturnValueOnce(false)

        expect(() => store.revealPassword('1')).toThrow('Le chiffrement système est indisponible.')
      })

      it('should throw if entry not found', () => {
        database.passwords.get = vi.fn(() => undefined)

        expect(() => store.revealPassword('1')).toThrow('Identifiant introuvable.')
      })

      it('should decrypt and return password', () => {
        database.passwords.get = vi.fn(() => ({ password: 'encrypted' }))

        const password = store.revealPassword('1')

        expect(safeStorage.decryptString).toHaveBeenCalledWith(Buffer.from('encrypted', 'base64'))
        expect(password).toBe('decrypted')
      })
    })

    describe('removePassword', () => {
      it('should call passwords.delete', async () => {
        database.passwords.delete = vi.fn()

        await store.removePassword('1')

        expect(database.passwords.delete).toHaveBeenCalledWith('1')
      })
    })
  })

  describe('Shortcuts', () => {
    describe('addShortcut', () => {
      it('should call shortcuts.create with generated id', async () => {
        database.shortcuts.create = vi.fn()

        await store.addShortcut({ title: 'Test', url: 'https://test.com', orderIndex: 0 })

        expect(database.shortcuts.create).toHaveBeenCalledWith(
          expect.objectContaining({
            id: expect.any(String),
            title: 'Test',
            url: 'https://test.com',
            orderIndex: 0,
          })
        )
      })
    })

    describe('updateShortcut', () => {
      it('should call shortcuts.updateFull with mapped properties', async () => {
        database.shortcuts.updateFull = vi.fn()

        await store.updateShortcut({
          id: '1',
          title: 'Test',
          url: 'https://test.com',
          icon: 'icon.png',
          orderIndex: 1,
        } as any)

        expect(database.shortcuts.updateFull).toHaveBeenCalledWith(
          expect.objectContaining({
            id: '1',
            title: 'Test',
            url: 'https://test.com',
            icon: 'icon.png',
            order_index: 1,
          })
        )
      })
    })

    describe('removeShortcut', () => {
      it('should call shortcuts.delete', async () => {
        database.shortcuts.delete = vi.fn()

        await store.removeShortcut('1')

        expect(database.shortcuts.delete).toHaveBeenCalledWith('1')
      })
    })

    describe('reorderShortcuts', () => {
      it('should call shortcuts.reorder with mapped order_index', async () => {
        database.shortcuts.reorder = vi.fn()

        await store.reorderShortcuts([
          { id: '1', title: 'A', url: 'a.com', orderIndex: 0 },
          { id: '2', title: 'B', url: 'b.com', orderIndex: 1 },
        ] as any)

        expect(database.shortcuts.reorder).toHaveBeenCalledWith([
          { id: '1', order_index: 0 },
          { id: '2', order_index: 1 },
        ])
      })
    })
  })

  describe('Tab Groups', () => {
    describe('createTabGroup', () => {
      it('should call tabGroups.create', async () => {
        database.tabGroups.create = vi.fn()

        await store.createTabGroup({ id: '1', title: 'Group', color: 'red', collapsed: true })

        expect(database.tabGroups.create).toHaveBeenCalledWith({ id: '1', title: 'Group', color: 'red', collapsed: true })
      })
    })

    describe('updateTabGroup', () => {
      it('should call tabGroups.update', async () => {
        database.tabGroups.update = vi.fn()

        await store.updateTabGroup('1', { title: 'New Title', collapsed: false })

        expect(database.tabGroups.update).toHaveBeenCalledWith('1', { title: 'New Title', collapsed: false })
      })
    })

    describe('deleteTabGroup', () => {
      it('should call tabGroups.delete', async () => {
        database.tabGroups.delete = vi.fn()

        await store.deleteTabGroup('1')

        expect(database.tabGroups.delete).toHaveBeenCalledWith('1')
      })
    })

    describe('addTabToGroup', () => {
      it('should call tabGroups.addTab', async () => {
        database.tabGroups.addTab = vi.fn()

        await store.addTabToGroup('group1', 'tab1', 0)

        expect(database.tabGroups.addTab).toHaveBeenCalledWith('group1', 'tab1', 0)
      })
    })

    describe('removeTabFromGroup', () => {
      it('should call tabGroups.removeTab', async () => {
        database.tabGroups.removeTab = vi.fn()

        await store.removeTabFromGroup('tab1')

        expect(database.tabGroups.removeTab).toHaveBeenCalledWith('tab1')
      })
    })

    describe('reorderTabsInGroup', () => {
      it('should call tabGroups.reorderTabs', async () => {
        database.tabGroups.reorderTabs = vi.fn()

        await store.reorderTabsInGroup('group1', [{ tabId: 'tab1', order_index: 0 }])

        expect(database.tabGroups.reorderTabs).toHaveBeenCalledWith('group1', [{ tabId: 'tab1', order_index: 0 }])
      })
    })

    describe('setTabGroupCollapsed', () => {
      it('should call tabGroups.setCollapsed', async () => {
        database.tabGroups.setCollapsed = vi.fn()

        await store.setTabGroupCollapsed('group1', true)

        expect(database.tabGroups.setCollapsed).toHaveBeenCalledWith('group1', true)
      })
    })
  })

  describe('Recently Closed Tabs', () => {
    describe('addRecentlyClosedTab', () => {
      it('should call recentlyClosedTabs.add', async () => {
        database.recentlyClosedTabs.add = vi.fn()

        await store.addRecentlyClosedTab({
          id: '1',
          title: 'Closed',
          url: 'https://test.com',
          favicon: 'favicon.ico',
          groupId: 'group1',
          closedAt: 1000,
        } as any)

        expect(database.recentlyClosedTabs.add).toHaveBeenCalledWith(
          expect.objectContaining({
            id: '1',
            title: 'Closed',
            url: 'https://test.com',
            favicon: 'favicon.ico',
            groupId: 'group1',
            closedAt: 1000,
          })
        )
      })
    })

    describe('removeRecentlyClosedTab', () => {
      it('should call recentlyClosedTabs.remove', async () => {
        database.recentlyClosedTabs.remove = vi.fn()

        await store.removeRecentlyClosedTab('1')

        expect(database.recentlyClosedTabs.remove).toHaveBeenCalledWith('1')
      })
    })

    describe('clearRecentlyClosedTabs', () => {
      it('should call recentlyClosedTabs.clear', async () => {
        database.recentlyClosedTabs.clear = vi.fn()

        await store.clearRecentlyClosedTabs()

        expect(database.recentlyClosedTabs.clear).toHaveBeenCalled()
      })
    })
  })

  describe('OAuth Tokens', () => {
    describe('getOAuthToken', () => {
      it('should call oauthTokens.getByProvider', async () => {
        database.oauthTokens.getByProvider = vi.fn(() => ({
          id: 'test-id',
          provider: 'google',
          access_token: 'test-token',
        }))

        const result = await store.getOAuthToken('google')

        expect(database.oauthTokens.getByProvider).toHaveBeenCalledWith('google')
        expect(result).toEqual({
          id: 'test-id',
          provider: 'google',
          access_token: 'test-token',
        })
      })
    })

    describe('getAllOAuthTokens', () => {
      it('should call oauthTokens.getAll', async () => {
        database.oauthTokens.getAll = vi.fn(() => [{
          id: 'test-id-1',
          provider: 'google',
          access_token: 'token1',
        }, {
          id: 'test-id-2',
          provider: 'github',
          access_token: 'token2',
        }])

        const result = await store.getAllOAuthTokens()

        expect(database.oauthTokens.getAll).toHaveBeenCalled()
        expect(result).toEqual([{
          id: 'test-id-1',
          provider: 'google',
          access_token: 'token1',
        }, {
          id: 'test-id-2',
          provider: 'github',
          access_token: 'token2',
        }])
      })
    })

    describe('setOAuthToken', () => {
      it('should call oauthTokens.create', async () => {
        database.oauthTokens.create = vi.fn()

        await store.setOAuthToken({
          id: '1',
          provider: 'google',
          access_token: 'token',
          refresh_token: 'refresh',
          expires_at: 1000,
          scope: 'scope',
          user_id: 'user',
          user_email: 'email',
          user_name: 'name',
          user_picture: 'picture',
        })

        expect(database.oauthTokens.create).toHaveBeenCalledWith(
          expect.objectContaining({
            id: '1',
            provider: 'google',
            access_token: 'token',
          })
        )
      })
    })

    describe('updateOAuthToken', () => {
      it('should call oauthTokens.update', async () => {
        database.oauthTokens.update = vi.fn()

        await store.updateOAuthToken('1', { access_token: 'new-token', expires_at: 2000 })

        expect(database.oauthTokens.update).toHaveBeenCalledWith('1', { access_token: 'new-token', expires_at: 2000 })
      })
    })

    describe('removeOAuthToken', () => {
      it('should call oauthTokens.delete with provider', async () => {
        database.oauthTokens.delete = vi.fn()

        await store.removeOAuthToken('google')

        expect(database.oauthTokens.delete).toHaveBeenCalledWith('google')
      })
    })

    describe('clearAllOAuthTokens', () => {
      it('should call oauthTokens.deleteAll', async () => {
        database.oauthTokens.deleteAll = vi.fn()

        await store.clearAllOAuthTokens()

        expect(database.oauthTokens.deleteAll).toHaveBeenCalled()
      })
    })
  })

  describe('Sync Metadata', () => {
    describe('getSyncMetadata', () => {
      it('should call syncMetadata.get', async () => {
        database.syncMetadata.get = vi.fn(() => 'value')

        const result = await store.getSyncMetadata('key')

        expect(database.syncMetadata.get).toHaveBeenCalledWith('key')
        expect(result).toBe('value')
      })
    })

    describe('getAllSyncMetadata', () => {
      it('should call syncMetadata.getAll', async () => {
        database.syncMetadata.getAll = vi.fn(() => ({ key1: 'value1', key2: 'value2' }))

        const result = await store.getAllSyncMetadata()

        expect(database.syncMetadata.getAll).toHaveBeenCalled()
        expect(result).toEqual({ key1: 'value1', key2: 'value2' })
      })
    })

    describe('setSyncMetadata', () => {
      it('should call syncMetadata.set', async () => {
        database.syncMetadata.set = vi.fn()

        await store.setSyncMetadata('key', 'value')

        expect(database.syncMetadata.set).toHaveBeenCalledWith('key', 'value')
      })
    })

    describe('removeSyncMetadata', () => {
      it('should call syncMetadata.delete', async () => {
        database.syncMetadata.delete = vi.fn()

        await store.removeSyncMetadata('key')

        expect(database.syncMetadata.delete).toHaveBeenCalledWith('key')
      })
    })
  })

  describe('Database maintenance', () => {
    describe('vacuum', () => {
      it('should call database vacuum', () => {
        store.vacuum()
        expect(database.vacuum).toHaveBeenCalled()
      })
    })

    describe('close', () => {
      it('should call database close', () => {
        store.close()
        expect(database.close).toHaveBeenCalled()
      })
    })
  })

  describe('singleton export', () => {
    it('should export browserStore instance', () => {
      expect(browserStore).toBeInstanceOf(BrowserStore)
    })
  })
})