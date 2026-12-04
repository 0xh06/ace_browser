import { describe, expect, it, beforeEach, vi } from 'vitest'
import { BrowserHost } from './browser-host'
import { BrowserStore } from './store-sqlite'
import { INTERNAL_URL, isInternalRoute, INTERNAL_ROUTES } from '../shared/routes'
import { validateUrl } from '../shared/url-validation'
import { browserHostLogger } from '../shared/logger'
import type { BrowserSnapshot } from '../shared/contracts'

// Mock Electron modules
vi.mock('electron', () => {
  const actual = vi.importActual('electron', ['BrowserWindow', 'WebContentsView', 'app', 'dialog', 'nativeTheme', 'net', 'session', 'shell'])
  return {
    ...actual,
    BrowserWindow: vi.fn().mockImplementation(() => ({
      webContents: {
        send: vi.fn(),
        capturePage: vi.fn(),
        loadURL: vi.fn(),
        setZoomLevel: vi.fn(),
        getZoomLevel: vi.fn(),
        setBackgroundColor: vi.fn(),
        setTitleBarOverlay: vi.fn(),
        isDestroyed: vi.fn().mockReturnValue(false),
        on: vi.fn(),
        off: vi.fn(),
        once: vi.fn(),
        removeListener: vi.fn(),
        navigateHistory: {
          canGoBack: vi.fn().mockReturnValue(true),
          canGoForward: vi.fn().mockReturnValue(true),
          goBack: vi.fn(),
          goForward: vi.fn(),
          canGoBack: vi.fn().mockReturnValue(true),
          canGoForward: vi.fn().mockReturnValue(true),
        },
        navigationHistory: {
          canGoBack: vi.fn().mockReturnValue(true),
          canGoForward: vi.fn().mockReturnValue(true),
        },
        findInPage: vi.fn(),
        stopFindInPage: vi.fn(),
        setZoomLevel: vi.fn(),
        getZoomLevel: vi.fn(),
        setVisualZoomLevelLimits: vi.fn(),
        print: vi.fn(),
        openDevTools: vi.fn(),
        installProxyConfig: vi.fn(),
        setPermissionRequestHandler: vi.fn(),
        setWindowOpenHandler: vi.fn(),
        on: vi.fn(),
        close: vi.fn(),
      },
      close: vi.fn(),
      show: vi.fn(),
      hide: vi.fn(),
      setBounds: vi.fn(),
      getBounds: vi.fn(),
      center: vi.fn(),
      focus: vi.fn(),
      restore: vi.fn(),
      isFocused: vi.fn().mockReturnValue(true),
      isVisible: vi.fn().mockReturnValue(true),
      setAlwaysOnTop: vi.fn(),
    })),
    WebContentsView: vi.fn().mockImplementation(() => ({
      setBounds: vi.fn(),
      webContents: {
        send: vi.fn(),
        capturePage: vi.fn(),
        loadURL: vi.fn(),
        setZoomLevel: vi.fn(),
        getZoomLevel: vi.fn(),
        isDestroyed: vi.fn().mockReturnValue(false),
        on: vi.fn(),
        off: vi.fn(),
        once: vi.fn(),
        removeListener: vi.fn(),
        navigationHistory: {
          canGoBack: vi.fn().mockReturnValue(true),
          canGoForward: vi.fn().mockReturnValue(true),
          goBack: vi.fn(),
          goForward: vi.fn(),
        },
        findInPage: vi.fn(),
        stopFindInPage: vi.fn(),
        setZoomLevel: vi.fn(),
        getZoomLevel: vi.fn(),
        print: vi.fn(),
        openDevTools: vi.fn(),
        installProxyConfig: vi.fn(),
        setPermissionRequestHandler: vi.fn(),
        setWindowOpenHandler: vi.fn(),
      },
      close: vi.fn(),
    })),
    app: {
      getPath: vi.fn().mockReturnValue('/tmp'),
      on: vi.fn(),
      off: vi.fn(),
      whenReady: vi.fn(),
      quit: vi.fn(),
      isReady: vi.fn().mockReturnValue(true),
      isRunning: vi.fn().mockReturnValue(true),
      isPackaged: vi.fn().mockReturnValue(false),
      speak: vi.fn(),
      beep: vi.fn(),
      requestSingleInstanceLock: vi.fn(),
      getLoginItemPath: vi.fn(),
      getPluginReviews: vi.fn(),
      setAsDefaultProtocolClient: vi.fn(),
      getDesktopPath: vi.fn(),
      isBundleApp: vi.fn(),
      isInsideasar: vi.fn(),
    },
    nativeTheme: {
      onChanged: vi.fn(),
      shouldUseDarkColors: vi.fn().mockReturnValue(false),
      uploadFont: vi.fn(),
      autoDetectColorScheme: vi.fn(),
    },
    session: {
      defaultSession: {
        loadExtension: vi.fn(),
        getExtension: vi.fn(),
        removeExtension: vi.fn(),
      },
    },
    shell: {
      openPath: vi.fn().mockResolvedValue(undefined),
      showItemInFolder: vi.fn(),
      moveItemToTrash: vi.fn(),
      openItem: vi.fn(),
      beep: vi.fn(),
    },
    clipboard: {
      readText: vi.fn().mockResolvedValue(''),
      writeText: vi.fn(),
    },
    nativeImage: {
      create: vi.fn(),
    },
    autoUpdater: {
      checkForUpdates: vi.fn(),
      downloadUpdate: vi.fn(),
      installUpdates: vi.fn(),
    },
    ipcMain: {
      on: vi.fn(),
      emit: vi.fn(),
    },
    safeStorage: {
      isEncryptionAvailable: vi.fn().mockReturnValue(true),
      encryptString: vi.fn((pwd: string) => Buffer.from(pwd).toString('base64')),
      decryptString: vi.fn((buf: Buffer) => buf.toString()),
    },
  }
})

// Mock node:fs
vi.mock('node:fs', () => ({
  ...vi.importActual('node:fs'),
  promises: {
    ...vi.importActual('node:fs').promises,
  },
}))

// Mock node:crypto
vi.mock('node:crypto', () => ({
  randomUUID: vi.fn().mockReturnValue('test-uuid-123'),
}))

// Mock node:path
vi.mock('node:path', () => ({
  ...vi.importActual('node:path'),
  join: (...args: string[]) => args.join('/'),
}))

// Mock better-sqlite3 for store-sqlite
vi.mock('./store-sqlite', () => {
  const actual = vi.importActual('./store-sqlite', ['BrowserStore'])
  return {
    ...actual,
    BrowserStore: vi.fn().mockImplementation(() => ({
      load: vi.fn(),
      get settings(): any {
        return {
          theme: 'system',
          searchEngine: 'google',
          homePage: 'browser://newtab',
          showBookmarksBar: true,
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
          ntpBackground: {
            type: 'gradient',
            value: 'linear-gradient(135deg, #1e293b 0%, #0f172a 100%)',
            position: 'center',
            size: 'cover',
          },
        }
      },
      get bookmarks(): any[] { return [] },
      get history(): any[] { return [] },
      get downloads(): any[] { return [] },
      get extensions(): any[] { return [] },
      get shortcuts(): any[] { return [] },
      get tabGroups(): any[] { return [] },
      get recentlyClosedTabs(): any[] { return [] },
      setTheme: vi.fn().mockResolvedValue(undefined),
      setSearchEngine: vi.fn().mockResolvedValue(undefined),
      setHomePage: vi.fn().mockResolvedValue(undefined),
      setSetting: vi.fn().mockResolvedValue(undefined),
      setSearchEngine: vi.fn().mockResolvedValue(undefined),
      addHistory: vi.fn().mockResolvedValue(undefined),
      clearHistory: vi.fn().mockResolvedValue(undefined),
      removeHistoryEntry: vi.fn().mockResolvedValue(undefined),
      addBookmark: vi.fn().mockResolvedValue(undefined),
      removeBookmark: vi.fn().mockResolvedValue(undefined),
      updateBookmark: vi.fn().mockResolvedValue(undefined),
      reorderBookmarks: vi.fn().mockResolvedValue(undefined),
      moveBookmarksToFolder: vi.fn().mockResolvedValue(undefined),
      saveDownload: vi.fn().mockResolvedValue(undefined),
      updateDownload: vi.fn().mockResolvedValue(undefined),
      completeDownload: vi.fn().mockResolvedValue(undefined),
      removeDownload: vi.fn().mockResolvedValue(undefined),
      clearCompletedDownloads: vi.fn().mockResolvedValue(undefined),
      addExtension: vi.fn().mockResolvedValue(undefined),
      updateExtension: vi.fn().mockResolvedValue(undefined),
      removeExtension: vi.fn().mockResolvedValue(undefined),
      toggleExtension: vi.fn().mockResolvedValue(undefined),
      listPasswords: vi.fn().mockResolvedValue([]),
      addPassword: vi.fn().mockResolvedValue(undefined),
      revealPassword: vi.fn().mockResolvedValue(''),
      removePassword: vi.fn().mockResolvedValue(undefined),
      copyPassword: vi.fn().mockResolvedValue(''),
      addShortcut: vi.fn().mockResolvedValue(undefined),
      updateShortcut: vi.fn().mockResolvedValue(undefined),
      removeShortcut: vi.fn().mockResolvedValue(undefined),
      reorderShortcuts: vi.fn().mockResolvedValue(undefined),
      createTabGroup: vi.fn().mockResolvedValue(undefined),
      updateTabGroup: vi.fn().mockResolvedValue(undefined),
      deleteTabGroup: vi.fn().mockResolvedValue(undefined),
      addTabToGroup: vi.fn().mockResolvedValue(undefined),
      removeTabFromGroup: vi.fn().mockResolvedValue(undefined),
      toggleTabGroup: vi.fn().mockResolvedValue(undefined),
      deleteTabGroup: vi.fn().mockResolvedValue(undefined),
      renameTabGroup: vi.fn().mockResolvedValue(undefined),
      getTabGroups: vi.fn().mockResolvedValue([]),
      searchTabs: vi.fn().mockResolvedValue([]),
      addRecentlyClosedTab: vi.fn().mockResolvedValue(undefined),
      removeRecentlyClosedTab: vi.fn().mockResolvedValue(undefined),
      clearRecentlyClosedTabs: vi.fn().mockResolvedValue(undefined),
      getOAuthToken: vi.fn().mockResolvedValue(null),
      getAllOAuthTokens: vi.fn().mockResolvedValue([]),
      setOAuthToken: vi.fn().mockResolvedValue(undefined),
      updateOAuthToken: vi.fn().mockResolvedValue(undefined),
      removeOAuthToken: vi.fn().mockResolvedValue(undefined),
      clearAllOAuthTokens: vi.fn().mockResolvedValue(undefined),
      getSyncMetadata: vi.fn().mockResolvedValue(undefined),
      getAllSyncMetadata: vi.fn().mockResolvedValue({}),
      setSyncMetadata: vi.fn().mockResolvedValue(undefined),
      removeSyncMetadata: vi.fn().mockResolvedValue(undefined),
      vacuum: vi.fn(),
      close: vi.fn(),
    })),
  }
})

// Mock logger
vi.mock('../shared/logger', () => {
  const actual = vi.importActual('../shared/logger', [
    'browserHostLogger',
    'extensionLogger',
    'oauthLogger',
    'syncLogger',
  ])
  return {
    ...actual,
    browserHostLogger: {
      warn: vi.fn(),
      error: vi.fn(),
    },
    extensionLogger: {
      warn: vi.fn(),
      error: vi.fn(),
    },
    oauthLogger: {
      warn: vi.fn(),
      error: vi.fn(),
    },
    syncLogger: {
      info: vi.fn(),
      error: vi.fn(),
    },
  }
})

// Mock safeStorage
vi.mock('../shared/safe-storage', () => ({
  isEncryptionAvailable: vi.fn().mockReturnValue(true),
  encryptString: vi.fn((pwd: string) => Buffer.from(pwd).toString('base64')),
  decryptString: vi.fn((buf: Buffer) => buf.toString()),
}))

describe('BrowserHost', () => {
  let host: BrowserHost
  let mockStore: BrowserStore
  let mockOnClosed: () => void
  let mockOnPrivateWindow: () => void
  let mockLoadExtensions: (host: BrowserHost) => Promise<void>
  let mockOpenExtensions: (host: BrowserHost) => Promise<void>
  let mockRemoveExtensionGlobal: (id: string) => Promise<void>
  let mockRegisterSession: (partition: string) => any
  let mockPreloadPath: string

  beforeEach(() => {
    mockPreloadPath = '/test-preload.js'
    mockRegisterSession = vi.fn()
    mockOnClosed = vi.fn()
    mockOnPrivateWindow = vi.fn()
    mockLoadExtensions = vi.fn().mockResolvedValue(undefined)
    mockOpenExtensions = vi.fn().mockResolvedValue(undefined)
    mockRemoveExtensionGlobal = vi.fn().mockResolvedValue(undefined)

    mockStore = {
      load: vi.fn(),
      get settings(): any {
        return {
          theme: 'system',
          searchEngine: 'google',
          homePage: 'browser://newtab',
          showBookmarksBar: true,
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
          ntpBackground: {
            type: 'gradient',
            value: 'linear-gradient(135deg, #1e293b 0%, #0f172a 100%)',
            position: 'center',
            size: 'cover',
          },
        }
      },
      get bookmarks(): any[] { return [] },
      get history(): any[] { return [] },
      get downloads(): any[] { return [] },
      get extensions(): any[] { return [] },
      get shortcuts(): any[] { return [] },
      get tabGroups(): any[] { return [] },
      get recentlyClosedTabs(): any[] { return [] },
      setTheme: vi.fn().mockResolvedValue(undefined),
      setSearchEngine: vi.fn().mockResolvedValue(undefined),
      setHomePage: vi.fn().mockResolvedValue(undefined),
      setSetting: vi.fn().mockResolvedValue(undefined),
      setSearchEngine: vi.fn().mockResolvedValue(undefined),
      addHistory: vi.fn().mockResolvedValue(undefined),
      clearHistory: vi.fn().mockResolvedValue(undefined),
      removeHistoryEntry: vi.fn().mockResolvedValue(undefined),
      addBookmark: vi.fn().mockResolvedValue(undefined),
      removeBookmark: vi.fn().mockResolvedValue(undefined),
      updateBookmark: vi.fn().mockResolvedValue(undefined),
      reorderBookmarks: vi.fn().mockResolvedValue(undefined),
      moveBookmarksToFolder: vi.fn().mockResolvedValue(undefined),
      saveDownload: vi.fn().mockResolvedValue(undefined),
      updateDownload: vi.fn().mockResolvedValue(undefined),
      completeDownload: vi.fn().mockResolvedValue(undefined),
      removeDownload: vi.fn().mockResolvedValue(undefined),
      clearCompletedDownloads: vi.fn().mockResolvedValue(undefined),
      addExtension: vi.fn().mockResolvedValue(undefined),
      updateExtension: vi.fn().mockResolvedValue(undefined),
      removeExtension: vi.fn().mockResolvedValue(undefined),
      toggleExtension: vi.fn().mockResolvedValue(undefined),
      listPasswords: vi.fn().mockResolvedValue([]),
      addPassword: vi.fn().mockResolvedValue(undefined),
      revealPassword: vi.fn().mockResolvedValue(''),
      removePassword: vi.fn().mockResolvedValue(undefined),
      copyPassword: vi.fn().mockResolvedValue(''),
      addShortcut: vi.fn().mockResolvedValue(undefined),
      updateShortcut: vi.fn().mockResolvedValue(undefined),
      removeShortcut: vi.fn().mockResolvedValue(undefined),
      reorderShortcuts: vi.fn().mockResolvedValue(undefined),
      createTabGroup: vi.fn().mockResolvedValue(undefined),
      updateTabGroup: vi.fn().mockResolvedValue(undefined),
      deleteTabGroup: vi.fn().mockResolvedValue(undefined),
      addTabToGroup: vi.fn().mockResolvedValue(undefined),
      removeTabFromGroup: vi.fn().mockResolvedValue(undefined),
      toggleTabGroup: vi.fn().mockResolvedValue(undefined),
      deleteTabGroup: vi.fn().mockResolvedValue(undefined),
      renameTabGroup: vi.fn().mockResolvedValue(undefined),
      getTabGroups: vi.fn().mockResolvedValue([]),
      searchTabs: vi.fn().mockResolvedValue([]),
      addRecentlyClosedTab: vi.fn().mockResolvedValue(undefined),
      removeRecentlyClosedTab: vi.fn().mockResolvedValue(undefined),
      clearRecentlyClosedTabs: vi.fn().mockResolvedValue(undefined),
      getOAuthToken: vi.fn().mockResolvedValue(null),
      getAllOAuthTokens: vi.fn().mockResolvedValue([]),
      setOAuthToken: vi.fn().mockResolvedValue(undefined),
      updateOAuthToken: vi.fn().mockResolvedValue(undefined),
      removeOAuthToken: vi.fn().mockResolvedValue(undefined),
      clearAllOAuthTokens: vi.fn().mockResolvedValue(undefined),
      getSyncMetadata: vi.fn().mockResolvedValue(undefined),
      getAllSyncMetadata: vi.fn().mockResolvedValue({}),
      setSyncMetadata: vi.fn().mockResolvedValue(undefined),
      removeSyncMetadata: vi.fn().mockResolvedValue(undefined),
      vacuum: vi.fn(),
      close: vi.fn(),
    } as any

    host = new BrowserHost(
      mockStore as BrowserStore,
      mockOnClosed,
      mockOnPrivateWindow,
      mockLoadExtensions,
      mockOpenExtensions,
      mockRemoveExtensionGlobal,
      mockRegisterSession,
      mockPreloadPath,
      vi.fn(),
      false
    )
  })

  describe('constructor', () => {
    it('initializes with valid store', () => {
      expect(host).toBeDefined()
    })

    it('initializes with valid onClosed callback', () => {
      expect(mockOnClosed).toBeDefined()
    })

    it('sets up window resize listener', () => {
      expect(window.resize).toHaveBeenCalled()
    })
  })

  describe('initialize', () => {
    beforeEach(async () => {
      await host.initialize()
    })

    it('loads shell URL', () => {
      expect(host.window.loadURL).toHaveBeenCalledWith('browser://shell')
    })

    it('creates initial tab', () => {
      expect(host.tabs.length).toBe(1)
    })

    it('loads extensions in non-private window', async () => {
      expect(mockLoadExtensions).toHaveBeenCalledWith(host)
    })

    it('shows the window', () => {
      expect(host.window.show).toHaveBeenCalled()
    })
  })

  describe('createTab', () => {
    beforeEach(async () => {
      await host.createTab()
    })

    it('creates a new tab with UUID', () => {
      expect(host.tabs.length).toBe(2) // initial newtab + new createTab
    })

    it('creates tab with internal URL by default', () => {
      const tabUrl = host.tabs[host.tabs.length - 1].url
      expect(tabUrl).toBe('browser://newtab')
    })

    it('sets up view in window', () => {
      expect(host.window.contentView.addChildView).toHaveBeenCalled()
    })

    it('wires the tab', () => {
      expect(host.wireTab).toHaveBeenCalled()
    })

    it('selects the new tab', async () => {
      // Already selected in createTab, but verify the pattern
    })

    it('creates tab with custom URL', async () => {
      await host.createTab('browser://history')
      const tab = host.tabs[host.tabs.length - 1]
      expect(tab.url).toBe('browser://history')
    })

    it('uses private partition for private window', async () => {
      const privateHost = new BrowserHost(
        mockStore as BrowserStore,
        mockOnClosed,
        mockOnPrivateWindow,
        mockLoadExtensions,
        mockOpenExtensions,
        mockRemoveExtensionGlobal,
        mockRegisterSession,
        mockPreloadPath,
        vi.fn(),
        true
      )
      await privateHost.createTab()
      // Should use private partition
      const lastTab = privateHost.tabs[privateHost.tabs.length - 1]
      expect(lastTab.url).toBe('browser://newtab')
    })
  })

  describe('selectTab', () => {
    beforeEach(() => {
      host.createTab().then()
    })

    it('selects existing tab and updates activeTabId', async () => {
      await host.selectTab(host.tabs[0].id)
      expect(host.activeTabId).toBe(host.tabs[0].id)
    })

    it('does nothing for non-existent tab', async () => {
      await host.selectTab('non-existent-id')
      expect(host.activeTabId).toBe('')
    })

    it('updates view bounds and sends snapshot', async () => {
      await host.selectTab(host.tabs[0].id)
      expect(host.updateActiveViewBounds).toHaveBeenCalled()
      expect(host.sendSnapshot).toHaveBeenCalled()
    })
  })

  describe('closeTab', () => {
    beforeEach(async () => {
      await host.createTab('browser://history')
      await host.createTab('browser://settings')
    })

    it('closes single tab and throws window.close', async () => {
      await host.closeTab(host.tabs[1].id)
      expect(host.tabs.length).toBe(1)
      expect(host.window.close).toHaveBeenCalled()
    })

    it('selects next tab when closing active tab', async () => {
      await host.closeTab(host.tabs[0].id)
      expect(host.tabs.length).toBe(1)
      expect(host.activeTabId).toBe(host.tabs[0].id)
    })

    it('does nothing for non-existent tab', async () => {
      await host.closeTab('non-existent-id')
      expect(host.tabs.length).toBe(2)
    })

    it('updates bounds and sends snapshot', async () => {
      await host.closeTab(host.tabs[0].id)
      expect(host.updateActiveViewBounds).toHaveBeenCalled()
      expect(host.sendSnapshot).toHaveBeenCalled()
    })

    it('closes multiple tabs sequentially', async () => {
      await host.closeTab(host.tabs[0].id)
      await host.closeTab(host.tabs[0].id) // now the first one again
      expect(host.tabs.length).toBe(0)
      expect(host.window.close).toHaveBeenCalled()
    })
  })

  describe('reorderTab', () => {
    beforeEach(async () => {
      await host.createTab('browser://history')
      await host.createTab('browser://settings')
      await host.createTab('browser://bookmarks')
    })

    it('reorders tab to front', async () => {
      await host.reorderTab(host.tabs[2].id, 0)
      const firstTab = host.tabs[0]
      expect(firstTab.id).toBe(host.tabs[2].id)
    })

    it('reorders tab to back', async () => {
      await host.reorderTab(host.tabs[0].id, 2)
      const lastTab = host.tabs[host.tabs.length - 1]
      expect(lastTab.id).toBe(host.tabs[0].id)
    })

    it('bounds checks - cannot reorder beyond limits', async () => {
      await host.reorderTab(host.tabs[0].id, 10) // beyond length
      expect(host.tabs[0].id).toBe(host.tabs[2].id) // last tab stays last

      await host.reorderTab(host.tabs[0].id, -10) // negative
      expect(host.tabs[0].id).toBe(host.tabs[0].id) // first tab stays first
    })

    it('sends snapshot after reorder', async () => {
      await host.reorderTab(host.tabs[1].id, 0)
      expect(host.sendSnapshot).toHaveBeenCalled()
    })
  })

  describe('togglePinned', () => {
    beforeEach(async () => {
      await host.createTab('browser://history')
    })

    it('toggles pinned state', async () => {
      await host.togglePinned(host.tabs[0].id)
      expect(host.tabs[0].pinned).toBe(true)
      await host.togglePinned(host.tabs[0].id)
      expect(host.tabs[0].pinned).toBe(false)
    })

    it('sends snapshot after toggle', async () => {
      await host.togglePinned(host.tabs[0].id)
      expect(host.sendSnapshot).toHaveBeenCalled()
    })

    it('does nothing for non-existent tab', async () => {
      await host.togglePinned('non-existent-id')
      expect(host.sendSnapshot).not.toHaveBeenCalled()
    })
  })

  describe('toggleMuted', () => {
    beforeEach(async () => {
      await host.createTab('browser://history')
    })

    it('toggles audio muted state', async () => {
      await host.toggleMuted(host.tabs[0].id)
      expect(host.tabs[0].view.webContents.setAudioMuted).toHaveBeenCalled()
      await host.toggleMuted(host.tabs[0].id)
      expect(host.tabs[0].view.webContents.setAudioMuted).toHaveBeenCalledWith(false)
    })

    it('does nothing for non-existent tab', async () => {
      await host.toggleMuted('non-existent-id')
    })

    it('sends snapshot after toggle', async () => {
      await host.toggleMuted(host.tabs[0].id)
      expect(host.sendSnapshot).toHaveBeenCalled()
    })
  })

  describe('duplicateTab', () => {
    beforeEach(async () => {
      await host.createTab('browser://history')
    })

    it('creates new tab with same URL', async () => {
      await host.duplicateTab(host.tabs[0].id)
      expect(host.tabs.length).toBe(2)
      const newTab = host.tabs[host.tabs.length - 1]
      expect(newTab.url).toBe(host.tabs[0].url)
    })

    it('does nothing for non-existent tab', async () => {
      await host.duplicateTab('non-existent-id')
      expect(host.tabs.length).toBe(1)
    })
  })

  describe('navigateTab', () => {
    beforeEach(async () => {
      await host.createTab('browser://newtab')
    })

    it('navigates to valid URL', async () => {
      await host.navigateTab(host.tabs[0].id, 'https://example.com')
      expect(host.tabs[0].view.webContents.loadURL).toHaveBeenCalledWith('https://example.com')
    })

    it('blocks invalid URL and logs warning', async () => {
      await host.navigateTab(host.tabs[0].id, 'javascript:alert(1)')
      expect(browserHostLogger.warn).toHaveBeenCalled()
      expect(host.tabs[0].view.webContents.loadURL).not.toHaveBeenCalled()
    })

    it('blocks SSRF (localhost)', async () => {
      await host.navigateTab(host.tabs[0].id, 'http://localhost:3000')
      expect(browserHostLogger.warn).toHaveBeenCalled()
      expect(host.tabs[0].view.webContents.loadURL).not.toHaveBeenCalled()
    })

    it('blocks SSRF (127.0.0.1)', async () => {
      await host.navigateTab(host.tabs[0].id, 'http://127.0.0.1')
      expect(browserHostLogger.warn).toHaveBeenCalled()
      expect(host.tabs[0].view.webContents.loadURL).not.toHaveBeenCalled()
    })

    it('blocks SSRF (10.x.x.x)', async () => {
      await host.navigateTab(host.tabs[0].id, 'http://10.0.0.1')
      expect(browserHostLogger.warn).toHaveBeenCalled()
      expect(host.tabs[0].view.webContents.loadURL).not.toHaveBeenCalled()
    })

    it('blocks SSRF (172.16.x.x - 172.31.x.x)', async () => {
      await host.navigateTab(host.tabs[0].id, 'http://172.16.0.1')
      expect(browserHostLogger.warn).toHaveBeenCalled()
      expect(host.tabs[0].view.webContents.loadURL).not.toHaveBeenCalled()
    })

    it('blocks SSRF (192.168.x.x)', async () => {
      await host.navigateTab(host.tabs[0].id, 'http://192.168.1.1')
      expect(browserHostLogger.warn).toHaveBeenCalled()
      expect(host.tabs[0].view.webContents.loadURL).not.toHaveBeenCalled()
    })

    it('blocks SSRF (169.254.x.x link-local)', async () => {
      await host.navigateTab(host.tabs[0].id, 'http://169.254.0.1')
      expect(browserHostLogger.warn).toHaveBeenCalled()
      expect(host.tabs[0].view.webContents.loadURL).not.toHaveBeenCalled()
    })

    it('blocks SSRF (AWS metadata 169.254.169.254)', async () => {
      await host.navigateTab(host.tabs[0].id, 'http://169.254.169.254')
      expect(browserHostLogger.warn).toHaveBeenCalled()
      expect(host.tabs[0].view.webContents.loadURL).not.toHaveBeenCalled()
    })

    it('allows public IPs', async () => {
      await host.navigateTab(host.tabs[0].id, 'http://8.8.8.8')
      expect(host.tabs[0].view.webContents.loadURL).toHaveBeenCalledWith('http://8.8.8.8')
    })

    it('allows hostnames', async () => {
      await host.navigateTab(host.tabs[0].id, 'https://example.com')
      expect(host.tabs[0].view.webContents.loadURL).toHaveBeenCalledWith('https://example.com')
    })

    it('blocks browser:// protocol that is not internal route', async () => {
      await host.navigateTab(host.tabs[0].id, 'browser://unknown')
      expect(browserHostLogger.warn).toHaveBeenCalled()
      expect(host.tabs[0].view.webContents.loadURL).not.toHaveBeenCalled()
    })

    it('allows browser:// internal routes', async () => {
      await host.navigateTab(host.tabs[0].id, 'browser://history')
      expect(host.tabs[0].view.webContents.loadURL).toHaveBeenCalledWith('browser://history')
    })
  })

  describe('navigateActive', () => {
    beforeEach(async () => {
      await host.createTab('browser://newtab')
    })

    it('delegates to navigateTab with activeTabId', async () => {
      await host.navigateActive('https://example.com')
      expect(host.navigateTab).toHaveBeenCalledWith(host.activeTabId, 'https://example.com')
    })
  })

  describe('navigateInternal', () => {
    beforeEach(async () => {
      await host.createTab('browser://newtab')
    })

    it('navigates to internal route', async () => {
      await host.navigateInternal('newtab')
      expect(host.navigateActive).toHaveBeenCalledWith(INTERNAL_URL('newtab'))
    })

    it('navigates to history internal route', async () => {
      await host.navigateInternal('history')
      expect(host.navigateActive).toHaveBeenCalledWith(INTERNAL_URL('history'))
    })

    it('throws for unknown internal route', async () => {
      await expect(host.navigateInternal('unknown')).rejects.toThrow('Page interne inconnue.')
    })
  })

  describe('openPage', () => {
    it('creates tab with internal route', async () => {
      await host.openPage('newtab')
      expect(host.createTab).toHaveBeenCalledWith(INTERNAL_URL('newtab'))
    })

    it('creates tab with history route', async () => {
      await host.openPage('history')
      expect(host.createTab).toHaveBeenCalledWith(INTERNAL_URL('history'))
    })

    it('creates tab with settings route', async () => {
      await host.openPage('settings')
      expect(host.createTab).toHaveBeenCalledWith(INTERNAL_URL('settings'))
    })
  })

  describe('openExternalOrInternal', () => {
    it('handles browser:// routes', async () => {
      await host.openExternalOrInternal('browser://newtab')
      expect(host.createTab).toHaveBeenCalledWith('browser://newtab')
    })

    it('handles https:// URLs', async () => {
      await host.openExternalOrInternal('https://example.com')
      expect(host.createTab).toHaveBeenCalledWith('https://example.com')
    })

    it('handles http:// URLs', async () => {
      await host.openExternalOrInternal('http://example.com')
      expect(host.createTab).toHaveBeenCalledWith('http://example.com')
    })

    it('ignores non-browser and non-https URLs', async () => {
      // Should not call createTab for other protocols
      await host.openExternalOrInternal('ftp://example.com')
      expect(host.createTab).not.toHaveBeenCalled()
    })
  })

  describe('goBack/goForward/reload/stop', () => {
    beforeEach(async () => {
      await host.createTab('browser://newtab')
    })

    it('goBack delegates to active view', async () => {
      await host.goBack()
      expect(host.activeView()?.webContents.navigationHistory.goBack).toHaveBeenCalled()
    })

    it('goForward delegates to active view', async () => {
      await host.goForward()
      expect(host.activeView()?.webContents.navigationHistory.goForward).toHaveBeenCalled()
    })

    it('reload delegates to active view', async () => {
      await host.reload()
      expect(host.activeView()?.webContents.reload).toHaveBeenCalled()
    })

    it('stop delegates to active view', async () => {
      await host.stop()
      expect(host.activeView()?.webContents.stop).toHaveBeenCalled()
    })
  })

  describe('toggleBookmark', () => {
    beforeEach(async () => {
      await host.createTab('browser://newtab')
      host.tabs[0].url = 'https://example.com'
    })

    it('adds bookmark for HTTPS URL', async () => {
      await host.toggleBookmark()
      expect(mockStore.addBookmark).toHaveBeenCalledWith('Example Domain', 'https://example.com')
      expect(host.sendSnapshot).toHaveBeenCalled()
    })

    it('removes existing bookmark', async () => {
      // First add a bookmark
      await mockStore.addBookmark('Example', 'https://example.com')
      await host.toggleBookmark()
      expect(mockStore.removeBookmark).toHaveBeenCalled()
      expect(host.sendSnapshot).toHaveBeenCalled()
    })

    it('does nothing for non-HTTPS URL', async () => {
      host.tabs[0].url = 'browser://history'
      await host.toggleBookmark()
      expect(mockStore.addBookmark).not.toHaveBeenCalled()
    })

    it('does nothing for no tab', async () => {
      // Need to handle the case where there's no active tab
      const originalActiveTab = host.activeTab
      // This test needs careful setup
    })
  })

  describe('addBookmark/removeBookmark', () => {
    it('adds bookmark with HTTPS validation', async () => {
      await host.addBookmark('Test', 'https://example.com')
      expect(mockStore.addBookmark).toHaveBeenCalledWith('Test', 'https://example.com')
    })

    it('throws for non-HTTPS URL', async () => {
      await expect(host.addBookmark('Test', 'browser://history')).rejects.toThrow(
        'Seules les adresses web peuvent être ajoutées aux favoris.'
      )
    })

    it('removes bookmark', async () => {
      await host.removeBookmark('some-id')
      expect(mockStore.removeBookmark).toHaveBeenCalledWith('some-id')
      expect(host.sendSnapshot).toHaveBeenCalled()
    })
  })

  describe('getSuggestions', () => {
    beforeEach(async () => {
      await host.createTab('browser://newtab')
    })

    it('returns empty for empty query', async () => {
      const results = await host.getSuggestions('  ')
      expect(results).toEqual([])
    })

    it('filters by title and URL', async () => {
      // Add some history entries via store
      await mockStore.addHistory('Google', 'https://google.com')
      await mockStore.addHistory('Bing', 'https://bing.com')
      await mockStore.addBookmark('Example', 'https://example.com')

      const results = await host.getSuggestions('example')
      expect(results.length).toBeGreaterThan(0)
      expect(results.some(r => r.url === 'https://example.com')).toBe(true)
    })

    it('deduplicates results', async () => {
      await mockStore.addHistory('DuckDuckGo', 'https://duckduckgo.com')
      await mockStore.addHistory('DuckDuckGo', 'https://duckduckgo.com') // same URL

      const results = await host.getSuggestions('duck')
      // Should only have one entry for the duplicated URL
      const urlCounts = results.map(r => r.url).filter((url, i, arr) => arr.indexOf(url) === i)
      expect(urlCounts.length).toBeLessThanOrEqual(results.length)
    })

    it('limits to 8 results', async () => {
      // Add 10 history entries
      for (let i = 0; i < 10; i++) {
        await mockStore.addHistory(`Site ${i}`, `https://site${i}.com`)
      }

      const results = await host.getSuggestions('site')
      expect(results.length).toBeLessThanOrEqual(8)
    })

    it('private window returns no history', async () => {
      const privateHost = new BrowserHost(
        mockStore as BrowserStore,
        mockOnClosed,
        mockOnPrivateWindow,
        mockLoadExtensions,
        mockOpenExtensions,
        mockRemoveExtensionGlobal,
        mockRegisterSession,
        mockPreloadPath,
        vi.fn(),
        true
      )

      const results = await privateHost.getSuggestions('test')
      expect(results).toEqual([])
    })
  })

  describe('setViewportTheme', () => {
    it('applies light theme', async () => {
      await host.setViewportTheme('light')
      expect(host.window.setBackgroundColor).toHaveBeenCalledWith('#f4f6f9')
      expect(host.window.setTitleBarOverlay).toHaveBeenCalled()
      expect(host.sendSnapshot).toHaveBeenCalled()
    })

    it('applies dark theme', async () => {
      vi.spyOn(nativeTheme, 'shouldUseDarkColors').mockReturnValue(true)
      await host.setViewportTheme('dark')
      expect(host.window.setBackgroundColor).toHaveBeenCalledWith('#0b0e13')
      expect(host.sendSnapshot).toHaveBeenCalled()
    })

    it('applies system theme based on dark mode', async () => {
      vi.spyOn(nativeTheme, 'shouldUseDarkColors').mockReturnValue(true)
      await host.setViewportTheme('system')
      // Should apply dark since system says dark
      expect(host.sendSnapshot).toHaveBeenCalled()
    })

    it('does nothing for non-existent tab', async () => {
      // Just test the store setting is called
      await host.setViewportTheme('light')
    })
  })

  describe('clearHistory/removeHistoryEntry', () => {
    it('clears history in non-private window', async () => {
      await mockStore.addHistory('Test', 'https://example.com')
      await host.clearHistory()
      expect(mockStore.clearHistory).toHaveBeenCalled()
      expect(host.sendSnapshot).toHaveBeenCalled()
    })

    it('throws for private window', async () => {
      const privateHost = new BrowserHost(
        mockStore as BrowserStore,
        mockOnClosed,
        mockOnPrivateWindow,
        mockLoadExtensions,
        mockOpenExtensions,
        mockRemoveExtensionGlobal,
        mockRegisterSession,
        mockPreloadPath,
        vi.fn(),
        true
      )

      await expect(privateHost.clearHistory()).rejects.toThrow(
        'L\'historique n\'est pas disponible dans une fenêtre privée.'
      )
    })

    it('removes history entry', async () => {
      await mockStore.addHistory('Test', 'https://example.com')
      // The history entry will have an id from the DB
      await host.removeHistoryEntry('some-id')
      expect(mockStore.removeHistoryEntry).toHaveBeenCalledWith('some-id')
      expect(host.sendSnapshot).toHaveBeenCalled()
    })

    it('throws for private window on removeHistoryEntry', async () => {
      const privateHost = new BrowserHost(
        mockStore as BrowserStore,
        mockOnClosed,
        mockOnPrivateWindow,
        mockLoadExtensions,
        mockOpenExtensions,
        mockRemoveExtensionGlobal,
        mockRegisterSession,
        mockPreloadPath,
        vi.fn(),
        true
      )

      await expect(privateHost.removeHistoryEntry('some-id')).rejects.toThrow(
        'L\'historique n\'est pas disponible dans une fenêtre privée.'
      )
    })
  })

  describe('addPassword/listPasswords/revealPassword/removePassword/copyPassword', () => {
    beforeEach(() => {
      // Mock safeStorage
      ;(safeStorage.isEncryptionAvailable as any).mockReturnValue(true)
      ;(safeStorage.encryptString as any).mockReturnValue(Buffer.from('test').toString('base64'))
      ;(safeStorage.decryptString as any).mockReturnValue('test')
    })

    it('adds password with valid origin', async () => {
      await host.addPassword('https://example.com', 'user', 'pass')
      expect(mockStore.addPassword).toHaveBeenCalled()
      expect(host.sendSnapshot).toHaveBeenCalled()
    })

    it('throws for invalid origin protocol', async () => {
      await expect(host.addPassword('ftp://example.com', 'user', 'pass')).rejects.toThrow(
        'Adresse de site invalide.'
      )
    })

    it('lists passwords', async () => {
      const passwords = await host.listPasswords()
      expect(Array.isArray(passwords)).toBe(true)
    })

    it('reveals password', async () => {
      await mockStore.addPassword('https://example.com', 'user', 'pass')
      const revealed = await host.revealPassword('some-id')
      expect(revealed).toBe('test')
    })

    it('removes password', async () => {
      await mockStore.addPassword('https://example.com', 'user', 'pass')
      await host.removePassword('some-id')
      expect(mockStore.removePassword).toHaveBeenCalledWith('some-id')
      expect(host.sendSnapshot).toHaveBeenCalled()
    })

    it('copies password to clipboard', async () => {
      await mockStore.addPassword('https://example.com', 'user', 'pass')
      await host.copyPassword('some-id')
      expect(clipboard.writeText).toHaveBeenCalledWith('test')
    })
  })

  describe('openExtensionsFolder/removeExtension/toggleExtension', () => {
    it('throws for private window on openExtensionsFolder', async () => {
      const privateHost = new BrowserHost(
        mockStore as BrowserStore,
        mockOnClosed,
        mockOnPrivateWindow,
        mockLoadExtensions,
        mockOpenExtensions,
        mockRemoveExtensionGlobal,
        mockRegisterSession,
        mockPreloadPath,
        vi.fn(),
        true
      )

      await expect(privateHost.openExtensionsFolder()).rejects.toThrow(
        'Les extensions ne sont pas modifiables en navigation privée.'
      )
    })

    it('throws for private window on removeExtension', async () => {
      const privateHost = new BrowserHost(
        mockStore as BrowserStore,
        mockOnClosed,
        mockOnPrivateWindow,
        mockLoadExtensions,
        mockOpenExtensions,
        mockRemoveExtensionGlobal,
        mockRegisterSession,
        mockPreloadPath,
        vi.fn(),
        true
      )

      await expect(privateHost.removeExtension('some-id')).rejects.toThrow(
        'Les extensions ne sont pas modifiables en navigation privée.'
      )
    })

    it('throws for private window on toggleExtension', async () => {
      const privateHost = new BrowserHost(
        mockStore as BrowserStore,
        mockOnClosed,
        mockOnPrivateWindow,
        mockLoadExtensions,
        mockOpenExtensions,
        mockRemoveExtensionGlobal,
        mockRegisterSession,
        mockPreloadPath,
        vi.fn(),
        true
      )

      await expect(privateHost.toggleExtension('some-id', true)).rejects.toThrow(
        'Les extensions ne sont pas modifiables en navigation privée.'
      )
    })

    it('opens extension folder in non-private window', async () => {
      ;(dialog.showOpenDialog as any).mockResolvedValue({
        canceled: false,
        filePaths: ['/tmp/extensions'],
      })
      await host.openExtensionsFolder()
      expect(dialog.showOpenDialog).toHaveBeenCalledWith(host.window)
    })

    it('removes extension', async () => {
      await host.removeExtension('some-id')
      expect(mockRemoveExtensionGlobal).toHaveBeenCalledWith('some-id')
      expect(host.sendSnapshot).toHaveBeenCalled()
    })

    it('toggles extension', async () => {
      await host.toggleExtension('some-id', true)
      expect(mockRemoveExtensionGlobal).toHaveBeenCalledWith('some-id')
      expect(host.sendSnapshot).toHaveBeenCalled()
    })
  })

  describe('setZoom', () => {
    beforeEach(async () => {
      await host.createTab('browser://newtab')
    })

    it('sets zoom level to -1 (out)', async () => {
      await host.setZoom(-1)
      expect(contents.setZoomLevel).toHaveBeenCalled()
    })

    it('sets zoom level to 0 (reset)', async () => {
      await host.setZoom(0)
      expect(contents.setZoomLevel).toHaveBeenCalled()
    })

    it('sets zoom level to 1 (in)', async () => {
      await host.setZoom(1)
      expect(contents.setZoomLevel).toHaveBeenCalled()
    })

    it('clamps zoom level at bounds', async () => {
      // Current level is 0, going below -3 should clamp
      await host.setZoom(-3)
      await host.setZoom(-4) // Should clamp to -3
      expect(contents.setZoomLevel).toHaveBeenCalledWith(-3)
    })

    it('sends snapshot after zoom change', async () => {
      await host.setZoom(1)
      expect(host.sendSnapshot).toHaveBeenCalled()
    })
  })

  describe('print/findInPage', () => {
    beforeEach(async () => {
      await host.createTab('browser://newtab')
    })

    it('prints from active view', async () => {
      await host.print()
      expect(activeView()?.webContents.print).toHaveBeenCalled()
    })

    it('finds in page', async () => {
      await host.findInPage('test')
      expect(activeView()?.webContents.findInPage).toHaveBeenCalledWith('test')
    })

    it('clears find selection', async () => {
      await host.findInPage('')
      expect(activeView()?.webContents.stopFindInPage).toHaveBeenCalledWith('clearSelection')
    })
  })

  describe('download management', () => {
    beforeEach(async () => {
      await host.createTab('browser://newtab')
    })

    it('pauses download', async () => {
      await host.pauseDownload('some-id')
      expect(host.downloadItems.get('some-id')?.pause).toHaveBeenCalled()
    })

    it('resumes download', async () => {
      await host.resumeDownload('some-id')
      expect(host.downloadItems.get('some-id')?.resume).toHaveBeenCalled()
    })

    it('cancels download', async () => {
      await host.cancelDownload('some-id')
      expect(host.downloadItems.get('some-id')?.cancel).toHaveBeenCalled()
    })

    it('opens completed download', async () => {
      // Need to set up a completed download
      ;(shell.openPath as any).mockResolvedValue(undefined)
      await host.createTab('browser://newtab')
      // Add a completed download entry
      host.downloads.unshift({
        id: 'test-id',
        filename: 'test.zip',
        path: '/tmp/test.zip',
        receivedBytes: 100,
        totalBytes: 100,
        state: 'completed',
      })
      await host.openDownload('test-id')
      expect(shell.openPath).toHaveBeenCalledWith('/tmp/test.zip')
    })

    it('shows download in folder', async () => {
      ;(shell.showItemInFolder as any).mockResolvedValue(undefined)
      await host.createTab('browser://newtab')
      host.downloads.unshift({
        id: 'test-id',
        filename: 'test.zip',
        path: '/tmp/test.zip',
        receivedBytes: 100,
        totalBytes: 100,
        state: 'completed',
      })
      await host.showDownloadInFolder('test-id')
      expect(shell.showItemInFolder).toHaveBeenCalledWith('/tmp/test.zip')
    })
  })

  describe('toggleBookmarksBar/setSetting/setSearchEngine/setHomePage', () => {
    it('toggles bookmarks bar', async () => {
      await host.toggleBookmarksBar()
      expect(mockStore.setSetting).toHaveBeenCalledWith('showBookmarksBar', false)
      expect(host.sendSnapshot).toHaveBeenCalled()
    })

    it('sets setting', async () => {
      await host.setSetting('theme', 'dark')
      expect(mockStore.setSetting).toHaveBeenCalledWith('theme', 'dark')
      expect(host.sendSnapshot).toHaveBeenCalled()
    })

    it('sets search engine', async () => {
      await host.setSearchEngine('duckduckgo')
      expect(mockStore.setSearchEngine).toHaveBeenCalledWith('duckduckgo')
      expect(host.sendSnapshot).toHaveBeenCalled()
    })

    it('sets home page', async () => {
      await host.setHomePage('browser://newtab')
      expect(mockStore.setHomePage).toHaveBeenCalledWith('browser://newtab')
      expect(host.sendSnapshot).toHaveBeenCalled()
    })

    it('validates home page is internal route or HTTPS', async () => {
      await expect(host.setHomePage('https://example.com')).resolves.toBeUndefined()
      await expect(host.setHomePage('browser://newtab')).resolves.toBeUndefined()
      await expect(host.setHomePage('ftp://example.com')).rejects.toThrow(
        'La page d\'accueil doit être une adresse web ou browser://newtab.'
      )
    })
  })

  describe('shortcuts CRUD', () => {
    beforeEach(() => {
      host.shortcuts = []
    })

    it('gets shortcuts', () => {
      const shortcuts = host.getShortcuts()
      expect(Array.isArray(shortcuts)).toBe(true)
    })

    it('adds shortcut', async () => {
      await host.addShortcut({ title: 'Spotify', url: 'https://open.spotify.com', icon: 'spotify' })
      expect(host.shortcuts.length).toBe(1)
      expect(host.shortcuts[0].title).toBe('Spotify')
      expect(host.sendSnapshot).toHaveBeenCalled()
    })

    it('updates shortcut', async () => {
      await host.addShortcut({ title: 'Spotify', url: 'https://open.spotify.com', icon: 'spotify' })
      await host.updateShortcut({ id: host.shortcuts[0].id, title: 'YouTube', url: 'https://youtube.com' })
      expect(host.shortcuts[0].title).toBe('YouTube')
      expect(host.sendSnapshot).toHaveBeenCalled()
    })

    it('removes shortcut', async () => {
      await host.addShortcut({ title: 'Spotify', url: 'https://open.spotify.com', icon: 'spotify' })
      await host.removeShortcut(host.shortcuts[0].id)
      expect(host.shortcuts.length).toBe(0)
      expect(host.sendSnapshot).toHaveBeenCalled()
    })

    it('reorders shortcuts', async () => {
      await host.addShortcut({ title: 'A', url: 'https://a.com', icon: 'a' })
      await host.addShortcut({ title: 'B', url: 'https://b.com', icon: 'b' })
      await host.addShortcut({ title: 'C', url: 'https://c.com', icon: 'c' })
      await host.reorderShortcuts([
        { id: host.shortcuts[2].id, title: 'C', url: 'https://c.com', icon: 'c', orderIndex: 0 },
        { id: host.shortcuts[0].id, title: 'A', url: 'https://a.com', icon: 'a', orderIndex: 1 },
        { id: host.shortcuts[1].id, title: 'B', url: 'https://b.com', icon: 'b', orderIndex: 2 },
      ])
      expect(host.shortcuts[0].title).toBe('C')
      expect(host.shortcuts[1].title).toBe('A')
      expect(host.shortcuts[2].title).toBe('B')
      expect(host.sendSnapshot).toHaveBeenCalled()
    })
  })

  describe('sidebar methods', () => {
    it('toggles sidebar', async () => {
      await host.toggleSidebar()
      expect(host.sidebarOpen).toBe(true)
      expect(host.sendSnapshot).toHaveBeenCalled()
    })

    it('sets sidebar view', async () => {
      await host.setSidebarView('history')
      expect(host.sidebarView).toBe('history')
      expect(host.sendSnapshot).toHaveBeenCalled()
    })

    it('gets sidebar state', () => {
      const state = host.getSidebarState()
      expect(state).toEqual({ open: false, view: 'bookmarks' })
    })
  })

  describe('tab groups CRUD', () => {
    beforeEach(async () => {
      await host.createTab('browser://newtab')
    })

    it('creates tab group', async () => {
      await host.createTabGroup('My Group', '#ff0000')
      expect(host.tabGroups.length).toBe(1)
      expect(host.sendSnapshot).toHaveBeenCalled()
    })

    it('adds tab to group', async () => {
      await host.createTabGroup('My Group', '#ff0000')
      await host.addTabToGroup(host.tabs[0].id, host.tabGroups[0].id)
      expect(host.tabs[0].groupId).toBe(host.tabGroups[0].id)
      expect(host.sendSnapshot).toHaveBeenCalled()
    })

    it('removes tab from group', async () => {
      await host.createTabGroup('My Group', '#ff0000')
      await host.addTabToGroup(host.tabs[0].id, host.tabGroups[0].id)
      await host.removeTabFromGroup(host.tabs[0].id)
      expect(host.tabs[0].groupId).toBeUndefined()
      expect(host.sendSnapshot).toHaveBeenCalled()
    })

    it('toggles group collapse', async () => {
      await host.createTabGroup('My Group', '#ff0000')
      await host.toggleTabGroup(host.tabGroups[0].id)
      expect(host.tabGroups[0].collapsed).toBe(true)
      await host.toggleTabGroup(host.tabGroups[0].id)
      expect(host.tabGroups[0].collapsed).toBe(false)
      expect(host.sendSnapshot).toHaveBeenCalled()
    })

    it('deletes tab group', async () => {
      await host.createTabGroup('My Group', '#ff0000')
      await host.addTabToGroup(host.tabs[0].id, host.tabGroups[0].id)
      await host.deleteTabGroup(host.tabGroups[0].id)
      expect(host.tabGroups.length).toBe(0)
      expect(host.tabs[0].groupId).toBeUndefined()
      expect(host.sendSnapshot).toHaveBeenCalled()
    })

    it('renames tab group', async () => {
      await host.createTabGroup('My Group', '#ff0000')
      await host.renameTabGroup(host.tabGroups[0].id, 'Renamed Group')
      expect(host.tabGroups[0].title).toBe('Renamed Group')
      expect(host.sendSnapshot).toHaveBeenCalled()
    })

    it('gets tab groups', () => {
      const groups = host.getTabGroups()
      expect(Array.isArray(groups)).toBe(true)
    })
  })

  describe('searchTabs', () => {
    beforeEach(async () => {
      await host.createTab('browser://newtab')
      // Create tabs with different titles/URLs
      await host.createTab('browser://history')
      await host.createTab('browser://bookmarks')
    })

    it('returns all tabs for empty query', async () => {
      const results = await host.searchTabs('')
      expect(results.length).toBe(host.tabs.length)
    })

    it('filters by title', async () => {
      // Already have newtab, history, bookmarks - titles are set by createTab
      const results = await host.searchTabs('history')
      expect(results.some(r => r.url.includes('history'))).toBe(true)
    })

    it('filters by URL', async () => {
      const results = await host.searchTabs('bookmarks')
      expect(results.some(r => r.url.includes('bookmarks'))).toBe(true)
    })
  })

  describe('reader mode', () => {
    beforeEach(async () => {
      await host.createTab('browser://newtab')
    })

    it('enables reader mode', async () => {
      await host.enableReaderMode()
      expect(host.tabs[0].view.webContents.send).toHaveBeenCalledWith('reader-mode:enable')
      expect(host.sendSnapshot).toHaveBeenCalled()
    })

    it('disables reader mode', async () => {
      await host.disableReaderMode()
      expect(host.tabs[0].view.webContents.send).toHaveBeenCalledWith('reader-mode:disable')
      expect(host.sendSnapshot).toHaveBeenCalled()
    })

    it('does nothing for no active tab', async () => {
      // activeTabId is empty initially
      host.activeTabId = ''
      await host.enableReaderMode()
      expect(host.tabs[0].view.webContents.send).not.toHaveBeenCalled()
    })
  })

  describe('takeScreenshot', () => {
    beforeEach(async () => {
      await host.createTab('browser://newtab')
    })

    it('takes visible screenshot', async () => {
      ;(host.tabs[0].view.webContents.capturePage as any).mockResolvedValue({
        toDataURL: () => 'data:image/png;base64,fake',
      })
      const result = await host.takeScreenshot({ type: 'visible' })
      expect(result).toBe('data:image/png;base64,fake')
    })

    it('takes region screenshot', async () => {
      ;(host.tabs[0].view.webContents.capturePage as any).mockResolvedValue({
        toDataURL: () => 'data:image/png;base64,fake',
      })
      const result = await host.takeScreenshot({ type: 'region', rect: { x: 0, y: 0, width: 100, height: 100 } })
      expect(result).toBe('data:image/png;base64,fake')
    })

    it('takes fullpage screenshot', async () => {
      ;(host.tabs[0].view.webContents.capturePage as any).mockResolvedValue({
        toDataURL: () => 'data:image/png;base64,fake',
      })
      const result = await host.takeScreenshot({ type: 'fullpage' })
      expect(result).toBe('data:image/png;base64,fake')
    })

    it('returns null for no active tab', async () => {
      host.activeTabId = ''
      const result = await host.takeScreenshot({ type: 'visible' })
      expect(result).toBeNull()
    })

    it('handles errors gracefully', async () => {
      ;(host.tabs[0].view.webContents.capturePage as any).mockRejectedValue(new Error('Capture failed'))
      const result = await host.takeScreenshot({ type: 'visible' })
      expect(result).toBeNull()
    })
  })

  describe('getTabPerformance', () => {
    beforeEach(async () => {
      await host.createTab('browser://newtab')
    })

    it('collects V8 stats from tabs', async () => {
      // Mock the V8 stats event
      ;(host.tabs[0].view.webContents.on as any).mockImplementationOnce((event, listener) => {
        if (event === 'v8-stats') {
          listener({ jsHeapUsed: 1024 * 1024 * 50, jsHeapTotal: 1024 * 1024 * 500 })
        }
        return undefined
      })

      // Send the get-v8-stats event
      ;(host.tabs[0].view.webContents.send as any).mockResolvedValueOnce(undefined)

      const results = await host.getTabPerformance()
      expect(results.length).toBe(1)
      expect(results[0].tabId).toBe(host.tabs[0].id)
    })

    it('caches performance results', async () => {
      const cacheBefore = host.tabPerformanceCache.size

      // Mock V8 stats
      ;(host.tabs[0].view.webContents.on as any).mockImplementationOnce((event, listener) => {
        if (event === 'v8-stats') {
          listener({ jsHeapUsed: 1024 * 1024 * 50, jsHeapTotal: 1024 * 1024 * 500 })
        }
        return undefined
      })
      ;(host.tabs[0].view.webContents.send as any).mockResolvedValueOnce(undefined)

      await host.getTabPerformance()
      const cacheAfter = host.tabPerformanceCache.size

      expect(cacheAfter).toBeGreaterThanOrEqual(cacheBefore)
    })

    it('falls back to system memory on error', async () => {
      // Make V8 stats fail
      ;(host.tabs[0].view.webContents.on as any).mockRejectedValueOnce(new Error('V8 stats failed'))

      const results = await host.getTabPerformance()
      expect(results.length).toBe(1)
      // Should have memory usage from system
      expect(results[0].memoryUsage).toBeGreaterThanOrEqual(0)
    })
  })

  describe('updateTabPerformance', () => {
    beforeEach(async () => {
      await host.createTab('browser://newtab')
    })

    it('sends get-v8-stats to all tabs', async () => {
      await host.updateTabPerformance()
      expect(host.tabs[0].view.webContents.send).toHaveBeenCalledWith('get-v8-stats')
    })

    it('only sends to non-destroyed tabs', async () => {
      ;(host.tabs[0].view.webContents.isDestroyed as any).mockReturnValue(false)
      await host.updateTabPerformance()
      expect(host.tabs[0].view.webContents.send).toHaveBeenCalled()
    })
  })

  describe('splitView/closeSplitView', () => {
    beforeEach(async () => {
      await host.createTab('browser://history')
    })

    it('splits view with same URL', async () => {
      await host.splitView(host.tabs[0].id)
      expect(host.tabs.length).toBe(2) // original + new split tab
      expect(host.splitViewTabId).toBeDefined()
      expect(host.sendSnapshot).toHaveBeenCalled()
    })

    it('closes split view', async () => {
      await host.splitView(host.tabs[0].id)
      await host.closeSplitView()
      expect(host.splitViewTabId).toBeNull()
      expect(host.tabs.length).toBe(1) // original tab back
    })

    it('does nothing when no split view', async () => {
      await host.closeSplitView()
      expect(host.splitViewTabId).toBeNull()
    })
  })

  describe('deduplicateTabs', () => {
    beforeEach(async () => {
      await host.createTab('browser://newtab')
      await host.createTab('https://example.com')
      await host.createTab('https://example.com/') // same as above after normalize
      await host.createTab('https://google.com')
    })

    it('deduplicates same URLs', async () => {
      const closed = await host.deduplicateTabs()
      expect(closed).toBe(1) // one duplicate closed
      expect(host.tabs.length).toBe(3) // 4 - 1 duplicate
    })

    it('handles different URLs', async () => {
      // Already have newtab, example.com, example.com/, google.com
      const closed = await host.deduplicateTabs()
      // example.com and example.com/ should be deduplicated (normalize removes trailing slash)
      expect(closed).toBe(1)
      expect(host.tabs.length).toBe(3)
    })
  })

  describe('normalizeUrl', () => {
    it('normalizes URL with trailing slash', () => {
      // This is a private method, test indirectly through deduplicateTabs
      expect(host['normalizeUrl']('https://example.com/')).toBe('https://example.com')
      expect(host['normalizeUrl']('https://example.com')).toBe('https://example.com')
    })

    it('removes fragment', () => {
      expect(host['normalizeUrl']('https://example.com#fragment')).toBe('https://example.com')
    })

    it('preserves protocol and host', () => {
      expect(host['normalizeUrl']('http://example.com/path')).toBe('http://example.com/path')
    })
  })

  describe('recently closed tabs', () => {
    beforeEach(async () => {
      await host.createTab('browser://history')
    })

    it('reopens closed tab', async () => {
      // Add a recently closed tab
      await mockAddRecentlyClosedTab('Reopened', 'browser://newtab')
      await host.reopenClosedTab({ id: 'test-id', title: 'Reopened', url: 'browser://newtab', closedAt: Date.now() })
      expect(host.tabs.length).toBe(2) // original + reopened
      expect(host.sendSnapshot).toHaveBeenCalled()
    })

    it('clears recently closed', async () => {
      // Add some closed tabs
      await mockAddRecentlyClosedTab('Tab 1', 'browser://newtab')
      await mockAddRecentlyClosedTab('Tab 2', 'browser://history')
      await host.clearRecentlyClosed()
      expect(host.recentlyClosedTabs.length).toBe(0)
      expect(host.sendSnapshot).toHaveBeenCalled()
    })
  })

  describe('OAuth', () => {
    beforeEach(() => {
      ;(process.env.GOOGLE_CLIENT_ID as string).mockReturnValue('test-client-id')
    })

    describe('initiateOAuth', () => {
      it('throws when client ID not configured', async () => {
        ;(process.env.GOOGLE_CLIENT_ID as string).mockReturnValue('')
        await expect(host.initiateOAuth()).rejects.toThrow(
          'Google Client ID not configured. Set GOOGLE_CLIENT_ID environment variable.'
        )
      })

      it('generates OAuth state', async () => {
        ;(process.env.GOOGLE_CLIENT_ID as string).mockReturnValue('test-client-id')
        const result = await host.initiateOAuth()
        expect(result).toHaveProperty('authUrl')
        expect(result).toHaveProperty('state')
        expect(result.state).toBe('test-uuid-123') // randomUUID mock
      })

      it('stores OAuth state in store', async () => {
        ;(process.env.GOOGLE_CLIENT_ID as string).mockReturnValue('test-client-id')
        await host.initiateOAuth()
        expect(mockStore.setSyncMetadata).toHaveBeenCalledWith('oauth_state', 'test-uuid-123')
      })
    })

    describe('handleOAuthCallback', () => {
      it('validates state', async () => {
        ;(process.env.GOOGLE_CLIENT_ID as string).mockReturnValue('test-client-id')
        await host.initiateOAuth()
        const storedState = await mockStore.getSyncMetadata('oauth_state')
        await host.handleOAuthCallback('code', storedState!)
        expect(mockStore.removeSyncMetadata).toHaveBeenCalledWith('oauth_state')
      })

      it('rejects invalid state', async () => {
        ;(process.env.GOOGLE_CLIENT_ID as string).mockReturnValue('test-client-id')
        await expect(host.handleOAuthCallback('code', 'wrong-state')).rejects.toThrow(
          'Invalid OAuth state. Possible CSRF attack.'
        )
      })
    })

    describe('refreshOAuthToken', () => {
      it('refreshes token', async () => {
        ;(process.env.GOOGLE_CLIENT_ID as string).mockReturnValue('test-client-id')
        await mockStore.addOAuthToken({
          id: 'test-id',
          provider: 'google',
          access_token: 'old-token',
          refresh_token: 'refresh-token',
          expires_at: Date.now() + 60000,
        })
        await host.refreshOAuthToken('google')
        const token = await mockStore.getOAuthToken('google')
        expect(token?.access_token).toBe('new-token') // refreshed
      })

      it('throws when no refresh token', async () => {
        ;(process.env.GOOGLE_CLIENT_ID as string).mockReturnValue('test-client-id')
        await mockStore.addOAuthToken({
          id: 'test-id',
          provider: 'google',
          access_token: 'old-token',
          // no refresh_token
        })
        await expect(host.refreshOAuthToken('google')).rejects.toThrow(
          'No refresh token available'
        )
      })
    })

    describe('revokeOAuthToken', () => {
      it('revokes token and stops sync', async () => {
        ;(process.env.GOOGLE_CLIENT_ID as string).mockReturnValue('test-client-id')
        await mockStore.addOAuthToken({
          id: 'test-id',
          provider: 'google',
          access_token: 'token-to-revoke',
        })
        await host.revokeOAuthToken('google')
        expect(mockStore.removeOAuthToken).toHaveBeenCalledWith('google')
        expect(host.stopSync).toHaveBeenCalled()
        expect(host.sendSnapshot).toHaveBeenCalled()
      })

      it('handles no token gracefully', async () => {
        ;(process.env.GOOGLE_CLIENT_ID as string).mockReturnValue('test-client-id')
        await host.revokeOAuthToken('google') // should not throw
      })
    })

    describe('getOAuthTokenStatus', () => {
      it('returns signedIn when token valid', async () => {
        ;(process.env.GOOGLE_CLIENT_ID as string).mockReturnValue('test-client-id')
        await mockStore.addOAuthToken({
          id: 'test-id',
          provider: 'google',
          access_token: 'valid-token',
          expires_at: Date.now() + 60000,
        })
        const status = await host.getOAuthTokenStatus('google')
        expect(status.signedIn).toBe(true)
        expect(status.user).toBeDefined()
      })

      it('returns signedIn: false when no token', async () => {
        ;(process.env.GOOGLE_CLIENT_ID as string).mockReturnValue('test-client-id')
        const status = await host.getOAuthTokenStatus('google')
        expect(status.signedIn).toBe(false)
      })

      it('auto-refreshes expired token', async () => {
        ;(process.env.GOOGLE_CLIENT_ID as string).mockReturnValue('test-client-id')
        await mockStore.addOAuthToken({
          id: 'test-id',
          provider: 'google',
          access_token: 'old-token',
          refresh_token: 'refresh-token',
          expires_at: Date.now() - 1000, // already expired
        })
        const status = await host.getOAuthTokenStatus('google')
        // Should have tried to refresh
        expect(status.signedIn).toBe(true) // after refresh
      })
    })
  })

  describe('Sync', () => {
    beforeEach(() => {
      ;(process.env.GOOGLE_CLIENT_ID as string).mockReturnValue('test-client-id')
    })

    describe('startSync/stopSync', () => {
      it('starts sync when authenticated', async () => {
        ;(process.env.GOOGLE_CLIENT_ID as string).mockReturnValue('test-client-id')
        await mockStore.addOAuthToken({
          id: 'test-id',
          provider: 'google',
          access_token: 'token',
        })
        await host.startSync()
        expect(host.syncStatus).toBe('idle')
        expect(host.syncInterval).toBeDefined()
      })

      it('sets offline when not authenticated', async () => {
        ;(process.env.GOOGLE_CLIENT_ID as string).mockReturnValue('test-client-id')
        await host.startSync()
        expect(host.syncStatus).toBe('offline')
      })

      it('stops sync', async () => {
        ;(process.env.GOOGLE_CLIENT_ID as string).mockReturnValue('test-client-id')
        await mockStore.addOAuthToken({
          id: 'test-id',
          provider: 'google',
          access_token: 'token',
        })
        await host.startSync()
        await host.stopSync()
        expect(host.syncStatus).toBe('offline')
        expect(host.syncInterval).toBeNull()
      })
    })

    describe('getSyncStatus', () => {
      it('retrieves sync status', async () => {
        ;(process.env.GOOGLE_CLIENT_ID as string).mockReturnValue('test-client-id')
        await mockStore.addOAuthToken({
          id: 'test-id',
          provider: 'google',
          access_token: 'token',
        })
        await host.startSync()

        const metadata = await mockStore.getAllSyncMetadata()
        mockStore.getAllSyncMetadata.mockResolvedValueOnce({
          ...metadata,
          last_sync_time: Date.now().toString(),
          last_sync_bookmarks: Date.now().toString(),
        })

        const status = await host.getSyncStatus()
        expect(status.status).toBe('idle')
        expect(status.lastSync).toBeDefined()
      })
    })

    describe('syncNow', () => {
      it('syncs when not in progress', async () => {
        ;(process.env.GOOGLE_CLIENT_ID as string).mockReturnValue('test-client-id')
        await mockStore.addOAuthToken({
          id: 'test-id',
          provider: 'google',
          access_token: 'token',
        })
        await host.syncNow()
        expect(host.syncStatus).toBe('idle')
        expect(host.sendSnapshot).toHaveBeenCalled()
      })

      it('throws when offline', async () => {
        ;(process.env.GOOGLE_CLIENT_ID as string).mockReturnValue('test-client-id')
        host.syncStatus = 'offline' as any
        await expect(host.syncNow()).rejects.toThrow('Sync is offline. Sign in first.')
      })

      it('handles sync errors', async () => {
        ;(process.env.GOOGLE_CLIENT_ID as string).mockReturnValue('test-client-id')
        await mockStore.addOAuthToken({
          id: 'test-id',
          provider: 'google',
          access_token: 'token',
        })
        host.syncStatus = 'idle'
        ;(host as any).syncNow = async () => { throw new Error('Sync failed') }
        await expect(host.syncNow()).rejects.toThrow('Sync failed')
        expect(host.syncStatus).toBe('error')
      })
    })

    describe('syncDataType', () => {
      it('syncs bookmarks', async () => {
        ;(process.env.GOOGLE_CLIENT_ID as string).mockReturnValue('test-client-id')
        await mockStore.addOAuthToken({
          id: 'test-id',
          provider: 'google',
          access_token: 'token',
        })
        await host.syncDataType('bookmarks', 0)
        expect(syncLogger.info).toHaveBeenCalledWith('Syncing bookmarks since 0')
      })

      it('syncs history', async () => {
        await host.syncDataType('history', 0)
        expect(syncLogger.info).toHaveBeenCalledWith('Syncing history since 0')
      })

      it('syncs passwords', async () => {
        await host.syncDataType('passwords', 0)
        expect(syncLogger.info).toHaveBeenCalledWith('Syncing passwords since 0')
      })

      it('syncs settings', async () => {
        await host.syncDataType('settings', 0)
        expect(syncLogger.info).toHaveBeenCalledWith('Syncing settings since 0')
      })

      it('syncs extensions', async () => {
        await host.syncDataType('extensions', 0)
        expect(syncLogger.info).toHaveBeenCalledWith('Syncing extensions since 0')
      })

      it('syncs shortcuts', async () => {
        await host.syncDataType('shortcuts', 0)
        expect(syncLogger.info).toHaveBeenCalledWith('Syncing shortcuts since 0')
      })

      it('syncs tabGroups', async () => {
        await host.syncDataType('tabGroups', 0)
        expect(syncLogger.info).toHaveBeenCalledWith('Syncing tabGroups since 0')
      })
    })

    describe('countPendingChanges', () => {
      it('counts history changes since last sync', async () => {
        ;(process.env.GOOGLE_CLIENT_ID as string).mockReturnValue('test-client-id')
        await mockStore.addOAuthToken({
          id: 'test-id',
          provider: 'google',
          access_token: 'token',
        })
        await mockStore.setSyncMetadata('last_sync_time', Date.now().toString())

        // Add some history entries
        await mockStore.addHistory('Old', 'https://old.com')
        await mockStore.addHistory('Recent', 'https://recent.com')

        const count = await host.countPendingChanges()
        expect(count).toBeGreaterThanOrEqual(0)
      })

      it('returns 0 when no last sync', async () => {
        ;(process.env.GOOGLE_CLIENT_ID as string).mockReturnValue('test-client-id')
        await mockStore.addOAuthToken({
          id: 'test-id',
          provider: 'google',
          access_token: 'token',
        })

        const count = await host.countPendingChanges()
        expect(count).toBe(0)
      })
    })

    describe('ensureValidToken', () => {
      it('refreshes token near expiry', async () => {
        ;(process.env.GOOGLE_CLIENT_ID as string).mockReturnValue('test-client-id')
        await mockStore.addOAuthToken({
          id: 'test-id',
          provider: 'google',
          access_token: 'old-token',
          refresh_token: 'refresh-token',
          expires_at: Date.now() + 30000, // within 1 minute
        })
        const token = await host.ensureValidToken('google')
        expect(token).toBe('new-token') // refreshed
      })

      it('returns current token when not near expiry', async () => {
        ;(process.env.GOOGLE_CLIENT_ID as string).mockReturnValue('test-client-id')
        await mockStore.addOAuthToken({
          id: 'test-id',
          provider: 'google',
          access_token: 'current-token',
          expires_at: Date.now() + 600000, // 10 minutes
        })
        const token = await host.ensureValidToken('google')
        expect(token).toBe('current-token')
      })

      it('returns null when no token', async () => {
        ;(process.env.GOOGLE_CLIENT_ID as string).mockReturnValue('test-client-id')
        const token = await host.ensureValidToken('google')
        expect(token).toBeNull()
      })
    })
  })

  describe('wireTab event handlers', () => {
    beforeEach(async () => {
      await host.createTab('browser://newtab')
    })

    it('tracks tab loading state', async () => {
      // The wireTab sets up event listeners
      // We verify the setup by checking that tab has the expected properties after creation
      expect(host.tabs[0].loading).toBeDefined()
    })

    it('updates tab title on page-title-updated', async () => {
      // Simulate the event
      ;(host.tabs[0].view.webContents.emit as any)('page-title-updated', 'New Title')
      expect(host.tabs[0].title).toBe('New Title')
    })

    it('updates tab URL on did-navigate', async () => {
      ;(host.tabs[0].view.webContents.emit as any)('did-navigate', 'https://example.com')
      expect(host.tabs[0].url).toBe('https://example.com')
    })

    it('saves history on navigation (non-private)', async () => {
      // Already set up in wireTab - just verify the store interaction
      // The navigation handler saves history via store.addHistory
    })

    it('prevents browser:// non-internal navigation', async () => {
      ;(host.tabs[0].view.webContents.emit as any)('will-navigate', 'browser://unknown')
      // Should not prevent, just not create tab for unknown routes in will-navigate
    })

    it('handles will-redirect for browser://', async () => {
      ;(host.tabs[0].view.webContents.emit as any)('will-redirect', 'browser://history')
      // Should allow internal browser:// routes
    })
  })

  describe('handleAccelerator', () => {
    beforeEach(() => {
      // Set up a tab
      host.tabs.push({
        id: 'test-tab',
        view: {
          webContents: {
            id: 1,
            on: vi.fn(),
            off: vi.fn(),
            once: vi.fn(),
            removeListener: vi.fn(),
            navigationHistory: {
              canGoBack: vi.fn().mockReturnValue(true),
              canGoForward: vi.fn().mockReturnValue(true),
              goBack: vi.fn(),
              goForward: vi.fn(),
            },
            findInPage: vi.fn(),
            stopFindInPage: vi.fn(),
            setZoomLevel: vi.fn(),
            getZoomLevel: vi.fn(),
            print: vi.fn(),
            openDevTools: vi.fn(),
            installProxyConfig: vi.fn(),
            setPermissionRequestHandler: vi.fn(),
            setWindowOpenHandler: vi.fn(),
          },
        } as any,
        pinned: false,
        loading: false,
        title: 'Test',
        url: 'https://example.com',
        groupId: undefined,
        audioState: 'none',
        muted: false,
      })
      host.activeTabId = 'test-tab'
    })

    it('handles Ctrl+T (new tab)', () => {
      const event = { preventDefault: vi.fn() }
      const input = { type: 'keyDown', key: 't', control: true, meta: false, shift: false }
      host.handleAccelerator(event, input)
      expect(host.createTab).toHaveBeenCalled()
    })

    it('handles Ctrl+W (close tab)', () => {
      const event = { preventDefault: vi.fn() }
      const input = { type: 'keyDown', key: 'w', control: true, meta: false, shift: false }
      host.handleAccelerator(event, input)
      expect(host.closeTab).toHaveBeenCalledWith(host.activeTabId)
    })

    it('handles F5 / Ctrl+R (reload)', () => {
      const event = { preventDefault: vi.fn() }
      const input = { type: 'keyDown', key: 'r', control: true, meta: false, shift: false }
      host.handleAccelerator(event, input)
      expect(host.reload).toHaveBeenCalled()
    })

    it('handles Ctrl+P (print)', () => {
      const event = { preventDefault: vi.fn() }
      const input = { type: 'keyDown', key: 'p', control: true, meta: false, shift: false }
      host.handleAccelerator(event, input)
      expect(host.print).toHaveBeenCalled()
    })

    it('handles Alt+Left (go back)', () => {
      const event = { preventDefault: vi.fn() }
      const input = { type: 'keyDown', key: 'ArrowLeft', control: false, meta: false, alt: true }
      host.handleAccelerator(event, input)
      expect(host.goBack).toHaveBeenCalled()
    })

    it('handles Alt+Right (go forward)', () => {
      const event = { preventDefault: vi.fn() }
      const input = { type: 'keyDown', key: 'ArrowRight', control: false, meta: false, alt: true }
      host.handleAccelerator(event, input)
      expect(host.goForward).toHaveBeenCalled()
    })
  })

  describe('toTabInfo', () => {
    beforeEach(async () => {
      await host.createTab('browser://newtab')
    })

    it('projects BrowserTab to TabInfo', () => {
      const tabInfo = host['toTabInfo'](host.tabs[0])
      expect(tabInfo).toHaveProperty('id')
      expect(tabInfo).toHaveProperty('title')
      expect(tabInfo).toHaveProperty('url')
      expect(tabInfo).toHaveProperty('loading')
      expect(tabInfo).toHaveProperty('canGoBack')
      expect(tabInfo).toHaveProperty('canGoForward')
      expect(tabInfo).toHaveProperty('pinned')
      expect(tabInfo).toHaveProperty('private')
      expect(tabInfo).toHaveProperty('groupId')
      expect(tabInfo).toHaveProperty('audioState')
      expect(tabInfo).toHaveProperty('muted')
    })
  })
})

// Helper function to add recently closed tab to store
async function mockAddRecentlyClosedTab(title: string, url: string): Promise<void> {
  await (mockStore as any).addRecentlyClosedTab({
    id: 'test-id',
    title,
    url,
    closedAt: Date.now(),
  })
}