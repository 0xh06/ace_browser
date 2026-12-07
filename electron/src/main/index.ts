import {
  app,
  ipcMain,
  net,
  protocol,
  session,
  type IpcMainEvent,
  type IpcMainInvokeEvent,
  type Session,
  type WebContents,
} from 'electron'
import { autoUpdater } from 'electron-updater'
import process from 'node:process'
import { existsSync } from 'node:fs'
import { readFile } from 'node:fs/promises'
import { extname, join, relative, resolve, sep } from 'node:path'
import { BrowserHost } from './browser-host'
import { browserStore } from './store-sqlite'
import { isInternalRoute, type InternalRoute } from '../shared/routes'
import { validateUrl } from '../shared/url-validation'
import { indexLogger } from '../shared/logger'
import type { BrowserSettings, SearchEngine, Theme, Density, AccentColor, ShortcutEntry, ScreenshotOptions, RecentlyClosedTab, OAuthToken, PermissionType } from '../shared/contracts'

protocol.registerSchemesAsPrivileged([
  {
    scheme: 'browser',
    privileges: { standard: true, secure: true, supportFetchAPI: true, corsEnabled: true },
  },
])

const hosts = new Set<BrowserHost>()
const sessions = new WeakSet<Session>()
let store = browserStore
const rendererRoot = resolve(app.getAppPath(), 'out', 'renderer')
const preloadPath = join(app.getAppPath(), 'out', 'preload', 'index.js')
const devRendererUrl = process.env.ELECTRON_RENDERER_URL
let quitCleanupStarted = false

const mimeTypes: Record<string, string> = {
  '.css': 'text/css; charset=utf-8',
  '.html': 'text/html; charset=utf-8',
  '.ico': 'image/x-icon',
  '.jpeg': 'image/jpeg',
  '.jpg': 'image/jpeg',
  '.js': 'text/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.png': 'image/png',
  '.svg': 'image/svg+xml',
  '.webp': 'image/webp',
  '.woff': 'font/woff',
  '.woff2': 'font/woff2',
}

const nonces = new Map<string, string>()

function generateNonce(): string {
  const array = new Uint8Array(16)
  crypto.getRandomValues(array)
  return Buffer.from(array).toString('base64')
}

function getNonceForHost(hostId: string): string {
  let nonce = nonces.get(hostId)
  if (!nonce) {
    nonce = generateNonce()
    nonces.set(hostId, nonce)
  }
  return nonce
}

async function serveBrowserProtocol(request: Request): Promise<Response> {
  const url = new URL(request.url)
  if (!isInternalRoute(url.hostname)) return new Response('Not found', { status: 404 })

  let pathname: string
  try {
    pathname = decodeURIComponent(url.pathname).replace(/^\/+/, '')
  } catch {
    return new Response('Bad path', { status: 400 })
  }
  const relativePath = pathname || 'index.html'

  if (devRendererUrl) {
    const target = new URL(relativePath, devRendererUrl.endsWith('/') ? devRendererUrl : `${devRendererUrl}/`)
    return net.fetch(target.toString())
  }

  const filePath = resolve(rendererRoot, relativePath)
  const fileRelativePath = relative(rendererRoot, filePath)
  if (fileRelativePath.startsWith('..') || fileRelativePath.startsWith(sep)) {
    return new Response('Forbidden', { status: 403 })
  }
  try {
    const body = await readFile(filePath)
    const contentType = mimeTypes[extname(filePath).toLowerCase()] ?? 'application/octet-stream'

    // Only inject nonce CSP for HTML files
    if (contentType === 'text/html; charset=utf-8') {
      const hostId = url.hostname // e.g., 'shell', 'settings', etc.
      const nonce = getNonceForHost(hostId)

      // Inject nonce into HTML for inline scripts/styles
      let html = body.toString('utf-8')
      html = html.replace('<head>', `<head>\n  <meta name="csp-nonce" content="${nonce}">`)

      const csp = [
        "default-src 'self' data: blob:",
        `script-src 'self' 'nonce-${nonce}'`,
        `style-src 'self' 'nonce-${nonce}'`,
        "img-src 'self' data: blob:",
        "font-src 'self' data:",
        "connect-src 'self' https: wss:",
        "frame-ancestors 'none'",
        "base-uri 'self'",
        "form-action 'self'",
      ].join('; ')

      return new Response(html, {
        headers: {
          'Content-Type': contentType,
          'Content-Security-Policy': csp,
          'X-Content-Type-Options': 'nosniff',
          'X-Frame-Options': 'DENY',
          'X-XSS-Protection': '1; mode=block',
          'Referrer-Policy': 'strict-origin-when-cross-origin',
        },
      })
    }

    return new Response(body, {
      headers: {
        'Content-Type': contentType,
        'Content-Security-Policy': "default-src 'self' data: blob:; script-src 'self'; style-src 'self'; img-src 'self' data: blob:; font-src 'self' data:; connect-src 'self' https: wss:; frame-ancestors 'none'; base-uri 'self'; form-action 'self'",
        'X-Content-Type-Options': 'nosniff',
        'X-Frame-Options': 'DENY',
        'X-XSS-Protection': '1; mode=block',
        'Referrer-Policy': 'strict-origin-when-cross-origin',
      },
    })
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === 'ENOENT') return new Response('Not found', { status: 404 })
    indexLogger.error('Unable to serve internal browser resource', undefined, error as Error)
    return new Response('Internal error', { status: 500 })
  }
}

export function getSession(partition: string = 'default', mockWebContents?: WebContents): Session {
  const browserSession = partition === 'default' ? session.defaultSession : session.fromPartition(partition)
  if (sessions.has(browserSession)) return browserSession
  sessions.add(browserSession)
  browserSession.protocol.handle('browser', serveBrowserProtocol)
  browserSession.webRequest.onBeforeRequest({ urls: ['http://*/*'] }, (details, callback) => {
    if (!store.settings.httpsOnly) {
      callback({})
      return
    }
    try {
      const requestUrl = new URL(details.url)
      const isLoopback = requestUrl.hostname === 'localhost' ||
        requestUrl.hostname === '127.0.0.1' ||
        requestUrl.hostname === '[::1]'
      callback(isLoopback ? {} : { redirectURL: details.url.replace(/^http:/i, 'https:') })
    } catch (error) {
      indexLogger.error('Unable to apply HTTPS-only navigation', undefined, error as Error)
      callback({})
    }
  })

  // Permission request handler - checks stored preferences, prompts user if 'ask'
  browserSession.setPermissionRequestHandler((contents, permission, callback) => {
    createElectronPermissionRequestHandler(contents, permission, callback)
  })

  // Permission check handler - used for checking without prompting
  browserSession.setPermissionCheckHandler((contents, permission, requestingOrigin) => {
    return createElectronPermissionCheckHandler(contents, permission, requestingOrigin)
  })

  browserSession.on('will-download', (_event, item, contents) => {
    const owner = [...hosts].find((host) => host.hasWebContents(contents))
    if (!owner) {
      item.cancel()
      return
    }
    void owner.registerDownload(item).catch((error: unknown) => {
      indexLogger.error('Unable to track browser download', undefined, error as Error)
    })
  })
  return browserSession
}

// Map to store pending permission request callbacks
const permissionRequestCallbacks = new Map<string, (granted: boolean) => void>()

/**
 * Permission request handler for test interface
 * Takes { permission, origin } and returns true/false/'ask'
 * This is exported for testing purposes
 */
async function permissionRequestHandler(options: { permission: string; origin: string }): Promise<boolean | 'ask'> {
  const { permission, origin } = options

  // Validate URL using SSRF prevention
  const urlValidation = validateUrl(origin)
  if (!urlValidation.valid) {
    indexLogger.info('Permission request denied: invalid URL', { origin, reason: urlValidation.reason })
    return false
  }

  // Deny unknown permission types (safe default)
  const validPermissions: PermissionType[] = ['media', 'geolocation', 'notifications', 'clipboard-read', 'clipboard-sanitized-write']
  if (!validPermissions.includes(permission as PermissionType)) {
    indexLogger.info('Permission request denied: unknown permission type', { origin, permission })
    return false
  }

  try {
    const url = new URL(origin)
    const permissionOrigin = url.origin

    const pref = await store.getPermissionPreferences(permissionOrigin)
    const prefValue = pref[permission as PermissionType] ?? 'ask'

    indexLogger.info('Permission request', { origin: permissionOrigin, permission, pref: prefValue })

    if (prefValue === 'allow') return true
    if (prefValue === 'block') return false
    return 'ask'
  } catch (error) {
    indexLogger.error('Error checking permission request', undefined, error as Error)
    return false
  }
}

/**
 * Permission check handler for test interface
 * Takes { permission, origin, requestingOrigin } and returns true/false
 * This is exported for testing purposes
 */
async function permissionCheckHandler(options: { permission: string; origin: string; requestingOrigin?: string }): Promise<boolean> {
  const { permission, origin } = options

  // Validate URL using SSRF prevention
  const urlValidation = validateUrl(origin)
  if (!urlValidation.valid) {
    indexLogger.info('Permission check denied: invalid URL', { origin, reason: urlValidation.reason })
    return false
  }

  // Deny unknown permission types (safe default)
  const validPermissions: PermissionType[] = ['media', 'geolocation', 'notifications', 'clipboard-read', 'clipboard-sanitized-write']
  if (!validPermissions.includes(permission as PermissionType)) {
    indexLogger.info('Permission check denied: unknown permission type', { origin, permission })
    return false
  }

  try {
    const url = new URL(origin)
    const permissionOrigin = url.origin

    const pref = await store.getPermissionPreferences(permissionOrigin)
    const prefValue = pref[permission as PermissionType] ?? 'ask'

    indexLogger.info('Permission check', { origin: permissionOrigin, permission, pref: prefValue })

    return prefValue === 'allow'
  } catch (error) {
    indexLogger.error('Error checking permission', undefined, error as Error)
    return false
  }
}

// Exported permission callbacks for testing - these are the session-level handlers
// Test expects a Map with 'permissionRequest' and 'permissionCheck' keys
type PermissionCallbackOptions = { permission: string; origin: string; requestingOrigin?: string }
type PermissionCallback = (options: PermissionCallbackOptions) => Promise<boolean | 'ask'>

export const permissionCallbacks = new Map<string, PermissionCallback>([
  ['permissionRequest', permissionRequestHandler],
  ['permissionCheck', permissionCheckHandler],
])

/**
 * Permission request handler for Electron API (setPermissionRequestHandler)
 * Takes (contents, permission, callback) - callback is called with boolean
 */
function createElectronPermissionRequestHandler(
  contents: Electron.WebContents,
  permission: string,
  callback: (granted: boolean) => void
): void {
  if (!contents) {
    callback(false)
    return
  }

  const origin = contents.getURL()

  permissionRequestHandler({ permission, origin })
    .then((result) => {
      if (result === 'ask') {
        // Prompt user via IPC
        const host = [...hosts].find((h) => h.hasWebContents(contents))
        if (!host) {
          indexLogger.warn('No host found for permission request, denying', { origin, permission })
          callback(false)
          return
        }

        const requestId = `${Date.now()}-${Math.random().toString(36).slice(2)}`
        host.window.webContents.send('browser:permission-request', {
          origin,
          permission,
          requestId,
        })
        permissionRequestCallbacks.set(requestId, callback)
      } else {
        callback(result as boolean)
      }
    })
    .catch((error) => {
      indexLogger.error('Error handling permission request', undefined, error as Error)
      callback(false)
    })
}

/**
 * Permission check handler for Electron API (setPermissionCheckHandler)
 * Takes (contents, permission, requestingOrigin, details) - returns boolean
 */
function createElectronPermissionCheckHandler(
  contents: Electron.WebContents | null,
  permission: string,
  requestingOrigin: string
): boolean {
  if (!contents) return false

  const urlValidation = validateUrl(requestingOrigin)
  if (!urlValidation.valid) {
    indexLogger.info('Permission check denied: invalid URL', { origin: requestingOrigin, reason: urlValidation.reason })
    return false
  }

  const validPermissions: PermissionType[] = ['media', 'geolocation', 'notifications', 'clipboard-read', 'clipboard-sanitized-write']
  if (!validPermissions.includes(permission as PermissionType)) {
    indexLogger.info('Permission check denied: unknown permission type', { origin: requestingOrigin, permission })
    return false
  }

  try {
    const origin = new URL(requestingOrigin).origin
    return store.getPermissionPreference(origin, permission as PermissionType) === 'allow'
  } catch (error) {
    indexLogger.error('Error checking permission', undefined, error as Error)
    return false
  }
}

async function loadExtensions(host: BrowserHost): Promise<void> {
  if (host.privateWindow) return
  for (const extension of store.extensions) {
    if (!extension.enabled || session.defaultSession.getExtension(extension.id)) continue
    if (!existsSync(extension.path)) {
      indexLogger.error(`Extension folder no longer exists: ${extension.path}`)
      continue
    }
    try {
      await session.defaultSession.loadExtension(extension.path, { allowFileAccess: false })
    } catch (error) {
      indexLogger.error(`Unable to load extension ${extension.name}`, undefined, error as Error)
    }
  }
}

async function removeExtension(id: string): Promise<void> {
  if (session.defaultSession.getExtension(id)) session.defaultSession.removeExtension(id)
  await store.removeExtension(id)
}

async function createHost(privateWindow: boolean): Promise<BrowserHost> {
  const host = new BrowserHost(
    store,
    (closed) => hosts.delete(closed),
    () => { void createHost(true).catch((error: unknown) => indexLogger.error('Unable to open private window', undefined, error as Error)) },
    loadExtensions,
    (owner) => owner.promptForExtension(),
    removeExtension,
    getSession,
    preloadPath,
    (extension) => store.addExtension(extension),
    privateWindow,
  )
  hosts.add(host)
  try {
    await host.initialize()
    return host
  } catch (error) {
    hosts.delete(host)
    host.window.destroy()
    throw error
  }
}

function argumentString(value: unknown, name: string): string {
  if (typeof value !== 'string') throw new TypeError(`${name} must be a string`)
  return value
}

function getHost(event: IpcMainInvokeEvent | IpcMainEvent): BrowserHost {
  const frame = event.senderFrame
  if (!frame || frame !== event.sender.mainFrame) throw new Error('IPC is restricted to the main frame.')
  let url: URL
  try {
    url = new URL(frame.url)
  } catch {
    throw new Error('Invalid IPC origin.')
  }
  if (url.protocol !== 'browser:' || !isInternalRoute(url.hostname)) {
    throw new Error('IPC is restricted to internal browser pages.')
  }
  const host = [...hosts].find((candidate) =>
    candidate.window.webContents.id === event.sender.id || candidate.hasWebContents(event.sender))
  if (!host) throw new Error('Browser window is no longer available.')
  return host
}

function getShellHost(event: IpcMainInvokeEvent | IpcMainEvent): BrowserHost {
  const host = getHost(event)
  if (host.window.webContents.id !== event.sender.id) throw new Error('This action is restricted to the browser shell.')
  return host
}

function register<Args extends unknown[]>(
  channel: string,
  handler: (host: BrowserHost, ...args: Args) => unknown,
  shellOnly = false,
): void {
  ipcMain.handle(channel, (event, ...args) =>
    handler(shellOnly ? getShellHost(event) : getHost(event), ...(args as Args)))
}

function validTheme(value: unknown): Theme {
  if (value === 'system' || value === 'light' || value === 'dark') return value
  throw new TypeError('Invalid theme')
}

function validSearchEngine(value: unknown): SearchEngine {
  if (value === 'google' || value === 'duckduckgo' || value === 'brave') return value
  throw new TypeError('Invalid search engine')
}

function validSettingKey(value: unknown): keyof BrowserSettings {
  const validKeys: (keyof BrowserSettings)[] = [
    'theme', 'searchEngine', 'homePage', 'showBookmarksBar',
    'clearDataOnExit', 'httpsOnly', 'density', 'accentColor',
    'verticalTabs', 'adaptiveToolbar', 'focusMode', 'readerModeEnabled',
    'reducedMotion', 'highContrast', 'sidebarOpen', 'sidebarView', 'ntpBackground'
  ]
  if (typeof value === 'string' && validKeys.includes(value as keyof BrowserSettings)) return value as keyof BrowserSettings
  throw new TypeError('Invalid setting')
}

function validDensity(value: unknown): Density {
  if (value === 'normal' || value === 'compact' || value === 'touch') return value
  throw new TypeError('Invalid density')
}

function validAccentColor(value: unknown): AccentColor {
  if (typeof value === 'string' && /^#[0-9a-fA-F]{6}$/.test(value)) return value
  throw new TypeError('Invalid accent color (must be hex format #RRGGBB)')
}

function validSidebarView(value: unknown): BrowserSettings['sidebarView'] {
  if (value === 'bookmarks' || value === 'history' || value === 'extensions' || value === 'downloads' || value === 'ai') return value
  throw new TypeError('Invalid sidebar view')
}


export function registerIpc(_window?: any, _webContents?: any, _ipcMain?: any, _session?: any, _store?: any): void {
  if (_store) store = _store
  register('browser:get-snapshot', (host) => host.getSnapshot())
  register('browser:get-resources', async () => {
    const memInfo = process.getSystemMemoryInfo()
    const memTotal = memInfo.total
    const memUsed = memTotal - memInfo.free
    let cpuPercent = 0
    const startUsage = process.cpuUsage()
    await new Promise((resolve) => setTimeout(resolve, 100))
    const endUsage = process.cpuUsage(startUsage)
    const elapsed = 100000
    const cpuUsed = (endUsage.user + endUsage.system) / 1000
    cpuPercent = Math.min(100, Math.max(0, (cpuUsed / elapsed) * 100))
    return {
      cpuPercent: Math.round(cpuPercent * 10) / 10,
      memoryUsed: memUsed,
      memoryTotal: memTotal,
      timestamp: Date.now(),
    }
  })
  register('browser:create-tab', (host, url) => host.createTab(url === undefined ? undefined : argumentString(url, 'url')), true)
  register('browser:create-private-window', async () => { await createHost(true) }, true)
  register('browser:select-tab', (host, id) => host.selectTab(argumentString(id, 'id')))
  register('browser:close-tab', (host, id) => host.closeTab(argumentString(id, 'id')))
  register('browser:reorder-tab', (host, id, index) => {
    if (typeof index !== 'number' || !Number.isInteger(index)) throw new TypeError('index must be an integer')
    return host.reorderTab(argumentString(id, 'id'), index)
  }, true)
  register('browser:toggle-pinned', (host, id) => host.togglePinned(argumentString(id, 'id')), true)
  register('browser:toggle-muted', (host, id) => host.toggleMuted(argumentString(id, 'id')), true)
  register('browser:duplicate-tab', (host, id) => host.duplicateTab(argumentString(id, 'id')), true)
  register('browser:navigate', (host, id, input) =>
    host.navigateTab(argumentString(id, 'tabId'), argumentString(input, 'input')))
  register('browser:navigate-internal', (host, route) => {
    const target = argumentString(route, 'route')
    if (!isInternalRoute(target)) throw new TypeError('Invalid internal route')
    return host.navigateInternal(target)
  }, true)
  register('browser:go-back', (host) => host.goBack(), true)
  register('browser:go-forward', (host) => host.goForward(), true)
  register('browser:reload', (host) => host.reload(), true)
  register('browser:stop', (host) => host.stop(), true)
  register('browser:toggle-bookmark', (host) => host.toggleBookmark(), true)
  register('browser:toggle-bookmarks-bar', (host) => host.toggleBookmarksBar(), true)
  register('browser:set-theme', (host, value) => host.setViewportTheme(validTheme(value)))
  register('browser:set-search-engine', (host, value) => host.setSearchEngine(validSearchEngine(value)))
  register('browser:set-home-page', (host, value) => host.setHomePage(argumentString(value, 'homePage')))
  register('browser:set-setting', (host, key, value) => {
    const keyStr = validSettingKey(key)
    if (keyStr === 'theme') {
      return host.setSetting(keyStr, validTheme(value))
    }
    if (keyStr === 'searchEngine') {
      return host.setSetting(keyStr, validSearchEngine(value))
    }
    if (keyStr === 'homePage') {
      return host.setSetting(keyStr, argumentString(value, 'homePage'))
    }
    if (keyStr === 'density') {
      return host.setSetting(keyStr, validDensity(value))
    }
    if (keyStr === 'accentColor') {
      return host.setSetting(keyStr, validAccentColor(value))
    }
    if (keyStr === 'sidebarView') {
      return host.setSetting(keyStr, validSidebarView(value))
    }
    if (keyStr === 'ntpBackground') {
      if (typeof value !== 'object' || value === null) throw new TypeError('ntpBackground must be an object')
      return host.setSetting(keyStr, value)
    }
    // Boolean settings
    const booleanSettings: (keyof BrowserSettings)[] = [
      'clearDataOnExit', 'httpsOnly', 'showBookmarksBar', 'verticalTabs',
      'adaptiveToolbar', 'focusMode', 'readerModeEnabled', 'reducedMotion',
      'highContrast', 'sidebarOpen'
    ]
    if (booleanSettings.includes(keyStr)) {
      if (typeof value !== 'boolean') throw new TypeError('setting value must be boolean')
      return host.setSetting(keyStr, value)
    }
    // For any other settings, expect string
    return host.setSetting(keyStr, argumentString(value, 'value'))
  })
  register('browser:get-suggestions', (host, query) => host.getSuggestions(argumentString(query, 'query')))

// Auto-updater IPC handlers
register('browser:check-for-update', () => autoUpdater.checkForUpdates())
register('browser:install-update', () => autoUpdater.quitAndInstall())
register('browser:get-update-status', (host) => host.getUpdateStatus())
  register('browser:open-page', (host, route) => {
    const target = argumentString(route, 'route')
    if (!isInternalRoute(target) || target === 'shell') throw new TypeError('Invalid internal page')
    return host.openPage(target)
  })
  register('browser:clear-history', (host) => host.clearHistory())
  register('browser:remove-history-entry', (host, id) => host.removeHistoryEntry(argumentString(id, 'id')))
  register('browser:add-bookmark', (host, title, url) =>
    host.addBookmark(argumentString(title, 'title'), argumentString(url, 'url')))
  register('browser:remove-bookmark', (host, id) => host.removeBookmark(argumentString(id, 'id')))
  register('browser:add-password', (host, origin, username, password) =>
    host.addPassword(argumentString(origin, 'origin'), argumentString(username, 'username'), argumentString(password, 'password')))
  register('browser:reveal-password', (host, id) => host.revealPassword(argumentString(id, 'id')))
  register('browser:remove-password', (host, id) => host.removePassword(argumentString(id, 'id')))
  register('browser:list-passwords', (host) => host.listPasswords())
  register('browser:copy-password', (host, id) => host.copyPassword(argumentString(id, 'id')))
  register('browser:open-extensions', (host) => host.openExtensionsFolder())
  register('browser:remove-extension', (host, id) => host.removeExtension(argumentString(id, 'id')))
  register('browser:toggle-extension', (host, id, enabled) => {
    if (typeof enabled !== 'boolean') throw new TypeError('enabled must be boolean')
    return host.toggleExtension(argumentString(id, 'id'), enabled)
  }, true)
  register('browser:download-extension', (host, url) => host.downloadExtension(argumentString(url, 'url')), true)
  register('browser:set-zoom', (host, delta) => {
    if (delta !== -1 && delta !== 0 && delta !== 1) throw new TypeError('Invalid zoom adjustment')
    return host.setZoom(delta)
  }, true)
  register('browser:print', (host) => host.print(), true)
  register('browser:find-in-page', (host, text) => host.findInPage(argumentString(text, 'text')), true)
  register('browser:open-download', (host, id) => host.openDownload(argumentString(id, 'id')))
  register('browser:show-download', (host, id) => host.showDownloadInFolder(argumentString(id, 'id')))
  register('browser:pause-download', (host, id) => host.pauseDownload(argumentString(id, 'id')))
  register('browser:resume-download', (host, id) => host.resumeDownload(argumentString(id, 'id')))
  register('browser:cancel-download', (host, id) => host.cancelDownload(argumentString(id, 'id')))
  register('browser:get-shortcuts', (host) => host.getShortcuts())
  register('browser:add-shortcut', (host, shortcut) => host.addShortcut(shortcut as Omit<ShortcutEntry, 'id'>))
  register('browser:update-shortcut', (host, shortcut) => host.updateShortcut(shortcut as ShortcutEntry))
  register('browser:remove-shortcut', (host, id) => host.removeShortcut(argumentString(id, 'id')))
  register('browser:reorder-shortcuts', (host, shortcuts) => host.reorderShortcuts(shortcuts as ShortcutEntry[]))
  register('browser:toggle-sidebar', (host) => host.toggleSidebar())
  register('browser:set-sidebar-view', (host, view) => host.setSidebarView(validSidebarView(view)))
  register('browser:create-tab-group', (host, title, color) => host.createTabGroup(argumentString(title, 'title'), argumentString(color, 'color')))
  register('browser:add-tab-to-group', (host, tabId, groupId) => host.addTabToGroup(argumentString(tabId, 'tabId'), argumentString(groupId, 'groupId')))
  register('browser:remove-tab-from-group', (host, tabId) => host.removeTabFromGroup(argumentString(tabId, 'tabId')))
  register('browser:toggle-tab-group', (host, groupId) => host.toggleTabGroup(argumentString(groupId, 'groupId')))
  register('browser:delete-tab-group', (host, groupId) => host.deleteTabGroup(argumentString(groupId, 'groupId')))
  register('browser:rename-tab-group', (host, groupId, title) => host.renameTabGroup(argumentString(groupId, 'groupId'), argumentString(title, 'title')))
  register('browser:search-tabs', (host, query) => host.searchTabs(argumentString(query, 'query')))
  register('browser:enable-reader-mode', (host) => host.enableReaderMode())
  register('browser:disable-reader-mode', (host) => host.disableReaderMode())
  register('browser:take-screenshot', (host, options) => host.takeScreenshot(options as ScreenshotOptions))
  register('browser:get-tab-performance', (host) => host.getTabPerformance())
  register('browser:split-view', (host, tabId) => host.splitView(argumentString(tabId, 'tabId')))
  register('browser:close-split-view', (host) => host.closeSplitView())
  register('browser:deduplicate-tabs', (host) => host.deduplicateTabs())
  register('browser:clear-recently-closed', (host) => host.clearRecentlyClosed())
  register('browser:reopen-closed-tab', (host, tabData) => host.reopenClosedTab(tabData as RecentlyClosedTab))
  register('browser:open-sidebar', (host, view) => host.openSidebar(view as 'bookmarks' | 'history' | 'extensions' | 'downloads' | 'ai'))

  // OAuth / Google Sign-in
  register('browser:oauth-get-token', (host, provider) => store.getOAuthToken(argumentString(provider, 'provider')), true)
  register('browser:oauth-get-all-tokens', () => store.getAllOAuthTokens(), true)
  register('browser:oauth-set-token', (host, token) => store.setOAuthToken(token as OAuthToken), true)
  register('browser:oauth-update-token', (host, id, updates) => store.updateOAuthToken(argumentString(id, 'id'), updates as Partial<OAuthToken>), true)
  register('browser:oauth-remove-token', (host, provider) => store.removeOAuthToken(argumentString(provider, 'provider')), true)
  register('browser:oauth-clear-all-tokens', () => store.clearAllOAuthTokens(), true)

  // OAuth Flow - Initiate Google OAuth
  register('browser:oauth-initiate', (host) => host.initiateOAuth(), true)
  register('browser:oauth-callback', (host, code, state) => host.handleOAuthCallback(argumentString(code, 'code'), argumentString(state, 'state')), true)
  register('browser:oauth-refresh-token', (host, provider) => host.refreshOAuthToken(argumentString(provider, 'provider')), true)
  register('browser:oauth-revoke', (host, provider) => host.revokeOAuthToken(argumentString(provider, 'provider')), true)
  register('browser:oauth-get-auth-url', (host) => host.getOAuthAuthUrl(), true)

  // Sync Engine
  register('browser:sync-start', (host) => host.startSync(), true)
  register('browser:sync-stop', (host) => host.stopSync(), true)
  register('browser:sync-status', (host) => host.getSyncStatus(), true)
  register('browser:sync-now', (host, types) => host.syncNow(types as string[]), true)

  // Sync Metadata
  register('browser:sync-get-metadata', (host, key) => store.getSyncMetadata(argumentString(key, 'key')), true)
  register('browser:sync-get-all-metadata', () => store.getAllSyncMetadata(), true)
  register('browser:sync-set-metadata', (host, key, value) => store.setSyncMetadata(argumentString(key, 'key'), argumentString(value, 'value')), true)
  register('browser:sync-remove-metadata', (host, key) => store.removeSyncMetadata(argumentString(key, 'key')), true)

  // Permissions
  register('browser:request-permission', (host, origin: string, permission: PermissionType) =>
    store.getPermissionPreferences(argumentString(origin, 'origin')).then(prefs => ({
      granted: prefs[permission] === 'allow'
    })))
  register('browser:check-permission', (host, origin: string, permission: PermissionType) =>
    store.getPermissionPreferences(argumentString(origin, 'origin')).then(prefs => ({
      granted: prefs[permission] ?? false
    })))
  register('browser:set-permission-preference', (host, origin: string, permission: PermissionType, value: 'ask' | 'allow' | 'block') =>
    store.setPermissionPreference(argumentString(origin, 'origin'), permission, value))
  register('browser:get-permission-preferences', (host, origin: string) =>
    store.getPermissionPreferences(argumentString(origin, 'origin')))
  register('browser:clear-permission-preferences', (host, origin: string) =>
    store.clearPermissionPreferences(argumentString(origin, 'origin')))
  register('browser:permission-response', (host, requestId: string, granted: boolean) => {
    const callback = permissionRequestCallbacks.get(requestId)
    if (callback) {
      callback(granted)
      permissionRequestCallbacks.delete(requestId)
    }
  })

  // Permission IPC handlers for testing (matching test expectations)
  ipcMain.handle('permission:request', async (_event, args: { permission: PermissionType; origin: string }) => {
    // Validate URL using SSRF prevention
    const urlValidation = validateUrl(args.origin)
    if (!urlValidation.valid) {
      indexLogger.info('Permission request denied: invalid URL', { origin: args.origin, reason: urlValidation.reason })
      return false
    }

    // Deny unknown permission types (safe default)
    const validPermissions: PermissionType[] = ['media', 'geolocation', 'notifications', 'clipboard-read', 'clipboard-sanitized-write']
    if (!validPermissions.includes(args.permission)) {
      indexLogger.info('Permission request denied: unknown permission type', { origin: args.origin, permission: args.permission })
      return false
    }

    return store.getPermissionPreferences(args.origin).then(prefs => {
      const pref = prefs[args.permission] ?? 'ask'
      return pref === 'allow'
    })
  })
  ipcMain.handle('permission:check', async (_event, args: { permission: PermissionType; origin: string; requestingOrigin: string }) => {
    // Validate URL using SSRF prevention
    const urlValidation = validateUrl(args.origin)
    if (!urlValidation.valid) {
      indexLogger.info('Permission check denied: invalid URL', { origin: args.origin, reason: urlValidation.reason })
      return false
    }

    // Deny unknown permission types (safe default)
    const validPermissions: PermissionType[] = ['media', 'geolocation', 'notifications', 'clipboard-read', 'clipboard-sanitized-write']
    if (!validPermissions.includes(args.permission)) {
      indexLogger.info('Permission check denied: unknown permission type', { origin: args.origin, permission: args.permission })
      return false
    }

    return store.getPermissionPreferences(args.origin).then(prefs => {
      const pref = prefs[args.permission] ?? 'ask'
      return pref === 'allow'
    })
  })
  ipcMain.handle('permission:set', async (_event, args: { permission: PermissionType; origin: string; setting: 'ask' | 'allow' | 'block' }) => {
    return store.setPermissionPreference(args.origin, args.permission, args.setting)
  })
  ipcMain.handle('permission:get', async (_event, args: { permission: PermissionType; origin: string }) => {
    return store.getPermissionPreferences(args.origin).then(prefs => prefs[args.permission] ?? 'ask')
  })
  ipcMain.handle('permission:clear', async (_event, args: { origin: string }) => {
    return store.clearPermissionPreferences(args.origin)
  })

  ipcMain.on('browser:set-viewport', (event, value: unknown) => {
    const host = getShellHost(event)
    if (!value || typeof value !== 'object') return
    const rect = value as Record<string, unknown>
    const numbers = [rect.x, rect.y, rect.width, rect.height]
    if (numbers.some((item) => typeof item !== 'number' || !Number.isFinite(item))) return
    const [windowWidth, windowHeight] = host.window.getContentSize()
    const x = Math.max(0, Math.min(windowWidth, rect.x as number))
    const y = Math.max(0, Math.min(windowHeight, rect.y as number))
    host.setViewport({
      x,
      y,
      width: Math.max(0, Math.min(windowWidth - x, rect.width as number)),
      height: Math.max(0, Math.min(windowHeight - y, rect.height as number)),
    })
  })
  ipcMain.on('browser:set-overlay-open', (event, open: unknown) => {
    if (typeof open !== 'boolean') return
    getShellHost(event).setOverlayOpen(open)
  })
}

function enableRemoteDebugging(): void {
  const debugArg = process.argv.find((arg) => arg.startsWith('--remote-debugging-port='))
  const envPort = process.env.ELECTRON_REMOTE_DEBUGGING_PORT
  const port = debugArg ? debugArg.split('=')[1] : envPort
  if (port) {
    app.commandLine.appendSwitch('remote-debugging-port', port)
    console.log(`Remote debugging enabled on port ${port}`)
  }
}

enableRemoteDebugging()

app.whenReady().then(async () => {
  try {
    await store.load()
    getSession('default')
    registerIpc()
    await createHost(false)

    // Auto-updater configuration - use autoUpdater which lazy-loads platform-specific updater
    const feedUrl = `https://github.com/an06s/browser-electron/releases`
    autoUpdater.setFeedURL(feedUrl)

    // Log events
    autoUpdater.on('checking-for-update', () => {
      indexLogger.info('Checking for update...')
    })
    autoUpdater.on('update-available', (info) => {
      indexLogger.info('Update available', { info })
    })
    autoUpdater.on('update-not-available', (info) => {
      indexLogger.info('Update not available', { info })
    })
    autoUpdater.on('error', (error) => {
      indexLogger.error('Auto-updater error', undefined, error as Error)
    })
    autoUpdater.on('download-progress', (progressObj) => {
      const logMessage = `Download speed: ${progressObj.bytesPerSecond} b/s - Downloaded ${progressObj.percent}%`
      indexLogger.info(logMessage)
    })

    // Check for update on ready, and also set periodic check
    // Use checkForUpdates() instead of checkForUpdatesAndNotify() to avoid unhandled rejections
    // when no release exists yet on GitHub. Only show notification if update is actually available.
    const checkForUpdates = async () => {
      try {
        const result = await autoUpdater.checkForUpdates()
        // result.updateInfo will be null if no update available
        if (result && result.updateInfo) {
          // Update is available, could trigger notification here if needed
          console.log('Update available, will notify user')
        }
      } catch (error) {
        // Silently handle errors when no release is available (e.g., 404 on latest.yml)
        // The error event handler above will log it
        console.log('No update check possible (likely no release published yet)')
      }
    }
    checkForUpdates()

    // Set periodic update check (every 6 hours)
    setInterval(() => {
      checkForUpdates()
    }, 6 * 60 * 60 * 1000)

    // Periodic tab performance updates (every 5 seconds)
    setInterval(() => {
      for (const host of hosts) {
        try {
          host.updateTabPerformance()
        } catch (error) {
          console.error('Failed to update tab performance:', error)
        }
      }
    }, 5000)
  } catch (error) {
    console.error('Unable to start browser', error)
    app.quit()
  }
})

app.on('before-quit', (event) => {
  if (quitCleanupStarted || !store.settings.clearDataOnExit) return
  event.preventDefault()
  quitCleanupStarted = true
  void (async () => {
    try {
      await store.clearHistory()
      await session.defaultSession.clearStorageData()
      await session.defaultSession.clearCache()
      const persistentBrowserSession = session.fromPartition('persist:browser')
      await persistentBrowserSession.clearStorageData()
      await persistentBrowserSession.clearCache()
    } catch (error) {
      console.error('Unable to clear browser data on exit', error)
    } finally {
      app.quit()
    }
  })()
})

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') app.quit()
})
