import {
  BrowserWindow,
  WebContentsView,
  app,
  clipboard,
  dialog,
  nativeTheme,
  net,
  safeStorage,
  session,
  shell,
  type DownloadItem,
  type Session,
  type SystemMemoryInfo,
  type WebContents,
  type IpcMainEvent,
} from 'electron'
import * as fs from 'node:fs'
import { randomUUID } from 'node:crypto'
import { join } from 'node:path'
import type {
  BrowserSnapshot,
  BrowserSettings,
  DownloadEntry,
  ExtensionEntry,
  TabInfo,
  TabGroup,
  TabPerformance,
  RecentlyClosedTab,
  ScreenshotOptions,
  PermissionType,
} from '../shared/contracts'
import { INTERNAL_URL, isInternalRoute, type InternalRoute } from '../shared/routes'
import { validateUrl } from '../shared/url-validation'
import { browserHostLogger, extensionLogger, oauthLogger, syncLogger } from '../shared/logger'
import type { BrowserStore } from './store-sqlite'
import { resolveNavigationInput } from './navigation'

interface V8StatsData {
  jsHeapUsed: number
  jsHeapTotal: number
}

type V8StatsListener = (event: Electron.IpcMainEvent, data: V8StatsData) => void

interface BrowserTab {
  id: string
  view: WebContentsView
  pinned: boolean
  loading: boolean
  title: string
  url: string
  favicon?: string
  groupId?: string
  audioState?: 'playing' | 'muted' | 'none'
  muted?: boolean
}

interface ShortcutEntry {
  id: string
  title: string
  url: string
  icon?: string
  orderIndex: number
}

const DEFAULT_SHORTCUTS: ShortcutEntry[] = [
  { id: randomUUID(), title: 'Spotify', url: 'https://open.spotify.com', icon: 'spotify', orderIndex: 0 },
  { id: randomUUID(), title: 'YouTube', url: 'https://www.youtube.com', icon: 'youtube', orderIndex: 1 },
  { id: randomUUID(), title: 'Deezer', url: 'https://www.deezer.com', icon: 'deezer', orderIndex: 2 },
  { id: randomUUID(), title: 'Gmail', url: 'https://mail.google.com', icon: 'gmail', orderIndex: 3 },
  { id: randomUUID(), title: 'Outlook', url: 'https://outlook.live.com', icon: 'outlook', orderIndex: 4 },
  { id: randomUUID(), title: 'GitHub', url: 'https://github.com', icon: 'github', orderIndex: 5 },
  { id: randomUUID(), title: 'Twitter', url: 'https://x.com', icon: 'twitter', orderIndex: 6 },
  { id: randomUUID(), title: 'Reddit', url: 'https://www.reddit.com', icon: 'reddit', orderIndex: 7 },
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
  private tabGroups: TabGroup[] = []
  private recentlyClosedTabs: RecentlyClosedTab[] = []
  private sidebarOpen = false
  private sidebarView: 'bookmarks' | 'history' | 'extensions' | 'downloads' | 'ai' = 'bookmarks'
  private splitViewTabId: string | null = null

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
      // settings is a BrowserSettings object, check for shortcuts property
      const storedShortcuts = (settings as unknown as Record<string, unknown>).shortcuts
      if (storedShortcuts && typeof storedShortcuts === 'string') {
        shortcuts = JSON.parse(storedShortcuts)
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
      tabGroups: this.tabGroups,
      sidebarOpen: this.sidebarOpen,
      sidebarView: this.sidebarView,
      recentlyClosedTabs: this.getRecentlyClosedTabs(),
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
    const urlValidation = validateUrl(resolved)
    if (!urlValidation.valid) {
      browserHostLogger.warn(`Navigation blocked: ${urlValidation.reason}`)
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

  async setSetting(key: keyof BrowserSettings, value: boolean | string | object): Promise<void> {
    await this.store.setSetting(key, value)
    this.sendSnapshot()
  }

  async requestPermission(origin: string, permission: PermissionType): Promise<'granted' | 'denied'> {
    return this.store.getPermissionPreferences(origin).then(prefs => prefs[permission] === 'allow' ? 'granted' : 'denied')
  }

  async checkPermission(origin: string, permission: PermissionType): Promise<'granted' | 'denied' | 'ask'> {
    const preference = (await this.store.getPermissionPreferences(origin))[permission]
    if (preference === 'allow') return 'granted'
    if (preference === 'block') return 'denied'
    return 'ask'
  }

  async setPermissionPreference(origin: string, permission: PermissionType, value: 'ask' | 'allow' | 'block'): Promise<void> {
    await this.store.setPermissionPreference(origin, permission, value)
  }

  async getPermissionPreferences(origin: string): Promise<Record<PermissionType, 'ask' | 'allow' | 'block'>> {
    return this.store.getPermissionPreferences(origin)
  }

  async clearPermissionPreferences(origin: string): Promise<void> {
    await this.store.clearPermissionPreferences(origin)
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

  // Sidebar methods
  async toggleSidebar(): Promise<void> {
    this.sidebarOpen = !this.sidebarOpen
    this.sendSnapshot()
  }

  async setSidebarView(view: 'bookmarks' | 'history' | 'extensions' | 'downloads' | 'ai'): Promise<void> {
    this.sidebarView = view
    this.sendSnapshot()
  }

  getSidebarState(): { open: boolean; view: 'bookmarks' | 'history' | 'extensions' | 'downloads' | 'ai' } {
    return { open: this.sidebarOpen, view: this.sidebarView }
  }

  // Tab Group methods
  async createTabGroup(title: string, color: string): Promise<void> {
    const group: TabGroup = {
      id: randomUUID(),
      title,
      color,
      collapsed: false,
      tabIds: [],
    }
    this.tabGroups.push(group)
    this.sendSnapshot()
  }

  async addTabToGroup(tabId: string, groupId: string): Promise<void> {
    const tab = this.tabs.find(t => t.id === tabId)
    const group = this.tabGroups.find(g => g.id === groupId)
    if (!tab || !group) return

    // Remove from any existing group
    for (const g of this.tabGroups) {
      g.tabIds = g.tabIds.filter(id => id !== tabId)
    }

    group.tabIds.push(tabId)
    tab.groupId = groupId
    this.sendSnapshot()
  }

  async removeTabFromGroup(tabId: string): Promise<void> {
    const tab = this.tabs.find(t => t.id === tabId)
    if (!tab || !tab.groupId) return

    const group = this.tabGroups.find(g => g.id === tab.groupId)
    if (group) {
      group.tabIds = group.tabIds.filter(id => id !== tabId)
    }
    tab.groupId = undefined
    this.sendSnapshot()
  }

  async toggleTabGroup(groupId: string): Promise<void> {
    const group = this.tabGroups.find(g => g.id === groupId)
    if (group) {
      group.collapsed = !group.collapsed
      this.sendSnapshot()
    }
  }

  async deleteTabGroup(groupId: string): Promise<void> {
    const groupIndex = this.tabGroups.findIndex(g => g.id === groupId)
    if (groupIndex >= 0) {
      // Remove groupId from all tabs in this group
      for (const tab of this.tabs) {
        if (tab.groupId === groupId) {
          tab.groupId = undefined
        }
      }
      this.tabGroups.splice(groupIndex, 1)
      this.sendSnapshot()
    }
  }

  async renameTabGroup(groupId: string, title: string): Promise<void> {
    const group = this.tabGroups.find(g => g.id === groupId)
    if (group) {
      group.title = title
      this.sendSnapshot()
    }
  }

  getTabGroups(): TabGroup[] {
    return [...this.tabGroups]
  }

  // Tab Search
  async searchTabs(query: string): Promise<TabInfo[]> {
    const normalized = query.trim().toLowerCase()
    if (!normalized) return this.tabs.map(tab => this.toTabInfo(tab))

    return this.tabs
      .filter(tab =>
        tab.title.toLowerCase().includes(normalized) ||
        tab.url.toLowerCase().includes(normalized)
      )
      .map(tab => this.toTabInfo(tab))
  }

  // Reader Mode
  async enableReaderMode(): Promise<void> {
    const tab = this.activeTab()
    if (!tab) return
    await tab.view.webContents.send('reader-mode:enable')
  }

  async disableReaderMode(): Promise<void> {
    const tab = this.activeTab()
    if (!tab) return
    await tab.view.webContents.send('reader-mode:disable')
  }

  // Screenshot
  async takeScreenshot(options: ScreenshotOptions): Promise<string | null> {
    const tab = this.activeTab()
    if (!tab) return null

    try {
      if (options.type === 'visible') {
        const image = await tab.view.webContents.capturePage()
        return image.toDataURL()
      } else if (options.type === 'region' && options.rect) {
        const image = await tab.view.webContents.capturePage(options.rect)
        return image.toDataURL()
      } else if (options.type === 'fullpage') {
        // For fullpage, we'd need to inject script to scroll and stitch
        const image = await tab.view.webContents.capturePage()
        return image.toDataURL()
      }
    } catch (error) {
      browserHostLogger.error('Screenshot failed', undefined, error as Error)
    }
    return null
  }

  // Tab Performance
  private tabPerformanceCache = new Map<string, { jsHeapUsed: number; jsHeapTotal: number; timestamp: number }>()

  async getTabPerformance(): Promise<TabPerformance[]> {
    const results: TabPerformance[] = []
    // Get system memory info once
    const sysMem = process.getSystemMemoryInfo?.() as { total: number; free: number; swapTotal: number; swapFree: number } | undefined

    for (const tab of this.tabs) {
      try {
        // Request V8 stats from the tab's renderer process
        const v8Stats = await new Promise<V8StatsData | null>((resolve) => {
          if (tab.view.webContents.isDestroyed()) {
            resolve(null)
            return
          }
          let handle: ReturnType<typeof setTimeout> | null = setTimeout(() => resolve(null), 200)
          const listener: V8StatsListener = (_event: IpcMainEvent, data: V8StatsData) => {
            if (handle) {
              clearTimeout(handle)
              handle = null
            }
            // Cast to work with Electron's event emitter types
            (tab.view.webContents as unknown as { removeListener: (event: string, listener: V8StatsListener) => unknown }).removeListener('v8-stats', listener)
            resolve(data)
          }
          // Use on() instead of once() to avoid MaxListenersExceededWarning
          // TypeScript doesn't know about custom events, so we cast
          (tab.view.webContents as unknown as { on: (event: string, listener: V8StatsListener) => unknown }).on('v8-stats', listener)
          tab.view.webContents.send('get-v8-stats')
        })

        // Cache the V8 stats
        if (v8Stats) {
          this.tabPerformanceCache.set(tab.id, { ...v8Stats, timestamp: Date.now() })
        }

        const cached = this.tabPerformanceCache.get(tab.id) ?? { jsHeapUsed: 0, jsHeapTotal: 0, timestamp: 0 }

        // Estimate memory usage per tab using V8 heap
        const memoryUsage = cached.jsHeapUsed > 0 ? cached.jsHeapUsed : (sysMem?.total ?? 0)

        results.push({
          tabId: tab.id,
          url: tab.url,
          title: tab.title,
          memoryUsage: Math.round(memoryUsage / 1024 / 1024 * 10) / 10, // MB with 1 decimal
          cpuUsage: 0, // CPU per-tab not directly available, could estimate from process.cpuUsage delta
          networkRequests: 0, // Would need network monitoring
          jsHeapUsed: cached.jsHeapUsed,
          jsHeapTotal: cached.jsHeapTotal,
        })
      } catch (error: unknown) {
        browserHostLogger.error(`Failed to get performance for tab ${tab.id}`, undefined, error as Error)
        results.push({
          tabId: tab.id,
          url: tab.url,
          title: tab.title,
          memoryUsage: 0,
          cpuUsage: 0,
          networkRequests: 0,
          jsHeapUsed: 0,
          jsHeapTotal: 0,
        })
      }
    }
    return results
  }

  // Call this periodically to update performance cache
  updateTabPerformance(): void {
    for (const tab of this.tabs) {
      if (!tab.view.webContents.isDestroyed()) {
        tab.view.webContents.send('get-v8-stats')
      }
    }
  }

  // Split View
  async splitView(tabId: string): Promise<void> {
    const tab = this.tabs.find(t => t.id === tabId)
    if (!tab) return

    // Create a new tab with the same URL for split view
    const newTabId = randomUUID()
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

    const newTab: BrowserTab = {
      id: newTabId,
      view,
      pinned: false,
      loading: false,
      title: tab.title,
      url: tab.url,
    }

    this.tabs.push(newTab)
    this.window.contentView.addChildView(view)
    this.wireTab(newTab)
    this.splitViewTabId = newTabId
    await this.selectTab(newTabId)
    await this.navigateTab(newTabId, tab.url)
    this.sendSnapshot()
  }

  async closeSplitView(): Promise<void> {
    if (this.splitViewTabId) {
      await this.closeTab(this.splitViewTabId)
      this.splitViewTabId = null
    }
  }

  // Tab Deduplication
  async deduplicateTabs(): Promise<number> {
    const seen = new Set<string>()
    let closed = 0
    const toClose: string[] = []

    for (const tab of this.tabs) {
      const normalizedUrl = this.normalizeUrl(tab.url)
      if (seen.has(normalizedUrl)) {
        toClose.push(tab.id)
      } else {
        seen.add(normalizedUrl)
      }
    }

    for (const id of toClose) {
      await this.closeTab(id)
      closed++
    }

    return closed
  }

  private normalizeUrl(url: string): string {
    try {
      const parsed = new URL(url)
      // Remove fragment and trailing slash for comparison
      return `${parsed.protocol}//${parsed.host}${parsed.pathname.replace(/\/$/, '')}`
    } catch {
      return url
    }
  }

  // Recently Closed Tabs
  async reopenClosedTab(tabData: RecentlyClosedTab): Promise<void> {
    await this.createTab(tabData.url)
    this.recentlyClosedTabs = this.recentlyClosedTabs.filter(t => t.id !== tabData.id)
    this.sendSnapshot()
  }

  async clearRecentlyClosed(): Promise<void> {
    this.recentlyClosedTabs = []
    this.sendSnapshot()
  }

  // Sidebar
  async openSidebar(view?: 'bookmarks' | 'history' | 'extensions' | 'downloads' | 'ai'): Promise<void> {
    this.sidebarOpen = true
    if (view) this.sidebarView = view
    this.sendSnapshot()
  }

  // Auto-updater
  async getUpdateStatus(): Promise<{ isUpdating: boolean; downloadPercent?: number } | null> {
    const { autoUpdater } = await import('electron-updater')
    try {
      const result = await autoUpdater.checkForUpdates()
      return {
        isUpdating: !!result?.updateInfo,
        downloadPercent: result?.updateInfo ? 0 : undefined,
      }
    } catch {
      return { isUpdating: false, downloadPercent: undefined }
    }
  }

  getRecentlyClosedTabs(): RecentlyClosedTab[] {
    return [...this.recentlyClosedTabs].sort((a, b) => b.closedAt - a.closedAt)
  }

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
      groupId: tab.groupId,
      audioState: tab.audioState,
      muted: tab.muted,
    }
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
    const urlValidation = validateUrl(url)
    if (!urlValidation.valid) {
      extensionLogger.warn(`Invalid extension URL: ${urlValidation.reason}`)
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
                  try {
                    fs.unlinkSync(tmpPath)
                  } catch {}
                }, 300000)
                resolve()
              }).catch(reject)
            })
          })
        }).on('error', (error: unknown) => {
          reject(error)
        })
      })
    } catch (error: unknown) {
      extensionLogger.error(`Unable to download extension from ${url}`, undefined, error as Error)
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
          browserHostLogger.error('Unable to save browser history', undefined, error as Error)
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

  private updateActiveViewBounds(): void {
    if (!this.window || this.window.isDestroyed()) return
    for (const tab of this.tabs) {
      tab.view.setBounds(tab.id === this.activeTabId && !this.overlayOpen
        ? this.viewport
        : { x: 0, y: 0, width: 0, height: 0 })
    }
  }

  // ============================================================
  // OAuth / Google Sign-in
  // ============================================================

  // Google OAuth configuration
  private readonly GOOGLE_CLIENT_ID = process.env.GOOGLE_CLIENT_ID || ''
  private readonly GOOGLE_CLIENT_SECRET = process.env.GOOGLE_CLIENT_SECRET || ''
  private readonly GOOGLE_REDIRECT_URI = 'https://oauth.browser.local/callback'
  private readonly OAUTH_STATE_KEY = 'oauth_state'

  private generateOAuthState(): string {
    return randomUUID()
  }

  async initiateOAuth(): Promise<{ authUrl: string; state: string }> {
    if (!this.GOOGLE_CLIENT_ID) {
      throw new Error('Google Client ID not configured. Set GOOGLE_CLIENT_ID environment variable.')
    }

    const state = this.generateOAuthState()
    // Store state for validation
    await this.store.setSyncMetadata(this.OAUTH_STATE_KEY, state)

    const scopes = [
      'openid',
      'email',
      'profile',
      'https://www.googleapis.com/auth/userinfo.email',
      'https://www.googleapis.com/auth/userinfo.profile',
    ].join(' ')

    const params = new URLSearchParams({
      client_id: this.GOOGLE_CLIENT_ID,
      redirect_uri: this.GOOGLE_REDIRECT_URI,
      response_type: 'code',
      scope: scopes,
      state,
      access_type: 'offline',
      prompt: 'consent',
    })

    const authUrl = `https://accounts.google.com/o/oauth2/v2/auth?${params.toString()}`

    return { authUrl, state }
  }

  async getOAuthAuthUrl(): Promise<string> {
    const { authUrl } = await this.initiateOAuth()
    return authUrl
  }

  async handleOAuthCallback(code: string, state: string): Promise<void> {
    // Validate state to prevent CSRF
    const storedState = await this.store.getSyncMetadata(this.OAUTH_STATE_KEY)
    if (!storedState || storedState !== state) {
      throw new Error('Invalid OAuth state. Possible CSRF attack.')
    }

    // Exchange authorization code for tokens
    const tokenUrl = 'https://oauth2.googleapis.com/token'
    const params = new URLSearchParams({
      code,
      client_id: this.GOOGLE_CLIENT_ID,
      client_secret: this.GOOGLE_CLIENT_SECRET,
      redirect_uri: this.GOOGLE_REDIRECT_URI,
      grant_type: 'authorization_code',
    })

    const response = await net.fetch(tokenUrl, {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: params.toString(),
    })

    if (!response.ok) {
      const error = await response.text()
      throw new Error(`Token exchange failed: ${error}`)
    }

    const tokenData = await response.json() as {
      access_token: string
      refresh_token?: string
      expires_in: number
      scope: string
      id_token?: string
    }

    // Decode ID token to get user info
    let userInfo: { sub: string; email: string; name: string; picture?: string } | null = null
    if (tokenData.id_token) {
      try {
        const payload = JSON.parse(Buffer.from(tokenData.id_token.split('.')[1], 'base64').toString())
        userInfo = {
          sub: payload.sub,
          email: payload.email,
          name: payload.name,
          picture: payload.picture,
        }
      } catch (e) {
        oauthLogger.warn('Failed to parse ID token', undefined, e as Error)
      }
    }

    // Store OAuth token
    const expiresAt = Date.now() + (tokenData.expires_in * 1000)
    const oauthToken = {
      id: randomUUID(),
      provider: 'google',
      access_token: tokenData.access_token,
      refresh_token: tokenData.refresh_token,
      expires_at: expiresAt,
      scope: tokenData.scope,
      user_id: userInfo?.sub,
      user_email: userInfo?.email,
      user_name: userInfo?.name,
      user_picture: userInfo?.picture,
    }

    await this.store.setOAuthToken(oauthToken)

    // Clear the state
    await this.store.removeSyncMetadata(this.OAUTH_STATE_KEY)

    // Start sync if not already running
    await this.startSync()

    // Notify renderer of successful sign-in
    this.sendSnapshot()
  }

  async refreshOAuthToken(provider: string): Promise<void> {
    if (provider !== 'google') throw new Error('Unsupported provider')

    const token = await this.store.getOAuthToken(provider)
    if (!token || !token.refresh_token) {
      throw new Error('No refresh token available')
    }

    const tokenUrl = 'https://oauth2.googleapis.com/token'
    const params = new URLSearchParams({
      client_id: this.GOOGLE_CLIENT_ID,
      client_secret: this.GOOGLE_CLIENT_SECRET,
      refresh_token: token.refresh_token,
      grant_type: 'refresh_token',
    })

    const response = await net.fetch(tokenUrl, {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: params.toString(),
    })

    if (!response.ok) {
      const error = await response.text()
      throw new Error(`Token refresh failed: ${error}`)
    }

    const tokenData = await response.json() as {
      access_token: string
      expires_in: number
      scope: string
    }

    const expiresAt = Date.now() + (tokenData.expires_in * 1000)
    await this.store.updateOAuthToken(token.id, {
      access_token: tokenData.access_token,
      expires_at: expiresAt,
      scope: tokenData.scope,
    })
  }

  async revokeOAuthToken(provider: string): Promise<void> {
    const token = await this.store.getOAuthToken(provider)
    if (!token) return

    // Revoke with Google
    if (token.access_token) {
      try {
        await net.fetch(`https://oauth2.googleapis.com/revoke?token=${token.access_token}`, {
          method: 'POST',
        })
      } catch (error) {
        oauthLogger.warn('Failed to revoke token with Google', undefined, error as Error)
      }
    }

    // Remove local token
    await this.store.removeOAuthToken(provider)

    // Stop sync
    await this.stopSync()

    this.sendSnapshot()
  }

  async getOAuthTokenStatus(provider: string): Promise<{ signedIn: boolean; user?: { email: string; name: string; picture?: string }; expiresAt?: number }> {
    const token = await this.store.getOAuthToken(provider)
    if (!token || !token.access_token) {
      return { signedIn: false }
    }

    // Check if token is expired
    if (token.expires_at && token.expires_at < Date.now()) {
      try {
        await this.refreshOAuthToken(provider)
        const refreshed = await this.store.getOAuthToken(provider)
        return {
          signedIn: true,
          user: refreshed ? {
            email: refreshed.user_email || '',
            name: refreshed.user_name || '',
            picture: refreshed.user_picture,
          } : undefined,
          expiresAt: refreshed?.expires_at,
        }
      } catch (error) {
        oauthLogger.error('Failed to refresh expired token', undefined, error as Error)
        return { signedIn: false }
      }
    }

    return {
      signedIn: true,
      user: {
        email: token.user_email || '',
        name: token.user_name || '',
        picture: token.user_picture,
      },
      expiresAt: token.expires_at,
    }
  }

  // ============================================================
  // Sync Engine
  // ============================================================

  private syncInterval: ReturnType<typeof setTimeout> | null = null
  private readonly SYNC_INTERVAL_MS = 5 * 60 * 1000 // 5 minutes
  private syncInProgress = false
  private syncStatus: 'idle' | 'syncing' | 'error' | 'offline' = 'idle'
  private lastSyncError: string | null = null

  async startSync(): Promise<void> {
    const token = await this.store.getOAuthToken('google')
    if (!token || !token.access_token) {
      this.syncStatus = 'offline'
      return
    }

    this.syncStatus = 'idle'
    this.lastSyncError = null

    // Run initial sync
    await this.syncNow()

    // Set up periodic sync
    if (this.syncInterval) clearInterval(this.syncInterval)
    this.syncInterval = setInterval(() => {
      this.syncNow().catch(error => {
        syncLogger.error('Periodic sync failed', undefined, error as Error)
        this.syncStatus = 'error'
        this.lastSyncError = error.message
      })
    }, this.SYNC_INTERVAL_MS)
  }

  async stopSync(): Promise<void> {
    if (this.syncInterval) {
      clearInterval(this.syncInterval)
      this.syncInterval = null
    }
    this.syncStatus = 'offline'
    this.lastSyncError = null
  }

  async getSyncStatus(): Promise<{
    status: 'idle' | 'syncing' | 'error' | 'offline'
    lastSync?: number
    lastError?: string | null
    pendingChanges?: number
  }> {
    const lastSync = await this.store.getSyncMetadata('last_sync_time')
    const pendingChanges = await this.countPendingChanges()

    return {
      status: this.syncStatus,
      lastSync: lastSync ? parseInt(lastSync) : undefined,
      lastError: this.lastSyncError,
      pendingChanges,
    }
  }

  async syncNow(types?: string[]): Promise<void> {
    if (this.syncInProgress) return
    if (this.syncStatus === 'offline') {
      throw new Error('Sync is offline. Sign in first.')
    }

    this.syncInProgress = true
    this.syncStatus = 'syncing'
    this.lastSyncError = null
    this.sendSnapshot()

    try {
      // Get current sync metadata (last sync timestamps for each data type)
      const metadata = await this.store.getAllSyncMetadata()
      const lastSyncTimes: Record<string, number> = {}
      for (const [key, value] of Object.entries(metadata)) {
        if (key.startsWith('last_sync_')) {
          lastSyncTimes[key.replace('last_sync_', '')] = parseInt(value)
        }
      }

      const syncTypes = types || ['bookmarks', 'history', 'passwords', 'settings', 'extensions', 'shortcuts', 'tabGroups']

      for (const type of syncTypes) {
        if (!syncTypes.includes(type)) continue
        await this.syncDataType(type, lastSyncTimes[type] || 0)
      }

      // Update last sync time
      const now = Date.now()
      await this.store.setSyncMetadata('last_sync_time', now.toString())
      for (const type of syncTypes) {
        await this.store.setSyncMetadata(`last_sync_${type}`, now.toString())
      }

      this.syncStatus = 'idle'
    } catch (error) {
      this.syncStatus = 'error'
      this.lastSyncError = error instanceof Error ? error.message : 'Unknown sync error'
      syncLogger.error('Sync failed', undefined, error as Error)
    } finally {
      this.syncInProgress = false
      this.sendSnapshot()
    }
  }

  private async syncDataType(type: string, since: number): Promise<void> {
    const token = await this.store.getOAuthToken('google')
    if (!token || !token.access_token) throw new Error('Not authenticated')

    const baseUrl = 'https://www.googleapis.com/browser/v1/sync'
    // Note: This is a mock sync endpoint. In production, you'd use your own backend
    // or the Chrome Sync API (which requires Chrome extension)

    // For now, we'll simulate sync by storing local data with timestamps
    // In a real implementation, this would push/pull from a sync server
    syncLogger.info(`Syncing ${type} since ${since}`)
  }

  private async countPendingChanges(): Promise<number> {
    // Count local changes since last sync
    const metadata = await this.store.getAllSyncMetadata()
    const lastSync = metadata.last_sync_time ? parseInt(metadata.last_sync_time) : 0

    if (!lastSync) return 0

    let count = 0
    // Check each data type for changes
    // Note: Bookmark interface doesn't have updated_at, would need to query DB directly
    // For now, count history entries since last sync
    const history = this.store.history
    count += history.filter(h => h.visitedAt > lastSync).length

    return count
  }

  // Force token refresh on access
  async ensureValidToken(provider: string): Promise<string | null> {
    const token = await this.store.getOAuthToken(provider)
    if (!token || !token.access_token) return null

    if (token.expires_at && token.expires_at < Date.now() + 60000) { // Expires within 1 minute
      await this.refreshOAuthToken(provider)
      const refreshed = await this.store.getOAuthToken(provider)
      return refreshed?.access_token || null
    }

    return token.access_token
  }
}
