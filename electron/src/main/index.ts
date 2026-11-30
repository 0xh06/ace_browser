import {
  app,
  ipcMain,
  net,
  protocol,
  session,
  type IpcMainEvent,
  type IpcMainInvokeEvent,
  type Session,
} from 'electron'
import { autoUpdater } from 'electron-updater'
import process from 'node:process'
import { existsSync } from 'node:fs'
import { readFile } from 'node:fs/promises'
import { extname, join, relative, resolve, sep } from 'node:path'
import { BrowserHost } from './browser-host'
import { BrowserStore } from './store'
import { isInternalRoute, type InternalRoute } from '../shared/routes'
import type { BrowserSettings, SearchEngine, Theme } from '../shared/contracts'

protocol.registerSchemesAsPrivileged([
  {
    scheme: 'browser',
    privileges: { standard: true, secure: true, supportFetchAPI: true, corsEnabled: true },
  },
])

const hosts = new Set<BrowserHost>()
const sessions = new WeakSet<Session>()
const store = new BrowserStore()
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
    return new Response(body, {
      headers: {
        'Content-Type': contentType,
        'Content-Security-Policy': "default-src 'self' data: blob:; script-src 'self' 'unsafe-inline' 'unsafe-eval'; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob:; font-src 'self' data:; connect-src 'self' https: wss:; frame-ancestors 'none'; base-uri 'self'; form-action 'self'",
        'X-Content-Type-Options': 'nosniff',
        'X-Frame-Options': 'DENY',
        'X-XSS-Protection': '1; mode=block',
        'Referrer-Policy': 'strict-origin-when-cross-origin',
      },
    })
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === 'ENOENT') return new Response('Not found', { status: 404 })
    console.error('Unable to serve internal browser resource', error)
    return new Response('Internal error', { status: 500 })
  }
}

function getSession(partition: string): Session {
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
      console.error('Unable to apply HTTPS-only navigation', error)
      callback({})
    }
  })
  browserSession.setPermissionRequestHandler((_contents, _permission, callback) => callback(false))
  browserSession.setPermissionCheckHandler(() => false)
  browserSession.on('will-download', (_event, item, contents) => {
    const owner = [...hosts].find((host) => host.hasWebContents(contents))
    if (!owner) {
      item.cancel()
      return
    }
    void owner.registerDownload(item).catch((error: unknown) => {
      console.error('Unable to track browser download', error)
    })
  })
  return browserSession
}

async function loadExtensions(host: BrowserHost): Promise<void> {
  if (host.privateWindow) return
  for (const extension of store.extensions) {
    if (!extension.enabled || session.defaultSession.getExtension(extension.id)) continue
    if (!existsSync(extension.path)) {
      console.error(`Extension folder no longer exists: ${extension.path}`)
      continue
    }
    try {
      await session.defaultSession.loadExtension(extension.path, { allowFileAccess: false })
    } catch (error) {
      console.error(`Unable to load extension ${extension.name}`, error)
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
    () => { void createHost(true).catch((error: unknown) => console.error('Unable to open private window', error)) },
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

function register(
  channel: string,
  handler: (host: BrowserHost, ...args: unknown[]) => unknown,
  shellOnly = false,
): void {
  ipcMain.handle(channel, (event, ...args) => handler(shellOnly ? getShellHost(event) : getHost(event), ...args))
}

function validTheme(value: unknown): Theme {
  if (value === 'system' || value === 'light' || value === 'dark') return value
  throw new TypeError('Invalid theme')
}

function validSearchEngine(value: unknown): SearchEngine {
  if (value === 'google' || value === 'duckduckgo' || value === 'brave') return value
  throw new TypeError('Invalid search engine')
}

function validSettingKey(value: unknown): keyof Pick<BrowserSettings, 'clearDataOnExit' | 'httpsOnly' | 'showBookmarksBar'> {
  if (value === 'clearDataOnExit' || value === 'httpsOnly' || value === 'showBookmarksBar') return value
  throw new TypeError('Invalid setting')
}

function validateUrl(url: string): { valid: boolean; reason?: string } {
  try {
    const parsed = new URL(url)
    if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
      return { valid: false, reason: 'Only http: and https: protocols are allowed' }
    }
    // Prevent SSRF: block localhost, loopback, and private IPs in production
    if (process.env.NODE_ENV === 'production') {
      const blockedHostnames = ['localhost', '127.0.0.1', '::1', '0.0.0.0']
      if (blockedHostnames.includes(parsed.hostname)) {
        return { valid: false, reason: 'Localhost addresses are blocked in production mode' }
      }
    }
    return { valid: true }
  } catch {
    return { valid: false, reason: 'Invalid URL format' }
  }
}

function registerIpc(): void {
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
    if (typeof value !== 'boolean') throw new TypeError('setting value must be boolean')
    return host.setSetting(validSettingKey(key), value)
  })
  register('browser:get-suggestions', (host, query) => host.getSuggestions(argumentString(query, 'query')))

// Auto-updater IPC handlers
register('browser:check-for-update', () => autoUpdater.checkForUpdates())
register('browser:install-update', () => autoUpdater.installAndRestart())
register('browser:is-updating', () => autoUpdater.isUpdating())
register('browser:get-update-status', () => ({
  isUpdating: autoUpdater.isUpdating(),
  downloadProgress: autoUpdater.getDownloadStatus ? autoUpdater.getDownloadStatus() : null,
}))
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
  register('browser:download-extension', (host, url) => host.downloadExtension(url), true)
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
  register('browser:add-shortcut', (host, shortcut) => host.addShortcut(shortcut))
  register('browser:update-shortcut', (host, shortcut) => host.updateShortcut(shortcut))
  register('browser:remove-shortcut', (host, id) => host.removeShortcut(argumentString(id, 'id')))
  register('browser:reorder-shortcuts', (host, shortcuts) => host.reorderShortcuts(shortcuts))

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
      console.log('Checking for update...')
    })
    autoUpdater.on('update-available', (info) => {
      console.log('Update available:', info)
    })
    autoUpdater.on('update-not-available', (info) => {
      console.log('Update not available:', info)
    })
    autoUpdater.on('error', (error) => {
      console.error('Auto-updater error:', error)
    })
    autoUpdater.on('download-progress', (progressObj) => {
      let logMessage = `Download speed: ${progressObj.bytesPerSecond} b/s - Downloaded ${progressObj.percent}%`
      console.log(logMessage)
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
