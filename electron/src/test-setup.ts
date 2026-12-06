// Global test setup - mock electron before any tests run
import { vi } from 'vitest'

// Mock protocol.registerSchemesAsPrivileged which runs at module level in index.ts
vi.mock('electron', () => ({
  protocol: {
    registerSchemesAsPrivileged: vi.fn(),
    handle: vi.fn(),
    unhandle: vi.fn(),
  },
  session: {
    defaultSession: {
      registerProtocol: vi.fn(),
      setPermissionRequestHandler: vi.fn(),
      setPermissionCheckHandler: vi.fn(),
      setCertificateVerifyProc: vi.fn(),
      webRequest: {
        onHeadersReceived: vi.fn(),
      },
    },
    fromPartition: vi.fn().mockImplementation((partition?: string) => ({
      registerProtocol: vi.fn(),
      setPermissionRequestHandler: vi.fn(),
      setPermissionCheckHandler: vi.fn(),
      setCertificateVerifyProc: vi.fn(),
      webRequest: {
        onHeadersReceived: vi.fn(),
      },
    })),
  },
  app: {
    getPath: vi.fn().mockReturnValue('/mock/downloads'),
    getAppPath: vi.fn().mockReturnValue('/mock/app'),
    getVersion: vi.fn().mockReturnValue('1.0.0'),
    getName: vi.fn().mockReturnValue('Test Browser'),
    isPackaged: false,
    whenReady: vi.fn().mockResolvedValue(undefined),
    on: vi.fn(),
    quit: vi.fn(),
  },
  BrowserWindow: vi.fn(),
  WebContentsView: vi.fn(),
  ipcMain: {
    handle: vi.fn(),
    on: vi.fn(),
    removeHandler: vi.fn(),
    removeAllListeners: vi.fn(),
  },
  webContents: {
    fromId: vi.fn(),
    getAllWebContents: vi.fn(),
  },
  clipboard: {
    writeText: vi.fn(),
    readText: vi.fn().mockReturnValue(''),
  },
  dialog: {
    showOpenDialog: vi.fn().mockResolvedValue({ canceled: false, filePaths: ['/mock/path'] }),
    showMessageBox: vi.fn(),
    showSaveDialog: vi.fn(),
  },
  nativeTheme: {
    shouldUseDarkColors: false,
    on: vi.fn(),
  },
  net: {
    fetch: vi.fn().mockResolvedValue({ ok: true, json: vi.fn().mockResolvedValue({}), text: vi.fn().mockResolvedValue('OK') }),
  },
  safeStorage: {
    isEncryptionAvailable: vi.fn().mockReturnValue(true),
    encryptString: vi.fn().mockReturnValue(Buffer.from('encrypted')),
    decryptString: vi.fn().mockReturnValue('decrypted'),
  },
  shell: {
    openPath: vi.fn().mockResolvedValue(''),
    showItemInFolder: vi.fn(),
  },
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

// Mock global crypto.getRandomValues for generateNonce() function
vi.stubGlobal('crypto', {
  getRandomValues: vi.fn((array: Uint8Array) => {
    // Fill array with mock values - this is needed for generateNonce()
    for (let i = 0; i < array.length; i++) {
      array[i] = i
    }
    return array
  }),
})

// Mock other modules that run code at module level
vi.mock('node:path', () => ({
  join: vi.fn((...args: string[]) => args.join('/')),
  resolve: vi.fn((...args: string[]) => args.join('/')),
  relative: vi.fn((...args: string[]) => args.join('/')),
  extname: vi.fn((path: string) => path.substring(path.lastIndexOf('.'))),
  sep: '/',
  dirname: vi.fn((path: string) => path.substring(0, path.lastIndexOf('/'))),
  basename: vi.fn((path: string) => path.substring(path.lastIndexOf('/'))),
  existsSync: vi.fn(() => true),
}))
vi.mock('path', () => ({
  join: vi.fn((...args: string[]) => args.join('/')),
  resolve: vi.fn((...args: string[]) => args.join('/')),
  relative: vi.fn((...args: string[]) => args.join('/')),
  extname: vi.fn((path: string) => path.substring(path.lastIndexOf('.'))),
  sep: '/',
  dirname: vi.fn((path: string) => path.substring(0, path.lastIndexOf('/'))),
  basename: vi.fn((path: string) => path.substring(path.lastIndexOf('/'))),
  existsSync: vi.fn(() => true),
}))
vi.mock('node:crypto', () => ({
  randomUUID: vi.fn(() => 'mock-uuid-' + Math.random().toString(36).slice(2)),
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
  return { default: MockDatabase }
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