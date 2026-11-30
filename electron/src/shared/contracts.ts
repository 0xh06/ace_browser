import type { InternalRoute } from './routes'

export type Theme = 'system' | 'light' | 'dark'
export type SearchEngine = 'google' | 'duckduckgo' | 'brave'

export interface TabInfo {
  id: string
  title: string
  url: string
  favicon?: string
  loading: boolean
  canGoBack: boolean
  canGoForward: boolean
  pinned: boolean
  private: boolean
}

export interface Bookmark {
  id: string
  title: string
  url: string
}

export interface HistoryEntry {
  id: string
  title: string
  url: string
  visitedAt: number
}

export interface DownloadEntry {
  id: string
  filename: string
  path: string
  receivedBytes: number
  totalBytes: number
  state: 'progressing' | 'paused' | 'completed' | 'cancelled' | 'interrupted'
  resumable?: boolean
}

export interface PasswordEntry {
  id: string
  origin: string
  username: string
  password?: string
  createdAt: number
}

export interface ExtensionEntry {
  id: string
  name: string
  version: string
  path: string
  enabled: boolean
}

export interface BrowserSettings {
  theme: Theme
  searchEngine: SearchEngine
  homePage: string
  showBookmarksBar: boolean
  clearDataOnExit: boolean
  httpsOnly: boolean
}

export interface ResourceUsage {
  cpuPercent: number
  memoryUsed: number
  memoryTotal: number
  timestamp: number
}

export interface ShortcutEntry {
  id: string
  title: string
  url: string
  icon?: string
  order: number
}

export interface BrowserSnapshot {
  tabs: TabInfo[]
  activeTabId: string
  bookmarks: Bookmark[]
  history: HistoryEntry[]
  downloads: DownloadEntry[]
  extensions: ExtensionEntry[]
  settings: BrowserSettings
  privateWindow: boolean
}

export interface BrowserAPI {
  getSnapshot(): Promise<BrowserSnapshot>
  onSnapshot(callback: (snapshot: BrowserSnapshot) => void): () => void
  onFocusAddress(callback: () => void): () => void
  onOpenPalette(callback: () => void): () => void
  onFindInPage(callback: () => void): () => void
  getResources(): Promise<ResourceUsage>
  setViewport(viewport: { x: number; y: number; width: number; height: number }): void
  setOverlayOpen(open: boolean): void
  createTab(url?: string): Promise<void>
  createPrivateWindow(): Promise<void>
  selectTab(id: string): Promise<void>
  closeTab(id: string): Promise<void>
  reorderTab(id: string, index: number): Promise<void>
  togglePinned(id: string): Promise<void>
  navigate(tabId: string, input: string): Promise<void>
  navigateInternal(route: InternalRoute): Promise<void>
  goBack(): Promise<void>
  goForward(): Promise<void>
  reload(): Promise<void>
  stop(): Promise<void>
  toggleBookmark(): Promise<void>
  toggleBookmarksBar(): Promise<void>
  setTheme(theme: Theme): Promise<void>
  setSearchEngine(engine: SearchEngine): Promise<void>
  setHomePage(homePage: string): Promise<void>
  setSetting(key: 'clearDataOnExit' | 'httpsOnly' | 'showBookmarksBar', value: boolean): Promise<void>
  getSuggestions(query: string): Promise<Array<{ title: string; url: string; source: 'history' | 'bookmark' }>>
  openPage(route: InternalRoute): Promise<void>
  clearHistory(): Promise<void>
  removeHistoryEntry(id: string): Promise<void>
  addBookmark(title: string, url: string): Promise<void>
  removeBookmark(id: string): Promise<void>
  addPassword(origin: string, username: string, password: string): Promise<void>
  revealPassword(id: string): Promise<string>
  removePassword(id: string): Promise<void>
  listPasswords(): Promise<PasswordEntry[]>
  copyPassword(id: string): Promise<void>
  openExtensionsFolder(): Promise<void>
  removeExtension(id: string): Promise<void>
  toggleExtension(id: string, enabled: boolean): Promise<void>
  setZoom(delta: -1 | 0 | 1): Promise<void>
  print(): Promise<void>
  findInPage(text: string): Promise<void>
  openDownload(id: string): Promise<void>
  showDownloadInFolder(id: string): Promise<void>
  pauseDownload(id: string): Promise<void>
  resumeDownload(id: string): Promise<void>
  cancelDownload(id: string): Promise<void>
}

export interface BrowserPageAPI {
  readonly route: InternalRoute
}

declare global {
  interface Window {
    browser: BrowserAPI
    browserPage?: BrowserPageAPI
  }
}
