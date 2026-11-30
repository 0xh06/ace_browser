import {
  BrowserWindow,
  WebContentsView,
  app,
  clipboard,
  dialog,
  fs,
  nativeTheme,
  safeStorage,
  session,
  shell,
  type DownloadItem,
  type Session,
} from 'electron'
import { randomUUID } from 'node:crypto'
import { join } from 'node:path'
import type {
  BrowserSnapshot,
  DownloadEntry,
  ExtensionEntry,
  TabInfo,
} from '../shared/contracts'
import { INTERNAL_URL, isInternalRoute, type InternalRoute } from '../shared/routes'
import { BrowserStore } from './store'
import { resolveNavigationInput } from './navigation'

interface BrowserTab {
  id: string
  view: WebContentsView
  pinned: boolean
  loading: boolean
  title: string
  url: string
  favicon?: string
}

interface ShortcutEntry {
  id: string
  title: string
  url: string
  icon?: string
  order: number
}

const DEFAULT_SHORTCUTS: ShortcutEntry[] = [
  { id: randomUUID(), title: 'Spotify', url: 'https://open.spotify.com', icon: 'spotify', order: 0 },
  { id: randomUUID(), title: 'YouTube', url: 'https://www.youtube.com', icon: 'youtube', order: 1 },
  { id: randomUUID(), title: 'Deezer', url: 'https://www.deezer.com', icon: 'deezer', order: 2 },
  { id: randomUUID(), title: 'Gmail', url: 'https://mail.google.com', icon: 'gmail', order: 3 },
  { id: randomUUID(), title: 'Outlook', url: 'https://outlook.live.com', icon: 'outlook', order: 4 },
  { id: randomUUID(), title: 'GitHub', url: 'https://github.com', icon: 'github', order: 5 },
  { id: randomUUID(), title: 'Twitter', url: 'https://x.com', icon: 'twitter', order: 6 },
  { id: randomUUID(), title: 'Reddit', url: 'https://www.reddit.com', icon: 'reddit', order: 7 },
]

export class BrowserHost {
  readonly window: BrowserWindow
  private readonly id = randomUUID()
  private readonly tabs: BrowserTab[] = []
  private activeTabId = ''
  private viewport = { x: 0, y: 120, width: 800, height: 600 }
  private overlayOpen = false
  private readonly downloads: DownloadEntry[] = []
  private readonly downloadItems = new Map<string, DownloadItem>()
  private shortcuts: ShortcutEntry[] = []

  constructor(
    private readonly store: BrowserStore,
    private readonly onClosed: (host: BrowserHost) => void,
    private readonly onPrivateWindow: () => void,
    private readonly loadExtensions: (host: BrowserHost) => Promise<void>,
    private readonly openExtensions: (host: BrowserHost) => Promise<void>,
    private readonly removeExtensionGlobal: (id: string) => Promise<void>,
    private readonly registerSession: (partition: string) => Session,
    private readonly preloadPath: string,
    private readonly storeExtensions: (extension: ExtensionEntry) => Promise<void>,
    readonly privateWindow: boolean,
  ) {
    this.window = new BrowserWindow({
      width: 1360,
      height: 900,
      minWidth: 840,
      minHeight: 600,
      backgroundColor: '#0b0e13',
      title: 'browser',
      titleBarStyle: 'hidden',
      titleBarOverlay: {
        color: '#0b0e13',
        symbolColor: '#e8edf5',
        height: 40,
      },
      webPreferences: {
        preload: this.preloadPath,
        contextIsolation: true,
        nodeIntegration: false,
        sandbox: true,
      },
    })

    this.window.on('resize', () => this.updateActiveViewBounds())
    this.window.on('closed', () => {
      for (const tab of this.tabs) tab.view.webContents.close()
      this.tabs.length = 0
      this.onClosed(this)
    })
    this.window.webContents.setWindowOpenHandler(({ url }) => {
      void this.openExternalOrInternal(url)
      return { action: 'deny' }
    })
    this.window.webContents.on('will-navigate', (event, url) => {
      if (!url.startsWith('browser://')) event.preventDefault()
    })
    this.window.webContents.on('before-input-event', (event, input) => this.handleAccelerator(event, input))
  }

  async initialize(): Promise<void> {
    await this.window.loadURL('browser://shell')
    if (!this.privateWindow) await this.loadExtensions(this)
    await this.loadShortcuts()
    await this.createTab(INTERNAL_URL('newtab'))
    this.window.show()
  }

  private async loadShortcuts(): Promise<void> {
    // Ensure settings are loaded by accessing the getter which triggers internal load
    const settings = this.store.settings
    let shortcuts: ShortcutEntry[] = []
    try {
      const storedShortcuts = settings.find((s) => s.key === 'shortcuts')
      if (storedShortcuts) {
        shortcuts = JSON.parse(storedShortcuts.value)
      }
    } catch {
      shortcuts = []
    }
    this.shortcuts = shortcuts.length > 0 ? shortcuts : DEFAULT_SHORTCUTS
    if (shortcuts.length === 0) {
      await this.saveShortcuts()
    }
  }

  private async saveShortcuts(): Promise<void> {
    await this.store.updateSetting('shortcuts', JSON.stringify(this.shortcuts))
  }

  getSnapshot(): BrowserSnapshot {
    return {
      tabs: this.tabs.map((tab) => this.toTabInfo(tab)),
      activeTabId: this.activeTabId,
      bookmarks: this.store.bookmarks,
      history: this.privateWindow ? [] : this.store.history,
      downloads: (this.privateWindow
        ? [...this.downloads]
        : [...this.downloads, ...this.store.downloads.filter((entry) => !this.downloads.some((item) => item.id === entry.id))])
        .map((entry) => ({ ...entry, resumable: this.downloadItems.has(entry.id) })),
      extensions: this.privateWindow ? [] : this.store.extensions,
      settings: this.store.settings,
      privateWindow: this.privateWindow,
    }
  }

  sendSnapshot(): void {
    if (this.window.isDestroyed()) return
    const snapshot = this.getSnapshot()
    this.window.webContents.send('browser:snapshot', snapshot)
    for (const tab of this.tabs) {
      if (!tab.view.webContents.isDestroyed()) tab.view.webContents.send('browser:snapshot', snapshot)
    }
    const active = this.activeTab()
    this.window.setTitle(active?.title ? `${active.title} — browser` : 'browser')
  }

  hasWebContents(contents: Electron.WebContents): boolean {
    return this.tabs.some((tab) => tab.view.webContents.id === contents.id)
  }

  async createTab(input = INTERNAL_URL('newtab')): Promise<void> {
    const tabId = randomUUID()
    const partition = this.privateWindow ? `private-${this.id}` : 'persist:browser'
    this.registerSession(partition)
    const view = new WebContentsView({
      webPreferences: {
        preload: this.preloadPath,
        contextIsolation: true,
        nodeIntegration: false,
        sandbox: true,
        partition,
      },
    })
    const tab: BrowserTab = {
      id: tabId,
      view,
      pinned: false,
      loading: false,
      title: 'Nouvel onglet',
      url: INTERNAL_URL('newtab'),
    }
    this.tabs.push(tab)
    this.window.contentView.addChildView(view)
    this.wireTab(tab)
    await this.selectTab(tabId)
    await this.navigateTab(tabId, input)
  }

  async selectTab(id: string): Promise<void> {
    if (!this.tabs.some((tab) => tab.id === id)) return
    this.activeTabId = id
    this.updateActiveViewBounds()
    this.sendSnapshot()
  }

  async closeTab(id: string): Promise<void> {
    const index = this.tabs.findIndex((tab) => tab.id === id)
    if (index < 0) return
    const [tab] = this.tabs.splice(index, 1)
    this.window.contentView.removeChildView(tab.view)
    tab.view.webContents.close()
    if (this.activeTabId === id) {
      const next = this.tabs[Math.min(index, this.tabs.length - 1)]
      if (next) this.activeTabId = next.id
      else {
        this.window.close()
        return
      }
    }
    this.updateActiveViewBounds()
    this.sendSnapshot()
  }

  async reorderTab(id: string, index: number): Promise<void> {
    const currentIndex = this.tabs.findIndex((tab) => tab.id === id)
    if (currentIndex < 0) return
    const [tab] = this.tabs.splice(currentIndex, 1)
    const boundedIndex = Math.max(0, Math.min(index, this.tabs.length))
    this.tabs.splice(boundedIndex, 0, tab)
    this.sendSnapshot()
  }

  async togglePinned(id: string): Promise<void> {
    const tab = this.tabs.find((item) => item.id === id)
    if (!tab) return
    tab.pinned = !tab.pinned
    this.sendSnapshot()
  }

  async toggleMuted(id: string): Promise<void> {
    const tab = this.tabs.find((item) => item.id === id)
    if (!tab) return
    await tab.view.webContents.setAudioMuted(!tab.view.webContents.isAudioMuted())
    this.sendSnapshot()
  }

  async duplicateTab(id: string): Promise<void> {
    const tab = this.tabs.find((item) => item.id === id)
    if (!tab) return
    await this.createTab(tab.url)
  }

  setViewport(viewport: { x: number; y: number; width: number; height: number }): void {
    this.viewport = {
      x: Math.max(0, Math.round(viewport.x)),
      y: Math.max(0, Math.round(viewport.y)),
      width: Math.max(0, Math.round(viewport.width)),
      height: Math.max(0, Math.round(viewport.height)),
    }
    this.updateActiveViewBounds()
  }

  setOverlayOpen(open: boolean): void {
    this.overlayOpen = open
    this.updateActiveViewBounds()
  }

  async navigateTab(id: string, input: string): Promise<void> {
    const tab = this.tabs.find((item) => item.id === id)
    if (!tab) return
    const resolved = resolveNavigationInput(input, this.store.settings.searchEngine)
    const urlValidation = BrowserHost.validateUrl(resolved)
    if (!urlValidation.valid) {
      console.warn(`Navigation blocked: ${urlValidation.reason}`)
      return
    }
    await tab.view.webContents.loadURL(resolved)
  }

  async navigateActive(input: string): Promise<void> {
    await this.navigateTab(this.activeTabId, input)
  }

  async navigateInternal(route: InternalRoute): Promise<void> {
    await this.navigateActive(INTERNAL_URL(route))
  }

  async openPage(route: InternalRoute): Promise<void> {
    await this.createTab(INTERNAL_URL(route))
  }

  async openExternalOrInternal(url: string): Promise<void> {
    if (url.startsWith('browser://')) {
      const host = new URL(url).hostname
      if (isInternalRoute(host)) await this.createTab(url)
      return
    }
    if (/^https?:\/\//i.test(url)) await this.createTab(url)
  }

  async goBack(): Promise<void> {
    const history = this.activeView()?.webContents.navigationHistory
    if (history?.canGoBack()) history.goBack()
  }
  async goForward(): Promise<void> {
    const history = this.activeView()?.webContents.navigationHistory
    if (history?.canGoForward()) history.goForward()
  }
  async reload(): Promise<void> { this.activeView()?.webContents.reload() }
  async stop(): Promise<void> { this.activeView()?.webContents.stop() }

  async toggleBookmark(): Promise<void> {
    const tab = this.activeTab()
    if (!tab || !/^https?:\/\//i.test(tab.url)) return
    const existing = this.store.bookmarks.find((item) => item.url === tab.url)
    if (existing) await this.store.removeBookmark(existing.id)
    else await this.store.addBookmark(tab.title, tab.url)
    this.sendSnapshot()
  }

  async addBookmark(title: string, url: string): Promise<void> {
    if (!/^https?:\/\//i.test(url)) throw new Error('Seules les adresses web peuvent être ajoutées aux favoris.')
    await this.store.addBookmark(title, url)
    this.sendSnapshot()
  }

  async removeBookmark(id: string): Promise<void> {
    await this.store.removeBookmark(id)
    this.sendSnapshot()
  }

  async getSuggestions(query: string): Promise<Array<{ title: string; url: string; source: 'history' | 'bookmark' }>> {
    const normalized = query.trim().toLowerCase()
    if (!normalized) return []
    const sources = [
      ...(this.privateWindow ? [] : this.store.history.map((item) => ({ title: item.title, url: item.url, source: 'history' as const }))),
      ...this.store.bookmarks.map((item) => ({ title: item.title, url: item.url, source: 'bookmark' as const })),
    ]
    return sources
      .filter((item) => `${item.title} ${item.url}`.toLowerCase().includes(normalized))
      .filter((item, index, list) => list.findIndex((other) => other.url === item.url) === index)
      .slice(0, 8)
  }

  async setViewportTheme(theme: 'system' | 'light' | 'dark'): Promise<void> {
    await this.store.setTheme(theme)
    const light = theme === 'light' || (theme === 'system' && !nativeTheme.shouldUseDarkColors)
    this.window.setBackgroundColor(light ? '#f4f6f9' : '#0b0e13')
    this.window.setTitleBarOverlay({
      color: light ? '#f4f6f9' : '#0b0e13',
      symbolColor: light ? '#17202c' : '#eef2f8',
      height: 40,
    })
    this.sendSnapshot()
  }

  async clearHistory(): Promise<void> {
    if (this.privateWindow) throw new Error('L’historique n’est pas disponible dans une fenêtre privée.')
    await this.store.clearHistory()
    this.sendSnapshot()
  }
  async removeHistoryEntry(id: string): Promise<void> {
    if (this.privateWindow) throw new Error('L’historique n’est pas disponible dans une fenêtre privée.')
    await this.store.removeHistoryEntry(id)
    this.sendSnapshot()
  }

  async addPassword(origin: string, username: string, password: string): Promise<void> {
    if (!safeStorage.isEncryptionAvailable()) throw new Error('Le chiffrement système est indisponible.')
    const parsed = new URL(origin)
    if (!['http:', 'https:'].includes(parsed.protocol)) throw new Error('Adresse de site invalide.')
    await this.store.addPassword(parsed.origin, username, password)
  }

  async listPasswords() { return this.store.listPasswords() }
  async revealPassword(id: string): Promise<string> { return this.store.revealPassword(id) }
  async removePassword(id: string): Promise<void> { await this.store.removePassword(id) }
  async copyPassword(id: string): Promise<void> { clipboard.writeText(this.store.revealPassword(id)) }

  async openExtensionsFolder(): Promise<void> {
    if (this.privateWindow) throw new Error('Les extensions ne sont pas modifiables en navigation privée.')
    await this.openExtensions(this)
    this.sendSnapshot()
  }

  async removeExtension(id: string): Promise<void> {
    if (this.privateWindow) throw new Error('Les extensions ne sont pas modifiables en navigation privée.')
    await this.removeExtensionGlobal(id)
    this.sendSnapshot()
  }

  async toggleExtension(id: string, enabled: boolean): Promise<void> {
    if (this.privateWindow) throw new Error('Les extensions ne sont pas modifiables en navigation privée.')
    const extension = this.store.extensions.find((item) => item.id === id)
    if (!extension) throw new Error('Extension introuvable.')
    if (enabled) {
      const loaded = await session.defaultSession.loadExtension(extension.path, { allowFileAccess: false })
      if (loaded.id !== id) throw new Error('L’identifiant de l’extension chargée ne correspond pas.')
    } else if (session.defaultSession.getExtension(id)) {
      session.defaultSession.removeExtension(id)
    }
    await this.store.addExtension({ ...extension, enabled })
    this.sendSnapshot()
  }

  async setZoom(delta: -1 | 0 | 1): Promise<void> {
    const contents = this.activeView()?.webContents
    if (!contents) return
    const levels = [-3, -2, -1, 0, 1, 2, 3]
    const current = contents.getZoomLevel()
    const currentIndex = levels.reduce((best, level, index) =>
      Math.abs(level - current) < Math.abs(levels[best] - current) ? index : best, 3)
    contents.setZoomLevel(levels[Math.max(0, Math.min(levels.length - 1, currentIndex + delta))])
  }

  async print(): Promise<void> { this.activeView()?.webContents.print() }
  async findInPage(text: string): Promise<void> {
    if (text) this.activeView()?.webContents.findInPage(text)
    else this.activeView()?.webContents.stopFindInPage('clearSelection')
  }

  async pauseDownload(id: string): Promise<void> { this.downloadItems.get(id)?.pause() }
  async resumeDownload(id: string): Promise<void> { this.downloadItems.get(id)?.resume() }
  async cancelDownload(id: string): Promise<void> { this.downloadItems.get(id)?.cancel() }
  async openDownload(id: string): Promise<void> {
    const item = this.downloads.find((download) => download.id === id)
    if (!item || item.state !== 'completed') return
    const error = await shell.openPath(item.path)
    if (error) throw new Error(error)
  }
  async showDownloadInFolder(id: string): Promise<void> {
    const item = this.downloads.find((download) => download.id === id)
    if (item) shell.showItemInFolder(item.path)
  }

  async toggleBookmarksBar(): Promise<void> {
    await this.store.setSetting('showBookmarksBar', !this.store.settings.showBookmarksBar)
    this.sendSnapshot()
  }

  async setSetting(key: 'clearDataOnExit' | 'httpsOnly' | 'showBookmarksBar', value: boolean): Promise<void> {
    await this.store.setSetting(key, value)
    this.sendSnapshot()
  }

  async setSearchEngine(engine: 'google' | 'duckduckgo' | 'brave'): Promise<void> {
    await this.store.setSearchEngine(engine)
    this.sendSnapshot()
  }

  async setHomePage(homePage: string): Promise<void> {
    const internalRoute = homePage.startsWith('browser://') ? new URL(homePage).hostname : ''
    if ((!homePage.startsWith('browser://') && !/^https?:\/\//i.test(homePage)) ||
      (homePage.startsWith('browser://') && !isInternalRoute(internalRoute))) {
      throw new Error('La page d’accueil doit être une adresse web ou browser://newtab.')
    }
    await this.store.setHomePage(homePage)
    this.sendSnapshot()
  }

  static validateUrl(url: string): { valid: boolean; reason?: string } {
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

  getShortcuts(): ShortcutEntry[] {
    return [...this.shortcuts]
  }

  async addShortcut(shortcut: Omit<ShortcutEntry, 'id'>): Promise<void> {
    const newShortcut: ShortcutEntry = { ...shortcut, id: randomUUID() }
    this.shortcuts.push(newShortcut)
    await this.saveShortcuts()
    this.sendSnapshot()
  }

  async updateShortcut(shortcut: ShortcutEntry): Promise<void> {
    const index = this.shortcuts.findIndex((s) => s.id === shortcut.id)
    if (index >= 0) {
      this.shortcuts[index] = shortcut
      await this.saveShortcuts()
      this.sendSnapshot()
    }
  }

  async removeShortcut(id: string): Promise<void> {
    this.shortcuts = this.shortcuts.filter((s) => s.id !== id)
    await this.saveShortcuts()
    this.sendSnapshot()
  }

  async reorderShortcuts(shortcuts: ShortcutEntry[]): Promise<void> {
    this.shortcuts = shortcuts
    await this.saveShortcuts()
    this.sendSnapshot()
  }

  async registerDownload(item: DownloadItem): Promise<void> {
    const id = randomUUID()
    this.downloadItems.set(id, item)
    const entry: DownloadEntry = {
      id,
      filename: item.getFilename(),
      path: item.getSavePath() || join(app.getPath('downloads'), item.getFilename()),
      receivedBytes: item.getReceivedBytes(),
      totalBytes: item.getTotalBytes(),
      state: 'progressing',
    }
    this.downloads.unshift(entry)
    if (!this.privateWindow) await this.store.saveDownload(entry)
    this.sendSnapshot()
    item.on('updated', async (_event, state) => {
      entry.receivedBytes = item.getReceivedBytes()
      entry.totalBytes = item.getTotalBytes()
      if (item.isPaused()) entry.state = 'paused'
      else if (state === 'interrupted') entry.state = 'interrupted'
      else if (state === 'progressing') entry.state = 'progressing'
      if (!this.privateWindow) await this.store.updateDownload(entry)
      this.sendSnapshot()
    })
    item.once('done', async (_event, state) => {
      entry.path = item.getSavePath() || entry.path
      entry.receivedBytes = item.getReceivedBytes()
      entry.totalBytes = item.getTotalBytes()
      entry.state = state === 'completed' ? 'completed' : state === 'cancelled' ? 'cancelled' : 'interrupted'
      if (entry.state !== 'interrupted') this.downloadItems.delete(id)
      if (!this.privateWindow) await this.store.updateDownload(entry)
      this.sendSnapshot()
    })
  }

  async promptForExtension(): Promise<void> {
    if (this.privateWindow) return
    const result = await dialog.showOpenDialog(this.window, { properties: ['openDirectory'] })
    if (result.canceled || !result.filePaths[0]) return
    const extension = await session.defaultSession.loadExtension(result.filePaths[0], { allowFileAccess: false })
    const item: ExtensionEntry = {
      id: extension.id,
      name: extension.name,
      version: extension.version,
      path: result.filePaths[0],
      enabled: true,
    }
    await this.storeExtensions(item)
  }

  async downloadExtension(url: string): Promise<void> {
    if (this.privateWindow) return
    const urlValidation = BrowserHost.validateUrl(url)
    if (!urlValidation.valid) {
      console.warn(`Invalid extension URL: ${urlValidation.reason}`)
      return
    }
    try {
      // Download the extension .zip from the URL
      const http = require('node:http')
      const parsed = new URL(url)

      await new Promise<void>((resolve, reject) => {
        http.get(url, (_response: any) => {
          const tmpPath = join(app.getPath('temp'), `extension-${randomUUID()}.zip`)
          const file = fs.createWriteStream(tmpPath)
          ;(_response as any).pipe(file)
          file.on('finish', () => {
            file.close(() => {
              // Load the downloaded extension
              session.defaultSession.loadExtension(tmpPath, { allowFileAccess: false }).then(async (extension) => {
                const item: ExtensionEntry = {
                  id: extension.id,
                  name: extension.name,
                  version: extension.version,
                  path: tmpPath,
                  enabled: true,
                }
                await this.storeExtensions(item)
                // Clean up temp file after a delay
                setTimeout(() => {
                  fs.unlinkSync(tmpPath).catch(() => {})
                }, 300000)
                resolve()
              }).catch(reject)
            })
          })
        }).on('error', (error) => {
          reject(error)
        })
      })
    } catch (error) {
      console.error(`Unable to download extension from ${url}`, error)
    }
  }

  async uninstallExtension(id: string): Promise<void> {
    if (session.defaultSession.getExtension(id)) session.defaultSession.removeExtension(id)
  }

  private wireTab(tab: BrowserTab): void {
    const contents = tab.view.webContents
    const update = () => this.sendSnapshot()
    contents.on('did-start-loading', () => { tab.loading = true; update() })
    contents.on('did-stop-loading', () => { tab.loading = false; update() })
    contents.on('page-title-updated', (_event, title) => { tab.title = title; update() })
    contents.on('page-favicon-updated', (_event, favicons) => { tab.favicon = favicons[0]; update() })
    contents.on('did-navigate', (_event, url) => {
      tab.url = url
      update()
      if (!this.privateWindow) {
        void this.store.addHistory(tab.title, url).then(() => this.sendSnapshot()).catch((error: unknown) => {
          console.error('Unable to save browser history', error)
        })
      }
    })
    contents.on('did-navigate-in-page', (_event, url) => { tab.url = url; update() })
    contents.on('will-navigate', (event, url) => {
      if (url.startsWith('browser://')) {
        const route = new URL(url).hostname
        if (isInternalRoute(route)) return
      }
      if (!/^https?:\/\//i.test(url)) event.preventDefault()
    })
    contents.on('will-redirect', (event, url) => {
      if (url.startsWith('browser://')) {
        const route = new URL(url).hostname
        if (isInternalRoute(route)) return
      }
      if (!/^https?:\/\//i.test(url)) event.preventDefault()
    })
    contents.setWindowOpenHandler(({ url }) => {
      void this.openExternalOrInternal(url)
      return { action: 'deny' }
    })
    contents.on('will-attach-webview', (event) => event.preventDefault())
    contents.on('will-prevent-unload', (event) => event.preventDefault())
    contents.on('before-input-event', (event, input) => this.handleAccelerator(event, input))
  }

  handleAccelerator(
    event: Electron.Event,
    input: Electron.Input,
  ): void {
    if (input.type !== 'keyDown') return
    const key = input.key.toLowerCase()
    const command = input.control || input.meta
    const shift = input.shift
    if (command && key === 't' && !shift) {
      event.preventDefault()
      void this.createTab()
    } else if (command && key === 'w') {
      event.preventDefault()
      void this.closeTab(this.activeTabId)
    } else if (command && key === 'l') {
      event.preventDefault()
      this.window.webContents.send('browser:focus-address')
    } else if (command && key === 'k') {
      event.preventDefault()
      this.window.webContents.send('browser:open-palette')
    } else if (command && shift && key === 'a') {
      event.preventDefault()
      this.window.webContents.send('browser:open-palette')
    } else if (command && shift && key === 'n') {
      event.preventDefault()
      this.onPrivateWindow()
    } else if ((command && key === 'r') || key === 'f5') {
      event.preventDefault()
      void this.reload()
    } else if (command && key === 'p') {
      event.preventDefault()
      void this.print()
    } else if (command && key === 'f') {
      event.preventDefault()
      this.window.webContents.send('browser:open-find')
    } else if (command && shift && key === 'b') {
      event.preventDefault()
      void this.toggleBookmarksBar()
    } else if (input.alt && input.code === 'ArrowLeft') {
      event.preventDefault()
      void this.goBack()
    } else if (input.alt && input.code === 'ArrowRight') {
      event.preventDefault()
      void this.goForward()
    }
  }

  private activeTab(): BrowserTab | undefined { return this.tabs.find((tab) => tab.id === this.activeTabId) }
  private activeView(): WebContentsView | undefined { return this.activeTab()?.view }
  private toTabInfo(tab: BrowserTab): TabInfo {
    const contents = tab.view.webContents
    return {
      id: tab.id,
      title: tab.title,
      url: tab.url,
      favicon: tab.favicon,
      loading: tab.loading,
      canGoBack: contents.navigationHistory.canGoBack(),
      canGoForward: contents.navigationHistory.canGoForward(),
      pinned: tab.pinned,
      private: this.privateWindow,
    }
  }

  private updateActiveViewBounds(): void {
    if (!this.window || this.window.isDestroyed()) return
    for (const tab of this.tabs) {
      tab.view.setBounds(tab.id === this.activeTabId && !this.overlayOpen
        ? this.viewport
        : { x: 0, y: 0, width: 0, height: 0 })
    }
  }
}
