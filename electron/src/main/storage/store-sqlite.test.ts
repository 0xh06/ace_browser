import { describe, it, expect, beforeEach, afterEach, beforeAll, vi } from 'vitest'
import type { PermissionType } from '../../shared/contracts'

// Singleton mock objects - defined OUTSIDE vi.mock factory so they persist across vi.resetModules() calls
const mockStmt = {
  run: vi.fn().mockReturnValue({ changes: 1, lastInsertRowid: 1 }),
  get: vi.fn().mockReturnValue(undefined),
  all: vi.fn().mockReturnValue([]),
}

const mockDb = {
  prepare: vi.fn().mockReturnValue(mockStmt),
  exec: vi.fn(),
  pragma: vi.fn(),
  transaction: vi.fn((fn: Function) => fn as any),
  close: vi.fn(),
  _mockStmt: mockStmt,
}

const mockSafeStorage = {
  isEncryptionAvailable: vi.fn().mockReturnValue(true),
  encryptString: vi.fn().mockReturnValue(Buffer.from('encrypted')),
  decryptString: vi.fn().mockReturnValue('decrypted'),
}

const mockUUID = vi.fn(() => 'mock-uuid-' + Math.random().toString(36).slice(2))

// Mock better-sqlite3 with singleton pattern
vi.mock('better-sqlite3', () => {
  class MockDatabase {
    constructor() {
      return mockDb as any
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
  safeStorage: mockSafeStorage as unknown as typeof import('electron').safeStorage,
}))

// Mock fs
vi.mock('fs', () => ({
  existsSync: vi.fn(() => true),
  mkdirSync: vi.fn(),
}))

// Mock path
vi.mock('path', () => ({
  join: vi.fn((...args: string[]) => args.join('/')),
}))

// Mock node:crypto
vi.mock('node:crypto', () => ({
  randomUUID: mockUUID,
}))

// Module references - will be populated via dynamic import
let database: typeof import('../database')
let StoreModule: typeof import('../store-sqlite')

async function importModules() {
  database = await import('../database')
  StoreModule = await import('../store-sqlite')
}

describe('BrowserStore', () => {
  let BrowserStore: typeof StoreModule.BrowserStore
  let browserStore: InstanceType<typeof StoreModule.BrowserStore>

  beforeAll(async () => {
    await importModules()
  })

  beforeEach(async () => {
    // Re-import modules to get fresh instances
    await importModules()

    // Reset all mock functions
    vi.clearAllMocks()

    // Reset statement mocks with default return values
    mockStmt.run.mockReset()
    mockStmt.get.mockReset()
    mockStmt.all.mockReset()
    mockStmt.run.mockReturnValue({ changes: 1, lastInsertRowid: 1 })
    mockStmt.get.mockReturnValue(undefined)
    mockStmt.all.mockReturnValue([])

    // Reset database-level mocks
    mockDb.exec.mockReset()
    mockDb.pragma.mockReset()
    mockDb.prepare.mockReset()
    mockDb.prepare.mockReturnValue(mockStmt)
    mockDb.transaction.mockReset()
    mockDb.transaction.mockImplementation((fn: Function) => fn as any)
    mockDb.close.mockReset()

    // Reset safeStorage mocks
    mockSafeStorage.isEncryptionAvailable.mockReset()
    mockSafeStorage.isEncryptionAvailable.mockReturnValue(true)
    mockSafeStorage.encryptString.mockReset()
    mockSafeStorage.encryptString.mockReturnValue(Buffer.from('encrypted'))
    mockSafeStorage.decryptString.mockReset()
    mockSafeStorage.decryptString.mockReturnValue('decrypted')

    // Get fresh instance from re-imported module
    BrowserStore = StoreModule.BrowserStore
    browserStore = StoreModule.browserStore
  })

  afterEach(() => {
    vi.resetModules()
  })

  describe('initialization', () => {
    it('should initialize database on first access', async () => {
      const initSpy = vi.spyOn(database, 'initializeDatabase')
      await browserStore.load()
      expect(initSpy).toHaveBeenCalled()
    })

    it('should not reinitialize database on subsequent calls', async () => {
      const initSpy = vi.spyOn(database, 'initializeDatabase')
      vi.resetModules()
      await importModules()
      await browserStore.load()
      vi.clearAllMocks()
      await browserStore.load()
      expect(initSpy).not.toHaveBeenCalled()
    })

    it('should call settings.getAll on load to prime cache', async () => {
      const mockSettingsGetAll = vi.fn(() => ({}))
      database.settings.getAll = mockSettingsGetAll

      await browserStore.load()
      expect(mockSettingsGetAll).toHaveBeenCalled()
    })
  })

  describe('settings getter', () => {
    it('should return default settings when database is empty', () => {
      database.settings.getAll = vi.fn(() => ({}))

      const settingsResult = browserStore.settings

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

      const settingsResult = browserStore.settings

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

      const settingsResult = browserStore.settings

      // Should keep default
      expect(settingsResult.ntpBackground.type).toBe('gradient')
    })

    it('should ignore unknown settings keys', () => {
      database.settings.getAll = vi.fn(() => ({
        unknownKey: 'value',
      }))

      const settingsResult = browserStore.settings

      // Should not throw and should return defaults
      expect(settingsResult.theme).toBe('system')
    })
  })

  describe('bookmarks getter', () => {
    it('should return empty array when no bookmarks', () => {
      database.bookmarks.getAll = vi.fn(() => [])

      const bookmarksResult = browserStore.bookmarks

      expect(bookmarksResult).toEqual([])
    })

    it('should map database rows to Bookmark interface', () => {
      database.bookmarks.getAll = vi.fn(() => [
        { id: '1', title: 'Test', url: 'https://test.com' },
        { id: '2', title: 'Example', url: 'https://example.com' },
      ])

      const bookmarksResult = browserStore.bookmarks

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

      const folders = browserStore.bookmarkFoldersData

      expect(folders).toEqual([
        { id: '1', title: 'Folder 1', parent_id: null, order_index: 0 },
        { id: '2', title: 'Folder 2', parent_id: '1', order_index: 1 },
      ])
    })
  })

  describe('history getter', () => {
    it('should return empty array when no history', () => {
      database.history.getAll = vi.fn(() => [])

      const historyResult = browserStore.history

      expect(historyResult).toEqual([])
    })

    it('should map database rows to HistoryEntry interface', () => {
      database.history.getAll = vi.fn(() => [
        { id: '1', title: 'Test', url: 'https://test.com', last_visited_at: 1000 },
        { id: '2', title: 'Example', url: 'https://example.com', last_visited_at: 2000 },
      ])

      const historyResult = browserStore.history

      expect(historyResult).toEqual([
        { id: '1', title: 'Test', url: 'https://test.com', visitedAt: 1000 },
        { id: '2', title: 'Example', url: 'https://example.com', visitedAt: 2000 },
      ])
    })
  })

  describe('downloads getter', () => {
    it('should return empty array when no downloads', () => {
      database.downloads.getAll = vi.fn(() => [])

      const downloadsResult = browserStore.downloads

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

      const downloadsResult = browserStore.downloads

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

      const extensionsResult = browserStore.extensions

      expect(extensionsResult).toEqual([])
    })

    it('should map database rows to ExtensionEntry interface', () => {
      database.extensions.getAll = vi.fn(() => [
        { id: '1', name: 'Test Ext', version: '1.0.0', path: '/ext', enabled: 1 },
        { id: '2', name: 'Another', version: '2.0.0', path: '/ext2', enabled: 0 },
      ])

      const extensionsResult = browserStore.extensions

      expect(extensionsResult).toEqual([
        { id: '1', name: 'Test Ext', version: '1.0.0', path: '/ext', enabled: true },
        { id: '2', name: 'Another', version: '2.0.0', path: '/ext2', enabled: false },
      ])
    })
  })

  describe('shortcuts getter', () => {
    it('should return empty array when no shortcuts', () => {
      database.shortcuts.getAll = vi.fn(() => [])

      const shortcutsResult = browserStore.shortcuts

      expect(shortcutsResult).toEqual([])
    })

    it('should map database rows to ShortcutEntry interface', () => {
      database.shortcuts.getAll = vi.fn(() => [
        { id: '1', title: 'Test', url: 'https://test.com', icon: 'icon.png', order_index: 0 },
      ])

      const shortcutsResult = browserStore.shortcuts

      expect(shortcutsResult).toEqual([
        { id: '1', title: 'Test', url: 'https://test.com', icon: 'icon.png', orderIndex: 0 },
      ])
    })
  })

  describe('tabGroups getter', () => {
    it('should return empty array when no tab groups', () => {
      database.tabGroups.getAll = vi.fn(() => [])

      const tabGroupsResult = browserStore.tabGroups

      expect(tabGroupsResult).toEqual([])
    })

    it('should map database rows to TabGroup interface with tabIds', () => {
      database.tabGroups.getAll = vi.fn(() => [
        { id: '1', title: 'Group 1', color: 'red', collapsed: 0, tabIds: ['tab1', 'tab2'] },
      ])

      const tabGroupsResult = browserStore.tabGroups

      expect(tabGroupsResult).toEqual([
        { id: '1', title: 'Group 1', color: 'red', collapsed: false, tabIds: ['tab1', 'tab2'] },
      ])
    })
  })

  describe('recentlyClosedTabs getter', () => {
    it('should return empty array when no recently closed tabs', () => {
      database.recentlyClosedTabs.getAll = vi.fn(() => [])

      const tabs = browserStore.recentlyClosedTabs

      expect(tabs).toEqual([])
    })

    it('should map database rows to RecentlyClosedTab interface', () => {
      database.recentlyClosedTabs.getAll = vi.fn(() => [
        { id: '1', title: 'Closed Tab', url: 'https://test.com', favicon: 'favicon.ico', group_id: 'group1', closed_at: 1000 },
      ])

      const tabs = browserStore.recentlyClosedTabs

      expect(tabs).toEqual([
        { id: '1', title: 'Closed Tab', url: 'https://test.com', favicon: 'favicon.ico', groupId: 'group1', closedAt: 1000 },
      ])
    })
  })

  describe('setTheme', () => {
    it('should call updateSetting with theme key', async () => {
      const updateSettingSpy = vi.spyOn(browserStore, 'updateSetting').mockResolvedValue(undefined)

      await browserStore.setTheme('dark')

      expect(updateSettingSpy).toHaveBeenCalledWith('theme', 'dark')
    })
  })

  describe('setSearchEngine', () => {
    it('should call updateSetting with searchEngine key', async () => {
      const updateSettingSpy = vi.spyOn(browserStore, 'updateSetting').mockResolvedValue(undefined)

      await browserStore.setSearchEngine('brave')

      expect(updateSettingSpy).toHaveBeenCalledWith('searchEngine', 'brave')
    })
  })

  describe('setHomePage', () => {
    it('should call updateSetting with homePage key', async () => {
      const updateSettingSpy = vi.spyOn(browserStore, 'updateSetting').mockResolvedValue(undefined)

      await browserStore.setHomePage('https://example.com')

      expect(updateSettingSpy).toHaveBeenCalledWith('homePage', 'https://example.com')
    })
  })

  describe('setSetting', () => {
    it('should stringify object values', async () => {
      const updateSettingSpy = vi.spyOn(browserStore, 'updateSetting').mockResolvedValue(undefined)

      await browserStore.setSetting('ntpBackground', { type: 'solid', value: '#fff' } as any)

      expect(updateSettingSpy).toHaveBeenCalledWith('ntpBackground', '{"type":"solid","value":"#fff"}')
    })

    it('should convert boolean to string', async () => {
      const updateSettingSpy = vi.spyOn(browserStore, 'updateSetting').mockResolvedValue(undefined)

      await browserStore.setSetting('showBookmarksBar', true as any)

      expect(updateSettingSpy).toHaveBeenCalledWith('showBookmarksBar', 'true')
    })

    it('should convert string values directly', async () => {
      const updateSettingSpy = vi.spyOn(browserStore, 'updateSetting').mockResolvedValue(undefined)

      await browserStore.setSetting('theme', 'dark' as any)

      expect(updateSettingSpy).toHaveBeenCalledWith('theme', 'dark')
    })
  })

  describe('updateSetting', () => {
    it('should call settings.set with key and value', async () => {
      database.settings.set = vi.fn()

      await browserStore.updateSetting('testKey', 'testValue')

      expect(database.settings.set).toHaveBeenCalledWith('testKey', 'testValue')
    })
  })

  describe('addHistory', () => {
    it('should not add history for non-http/https URLs', async () => {
      database.history.addOrUpdate = vi.fn()

      await browserStore.addHistory('Test', 'browser://newtab')
      await browserStore.addHistory('Test', 'file:///etc/passwd')
      await browserStore.addHistory('Test', 'javascript:alert(1)')

      expect(database.history.addOrUpdate).not.toHaveBeenCalled()
    })

    it('should add history for http URLs', async () => {
      database.history.addOrUpdate = vi.fn()

      await browserStore.addHistory('Test', 'http://example.com')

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

      await browserStore.addHistory('Test', 'https://example.com')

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

      await browserStore.addHistory('', 'https://example.com')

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

      await browserStore.clearHistory()

      expect(database.history.clear).toHaveBeenCalled()
    })
  })

  describe('removeHistoryEntry', () => {
    it('should call history.remove with id', async () => {
      database.history.remove = vi.fn()

      await browserStore.removeHistoryEntry('test-id')

      expect(database.history.remove).toHaveBeenCalledWith('test-id')
    })
  })

  describe('addBookmark', () => {
    it('should not add duplicate bookmarks', async () => {
      database.bookmarks.getAll = vi.fn(() => [{ url: 'https://example.com' }])
      database.bookmarks.create = vi.fn()

      await browserStore.addBookmark('Test', 'https://example.com')

      expect(database.bookmarks.create).not.toHaveBeenCalled()
    })

    it('should create bookmark when URL does not exist', async () => {
      database.bookmarks.getAll = vi.fn(() => [])
      database.bookmarks.create = vi.fn()

      await browserStore.addBookmark('Test', 'https://example.com', 'folder-id')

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

      await browserStore.addBookmark('', 'https://example.com')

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

      await browserStore.removeBookmark('test-id')

      expect(database.bookmarks.delete).toHaveBeenCalledWith('test-id')
    })
  })

  describe('updateBookmark', () => {
    it('should call bookmarks.update with id and updates', async () => {
      database.bookmarks.update = vi.fn()

      await browserStore.updateBookmark('test-id', { title: 'New Title', url: 'https://new.com' })

      expect(database.bookmarks.update).toHaveBeenCalledWith('test-id', { title: 'New Title', url: 'https://new.com' })
    })
  })

  describe('reorderBookmarks', () => {
    it('should call bookmarks.reorder with updates', async () => {
      database.bookmarks.reorder = vi.fn()

      await browserStore.reorderBookmarks([{ id: '1', order_index: 0 }, { id: '2', order_index: 1 }])

      expect(database.bookmarks.reorder).toHaveBeenCalledWith([{ id: '1', order_index: 0 }, { id: '2', order_index: 1 }])
    })
  })

  describe('moveBookmarksToFolder', () => {
    it('should call bookmarks.moveToFolder with bookmarkIds and folderId', async () => {
      database.bookmarks.moveToFolder = vi.fn()

      await browserStore.moveBookmarksToFolder(['id1', 'id2'], 'folder-id')

      expect(database.bookmarks.moveToFolder).toHaveBeenCalledWith(['id1', 'id2'], 'folder-id')
    })

    it('should accept null folderId', async () => {
      database.bookmarks.moveToFolder = vi.fn()

      await browserStore.moveBookmarksToFolder(['id1'], null)

      expect(database.bookmarks.moveToFolder).toHaveBeenCalledWith(['id1'], null)
    })
  })

  describe('Bookmark Folders', () => {
    describe('createBookmarkFolder', () => {
      it('should call bookmarkFolders.create', async () => {
        database.bookmarkFolders.create = vi.fn()

        await browserStore.createBookmarkFolder({ id: '1', title: 'Folder', parent_id: 'parent', order_index: 0 })

        expect(database.bookmarkFolders.create).toHaveBeenCalledWith({ id: '1', title: 'Folder', parent_id: 'parent', order_index: 0 })
      })
    })

    describe('updateBookmarkFolder', () => {
      it('should call bookmarkFolders.update', async () => {
        database.bookmarkFolders.update = vi.fn()

        await browserStore.updateBookmarkFolder('1', { title: 'New Title' })

        expect(database.bookmarkFolders.update).toHaveBeenCalledWith('1', { title: 'New Title' })
      })
    })

    describe('deleteBookmarkFolder', () => {
      it('should call bookmarkFolders.delete', async () => {
        database.bookmarkFolders.delete = vi.fn()

        await browserStore.deleteBookmarkFolder('1')

        expect(database.bookmarkFolders.delete).toHaveBeenCalledWith('1')
      })
    })
  })

  describe('Downloads', () => {
    describe('saveDownload', () => {
      it('should call downloads.create with mapped properties', async () => {
        database.downloads.create = vi.fn()

        await browserStore.saveDownload({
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

        await browserStore.updateDownload({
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

        await browserStore.completeDownload('1', 1000, 1234567890)

        expect(database.downloads.updateProgress).toHaveBeenCalledWith('1', 1000)
        expect(database.downloads.updateState).toHaveBeenCalledWith('1', 'completed', 1234567890)
      })
    })

    describe('removeDownload', () => {
      it('should call downloads.remove', async () => {
        database.downloads.remove = vi.fn()

        await browserStore.removeDownload('1')

        expect(database.downloads.remove).toHaveBeenCalledWith('1')
      })
    })

    describe('clearCompletedDownloads', () => {
      it('should call downloads.clearCompleted', async () => {
        database.downloads.clearCompleted = vi.fn()

        await browserStore.clearCompletedDownloads()

        expect(database.downloads.clearCompleted).toHaveBeenCalled()
      })
    })
  })

  describe('Extensions', () => {
    describe('addExtension', () => {
      it('should call extensions.create', async () => {
        database.extensions.create = vi.fn()

        await browserStore.addExtension({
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

        await browserStore.updateExtension('1', { name: 'Updated', enabled: false })

        expect(database.extensions.update).toHaveBeenCalledWith('1', { name: 'Updated', enabled: false })
      })
    })

    describe('removeExtension', () => {
      it('should call extensions.delete', async () => {
        database.extensions.delete = vi.fn()

        await browserStore.removeExtension('1')

        expect(database.extensions.delete).toHaveBeenCalledWith('1')
      })
    })

    describe('toggleExtension', () => {
      it('should call extensions.toggleEnabled', async () => {
        database.extensions.toggleEnabled = vi.fn()

        await browserStore.toggleExtension('1', false)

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

        const passwordsResult = browserStore.listPasswords()

        expect(passwordsResult).toEqual([
          { id: '1', origin: 'https://example.com', username: 'user', createdAt: 1000 },
        ])
      })
    })

    describe('addPassword', () => {
      it('should throw if encryption is not available', async () => {
        mockSafeStorage.isEncryptionAvailable.mockReturnValueOnce(false)

        await expect(browserStore.addPassword('https://example.com', 'user', 'pass'))
          .rejects.toThrow('Le chiffrement système est indisponible.')
      })

      it('should encrypt password and create entry', async () => {
        database.passwords.getByOrigin = vi.fn(() => [])
        database.passwords.create = vi.fn()

        await browserStore.addPassword('https://example.com', 'user', 'pass')

        expect(mockSafeStorage.encryptString).toHaveBeenCalledWith('pass')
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

        await browserStore.addPassword('https://example.com', 'user', 'newpass')

        expect(database.passwords.create).toHaveBeenCalledWith(
          expect.objectContaining({
            id: 'existing-id',
          })
        )
      })
    })

    describe('revealPassword', () => {
      it('should throw if encryption is not available', () => {
        mockSafeStorage.isEncryptionAvailable.mockReturnValueOnce(false)

        expect(() => browserStore.revealPassword('1')).toThrow('Le chiffrement système est indisponible.')
      })

      it('should throw if entry not found', () => {
        database.passwords.get = vi.fn(() => undefined)

        expect(() => browserStore.revealPassword('1')).toThrow('Identifiant introuvable.')
      })

      it('should decrypt and return password', () => {
        database.passwords.get = vi.fn(() => ({ password: 'encrypted' }))

        const password = browserStore.revealPassword('1')

        expect(mockSafeStorage.decryptString).toHaveBeenCalledWith(Buffer.from('encrypted', 'base64'))
        expect(password).toBe('decrypted')
      })
    })

    describe('removePassword', () => {
      it('should call passwords.delete', async () => {
        database.passwords.delete = vi.fn()

        await browserStore.removePassword('1')

        expect(database.passwords.delete).toHaveBeenCalledWith('1')
      })
    })
  })

  describe('Shortcuts', () => {
    describe('addShortcut', () => {
      it('should call shortcuts.create with generated id', async () => {
        database.shortcuts.create = vi.fn()

        await browserStore.addShortcut({ title: 'Test', url: 'https://test.com', orderIndex: 0 })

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

        await browserStore.updateShortcut({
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

        await browserStore.removeShortcut('1')

        expect(database.shortcuts.delete).toHaveBeenCalledWith('1')
      })
    })

    describe('reorderShortcuts', () => {
      it('should call shortcuts.reorder with mapped order_index', async () => {
        database.shortcuts.reorder = vi.fn()

        await browserStore.reorderShortcuts([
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

        await browserStore.createTabGroup({ id: '1', title: 'Group', color: 'red', collapsed: true })

        expect(database.tabGroups.create).toHaveBeenCalledWith({ id: '1', title: 'Group', color: 'red', collapsed: true })
      })
    })

    describe('updateTabGroup', () => {
      it('should call tabGroups.update', async () => {
        database.tabGroups.update = vi.fn()

        await browserStore.updateTabGroup('1', { title: 'New Title', collapsed: false })

        expect(database.tabGroups.update).toHaveBeenCalledWith('1', { title: 'New Title', collapsed: false })
      })
    })

    describe('deleteTabGroup', () => {
      it('should call tabGroups.delete', async () => {
        database.tabGroups.delete = vi.fn()

        await browserStore.deleteTabGroup('1')

        expect(database.tabGroups.delete).toHaveBeenCalledWith('1')
      })
    })

    describe('addTabToGroup', () => {
      it('should call tabGroups.addTab', async () => {
        database.tabGroups.addTab = vi.fn()

        await browserStore.addTabToGroup('group1', 'tab1', 0)

        expect(database.tabGroups.addTab).toHaveBeenCalledWith('group1', 'tab1', 0)
      })
    })

    describe('removeTabFromGroup', () => {
      it('should call tabGroups.removeTab', async () => {
        database.tabGroups.removeTab = vi.fn()

        await browserStore.removeTabFromGroup('tab1')

        expect(database.tabGroups.removeTab).toHaveBeenCalledWith('tab1')
      })
    })

    describe('reorderTabsInGroup', () => {
      it('should call tabGroups.reorderTabs', async () => {
        database.tabGroups.reorderTabs = vi.fn()

        await browserStore.reorderTabsInGroup('group1', [{ tabId: 'tab1', order_index: 0 }])

        expect(database.tabGroups.reorderTabs).toHaveBeenCalledWith('group1', [{ tabId: 'tab1', order_index: 0 }])
      })
    })

    describe('setTabGroupCollapsed', () => {
      it('should call tabGroups.setCollapsed', async () => {
        database.tabGroups.setCollapsed = vi.fn()

        await browserStore.setTabGroupCollapsed('group1', true)

        expect(database.tabGroups.setCollapsed).toHaveBeenCalledWith('group1', true)
      })
    })
  })

  describe('Recently Closed Tabs', () => {
    describe('addRecentlyClosedTab', () => {
      it('should call recentlyClosedTabs.add', async () => {
        database.recentlyClosedTabs.add = vi.fn()

        await browserStore.addRecentlyClosedTab({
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

        await browserStore.removeRecentlyClosedTab('1')

        expect(database.recentlyClosedTabs.remove).toHaveBeenCalledWith('1')
      })
    })

    describe('clearRecentlyClosedTabs', () => {
      it('should call recentlyClosedTabs.clear', async () => {
        database.recentlyClosedTabs.clear = vi.fn()

        await browserStore.clearRecentlyClosedTabs()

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

        const result = await browserStore.getOAuthToken('google')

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

        const result = await browserStore.getAllOAuthTokens()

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

        await browserStore.setOAuthToken({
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

        await browserStore.updateOAuthToken('1', { access_token: 'new-token', expires_at: 2000 })

        expect(database.oauthTokens.update).toHaveBeenCalledWith('1', { access_token: 'new-token', expires_at: 2000 })
      })
    })

    describe('removeOAuthToken', () => {
      it('should call oauthTokens.delete with provider', async () => {
        database.oauthTokens.delete = vi.fn()

        await browserStore.removeOAuthToken('google')

        expect(database.oauthTokens.delete).toHaveBeenCalledWith('google')
      })
    })

    describe('clearAllOAuthTokens', () => {
      it('should call oauthTokens.deleteAll', async () => {
        database.oauthTokens.deleteAll = vi.fn()

        await browserStore.clearAllOAuthTokens()

        expect(database.oauthTokens.deleteAll).toHaveBeenCalled()
      })
    })
  })

  describe('Sync Metadata', () => {
    describe('getSyncMetadata', () => {
      it('should call syncMetadata.get', async () => {
        database.syncMetadata.get = vi.fn(() => 'value')

        const result = await browserStore.getSyncMetadata('key')

        expect(database.syncMetadata.get).toHaveBeenCalledWith('key')
        expect(result).toBe('value')
      })
    })

    describe('getAllSyncMetadata', () => {
      it('should call syncMetadata.getAll', async () => {
        database.syncMetadata.getAll = vi.fn(() => ({ key1: 'value1', key2: 'value2' }))

        const result = await browserStore.getAllSyncMetadata()

        expect(database.syncMetadata.getAll).toHaveBeenCalled()
        expect(result).toEqual({ key1: 'value1', key2: 'value2' })
      })
    })

    describe('setSyncMetadata', () => {
      it('should call syncMetadata.set', async () => {
        database.syncMetadata.set = vi.fn()

        await browserStore.setSyncMetadata('key', 'value')

        expect(database.syncMetadata.set).toHaveBeenCalledWith('key', 'value')
      })
    })

    describe('removeSyncMetadata', () => {
      it('should call syncMetadata.delete', async () => {
        database.syncMetadata.delete = vi.fn()

        await browserStore.removeSyncMetadata('key')

        expect(database.syncMetadata.delete).toHaveBeenCalledWith('key')
      })
    })
  })

  describe('Permissions', () => {
    describe('getPermissionPreferences', () => {
      it('should return default preferences when no permissions stored', async () => {
        database.permissions.getByOrigin = vi.fn(() => [])

        const prefs = await browserStore.getPermissionPreferences('https://example.com')

        expect(prefs).toEqual({
          media: 'ask',
          geolocation: 'ask',
          notifications: 'ask',
          'clipboard-read': 'ask',
          'clipboard-sanitized-write': 'ask',
        })
      })

      it('should map stored permissions to preferences', async () => {
        database.permissions.getByOrigin = vi.fn(() => [
          { permission: 'media', granted: 1 },
          { permission: 'geolocation', granted: 0 },
          { permission: 'notifications', granted: 1 },
        ])

        const prefs = await browserStore.getPermissionPreferences('https://example.com')

        expect(prefs).toEqual({
          media: 'allow',
          geolocation: 'block',
          notifications: 'allow',
          'clipboard-read': 'ask',
          'clipboard-sanitized-write': 'ask',
        })
      })

      it('should handle all permission types', async () => {
        const permissionTypes: PermissionType[] = ['media', 'geolocation', 'notifications', 'clipboard-read', 'clipboard-sanitized-write']
        database.permissions.getByOrigin = vi.fn(() =>
          permissionTypes.map((p, i) => ({ permission: p, granted: i % 2 }))
        )

        const prefs = await browserStore.getPermissionPreferences('https://example.com')

        expect(prefs.media).toBe('block')
        expect(prefs.geolocation).toBe('allow')
        expect(prefs.notifications).toBe('block')
        expect(prefs['clipboard-read']).toBe('allow')
        expect(prefs['clipboard-sanitized-write']).toBe('block')
      })
    })

    describe('getPermissionPreference', () => {
      it('returns ask when unset and maps stored decisions', () => {
        database.permissions.get = vi.fn(() => undefined)
        expect(browserStore.getPermissionPreference('https://example.com', 'media')).toBe('ask')

        database.permissions.get = vi.fn(() => ({ granted: 1 }))
        expect(browserStore.getPermissionPreference('https://example.com', 'media')).toBe('allow')

        database.permissions.get = vi.fn(() => ({ granted: 0 }))
        expect(browserStore.getPermissionPreference('https://example.com', 'media')).toBe('block')
      })
    })

    describe('setPermissionPreference', () => {
      it('should delete permission when value is ask', async () => {
        database.permissions.delete = vi.fn()

        await browserStore.setPermissionPreference('https://example.com', 'media', 'ask')

        expect(database.permissions.delete).toHaveBeenCalledWith('https://example.com', 'media')
      })

      it('should set permission to allow when value is allow', async () => {
        database.permissions.set = vi.fn()

        await browserStore.setPermissionPreference('https://example.com', 'geolocation', 'allow')

        expect(database.permissions.set).toHaveBeenCalledWith('https://example.com', 'geolocation', true)
      })

      it('should set permission to block when value is block', async () => {
        database.permissions.set = vi.fn()

        await browserStore.setPermissionPreference('https://example.com', 'notifications', 'block')

        expect(database.permissions.set).toHaveBeenCalledWith('https://example.com', 'notifications', false)
      })

      it('should work with all permission types', async () => {
        database.permissions.set = vi.fn()
        database.permissions.delete = vi.fn()

        await browserStore.setPermissionPreference('https://example.com', 'clipboard-read', 'allow')
        expect(database.permissions.set).toHaveBeenCalledWith('https://example.com', 'clipboard-read', true)

        await browserStore.setPermissionPreference('https://example.com', 'clipboard-sanitized-write', 'block')
        expect(database.permissions.set).toHaveBeenCalledWith('https://example.com', 'clipboard-sanitized-write', false)

        await browserStore.setPermissionPreference('https://example.com', 'media', 'ask')
        expect(database.permissions.delete).toHaveBeenCalledWith('https://example.com', 'media')
      })
    })

    describe('clearPermissionPreferences', () => {
      it('should call permissions.delete with origin', async () => {
        database.permissions.delete = vi.fn()

        await browserStore.clearPermissionPreferences('https://example.com')

        expect(database.permissions.delete).toHaveBeenCalledWith('https://example.com')
      })
    })
  })

  describe('Database maintenance', () => {
    describe('vacuum', () => {
      it('should call database vacuum', () => {
        browserStore.vacuum()
        expect(mockDb.exec).toHaveBeenCalledWith('VACUUM')
      })
    })

    describe('close', () => {
      it('should call database close', () => {
        browserStore.close()
        expect(mockDb.close).toHaveBeenCalled()
      })
    })
  })

  describe('singleton export', () => {
    it('should export browserStore instance', () => {
      expect(browserStore).toBeInstanceOf(StoreModule.BrowserStore)
    })
  })
})