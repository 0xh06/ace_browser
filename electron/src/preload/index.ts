import { contextBridge, ipcRenderer } from 'electron'
import type { BrowserAPI, BrowserSnapshot, ShortcutEntry, RecentlyClosedTab, ScreenshotOptions, PermissionType } from '../shared/contracts'
import { isInternalRoute } from '../shared/routes'
import { validateUrl } from '../shared/url-validation'

// OAuth Token type
interface OAuthToken {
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

const route = location.protocol === 'browser:' ? location.hostname : ''

if (isInternalRoute(route)) {
  const api: BrowserAPI = {
    getSnapshot: () => ipcRenderer.invoke('browser:get-snapshot'),
    onSnapshot(callback) {
      const listener = (_event: Electron.IpcRendererEvent, snapshot: BrowserSnapshot) => callback(snapshot)
      ipcRenderer.on('browser:snapshot', listener)
      return () => ipcRenderer.removeListener('browser:snapshot', listener)
    },
    onFocusAddress(callback) {
      const listener = () => callback()
      ipcRenderer.on('browser:focus-address', listener)
      return () => ipcRenderer.removeListener('browser:focus-address', listener)
    },
    onOpenPalette(callback) {
      const listener = () => callback()
      ipcRenderer.on('browser:open-palette', listener)
      return () => ipcRenderer.removeListener('browser:open-palette', listener)
    },
    onFindInPage(callback) {
      const listener = () => callback()
      ipcRenderer.on('browser:open-find', listener)
      return () => ipcRenderer.removeListener('browser:open-find', listener)
    },
    setViewport: (viewport) => ipcRenderer.send('browser:set-viewport', viewport),
    setOverlayOpen: (open) => ipcRenderer.send('browser:set-overlay-open', open),
    createTab: (url) => ipcRenderer.invoke('browser:create-tab', url),
    createPrivateWindow: () => ipcRenderer.invoke('browser:create-private-window'),
    selectTab: (id) => ipcRenderer.invoke('browser:select-tab', id),
    closeTab: (id) => ipcRenderer.invoke('browser:close-tab', id),
    reorderTab: (id, index) => ipcRenderer.invoke('browser:reorder-tab', id, index),
    togglePinned: (id) => ipcRenderer.invoke('browser:toggle-pinned', id),
    toggleMuted: (id) => ipcRenderer.invoke('browser:toggle-muted', id),
    duplicateTab: (id) => ipcRenderer.invoke('browser:duplicate-tab', id),
    navigate: (tabId, input) => ipcRenderer.invoke('browser:navigate', tabId, input),
    navigateInternal: (route) => ipcRenderer.invoke('browser:navigate-internal', route),
    goBack: () => ipcRenderer.invoke('browser:go-back'),
    goForward: () => ipcRenderer.invoke('browser:go-forward'),
    reload: () => ipcRenderer.invoke('browser:reload'),
    stop: () => ipcRenderer.invoke('browser:stop'),
    toggleBookmark: () => ipcRenderer.invoke('browser:toggle-bookmark'),
    toggleBookmarksBar: () => ipcRenderer.invoke('browser:toggle-bookmarks-bar'),
    setTheme: (theme) => ipcRenderer.invoke('browser:set-theme', theme),
    setSearchEngine: (engine) => ipcRenderer.invoke('browser:set-search-engine', engine),
    setHomePage: (homePage) => ipcRenderer.invoke('browser:set-home-page', homePage),
    setSetting: (key, value) => ipcRenderer.invoke('browser:set-setting', key, value),
    getSuggestions: (query) => ipcRenderer.invoke('browser:get-suggestions', query),
    openPage: (page) => ipcRenderer.invoke('browser:open-page', page),
    clearHistory: () => ipcRenderer.invoke('browser:clear-history'),
    removeHistoryEntry: (id) => ipcRenderer.invoke('browser:remove-history-entry', id),
    addBookmark: (title, url) => ipcRenderer.invoke('browser:add-bookmark', title, url),
    removeBookmark: (id) => ipcRenderer.invoke('browser:remove-bookmark', id),
    addPassword: (origin, username, password) =>
      ipcRenderer.invoke('browser:add-password', origin, username, password),
    revealPassword: (id) => ipcRenderer.invoke('browser:reveal-password', id),
    removePassword: (id) => ipcRenderer.invoke('browser:remove-password', id),
    listPasswords: () => ipcRenderer.invoke('browser:list-passwords'),
    copyPassword: (id) => ipcRenderer.invoke('browser:copy-password', id),
    openExtensionsFolder: () => ipcRenderer.invoke('browser:open-extensions'),
    downloadExtension: (url: string) => ipcRenderer.invoke('browser:download-extension', url),
    removeExtension: (id) => ipcRenderer.invoke('browser:remove-extension', id),
    checkForUpdate: () => ipcRenderer.invoke('browser:check-for-update'),
    installUpdate: () => ipcRenderer.invoke('browser:install-update'),
    getUpdateStatus: () => ipcRenderer.invoke('browser:get-update-status'),
    toggleExtension: (id, enabled) => ipcRenderer.invoke('browser:toggle-extension', id, enabled),
    setZoom: (delta) => ipcRenderer.invoke('browser:set-zoom', delta),
    print: () => ipcRenderer.invoke('browser:print'),
    findInPage: (text) => ipcRenderer.invoke('browser:find-in-page', text),
    openDownload: (id) => ipcRenderer.invoke('browser:open-download', id),
    showDownloadInFolder: (id) => ipcRenderer.invoke('browser:show-download', id),
    pauseDownload: (id) => ipcRenderer.invoke('browser:pause-download', id),
    resumeDownload: (id) => ipcRenderer.invoke('browser:resume-download', id),
    cancelDownload: (id) => ipcRenderer.invoke('browser:cancel-download', id),
    getResources: () => ipcRenderer.invoke('browser:get-resources'),
    getShortcuts: () => ipcRenderer.invoke('browser:get-shortcuts'),
    addShortcut: (shortcut: Omit<ShortcutEntry, 'id'>) => ipcRenderer.invoke('browser:add-shortcut', shortcut),
    updateShortcut: (shortcut: ShortcutEntry) => ipcRenderer.invoke('browser:update-shortcut', shortcut),
    removeShortcut: (id: string) => ipcRenderer.invoke('browser:remove-shortcut', id),
    reorderShortcuts: (shortcuts: ShortcutEntry[]) => ipcRenderer.invoke('browser:reorder-shortcuts', shortcuts),
    // Sidebar
    toggleSidebar: () => ipcRenderer.invoke('browser:toggle-sidebar'),
    setSidebarView: (view: 'bookmarks' | 'history' | 'extensions' | 'downloads' | 'ai') => ipcRenderer.invoke('browser:set-sidebar-view', view),
    openSidebar: (view?: 'bookmarks' | 'history' | 'extensions' | 'downloads' | 'ai') => ipcRenderer.invoke('browser:open-sidebar', view),
    // Tab Groups
    createTabGroup: (title: string, color: string) => ipcRenderer.invoke('browser:create-tab-group', title, color),
    addTabToGroup: (tabId: string, groupId: string) => ipcRenderer.invoke('browser:add-tab-to-group', tabId, groupId),
    removeTabFromGroup: (tabId: string) => ipcRenderer.invoke('browser:remove-tab-from-group', tabId),
    toggleTabGroup: (groupId: string) => ipcRenderer.invoke('browser:toggle-tab-group', groupId),
    deleteTabGroup: (groupId: string) => ipcRenderer.invoke('browser:delete-tab-group', groupId),
    renameTabGroup: (groupId: string, title: string) => ipcRenderer.invoke('browser:rename-tab-group', groupId, title),
    // Tab Search
    searchTabs: (query: string) => ipcRenderer.invoke('browser:search-tabs', query),
    // Reader Mode
    enableReaderMode: () => ipcRenderer.invoke('browser:enable-reader-mode'),
    disableReaderMode: () => ipcRenderer.invoke('browser:disable-reader-mode'),
    // Screenshot
    takeScreenshot: (options: ScreenshotOptions) => ipcRenderer.invoke('browser:take-screenshot', options),
    // Tab Performance
    getTabPerformance: () => ipcRenderer.invoke('browser:get-tab-performance'),
    // Split View
    splitView: (tabId: string) => ipcRenderer.invoke('browser:split-view', tabId),
    closeSplitView: () => ipcRenderer.invoke('browser:close-split-view'),
    // Tab Deduplication
    deduplicateTabs: () => ipcRenderer.invoke('browser:deduplicate-tabs'),
    // Recently Closed Tabs
    clearRecentlyClosed: () => ipcRenderer.invoke('browser:clear-recently-closed'),
    reopenClosedTab: (tabData: RecentlyClosedTab) => ipcRenderer.invoke('browser:reopen-closed-tab', tabData),
    // OAuth / Google Sign-in
    oauthGetToken: (provider: string) => ipcRenderer.invoke('browser:oauth-get-token', provider),
    oauthGetAllTokens: () => ipcRenderer.invoke('browser:oauth-get-all-tokens'),
    oauthSetToken: (token: OAuthToken) => ipcRenderer.invoke('browser:oauth-set-token', token),
    oauthUpdateToken: (id: string, updates: Partial<OAuthToken>) => ipcRenderer.invoke('browser:oauth-update-token', id, updates),
    oauthRemoveToken: (provider: string) => ipcRenderer.invoke('browser:oauth-remove-token', provider),
    oauthClearAllTokens: () => ipcRenderer.invoke('browser:oauth-clear-all-tokens'),
    // Sync Metadata
    syncGetMetadata: (key: string) => ipcRenderer.invoke('browser:sync-get-metadata', key),
    syncGetAllMetadata: () => ipcRenderer.invoke('browser:sync-get-all-metadata'),
    syncSetMetadata: (key: string, value: string) => ipcRenderer.invoke('browser:sync-set-metadata', key, value),
    syncRemoveMetadata: (key: string) => ipcRenderer.invoke('browser:sync-remove-metadata', key),
    validateUrl: (url: string) => validateUrl(url, true),
    // Permissions
    requestPermission: (origin: string, permission: PermissionType) =>
      ipcRenderer.invoke('browser:request-permission', origin, permission),
    checkPermission: (origin: string, permission: PermissionType) =>
      ipcRenderer.invoke('browser:check-permission', origin, permission),
    setPermissionPreference: (origin: string, permission: PermissionType, value: 'ask' | 'allow' | 'block') =>
      ipcRenderer.invoke('browser:set-permission-preference', origin, permission, value),
    getPermissionPreferences: (origin: string) =>
      ipcRenderer.invoke('browser:get-permission-preferences', origin),
    clearPermissionPreferences: (origin: string) =>
      ipcRenderer.invoke('browser:clear-permission-preferences', origin),
  }
  contextBridge.exposeInMainWorld('browser', api)

  // Listen for V8 stats requests from main process
  ipcRenderer.setMaxListeners(20)
  ipcRenderer.on('get-v8-stats', () => {
    const perf = performance as Performance & { memory?: { usedJSHeapSize: number; totalJSHeapSize: number } }
    if (perf.memory) {
      ipcRenderer.send('v8-stats', {
        jsHeapUsed: perf.memory.usedJSHeapSize,
        jsHeapTotal: perf.memory.totalJSHeapSize,
      })
    } else {
      ipcRenderer.send('v8-stats', { jsHeapUsed: 0, jsHeapTotal: 0 })
    }
  })
}
