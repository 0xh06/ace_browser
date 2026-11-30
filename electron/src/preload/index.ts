import { contextBridge, ipcRenderer } from 'electron'
import type { BrowserAPI, BrowserSnapshot, ResourceUsage, ShortcutEntry } from '../shared/contracts'
import { isInternalRoute } from '../shared/routes'

function validateUrl(url: string): { valid: boolean; reason?: string } {
  try {
    const parsed = new URL(url)
    if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
      return { valid: false, reason: 'Only http: and https: protocols are allowed' }
    }
    return { valid: true }
  } catch {
    return { valid: false, reason: 'Invalid URL format' }
  }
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
    isUpdating: () => ipcRenderer.invoke('browser:get-update-status'),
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
    validateUrl,
  }
  contextBridge.exposeInMainWorld('browser', api)
}
