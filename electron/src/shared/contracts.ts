import type { InternalRoute } from './routes'

export type Theme = 'system' | 'light' | 'dark'
export type SearchEngine = 'google' | 'duckduckgo' | 'brave'

export type Density = 'normal' | 'compact' | 'touch'
export type AccentColor = string
export type TabGroupId = string

export type PermissionType = 'media' | 'geolocation' | 'notifications' | 'clipboard-read' | 'clipboard-sanitized-write'

export interface PermissionEntry {
  id: string
  origin: string
  permission: PermissionType
  granted: boolean
  createdAt: number
  updatedAt: number
}

export interface ScreenshotOptions {
  type: 'region' | 'fullpage' | 'visible'
  rect?: { x: number; y: number; width: number; height: number }
}

export interface TabPerformance {
  tabId: string
  url: string
  title: string
  memoryUsage: number
  cpuUsage: number
  networkRequests: number
  jsHeapUsed: number
  jsHeapTotal: number
}

export interface RecentlyClosedTab {
  id: string
  title: string
  url: string
  groupId?: TabGroupId
  closedAt: number
}

export interface TabGroup {
  id: TabGroupId
  title: string
  color: string
  collapsed: boolean
  tabIds: string[]
}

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
  groupId?: TabGroupId
  audioState?: 'playing' | 'muted' | 'none'
  muted?: boolean
}

export interface OAuthToken {
  id: string
  provider: string
  access_token: string
  refresh_token?: string
  expires_at?: number
  scope?: string
  user_id?: string
  user_email?: string
  user_name?: string
  user_picture?: string
}

export interface SyncMetadata {
  key: string
  value: string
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
  mimeType?: string
  referrer?: string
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
  density: Density
  accentColor: AccentColor
  verticalTabs: boolean
  adaptiveToolbar: boolean
  focusMode: boolean
  readerModeEnabled: boolean
  reducedMotion: boolean
  highContrast: boolean
  sidebarOpen: boolean
  sidebarView: 'bookmarks' | 'history' | 'extensions' | 'downloads' | 'ai'
  ntpBackground: {
    type: 'unsplash' | 'solid' | 'gradient' | 'custom'
    value: string
    position?: string
    size?: string
  }
  // Permission preferences per origin
  permissions: Record<string, Record<PermissionType, 'ask' | 'allow' | 'block'>>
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
  orderIndex: number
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
  tabGroups?: TabGroup[]
  sidebarOpen?: boolean
  sidebarView?: 'bookmarks' | 'history' | 'extensions' | 'downloads' | 'ai'
  recentlyClosedTabs?: RecentlyClosedTab[]
  syncEnabled?: boolean
  lastSyncTime?: number
  pendingChanges?: number
}

export type BrowserStateProps = {
  snapshot: BrowserSnapshot | undefined
  error: string
  setError: (error: string) => void
  run: (action: Promise<unknown>) => Promise<boolean>
  runWithState: (action: Promise<unknown>, stateUpdate: () => void) => Promise<boolean>
  sidebarOpen: boolean
  setSidebarOpen: (open: boolean) => void
  sidebarView: 'bookmarks' | 'history' | 'extensions' | 'downloads' | 'ai'
  setSidebarView: (view: 'bookmarks' | 'history' | 'extensions' | 'downloads' | 'ai') => void
  tabGroups: TabGroup[]
  setTabGroups: (groups: TabGroup[]) => void
  tabSearchOpen: boolean
  setTabSearchOpen: (open: boolean) => void
  tabSearchQuery: string
  setTabSearchQuery: (query: string) => void
  tabSearchResults: TabInfo[]
  setTabSearchResults: (results: TabInfo[]) => void
  readerModeActive: boolean
  setReaderModeActive: (active: boolean) => void
  focusModeActive: boolean
  setFocusModeActive: (active: boolean) => void
  recentlyClosedTabs: RecentlyClosedTab[]
  setRecentlyClosedTabs: (tabs: RecentlyClosedTab[]) => void
  splitViewActive: boolean
  setSplitViewActive: (active: boolean) => void
  splitViewTabId: string | null
  setSplitViewTabId: (id: string | null) => void
  tabPerformance: TabPerformance[]
  setTabPerformance: (performance: TabPerformance[]) => void
  shortcutsHintOpen: boolean
  setShortcutsHintOpen: (open: boolean) => void
}

export type NtpBackground = {
  type: 'unsplash' | 'solid' | 'gradient' | 'custom'
  value: string
  position?: string
  size?: string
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
  toggleMuted(id: string): Promise<void>
  duplicateTab(id: string): Promise<void>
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
  setSetting(key: 'clearDataOnExit' | 'httpsOnly' | 'showBookmarksBar' | 'density' | 'accentColor' | 'verticalTabs' | 'adaptiveToolbar' | 'focusMode' | 'readerModeEnabled' | 'reducedMotion' | 'highContrast' | 'sidebarOpen' | 'sidebarView' | 'ntpBackground', value: boolean | string | object): Promise<void>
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
  getShortcuts(): Promise<ShortcutEntry[]>
  addShortcut(shortcut: Omit<ShortcutEntry, 'id'>): Promise<void>
  updateShortcut(shortcut: ShortcutEntry): Promise<void>
  removeShortcut(id: string): Promise<void>
  reorderShortcuts(shortcuts: ShortcutEntry[]): Promise<void>
  // Sidebar
  toggleSidebar(): Promise<void>
  setSidebarView(view: 'bookmarks' | 'history' | 'extensions' | 'downloads' | 'ai'): Promise<void>
  // Tab Groups
  createTabGroup(title: string, color: string): Promise<void>
  addTabToGroup(tabId: string, groupId: string): Promise<void>
  removeTabFromGroup(tabId: string): Promise<void>
  toggleTabGroup(groupId: string): Promise<void>
  deleteTabGroup(groupId: string): Promise<void>
  renameTabGroup(groupId: string, title: string): Promise<void>
  // Tab Search
  searchTabs(query: string): Promise<TabInfo[]>
  // Reader Mode
  enableReaderMode(): Promise<void>
  disableReaderMode(): Promise<void>
  // Screenshot
  takeScreenshot(options: ScreenshotOptions): Promise<string | null>
  // Tab Performance
  getTabPerformance(): Promise<TabPerformance[]>
  // Split View
  splitView(tabId: string): Promise<void>
  closeSplitView(): Promise<void>
  // Tab Deduplication
  deduplicateTabs(): Promise<number>
  // Recently Closed Tabs
  clearRecentlyClosed(): Promise<void>
  reopenClosedTab(tabData: RecentlyClosedTab): Promise<void>
  // OAuth / Google Sign-in
  oauthGetToken(provider: string): Promise<OAuthToken | null>
  oauthGetAllTokens(): Promise<OAuthToken[]>
  oauthSetToken(token: OAuthToken): Promise<void>
  oauthUpdateToken(id: string, updates: Partial<OAuthToken>): Promise<void>
  oauthRemoveToken(provider: string): Promise<void>
  oauthClearAllTokens(): Promise<void>
  // Sync Metadata
  syncGetMetadata(key: string): Promise<string | undefined>
  syncGetAllMetadata(): Promise<Record<string, string>>
  syncSetMetadata(key: string, value: string): Promise<void>
  syncRemoveMetadata(key: string): Promise<void>
  // Extension download
  downloadExtension(url: string): Promise<void>
  // Auto-updater
  checkForUpdate(): Promise<{ isUpdating: boolean; downloadPercent?: number; version?: string } | null>
  installUpdate(): Promise<void>
  getUpdateStatus(): Promise<{ isUpdating: boolean; downloadPercent?: number } | null>
  // Sidebar
  openSidebar(view?: 'bookmarks' | 'history' | 'extensions' | 'downloads' | 'ai'): Promise<void>
  // Screenshot
  takeScreenshot(options: ScreenshotOptions): Promise<string | null>
  validateUrl: (url: string) => { valid: boolean; reason?: string }
  // Permissions
  requestPermission(origin: string, permission: PermissionType): Promise<'granted' | 'denied'>
  checkPermission(origin: string, permission: PermissionType): Promise<'granted' | 'denied' | 'ask'>
  setPermissionPreference(origin: string, permission: PermissionType, value: 'ask' | 'allow' | 'block'): Promise<void>
  getPermissionPreferences(origin: string): Promise<Record<PermissionType, 'ask' | 'allow' | 'block'>>
  clearPermissionPreferences(origin: string): Promise<void>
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
