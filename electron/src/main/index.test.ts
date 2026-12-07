import { describe, it, expect, beforeEach, vi, afterEach, type Mock } from 'vitest'
import type { Session, WebContents } from 'electron'
import { PermissionType } from '../shared/contracts'

function getTestHandler(handlers: ReadonlyMap<string, Function>, channel: string): Function {
  const handler = handlers.get(channel)
  if (!handler) throw new Error(`Missing IPC handler: ${channel}`)
  return handler
}

// 1. Mock electron modules and globals before import
// Use vi.hoisted() for mocks needed at module load time (like protocol.registerSchemesAsPrivileged, path, etc.)

const { mockProtocol, mockWebContents, mockBrowserWindow, createMockSession, mockApp, mockSessionModule, protocolMock, webRequestMock, pathMock, cryptoMock } = vi.hoisted(() => {
  const handlers: Record<string, Function[]> = {}

  const mockWebContents = {
    id: 1,
    session: {} as Session,
    loadURL: vi.fn().mockImplementation(async (url: string) => {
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
    _handlers: handlers,
  }

  const mockBrowserWindow = {
    id: 1,
    loadURL: vi.fn().mockResolvedValue(undefined),
    show: vi.fn(),
    close: vi.fn(),
    destroy: vi.fn(),
    isDestroyed: vi.fn().mockReturnValue(false),
    setBackgroundColor: vi.fn(),
    setTitleBarOverlay: vi.fn(),
    setTitle: vi.fn(),
    on: vi.fn((event: string, callback: Function) => {}),
    contentView: {
      addChildView: vi.fn(),
      removeChildView: vi.fn(),
    },
    webContents: {
      ...mockWebContents,
      send: vi.fn(),
    },
  }

  const permissionRequestHandlers = new Map<string, Function>()
  const permissionCheckHandlers = new Map<string, Function>()

  const protocolMock = {
    handle: vi.fn(),
    unhandle: vi.fn(),
    registerSchemesAsPrivileged: vi.fn(),
  }

  const webRequestMock = {
    onBeforeRequest: vi.fn(),
    onCompleted: vi.fn(),
    onErrorOccurred: vi.fn(),
  }

  const mockProtocol = protocolMock

  // Create a proper class for mock sessions to ensure they work with WeakSet
  class MockSessionClass {
    partition: string
    protocol: typeof protocolMock
    webRequest: typeof webRequestMock
    setPermissionRequestHandler: Mock
    setPermissionCheckHandler: Mock
    setCertificateVerifyProc: Mock
    getCacheSize: Mock
    clearCache: Mock
    clearStorageData: Mock
    flushStorageData: Mock
    setDownloadPath: Mock
    getDownloadPath: Mock
    getBlobData: Mock
    createInterruptedDownload: Mock
    setSpellCheckerLanguages: Mock
    getSpellCheckerLanguages: Mock
    setSpellCheckerEnabled: Mock
    getSpellCheckerEnabled: Mock
    cookies: { get: Mock; set: Mock; remove: Mock; flushStore: Mock; getAll: Mock }
    netLog: { startLogging: Mock; stopLogging: Mock }
    clearHostResolverCache: Mock
    allowNTLMCredentialsForDomains: Mock
    setDisplayMediaRequestHandler: Mock
    setDevicePermissionHandler: Mock
    setBluetoothPairingHandler: Mock
    setUSBProtectionLevel: Mock
    getUSBProtectionLevel: Mock
    on: Mock
    _partition: string

    constructor(partition: string) {
      this.partition = partition
      this.protocol = protocolMock
      this.webRequest = webRequestMock
      this.setPermissionRequestHandler = vi.fn((handler: Function) => {
        permissionRequestHandlers.set(partition, handler)
      })
      this.setPermissionCheckHandler = vi.fn((handler: Function) => {
        permissionCheckHandlers.set(partition, handler)
      })
      this.setCertificateVerifyProc = vi.fn()
      this.getCacheSize = vi.fn()
      this.clearCache = vi.fn()
      this.clearStorageData = vi.fn()
      this.flushStorageData = vi.fn()
      this.setDownloadPath = vi.fn()
      this.getDownloadPath = vi.fn()
      this.getBlobData = vi.fn()
      this.createInterruptedDownload = vi.fn()
      this.setSpellCheckerLanguages = vi.fn()
      this.getSpellCheckerLanguages = vi.fn()
      this.setSpellCheckerEnabled = vi.fn()
      this.getSpellCheckerEnabled = vi.fn()
      this.cookies = {
        get: vi.fn(),
        set: vi.fn(),
        remove: vi.fn(),
        flushStore: vi.fn(),
        getAll: vi.fn(),
      }
      this.netLog = {
        startLogging: vi.fn(),
        stopLogging: vi.fn(),
      }
      this.clearHostResolverCache = vi.fn()
      this.allowNTLMCredentialsForDomains = vi.fn()
      this.setDisplayMediaRequestHandler = vi.fn()
      this.setDevicePermissionHandler = vi.fn()
      this.setBluetoothPairingHandler = vi.fn()
      this.setUSBProtectionLevel = vi.fn()
      this.getUSBProtectionLevel = vi.fn()
      this.on = vi.fn()
      this._partition = partition
    }
  }

  function createMockSession(partition: string): Session {
    return new MockSessionClass(partition) as unknown as Session
  }

  const mockSessionModule = {
    defaultSession: createMockSession('default'),
    fromPartition: vi.fn((partition: string) => createMockSession(partition)),
  }

  const mockApp = {
    getPath: vi.fn().mockReturnValue('/mock/downloads'),
    getAppPath: vi.fn().mockReturnValue('/mock/app'),
    getVersion: vi.fn().mockReturnValue('1.0.0'),
    getName: vi.fn().mockReturnValue('Test Browser'),
    isPackaged: false,
    whenReady: vi.fn().mockResolvedValue(undefined),
    on: vi.fn(),
    quit: vi.fn(),
  }

  // Mock for node:path and path - needed at module load time for app.getAppPath() in index.ts
  const pathMock = {
    join: vi.fn((...args: string[]) => args.join('/')),
    resolve: vi.fn((...args: string[]) => args.join('/')),
    relative: vi.fn((...args: string[]) => args.join('/')),
    extname: vi.fn((path: string) => path.substring(path.lastIndexOf('.'))),
    sep: '/',
    dirname: vi.fn((path: string) => path.substring(0, path.lastIndexOf('/'))),
    basename: vi.fn((path: string) => path.substring(path.lastIndexOf('/'))),
    existsSync: vi.fn(() => true),
  }

  const cryptoMock = {
    randomUUID: vi.fn(() => 'mock-uuid-' + Math.random().toString(36).slice(2)),
    getRandomValues: vi.fn((array: Uint8Array) => {
      for (let i = 0; i < array.length; i++) {
        array[i] = i
      }
      return array
    }),
  }

  return { mockProtocol, mockWebContents, mockBrowserWindow, createMockSession, mockApp, mockSessionModule, protocolMock, webRequestMock, pathMock, cryptoMock }
})

// Mock path/node:path and node:crypto using hoisted mocks
vi.mock('node:path', () => pathMock)
vi.mock('path', () => pathMock)
vi.mock('node:crypto', () => cryptoMock)

// Stub global crypto for generateNonce() function used in index.ts
vi.stubGlobal('crypto', {
  getRandomValues: (array: Uint8Array) => {
    for (let i = 0; i < array.length; i++) {
      array[i] = i
    }
    return array
  },
})

// Mock electron with hoisted mocks
vi.mock('electron', () => ({
  BrowserWindow: vi.fn(() => mockBrowserWindow),
  WebContentsView: class MockWebContentsView {
    setBounds = vi.fn()
    webContents = { ...mockWebContents }
    constructor() {
      return this
    }
  },
  app: mockApp,
  clipboard: {
    writeText: vi.fn(),
    readText: vi.fn().mockReturnValue(''),
  },
  dialog: {
    showOpenDialog: vi.fn().mockResolvedValue({ canceled: false, filePaths: ['/mock/extension/path'] }),
    showMessageBox: vi.fn(),
    showSaveDialog: vi.fn(),
  },
  nativeTheme: {
    shouldUseDarkColors: false,
    on: vi.fn(),
  },
  net: {
    fetch: vi.fn().mockResolvedValue({
      ok: true,
      json: vi.fn().mockResolvedValue({}),
      text: vi.fn().mockResolvedValue('OK'),
    }),
  },
  safeStorage: {
    isEncryptionAvailable: vi.fn().mockReturnValue(true),
    encryptString: vi.fn().mockReturnValue(Buffer.from('encrypted')),
    decryptString: vi.fn().mockReturnValue('decrypted-password'),
  },
  session: mockSessionModule,
  shell: {
    openPath: vi.fn().mockResolvedValue(''),
    showItemInFolder: vi.fn(),
  },
  ipcMain: {
    handle: vi.fn(),
    on: vi.fn(),
    removeHandler: vi.fn(),
    removeAllListeners: vi.fn(),
  },
  webContents: {
    fromId: vi.fn().mockReturnValue(mockWebContents),
    getAllWebContents: vi.fn().mockReturnValue([mockWebContents]),
  },
  protocol: protocolMock,
  globalShortcut: {
    register: vi.fn(),
    unregister: vi.fn(),
    unregisterAll: vi.fn(),
  },
  screen: {
    getPrimaryDisplay: vi.fn().mockReturnValue({ bounds: { width: 1920, height: 1080 }, workArea: { width: 1920, height: 1080 } }),
    getAllDisplays: vi.fn().mockReturnValue([{ bounds: { width: 1920, height: 1080 }, workArea: { width: 1920, height: 1080 } }]),
  },
  Menu: {
    buildFromTemplate: vi.fn(),
    setApplicationMenu: vi.fn(),
  },
  Tray: vi.fn().mockImplementation(() => ({
    setToolTip: vi.fn(),
    setContextMenu: vi.fn(),
    on: vi.fn(),
    destroy: vi.fn(),
  })),
  Notification: vi.fn().mockImplementation(() => ({
    show: vi.fn(),
    close: vi.fn(),
  })),
}))

vi.mock('../shared/url-validation', () => ({
  validateUrl: vi.fn().mockReturnValue({ valid: true }),
}))

vi.mock('../shared/logger', () => ({
  browserHostLogger: { debug: vi.fn(), info: vi.fn(), warn: vi.fn(), error: vi.fn() },
  extensionLogger: { debug: vi.fn(), info: vi.fn(), warn: vi.fn(), error: vi.fn() },
  oauthLogger: { debug: vi.fn(), info: vi.fn(), warn: vi.fn(), error: vi.fn() },
  syncLogger: { debug: vi.fn(), info: vi.fn(), warn: vi.fn(), error: vi.fn() },
  mainLogger: { debug: vi.fn(), info: vi.fn(), warn: vi.fn(), error: vi.fn() },
  indexLogger: { debug: vi.fn(), info: vi.fn(), warn: vi.fn(), error: vi.fn() },
  logger: { debug: vi.fn(), info: vi.fn(), warn: vi.fn(), error: vi.fn() },
  navigationLogger: { debug: vi.fn(), info: vi.fn(), warn: vi.fn(), error: vi.fn() },
  rendererLogger: { debug: vi.fn(), info: vi.fn(), warn: vi.fn(), error: vi.fn() },
}))

vi.mock('better-sqlite3', () => {
  const mockStmt = {
    run: vi.fn().mockReturnValue({ changes: 1, lastInsertRowid: 1 }),
    get: vi.fn().mockReturnValue(undefined),
    all: vi.fn().mockReturnValue([]),
  }
  class MockDatabase {
    constructor() {
      return {
        prepare: vi.fn().mockReturnValue(mockStmt),
        exec: vi.fn(),
        pragma: vi.fn(),
        transaction: vi.fn((fn: Function) => fn),
        close: vi.fn(),
        _mockStmt: mockStmt,
      }
    }
  }
  return {
    default: MockDatabase,
  }
})

vi.mock('fs', () => ({
  existsSync: vi.fn(() => true),
  mkdirSync: vi.fn(),
}))

vi.mock('electron-updater', () => ({
  autoUpdater: {
    checkForUpdatesAndNotify: vi.fn().mockResolvedValue(undefined),
    setFeedURL: vi.fn(),
    on: vi.fn(),
    removeAllListeners: vi.fn(),
  },
}))

// Mock the store module
vi.mock('./store-sqlite', () => {
  const mockStore = {
    load: vi.fn().mockResolvedValue(undefined),
    getPermissionPreferences: vi.fn().mockResolvedValue({
      media: 'ask',
      geolocation: 'ask',
      notifications: 'ask',
      'clipboard-read': 'ask',
      'clipboard-sanitized-write': 'ask',
    }),
    setPermissionPreference: vi.fn().mockResolvedValue(undefined),
    clearPermissionPreferences: vi.fn().mockResolvedValue(undefined),
    updateSetting: vi.fn().mockResolvedValue(undefined),
    addHistory: vi.fn().mockResolvedValue(undefined),
    settings: {},
    bookmarks: [],
    history: [],
    downloads: [],
    extensions: [],
    shortcuts: [],
    tabGroups: [],
    recentlyClosedTabs: [],
    listPasswords: vi.fn().mockReturnValue([]),
    addPassword: vi.fn().mockResolvedValue(undefined),
    revealPassword: vi.fn().mockReturnValue('password'),
    removePassword: vi.fn().mockResolvedValue(undefined),
    addShortcut: vi.fn().mockResolvedValue(undefined),
    updateShortcut: vi.fn().mockResolvedValue(undefined),
    removeShortcut: vi.fn().mockResolvedValue(undefined),
    reorderShortcuts: vi.fn().mockResolvedValue(undefined),
    createTabGroup: vi.fn().mockResolvedValue(undefined),
    updateTabGroup: vi.fn().mockResolvedValue(undefined),
    deleteTabGroup: vi.fn().mockResolvedValue(undefined),
    addTabToGroup: vi.fn().mockResolvedValue(undefined),
    removeTabFromGroup: vi.fn().mockResolvedValue(undefined),
    reorderTabsInGroup: vi.fn().mockResolvedValue(undefined),
    setTabGroupCollapsed: vi.fn().mockResolvedValue(undefined),
    addRecentlyClosedTab: vi.fn().mockResolvedValue(undefined),
    removeRecentlyClosedTab: vi.fn().mockResolvedValue(undefined),
    clearRecentlyClosedTabs: vi.fn().mockResolvedValue(undefined),
    getOAuthToken: vi.fn().mockResolvedValue(undefined),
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
  }
  return {
    browserStore: mockStore,
    BrowserStore: vi.fn().mockImplementation(() => mockStore),
  }
})

describe('Session Permission Handlers', () => {
  let mockSession: Session
  let mockWebContents: WebContents
  let ipcHandlers: Map<string, Function>
  let getSession: any
  let registerIpc: any
  let permissionCallbacks: Map<string, any>
  let mockValidateUrl: any
  let mockStore: any

  beforeEach(async () => {
    vi.clearAllMocks()

    // Import modules after mocks are set up to prevent module-level code execution
    const indexModule = await import('./index')
    getSession = indexModule.getSession
    registerIpc = indexModule.registerIpc
    permissionCallbacks = indexModule.permissionCallbacks

    const { validateUrl } = await import('../shared/url-validation')
    mockValidateUrl = vi.mocked(validateUrl)

    const { browserStore } = await import('./store-sqlite')
    mockStore = vi.mocked(browserStore)

    // Get the mock session that will be created by getSession
    const { session } = await import('electron')
    mockSession = session.defaultSession

    // Create mock webContents
    mockWebContents = {
      id: 1,
      session: mockSession,
      send: vi.fn().mockResolvedValue(undefined),
      on: vi.fn(),
      once: vi.fn(),
      removeListener: vi.fn(),
    } as unknown as WebContents

    // Capture IPC handlers
    ipcHandlers = new Map()
    const { ipcMain } = await import('electron')
    vi.mocked(ipcMain.handle).mockImplementation((channel: string, handler: Function) => {
      ipcHandlers.set(channel, handler)
    })

    // Register IPC handlers (this installs the permission handlers in getSession)
    registerIpc({} as any, {} as any, {} as any, {} as any, mockStore)

    // Call getSession to install permission handlers
    getSession()
  })

  afterEach(() => {
    vi.clearAllMocks()
  })

  describe('getSession', () => {
    it('returns a session object', () => {
      const session = getSession()
      expect(session).toBeDefined()
      expect(typeof session.setPermissionRequestHandler).toBe('function')
    })

    it('installs permission handlers only once', () => {
      const session1 = getSession()
      const session2 = getSession()
      expect(session1).toBe(session2)
    })
  })

  describe('registerIpc', () => {
    it('registers permission-related IPC handlers', () => {
      expect(ipcHandlers.has('permission:request')).toBe(true)
      expect(ipcHandlers.has('permission:check')).toBe(true)
      expect(ipcHandlers.has('permission:set')).toBe(true)
      expect(ipcHandlers.has('permission:get')).toBe(true)
      expect(ipcHandlers.has('permission:clear')).toBe(true)
    })
  })

  describe('Permission Request Handler', () => {
    const requestHandler = async (options: { permission: string; origin: string }) => {
      const handler = getTestHandler(permissionCallbacks, 'permissionRequest')
      return handler(options as any)
    }

    it('grants permission for allowed origins', async () => {
      mockValidateUrl.mockReturnValueOnce({ valid: true })
      mockStore.getPermissionPreferences.mockResolvedValueOnce({
        media: 'allow',
        geolocation: 'ask',
        notifications: 'ask',
        'clipboard-read': 'ask',
        'clipboard-sanitized-write': 'ask',
      })

      const result = await requestHandler({ permission: 'media', origin: 'https://example.com' })
      expect(result).toBe(true)
    })

    it('denies permission for blocked origins', async () => {
      mockValidateUrl.mockReturnValueOnce({ valid: true })
      mockStore.getPermissionPreferences.mockResolvedValueOnce({
        media: 'block',
        geolocation: 'ask',
        notifications: 'ask',
        'clipboard-read': 'ask',
        'clipboard-sanitized-write': 'ask',
      })

      const result = await requestHandler({ permission: 'media', origin: 'https://example.com' })
      expect(result).toBe(false)
    })

    it('returns ask for ask origins', async () => {
      mockValidateUrl.mockReturnValueOnce({ valid: true })
      mockStore.getPermissionPreferences.mockResolvedValueOnce({
        media: 'ask',
        geolocation: 'ask',
        notifications: 'ask',
        'clipboard-read': 'ask',
        'clipboard-sanitized-write': 'ask',
      })

      const result = await requestHandler({ permission: 'media', origin: 'https://example.com' })
      expect(result).toBe('ask')
    })

    it('denies permission for invalid URLs', async () => {
      mockValidateUrl.mockReturnValueOnce({ valid: false, reason: 'Invalid URL' })

      const result = await requestHandler({ permission: 'media', origin: 'invalid' })
      expect(result).toBe(false)
    })

    it('handles media permission', async () => {
      mockValidateUrl.mockReturnValue({ valid: true })
      mockStore.getPermissionPreferences.mockResolvedValue({
        media: 'allow',
        geolocation: 'ask',
        notifications: 'ask',
        'clipboard-read': 'ask',
        'clipboard-sanitized-write': 'ask',
      })

      const result = await requestHandler({ permission: 'media', origin: 'https://example.com' })
      expect(result).toBe(true)
    })

    it('handles geolocation permission', async () => {
      mockValidateUrl.mockReturnValue({ valid: true })
      mockStore.getPermissionPreferences.mockResolvedValue({
        media: 'ask',
        geolocation: 'allow',
        notifications: 'ask',
        'clipboard-read': 'ask',
        'clipboard-sanitized-write': 'ask',
      })

      const result = await requestHandler({ permission: 'geolocation', origin: 'https://example.com' })
      expect(result).toBe(true)
    })

    it('handles notifications permission', async () => {
      mockValidateUrl.mockReturnValue({ valid: true })
      mockStore.getPermissionPreferences.mockResolvedValue({
        media: 'ask',
        geolocation: 'ask',
        notifications: 'allow',
        'clipboard-read': 'ask',
        'clipboard-sanitized-write': 'ask',
      })

      const result = await requestHandler({ permission: 'notifications', origin: 'https://example.com' })
      expect(result).toBe(true)
    })

    it('handles clipboard-read permission', async () => {
      mockValidateUrl.mockReturnValue({ valid: true })
      mockStore.getPermissionPreferences.mockResolvedValue({
        media: 'ask',
        geolocation: 'ask',
        notifications: 'ask',
        'clipboard-read': 'allow',
        'clipboard-sanitized-write': 'ask',
      })

      const result = await requestHandler({ permission: 'clipboard-read', origin: 'https://example.com' })
      expect(result).toBe(true)
    })

    it('handles clipboard-sanitized-write permission', async () => {
      mockValidateUrl.mockReturnValue({ valid: true })
      mockStore.getPermissionPreferences.mockResolvedValue({
        media: 'ask',
        geolocation: 'ask',
        notifications: 'ask',
        'clipboard-read': 'ask',
        'clipboard-sanitized-write': 'allow',
      })

      const result = await requestHandler({ permission: 'clipboard-sanitized-write', origin: 'https://example.com' })
      expect(result).toBe(true)
    })

    it('returns false for unknown permission types', async () => {
      mockValidateUrl.mockReturnValue({ valid: true })
      mockStore.getPermissionPreferences.mockResolvedValue({
        media: 'ask',
        geolocation: 'ask',
        notifications: 'ask',
        'clipboard-read': 'ask',
        'clipboard-sanitized-write': 'ask',
      })

      const result = await requestHandler({ permission: 'unknown' as PermissionType, origin: 'https://example.com' })
      expect(result).toBe(false)
    })
  })

  describe('Permission Check Handler', () => {
    const checkHandler = async (options: { permission: string; origin: string; requestingOrigin: string; details?: any }) => {
      const handler = getTestHandler(permissionCallbacks, 'permissionCheck')
      return handler(options as any)
    }

    it('grants permission for allowed origins', async () => {
      mockValidateUrl.mockReturnValue({ valid: true })
      mockStore.getPermissionPreferences.mockResolvedValue({
        media: 'allow',
        geolocation: 'ask',
        notifications: 'ask',
        'clipboard-read': 'ask',
        'clipboard-sanitized-write': 'ask',
      })

      const result = await checkHandler({ permission: 'media', origin: 'https://example.com', requestingOrigin: 'https://example.com' })
      expect(result).toBe(true)
    })

    it('denies permission for blocked origins', async () => {
      mockValidateUrl.mockReturnValue({ valid: true })
      mockStore.getPermissionPreferences.mockResolvedValue({
        media: 'block',
        geolocation: 'ask',
        notifications: 'ask',
        'clipboard-read': 'ask',
        'clipboard-sanitized-write': 'ask',
      })

      const result = await checkHandler({ permission: 'media', origin: 'https://example.com', requestingOrigin: 'https://example.com' })
      expect(result).toBe(false)
    })

    it('denies permission for invalid URLs', async () => {
      mockValidateUrl.mockReturnValue({ valid: false, reason: 'Invalid URL' })

      const result = await checkHandler({ permission: 'media', origin: 'invalid', requestingOrigin: 'https://example.com' })
      expect(result).toBe(false)
    })

    it('returns false for unknown permission types', async () => {
      mockValidateUrl.mockReturnValue({ valid: true })

      const result = await checkHandler({ permission: 'unknown' as PermissionType, origin: 'https://example.com', requestingOrigin: 'https://example.com' })
      expect(result).toBe(false)
    })

    it('handles all permission types', async () => {
      const permissions: PermissionType[] = ['media', 'geolocation', 'notifications', 'clipboard-read', 'clipboard-sanitized-write']

      for (const permission of permissions) {
        mockValidateUrl.mockReturnValue({ valid: true })
        const prefs: Record<PermissionType, 'allow' | 'ask' | 'block'> = {
          media: 'ask',
          geolocation: 'ask',
          notifications: 'ask',
          'clipboard-read': 'ask',
          'clipboard-sanitized-write': 'ask',
        }
        prefs[permission] = 'allow'
        mockStore.getPermissionPreferences.mockResolvedValue(prefs)

        const result = await checkHandler({ permission, origin: 'https://example.com', requestingOrigin: 'https://example.com' })
        expect(result).toBe(true)
      }
    })
  })

  describe('Permission IPC Handlers', () => {
    it('permission:set stores preference', async () => {
      const handler = getTestHandler(ipcHandlers, 'permission:set')
      expect(handler).toBeDefined()

      await handler(null, { permission: 'media', origin: 'https://example.com', setting: 'allow' })
      expect(mockStore.setPermissionPreference).toHaveBeenCalledWith('https://example.com', 'media', 'allow')
    })

    it('permission:get retrieves preference', async () => {
      const handler = getTestHandler(ipcHandlers, 'permission:get')
      expect(handler).toBeDefined()

      mockStore.getPermissionPreferences.mockResolvedValue({
        media: 'allow',
        geolocation: 'ask',
        notifications: 'ask',
        'clipboard-read': 'ask',
        'clipboard-sanitized-write': 'ask',
      })

      const result = await handler(null, { permission: 'media', origin: 'https://example.com' })
      expect(result).toBe('allow')
    })

    it('permission:clear clears preferences for origin', async () => {
      const handler = getTestHandler(ipcHandlers, 'permission:clear')
      expect(handler).toBeDefined()

      await handler(null, { origin: 'https://example.com' })
      expect(mockStore.clearPermissionPreferences).toHaveBeenCalledWith('https://example.com')
    })

    it('permission:request grants permission for allowed origins', async () => {
      const handler = getTestHandler(ipcHandlers, 'permission:request')
      expect(handler).toBeDefined()

      mockValidateUrl.mockReturnValue({ valid: true })
      mockStore.getPermissionPreferences.mockResolvedValue({
        media: 'allow',
        geolocation: 'ask',
        notifications: 'ask',
        'clipboard-read': 'ask',
        'clipboard-sanitized-write': 'ask',
      })

      const result = await handler(null, { permission: 'media', origin: 'https://example.com' })
      expect(result).toBe(true)
    })

    it('permission:request denies permission for blocked origins', async () => {
      const handler = getTestHandler(ipcHandlers, 'permission:request')
      expect(handler).toBeDefined()

      mockValidateUrl.mockReturnValue({ valid: true })
      mockStore.getPermissionPreferences.mockResolvedValue({
        media: 'block',
        geolocation: 'ask',
        notifications: 'ask',
        'clipboard-read': 'ask',
        'clipboard-sanitized-write': 'ask',
      })

      const result = await handler(null, { permission: 'media', origin: 'https://example.com' })
      expect(result).toBe(false)
    })

    it('permission:request returns false for unknown permission types', async () => {
      const handler = getTestHandler(ipcHandlers, 'permission:request')
      expect(handler).toBeDefined()

      mockValidateUrl.mockReturnValue({ valid: true })
      mockStore.getPermissionPreferences.mockResolvedValue({
        media: 'ask',
        geolocation: 'ask',
        notifications: 'ask',
        'clipboard-read': 'ask',
        'clipboard-sanitized-write': 'ask',
      })

      const result = await handler(null, { permission: 'unknown' as PermissionType, origin: 'https://example.com' })
      expect(result).toBe(false)
    })

    it('permission:check grants permission for allowed origins', async () => {
      const handler = getTestHandler(ipcHandlers, 'permission:check')
      expect(handler).toBeDefined()

      mockValidateUrl.mockReturnValue({ valid: true })
      mockStore.getPermissionPreferences.mockResolvedValue({
        media: 'allow',
        geolocation: 'ask',
        notifications: 'ask',
        'clipboard-read': 'ask',
        'clipboard-sanitized-write': 'ask',
      })

      const result = await handler(null, { permission: 'media', origin: 'https://example.com', requestingOrigin: 'https://example.com' })
      expect(result).toBe(true)
    })

    it('permission:check denies permission for blocked origins', async () => {
      const handler = getTestHandler(ipcHandlers, 'permission:check')
      expect(handler).toBeDefined()

      mockValidateUrl.mockReturnValue({ valid: true })
      mockStore.getPermissionPreferences.mockResolvedValue({
        media: 'block',
        geolocation: 'ask',
        notifications: 'ask',
        'clipboard-read': 'ask',
        'clipboard-sanitized-write': 'ask',
      })

      const result = await handler(null, { permission: 'media', origin: 'https://example.com', requestingOrigin: 'https://example.com' })
      expect(result).toBe(false)
    })

    it('permission:check returns false for unknown permission types', async () => {
      const handler = getTestHandler(ipcHandlers, 'permission:check')
      expect(handler).toBeDefined()

      mockValidateUrl.mockReturnValue({ valid: true })
      mockStore.getPermissionPreferences.mockResolvedValue({
        media: 'allow',
        geolocation: 'ask',
        notifications: 'ask',
        'clipboard-read': 'ask',
        'clipboard-sanitized-write': 'ask',
      })

      const result = await handler(null, { permission: 'unknown' as PermissionType, origin: 'https://example.com', requestingOrigin: 'https://example.com' })
      expect(result).toBe(false)
    })

    it('permission:request denies for invalid URLs', async () => {
      const handler = getTestHandler(ipcHandlers, 'permission:request')
      expect(handler).toBeDefined()

      mockValidateUrl.mockReturnValue({ valid: false, reason: 'Invalid URL' })

      const result = await handler(null, { permission: 'media', origin: 'invalid' })
      expect(result).toBe(false)
    })

    it('permission:check denies for invalid URLs', async () => {
      const handler = getTestHandler(ipcHandlers, 'permission:check')
      expect(handler).toBeDefined()

      mockValidateUrl.mockReturnValue({ valid: false, reason: 'Invalid URL' })

      const result = await handler(null, { permission: 'media', origin: 'invalid', requestingOrigin: 'https://example.com' })
      expect(result).toBe(false)
    })
  })
})