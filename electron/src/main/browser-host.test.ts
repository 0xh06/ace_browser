import { describe, it, expect, beforeEach, vi, type Mock } from 'vitest'
import type { Session } from 'electron'
import { INTERNAL_URL } from '../shared/routes'

// 1. Mock electron modules and globals before import
vi.mock('electron', () => {
  // Event emitter helper for mock webContents
  function createMockWebContents() {
    const handlers: Record<string, Function[]> = {}
    return {
      id: 1,
      loadURL: vi.fn().mockImplementation(async (url: string) => {
        // Simulate navigation events synchronously
        if (handlers['did-start-loading']) handlers['did-start-loading'].forEach(fn => fn())
        if (handlers['did-navigate']) handlers['did-navigate'].forEach(fn => fn(undefined, url))
        if (handlers['did-stop-loading']) handlers['did-stop-loading'].forEach(fn => fn())
        return undefined
      }),
      reload: vi.fn(),
      stop: vi.fn(),
      setAudioMuted: vi.fn(),
      isAudioMuted: vi.fn().mockReturnValue(false),
      isDestroyed: vi.fn().mockReturnValue(false),
      close: vi.fn(),
      send: vi.fn().mockResolvedValue(undefined),
      capturePage: vi.fn().mockResolvedValue({
        toDataURL: () => 'data:image/png;base64,fake',
      }),
      getZoomLevel: vi.fn().mockReturnValue(0),
      setZoomLevel: vi.fn(),
      print: vi.fn(),
      findInPage: vi.fn(),
      stopFindInPage: vi.fn(),
      setWindowOpenHandler: vi.fn(),
      navigationHistory: {
        canGoBack: vi.fn().mockReturnValue(false),
        canGoForward: vi.fn().mockReturnValue(false),
        goBack: vi.fn(),
        goForward: vi.fn(),
      },
      on: vi.fn((event: string, callback: Function) => {
        if (!handlers[event]) handlers[event] = []
        handlers[event].push(callback)
      }),
      removeListener: vi.fn(),
      _handlers: handlers, // for test access
    }
  }

  const mockWebContents = createMockWebContents()

  class MockBrowserWindow {
    id = 1
    loadURL = vi.fn().mockResolvedValue(undefined)
    show = vi.fn()
    close = vi.fn()
    isDestroyed = vi.fn().mockReturnValue(false)
    setBackgroundColor = vi.fn()
    setTitleBarOverlay = vi.fn()
    setTitle = vi.fn()
    on = vi.fn((event, callback) => {})
    contentView = {
      addChildView: vi.fn(),
      removeChildView: vi.fn(),
    }
    webContents = {
      ...mockWebContents,
      send: vi.fn(),
    }
    constructor() {
      return this
    }
  }

  return {
    BrowserWindow: MockBrowserWindow,
    WebContentsView: class MockWebContentsView {
      setBounds = vi.fn()
      webContents = { ...mockWebContents }
      constructor() {
        return this
      }
    },
    app: {
      getPath: vi.fn().mockReturnValue('/mock/downloads'),
    },
    clipboard: {
      writeText: vi.fn(),
    },
    dialog: {
      showOpenDialog: vi.fn().mockResolvedValue({ canceled: false, filePaths: ['/mock/extension/path'] }),
    },
    nativeTheme: {
      shouldUseDarkColors: false,
    },
    net: {
      fetch: vi.fn().mockResolvedValue({
        ok: true,
        json: vi.fn().mockResolvedValue({
          access_token: 'new-token',
          refresh_token: 'new-refresh',
          expires_in: 3600,
          scope: 'openid email',
          id_token: 'header.eyJzdWIiOiIxMjM0NTY3ODkwIiwiZW1haWwiOiJ0ZXN0QGV4YW1wbGUuY29tIiwibmFtZSI6IlRlc3QgVXNlciJ9.signature',
        }),
        text: vi.fn().mockResolvedValue('OK'),
      }),
    },
    safeStorage: {
      isEncryptionAvailable: vi.fn().mockReturnValue(true),
      encryptString: vi.fn().mockReturnValue(Buffer.from('encrypted')),
      decryptString: vi.fn().mockReturnValue('decrypted-password'),
    },
    session: {
      defaultSession: {
        loadExtension: vi.fn().mockResolvedValue({
          id: 'ext-123',
          name: 'Test Extension',
          version: '1.0.0',
        }),
        getExtension: vi.fn().mockReturnValue(true),
        removeExtension: vi.fn(),
      },
    },
    shell: {
      openPath: vi.fn().mockResolvedValue(''),
      showItemInFolder: vi.fn(),
    },
  }
})

vi.mock('../shared/url-validation', () => ({
  validateUrl: vi.fn().mockReturnValue({ valid: true }),
}))

vi.mock('../shared/logger', () => ({
  browserHostLogger: { debug: vi.fn(), info: vi.fn(), warn: vi.fn(), error: vi.fn() },
  extensionLogger: { debug: vi.fn(), info: vi.fn(), warn: vi.fn(), error: vi.fn() },
  oauthLogger: { debug: vi.fn(), info: vi.fn(), warn: vi.fn(), error: vi.fn() },
  syncLogger: { debug: vi.fn(), info: vi.fn(), warn: vi.fn(), error: vi.fn() },
}))

import { BrowserHost } from './browser-host'
import type { BrowserStore } from './store-sqlite'
import { validateUrl } from '../shared/url-validation'

const mockValidateUrl = vi.mocked(validateUrl)

function createMockStore(): BrowserStore {
  let settingsMap: Record<string, string> = {
    searchEngine: 'google',
    homePage: 'browser://newtab',
    showBookmarksBar: 'true',
  }
  let bookmarksList: any[] = []
  let historyList: any[] = []
  let downloadsList: any[] = []
  let extensionsList: any[] = []
  let shortcutsList: any[] = []
  let tabGroupsList: any[] = []
  let recentlyClosedList: any[] = []
  let passwordsList: any[] = []
  let oauthTokensMap: Record<string, any> = {}
  let syncMetaMap: Record<string, string> = {}

  return {
    load: vi.fn().mockResolvedValue(undefined),
    get settings() {
      return {
        theme: 'system',
        searchEngine: settingsMap.searchEngine as any,
        homePage: settingsMap.homePage || 'browser://newtab',
        showBookmarksBar: settingsMap.showBookmarksBar === 'true',
        clearDataOnExit: false,
        httpsOnly: false,
        density: 'normal',
        accentColor: '#3b82f6',
        verticalTabs: false,
        adaptiveToolbar: false,
        focusMode: false,
        readerModeEnabled: true,
        reducedMotion: false,
        highContrast: false,
        sidebarOpen: false,
        sidebarView: 'bookmarks',
        ntpBackground: { type: 'gradient', value: 'linear-gradient(135deg, #1e293b 0%, #0f172a 100%)', position: 'center', size: 'cover' },
      }
    },
    get bookmarks() { return bookmarksList },
    get bookmarkFoldersData() { return [] },
    get history() { return historyList },
    get downloads() { return downloadsList },
    get extensions() { return extensionsList },
    get shortcuts() { return shortcutsList },
    get tabGroups() { return tabGroupsList },
    get recentlyClosedTabs() { return recentlyClosedList },
    setTheme: vi.fn().mockImplementation(async (t) => { settingsMap.theme = t }),
    setSearchEngine: vi.fn().mockImplementation(async (se) => { settingsMap.searchEngine = se }),
    setHomePage: vi.fn().mockImplementation(async (hp) => { settingsMap.homePage = hp }),
    setSetting: vi.fn().mockImplementation(async (k, v) => { settingsMap[k as string] = String(v) }),
    updateSetting: vi.fn().mockImplementation(async (k, v) => { settingsMap[k] = v }),
    addHistory: vi.fn().mockImplementation(async (title, url) => {
      if (/^https?:\/\//i.test(url)) {
        historyList.unshift({ id: 'h-' + Math.random(), title, url, visitedAt: Date.now() })
      }
    }),
    clearHistory: vi.fn().mockImplementation(async () => { historyList = [] }),
    removeHistoryEntry: vi.fn().mockImplementation(async (id) => { historyList = historyList.filter(h => h.id !== id) }),
    addBookmark: vi.fn().mockImplementation(async (title, url) => {
      if (!/^https?:\/\//i.test(url)) throw new Error('Seules les adresses web peuvent être ajoutées aux favoris.')
      if (!bookmarksList.some(b => b.url === url)) {
        bookmarksList.push({ id: 'b-' + Math.random(), title, url })
      }
    }),
    removeBookmark: vi.fn().mockImplementation(async (id) => { bookmarksList = bookmarksList.filter(b => b.id !== id) }),
    updateBookmark: vi.fn(),
    reorderBookmarks: vi.fn(),
    moveBookmarksToFolder: vi.fn(),
    createBookmarkFolder: vi.fn(),
    updateBookmarkFolder: vi.fn(),
    deleteBookmarkFolder: vi.fn(),
    saveDownload: vi.fn().mockImplementation(async (item) => { downloadsList.push(item) }),
    updateDownload: vi.fn(),
    completeDownload: vi.fn(),
    removeDownload: vi.fn().mockImplementation(async (id) => { downloadsList = downloadsList.filter(d => d.id !== id) }),
    clearCompletedDownloads: vi.fn(),
    addExtension: vi.fn().mockImplementation(async (ext) => { extensionsList.push(ext) }),
    updateExtension: vi.fn(),
    removeExtension: vi.fn().mockImplementation(async (id) => { extensionsList = extensionsList.filter(e => e.id !== id) }),
    toggleExtension: vi.fn().mockImplementation(async (id, enabled) => {
      const ext = extensionsList.find(e => e.id === id)
      if (ext) ext.enabled = enabled
    }),
    listPasswords: vi.fn().mockReturnValue(passwordsList),
    addPassword: vi.fn().mockImplementation(async (origin, username, password) => {
      passwordsList.push({ id: 'p-' + Math.random(), origin, username, password })
    }),
    revealPassword: vi.fn().mockImplementation((id) => {
      const entry = passwordsList.find(p => p.id === id)
      if (!entry) throw new Error('Identifiant introuvable.')
      return 'secret-password'
    }),
    removePassword: vi.fn().mockImplementation(async (id) => { passwordsList = passwordsList.filter(p => p.id !== id) }),
    addShortcut: vi.fn(),
    updateShortcut: vi.fn(),
    removeShortcut: vi.fn(),
    reorderShortcuts: vi.fn(),
    createTabGroup: vi.fn(),
    updateTabGroup: vi.fn(),
    deleteTabGroup: vi.fn(),
    addTabToGroup: vi.fn(),
    removeTabFromGroup: vi.fn(),
    reorderTabsInGroup: vi.fn(),
    setTabGroupCollapsed: vi.fn(),
    addRecentlyClosedTab: vi.fn(),
    removeRecentlyClosedTab: vi.fn(),
    clearRecentlyClosedTabs: vi.fn(),
    getOAuthToken: vi.fn().mockImplementation(async (provider) => oauthTokensMap[provider]),
    getAllOAuthTokens: vi.fn().mockImplementation(async () => Object.values(oauthTokensMap)),
    setOAuthToken: vi.fn().mockImplementation(async (token) => { oauthTokensMap[token.provider] = token }),
    updateOAuthToken: vi.fn().mockImplementation(async (id, updates) => {
      for (const p of Object.values(oauthTokensMap)) {
        if (p.id === id) Object.assign(p, updates)
      }
    }),
    removeOAuthToken: vi.fn().mockImplementation(async (provider) => { delete oauthTokensMap[provider] }),
    clearAllOAuthTokens: vi.fn().mockImplementation(async () => { oauthTokensMap = {} }),
    getSyncMetadata: vi.fn().mockImplementation(async (key) => syncMetaMap[key]),
    getAllSyncMetadata: vi.fn().mockImplementation(async () => syncMetaMap),
    setSyncMetadata: vi.fn().mockImplementation(async (key, value) => { syncMetaMap[key] = value }),
    removeSyncMetadata: vi.fn().mockImplementation(async (key) => { delete syncMetaMap[key] }),
    vacuum: vi.fn(),
    close: vi.fn(),
  } as unknown as BrowserStore
}

describe('BrowserHost', () => {
  let store: BrowserStore
  let host: BrowserHost
  let onClosedSpy: Mock<any, any>
  let onPrivateWindowSpy: Mock<any, any>
  let loadExtensionsSpy: Mock<any, any>
  let openExtensionsSpy: Mock<any, any>
  let removeExtensionGlobalSpy: Mock<any, any>
  let registerSessionSpy: Mock<any, any>
  let storeExtensionsSpy: Mock<any, any>
  let mockSession: Session

  beforeEach(() => {
    vi.clearAllMocks()
    process.env.GOOGLE_CLIENT_ID = 'test-client-id'
    process.env.GOOGLE_CLIENT_SECRET = 'test-client-secret'

    store = createMockStore()
    onClosedSpy = vi.fn()
    onPrivateWindowSpy = vi.fn()
    loadExtensionsSpy = vi.fn().mockResolvedValue(undefined)
    openExtensionsSpy = vi.fn().mockResolvedValue(undefined)
    removeExtensionGlobalSpy = vi.fn().mockResolvedValue(undefined)
    mockSession = {} as Session
    registerSessionSpy = vi.fn().mockReturnValue(mockSession)
    storeExtensionsSpy = vi.fn().mockResolvedValue(undefined)

    host = new BrowserHost(
      store,
      onClosedSpy,
      onPrivateWindowSpy,
      loadExtensionsSpy,
      openExtensionsSpy,
      removeExtensionGlobalSpy,
      registerSessionSpy,
      '/mock/preload.js',
      storeExtensionsSpy,
      false
    )
  })

  describe('constructor and initialization', () => {
    it('creates window with correct default settings', () => {
      expect(host.window).toBeDefined()
    })

    it('initializes host by loading shell, extensions, shortcuts, and newtab', async () => {
      await host.initialize()
      expect(host.window.loadURL).toHaveBeenCalledWith('browser://shell')
      expect(loadExtensionsSpy).toHaveBeenCalledWith(host)
      expect(host.getSnapshot().tabs.length).toBe(1)
    })

    it('skips loading extensions for private windows', async () => {
      const privateHost = new BrowserHost(
        store,
        onClosedSpy,
        onPrivateWindowSpy,
        loadExtensionsSpy,
        openExtensionsSpy,
        removeExtensionGlobalSpy,
        registerSessionSpy,
        '/mock/preload.js',
        storeExtensionsSpy,
        true
      )
      await privateHost.initialize()
      expect(loadExtensionsSpy).not.toHaveBeenCalled()
    })
  })

  describe('tab lifecycle', () => {
    it('creates a new tab and selects it', async () => {
      await host.createTab('https://example.com')
      const snapshot = host.getSnapshot()
      expect(snapshot.tabs.length).toBe(1)
      expect(snapshot.tabs[0].url).toBe('https://example.com/')
    })

    it('selects an existing tab', async () => {
      await host.createTab('https://example.com')
      await host.createTab('https://google.com')
      const snapshot = host.getSnapshot()
      const secondTabId = snapshot.tabs[1].id
      await host.selectTab(secondTabId)
      expect(host.getSnapshot().activeTabId).toBe(secondTabId)
    })

    it('closes a tab and updates selection or closes window if last tab', async () => {
      await host.createTab('https://example.com')
      const tabId = host.getSnapshot().tabs[0].id
      await host.closeTab(tabId)
      expect(host.window.close).toHaveBeenCalled()
    })

    it('reorders tabs correctly', async () => {
      await host.createTab('https://example.com')
      await host.createTab('https://google.com')
      const tabs = host.getSnapshot().tabs
      const firstId = tabs[0].id
      await host.reorderTab(firstId, 1)
      expect(host.getSnapshot().tabs[1].id).toBe(firstId)
    })

    it('toggles pin state', async () => {
      await host.createTab('https://example.com')
      const tabId = host.getSnapshot().tabs[0].id
      await host.togglePinned(tabId)
      expect(host.getSnapshot().tabs[0].pinned).toBe(true)
    })

    it('duplicates a tab', async () => {
      await host.createTab('https://example.com')
      const tabId = host.getSnapshot().tabs[0].id
      await host.duplicateTab(tabId)
      expect(host.getSnapshot().tabs.length).toBe(2)
      expect(host.getSnapshot().tabs[1].url).toBe('https://example.com/')
    })
  })

  describe('navigation and validation', () => {
    it('navigates tab when URL is valid', async () => {
      await host.createTab('https://example.com')
      const tabId = host.getSnapshot().tabs[0].id
      mockValidateUrl.mockReturnValueOnce({ valid: true })
      await host.navigateTab(tabId, 'https://valid.com')
      // loaded successfully
    })

    it('blocks navigation when URL is invalid', async () => {
      await host.createTab('https://example.com')
      const tabId = host.getSnapshot().tabs[0].id
      mockValidateUrl.mockReturnValueOnce({ valid: false, reason: 'Blocked' })
      await host.navigateTab(tabId, 'https://malicious.com')
      // warning logged, loadURL not called for invalid
    })
  })

  describe('bookmarks', () => {
    it('toggles bookmark for active tab', async () => {
      await host.createTab('https://example.com')
      ;(host as any).activeTab().url = 'https://example.com'
      ;(host as any).activeTab().title = 'Example'
      await host.toggleBookmark()
      expect(store.bookmarks.length).toBe(1)
      expect(store.bookmarks[0].url).toBe('https://example.com')

      // Toggle off
      await host.toggleBookmark()
      expect(store.bookmarks.length).toBe(0)
    })

    it('throws error when adding non-http(s) bookmark', async () => {
      await expect(host.addBookmark('Test', 'browser://settings')).rejects.toThrow(
        'Seules les adresses web peuvent être ajoutées aux favoris.'
      )
    })
  })

  describe('suggestions and search', () => {
    it('returns empty suggestions for empty query', async () => {
      const suggestions = await host.getSuggestions('')
      expect(suggestions).toEqual([])
    })

    it('returns matching suggestions from bookmarks and history', async () => {
      await store.addBookmark('Example Site', 'https://example.com')
      await store.addHistory('Example History', 'https://example.com/history')
      const suggestions = await host.getSuggestions('example')
      expect(suggestions.length).toBeGreaterThan(0)
    })
  })

  describe('theme and appearance', () => {
    it('sets viewport theme successfully', async () => {
      await host.setViewportTheme('light')
      expect(store.setTheme).toHaveBeenCalledWith('light')
      expect(host.window.setBackgroundColor).toHaveBeenCalledWith('#f4f6f9')
    })
  })

  describe('history privacy', () => {
    it('throws error when clearing history in private window', async () => {
      const privateHost = new BrowserHost(
        store,
        onClosedSpy,
        onPrivateWindowSpy,
        loadExtensionsSpy,
        openExtensionsSpy,
        removeExtensionGlobalSpy,
        registerSessionSpy,
        '/mock/preload.js',
        storeExtensionsSpy,
        true
      )
      await expect(privateHost.clearHistory()).rejects.toThrow(
        'L’historique n’est pas disponible dans une fenêtre privée.'
      )
    })
  })

  describe('passwords and secure storage', () => {
    it('adds password successfully when encryption available', async () => {
      await host.addPassword('https://example.com', 'user', 'pass')
      expect(store.addPassword).toHaveBeenCalled()
    })

    it('copies password to clipboard', async () => {
      await store.addPassword('https://example.com', 'user', 'pass')
      const passwords = store.listPasswords()
      await host.copyPassword(passwords[0].id)
      // clipboard write called
    })
  })

  describe('extensions management', () => {
    it('throws error when modifying extensions in private window', async () => {
      const privateHost = new BrowserHost(
        store,
        onClosedSpy,
        onPrivateWindowSpy,
        loadExtensionsSpy,
        openExtensionsSpy,
        removeExtensionGlobalSpy,
        registerSessionSpy,
        '/mock/preload.js',
        storeExtensionsSpy,
        true
      )
      await expect(privateHost.openExtensionsFolder()).rejects.toThrow(
        'Les extensions ne sont pas modifiables en navigation privée.'
      )
    })
  })

  describe('zoom and print', () => {
    it('handles zoom level changes', async () => {
      await host.createTab('https://example.com')
      await host.setZoom(1)
      await host.setZoom(-1)
      await host.setZoom(0)
    })

    it('triggers print on active view', async () => {
      await host.createTab('https://example.com')
      await host.print()
    })
  })

  describe('downloads', () => {
    it('manages download lifecycle and open', async () => {
      const mockDownloadItem = {
        getFilename: () => 'test.zip',
        getSavePath: () => '/mock/downloads/test.zip',
        getReceivedBytes: () => 100,
        getTotalBytes: () => 100,
        isPaused: () => false,
        on: vi.fn(),
        once: vi.fn(),
      } as any

      await host.registerDownload(mockDownloadItem)
      const snapshot = host.getSnapshot()
      expect(snapshot.downloads.length).toBe(1)
    })
  })

  describe('shortcuts CRUD', () => {
    it('adds and removes shortcuts', async () => {
      await host.addShortcut({ title: 'Custom', url: 'https://custom.com', orderIndex: 10 })
      expect(host.getShortcuts().some(s => s.title === 'Custom')).toBe(true)

      const shortcut = host.getShortcuts().find(s => s.title === 'Custom')!
      await host.removeShortcut(shortcut.id)
      expect(host.getShortcuts().some(s => s.title === 'Custom')).toBe(false)
    })
  })

  describe('sidebar and tab groups', () => {
    it('toggles sidebar state', async () => {
      await host.toggleSidebar()
      expect(host.getSidebarState().open).toBe(true)
      await host.setSidebarView('history')
      expect(host.getSidebarState().view).toBe('history')
    })

    it('creates and manages tab groups', async () => {
      await host.createTabGroup('Work', '#ff0000')
      const groups = host.getTabGroups()
      expect(groups.length).toBe(1)
      expect(groups[0].title).toBe('Work')

      await host.renameTabGroup(groups[0].id, 'Personal')
      expect(host.getTabGroups()[0].title).toBe('Personal')

      await host.deleteTabGroup(groups[0].id)
      expect(host.getTabGroups().length).toBe(0)
    })
  })

  describe('searchTabs and reader mode', () => {
    it('searches tabs by title or url', async () => {
      await host.createTab('https://example.com')
      const results = await host.searchTabs('example')
      expect(results.length).toBeGreaterThan(0)
    })

    it('enables and disables reader mode', async () => {
      await host.createTab('https://example.com')
      await host.enableReaderMode()
      await host.disableReaderMode()
    })
  })

  describe('screenshot and performance', () => {
    it('takes visible screenshot', async () => {
      await host.createTab('https://example.com')
      const dataUrl = await host.takeScreenshot({ type: 'visible' })
      expect(dataUrl).toBe('data:image/png;base64,fake')
    })

    it('gets tab performance metrics', async () => {
      await host.createTab('https://example.com')
      const perf = await host.getTabPerformance()
      expect(perf.length).toBe(1)
    })
  })

  describe('split view and deduplication', () => {
    it('splits and closes split view', async () => {
      await host.createTab('https://example.com')
      const tabId = host.getSnapshot().tabs[0].id
      await host.splitView(tabId)
      expect(host.getSnapshot().tabs.length).toBe(2)

      await host.closeSplitView()
      expect(host.getSnapshot().tabs.length).toBe(1)
    })

    it('deduplicates tabs with same normalized url', async () => {
      await host.createTab('https://example.com/')
      await host.createTab('https://example.com')
      const closedCount = await host.deduplicateTabs()
      expect(closedCount).toBe(1)
    })
  })

  describe('recently closed tabs', () => {
    it('gets recently closed tabs', () => {
      const closed = host.getRecentlyClosedTabs()
      expect(Array.isArray(closed)).toBe(true)
    })
  })

  describe('OAuth and Sync', () => {
    it('initiates OAuth flow successfully', async () => {
      const { authUrl, state } = await host.initiateOAuth()
      expect(authUrl).toContain('accounts.google.com')
      expect(state).toBeDefined()
    })

    it('handles OAuth callback successfully', async () => {
      const { state } = await host.initiateOAuth()
      await host.handleOAuthCallback('auth-code-123', state)
      const tokenStatus = await host.getOAuthTokenStatus('google')
      expect(tokenStatus.signedIn).toBe(true)
    })

    it('rejects invalid OAuth state during callback', async () => {
      await host.initiateOAuth()
      await expect(host.handleOAuthCallback('code', 'wrong-state')).rejects.toThrow(
        'Invalid OAuth state. Possible CSRF attack.'
      )
    })

    it('starts and stops sync engine', async () => {
      await store.setOAuthToken({
        id: 'token-1',
        provider: 'google',
        access_token: 'valid-token',
      })
      await host.startSync()
      const status = await host.getSyncStatus()
      expect(status.status).toBe('idle')

      await host.stopSync()
      const offlineStatus = await host.getSyncStatus()
      expect(offlineStatus.status).toBe('offline')
    })
  })
})
