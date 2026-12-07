import { app, safeStorage } from 'electron'
import { randomUUID } from 'node:crypto'
import type {
  Bookmark,
  BrowserSettings,
  DownloadEntry,
  ExtensionEntry,
  HistoryEntry,
  PasswordEntry,
  SearchEngine,
  Theme,
  Density,
  AccentColor,
  TabGroup,
  RecentlyClosedTab,
  ShortcutEntry,
  PermissionType,
  PermissionEntry,
} from '../shared/contracts'
import {
  initializeDatabase,
  bookmarks,
  bookmarkFolders,
  history,
  downloads,
  passwords,
  settings,
  extensions,
  shortcuts,
  tabGroups,
  recentlyClosedTabs,
  oauthTokens,
  syncMetadata,
  permissions,
  vacuum as vacuumDb,
  close as closeDb,
} from './database'

interface StoredPassword {
  id: string
  origin: string
  username: string
  encryptedPassword: string
  createdAt: string
}

let dbInitialized = false

function ensureDbInitialized() {
  if (!dbInitialized) {
    initializeDatabase()
    dbInitialized = true
  }
}

export class BrowserStore {
  private writeQueue: Promise<void> = Promise.resolve()

  async load(): Promise<void> {
    ensureDbInitialized()
    // Load settings to prime the cache
    settings.getAll()
  }

  get settings(): BrowserSettings {
    ensureDbInitialized()
    const settingsRows = settings.getAll()
    const defaults: BrowserSettings = {
      theme: 'system',
      searchEngine: 'google',
      homePage: 'browser://newtab',
      showBookmarksBar: true,
      clearDataOnExit: false,
      httpsOnly: false,
      density: 'normal',
      accentColor: '#3b82f6',
      verticalTabs: false,
      adaptiveToolbar: false,
      focusMode: false,
      readerModeEnabled: true,
      reducedMotion: false,
      highContrast: false,
      sidebarOpen: false,
      sidebarView: 'bookmarks',
      permissions: {},
      ntpBackground: {
        type: 'gradient',
        value: 'linear-gradient(135deg, #1e293b 0%, #0f172a 100%)',
        position: 'center',
        size: 'cover',
      },
    }
    for (const [key, value] of Object.entries(settingsRows)) {
      if (key in defaults) {
        const k = key as keyof BrowserSettings
        if (k === 'theme') defaults[k] = value as Theme
        else if (k === 'searchEngine') defaults[k] = value as SearchEngine
        else if (k === 'homePage') defaults[k] = value
        else if (k === 'density') defaults[k] = value as Density
        else if (k === 'accentColor') defaults[k] = value as AccentColor
        else if (k === 'showBookmarksBar' || k === 'clearDataOnExit' || k === 'httpsOnly' || k === 'verticalTabs' || k === 'adaptiveToolbar' || k === 'focusMode' || k === 'readerModeEnabled' || k === 'reducedMotion' || k === 'highContrast' || k === 'sidebarOpen') {
          defaults[k] = value === 'true'
        } else if (typeof defaults[k] === 'object' && defaults[k] !== null) {
          try {
            defaults[k] = JSON.parse(value)
          } catch {
            // Keep default
          }
        }
      }
    }
    return defaults
  }

  get bookmarks(): Bookmark[] {
    ensureDbInitialized()
    const rows = bookmarks.getAll() as Array<{ id: string; title: string; url: string }>
    return rows.map(row => ({
      id: row.id,
      title: row.title,
      url: row.url,
    }))
  }

  get bookmarkFoldersData() {
    ensureDbInitialized()
    return bookmarkFolders.getAll()
  }

  get history(): HistoryEntry[] {
    ensureDbInitialized()
    const rows = history.getAll() as Array<{ id: string; title: string; url: string; last_visited_at: number }>
    return rows.map(row => ({
      id: row.id,
      title: row.title,
      url: row.url,
      visitedAt: row.last_visited_at,
    }))
  }

  get downloads(): DownloadEntry[] {
    ensureDbInitialized()
    const rows = downloads.getAll() as Array<{ id: string; filename: string; path: string; received_bytes: number; total_bytes: number; state: string; mime_type?: string; referrer?: string }>
    return rows.map(row => ({
      id: row.id,
      filename: row.filename,
      path: row.path,
      receivedBytes: row.received_bytes,
      totalBytes: row.total_bytes,
      state: row.state as DownloadEntry['state'],
      mimeType: row.mime_type,
      referrer: row.referrer,
    }))
  }

  get extensions(): ExtensionEntry[] {
    ensureDbInitialized()
    const rows = extensions.getAll() as Array<{ id: string; name: string; version: string; path: string; enabled: number }>
    return rows.map(row => ({
      id: row.id,
      name: row.name,
      version: row.version,
      path: row.path,
      enabled: row.enabled === 1,
    }))
  }

  get shortcuts(): ShortcutEntry[] {
    ensureDbInitialized()
    const rows = shortcuts.getAll() as Array<{ id: string; title: string; url: string; icon?: string; order_index: number }>
    return rows.map(row => ({
      id: row.id,
      title: row.title,
      url: row.url,
      icon: row.icon,
      orderIndex: row.order_index,
    }))
  }

  get tabGroups(): TabGroup[] {
    ensureDbInitialized()
    const groups = tabGroups.getAll() as Array<{ id: string; title: string; color: string; collapsed: number; tabIds: string[] }>
    return groups.map(row => ({
      id: row.id,
      title: row.title,
      color: row.color,
      collapsed: row.collapsed === 1,
      tabIds: row.tabIds,
    }))
  }

  get recentlyClosedTabs(): RecentlyClosedTab[] {
    ensureDbInitialized()
    const rows = recentlyClosedTabs.getAll() as Array<{ id: string; title: string; url: string; favicon?: string; group_id?: string; closed_at: number }>
    return rows.map(row => ({
      id: row.id,
      title: row.title,
      url: row.url,
      favicon: row.favicon,
      groupId: row.group_id,
      closedAt: row.closed_at,
    }))
  }

  setTheme(theme: Theme): Promise<void> {
    return this.updateSetting('theme', theme)
  }

  setSearchEngine(searchEngine: SearchEngine): Promise<void> {
    return this.updateSetting('searchEngine', searchEngine)
  }

  setHomePage(homePage: string): Promise<void> {
    return this.updateSetting('homePage', homePage)
  }

  setSetting(key: keyof BrowserSettings, value: string | boolean | object): Promise<void> {
    const strValue = typeof value === 'object' ? JSON.stringify(value) : value.toString()
    return this.updateSetting(key, strValue)
  }

  async updateSetting(key: string, value: string): Promise<void> {
    ensureDbInitialized()
    settings.set(key, value)
  }

  async addHistory(title: string, url: string): Promise<void> {
    if (!/^https?:\/\//i.test(url)) return Promise.resolve()
    ensureDbInitialized()
    history.addOrUpdate({
      id: randomUUID(),
      title: title || url,
      url,
    })
  }

  async clearHistory(): Promise<void> {
    ensureDbInitialized()
    history.clear()
  }

  async removeHistoryEntry(id: string): Promise<void> {
    ensureDbInitialized()
    history.remove(id)
  }

  async addBookmark(title: string, url: string, folderId?: string): Promise<void> {
    ensureDbInitialized()
    const existing = bookmarks.getAll().find(item => item.url === url)
    if (existing) return Promise.resolve()
    bookmarks.create({
      id: randomUUID(),
      title: title || url,
      url,
      folder_id: folderId,
      order_index: 0,
    })
  }

  async removeBookmark(id: string): Promise<void> {
    ensureDbInitialized()
    bookmarks.delete(id)
  }

  async updateBookmark(id: string, updates: { title?: string; url?: string; folder_id?: string; order_index?: number }): Promise<void> {
    ensureDbInitialized()
    bookmarks.update(id, updates)
  }

  async reorderBookmarks(updates: { id: string; order_index: number }[]): Promise<void> {
    ensureDbInitialized()
    bookmarks.reorder(updates)
  }

  async moveBookmarksToFolder(bookmarkIds: string[], folderId: string | null): Promise<void> {
    ensureDbInitialized()
    bookmarks.moveToFolder(bookmarkIds, folderId)
  }

  // Bookmark Folders
  async createBookmarkFolder(folder: { id: string; title: string; parent_id?: string; order_index?: number }): Promise<void> {
    ensureDbInitialized()
    bookmarkFolders.create(folder)
  }

  async updateBookmarkFolder(id: string, updates: { title?: string; parent_id?: string; order_index?: number }): Promise<void> {
    ensureDbInitialized()
    bookmarkFolders.update(id, updates)
  }

  async deleteBookmarkFolder(id: string): Promise<void> {
    ensureDbInitialized()
    bookmarkFolders.delete(id)
  }

  async saveDownload(item: DownloadEntry): Promise<void> {
    ensureDbInitialized()
    downloads.create({
      id: item.id,
      filename: item.filename,
      path: item.path,
      total_bytes: item.totalBytes,
      mime_type: item.mimeType,
      referrer: item.referrer,
    })
  }

  async updateDownload(item: DownloadEntry): Promise<void> {
    ensureDbInitialized()
    downloads.updateProgress(item.id, item.receivedBytes)
    downloads.updateState(item.id, item.state)
  }

  async completeDownload(id: string, receivedBytes: number, endTime: number): Promise<void> {
    ensureDbInitialized()
    downloads.updateProgress(id, receivedBytes)
    downloads.updateState(id, 'completed', endTime)
  }

  async removeDownload(id: string): Promise<void> {
    ensureDbInitialized()
    downloads.remove(id)
  }

  async clearCompletedDownloads(): Promise<void> {
    ensureDbInitialized()
    downloads.clearCompleted()
  }

  async addExtension(item: ExtensionEntry): Promise<void> {
    ensureDbInitialized()
    extensions.create({
      id: item.id,
      name: item.name,
      version: item.version,
      path: item.path,
      enabled: item.enabled,
    })
  }

  async updateExtension(id: string, updates: { name?: string; version?: string; path?: string; enabled?: boolean; manifest?: string }): Promise<void> {
    ensureDbInitialized()
    extensions.update(id, updates)
  }

  async removeExtension(id: string): Promise<void> {
    ensureDbInitialized()
    extensions.delete(id)
  }

  async toggleExtension(id: string, enabled: boolean): Promise<void> {
    ensureDbInitialized()
    extensions.toggleEnabled(id, enabled)
  }

  listPasswords(): PasswordEntry[] {
    ensureDbInitialized()
    const rows = passwords.getAll() as Array<{ id: string; origin: string; username: string; created_at: number }>
    return rows.map(row => ({
      id: row.id,
      origin: row.origin,
      username: row.username,
      createdAt: row.created_at,
    }))
  }

  async addPassword(origin: string, username: string, password: string): Promise<void> {
    ensureDbInitialized()
    if (!safeStorage.isEncryptionAvailable()) throw new Error('Le chiffrement système est indisponible.')
    const encryptedPassword = safeStorage.encryptString(password).toString('base64')
    const current = (passwords.getByOrigin(origin) as Array<{ id: string; username: string }>).find(entry => entry.username === username)
    passwords.create({
      id: current?.id ?? randomUUID(),
      origin,
      username,
      password: encryptedPassword,
    })
  }

  revealPassword(id: string): string {
    ensureDbInitialized()
    if (!safeStorage.isEncryptionAvailable()) throw new Error('Le chiffrement système est indisponible.')
    const entry = passwords.get(id) as { password: string } | undefined
    if (!entry) throw new Error('Identifiant introuvable.')
    return safeStorage.decryptString(Buffer.from(entry.password, 'base64'))
  }

  async removePassword(id: string): Promise<void> {
    ensureDbInitialized()
    passwords.delete(id)
  }

  // Shortcuts
  async addShortcut(shortcut: Omit<ShortcutEntry, 'id'>): Promise<void> {
    ensureDbInitialized()
    shortcuts.create({ ...shortcut, id: randomUUID() })
  }

  async updateShortcut(shortcut: ShortcutEntry): Promise<void> {
    ensureDbInitialized()
    shortcuts.updateFull({
      id: shortcut.id,
      title: shortcut.title,
      url: shortcut.url,
      icon: shortcut.icon,
      order_index: shortcut.orderIndex,
    })
  }

  async removeShortcut(id: string): Promise<void> {
    ensureDbInitialized()
    shortcuts.delete(id)
  }

  async reorderShortcuts(shortcutsList: ShortcutEntry[]): Promise<void> {
    ensureDbInitialized()
    shortcuts.reorder(shortcutsList.map((s, i) => ({ id: s.id, order_index: i })))
  }

  // Tab Groups
  async createTabGroup(group: { id: string; title: string; color: string; collapsed?: boolean }): Promise<void> {
    ensureDbInitialized()
    tabGroups.create(group)
  }

  async updateTabGroup(id: string, updates: { title?: string; color?: string; collapsed?: boolean }): Promise<void> {
    ensureDbInitialized()
    tabGroups.update(id, updates)
  }

  async deleteTabGroup(id: string): Promise<void> {
    ensureDbInitialized()
    tabGroups.delete(id)
  }

  async addTabToGroup(groupId: string, tabId: string, orderIndex: number): Promise<void> {
    ensureDbInitialized()
    tabGroups.addTab(groupId, tabId, orderIndex)
  }

  async removeTabFromGroup(tabId: string): Promise<void> {
    ensureDbInitialized()
    tabGroups.removeTab(tabId)
  }

  async reorderTabsInGroup(groupId: string, updates: { tabId: string; order_index: number }[]): Promise<void> {
    ensureDbInitialized()
    tabGroups.reorderTabs(groupId, updates)
  }

  async setTabGroupCollapsed(groupId: string, collapsed: boolean): Promise<void> {
    ensureDbInitialized()
    tabGroups.setCollapsed(groupId, collapsed)
  }

  // Recently Closed Tabs
  async addRecentlyClosedTab(tab: RecentlyClosedTab): Promise<void> {
    ensureDbInitialized()
    recentlyClosedTabs.add(tab)
  }

  async removeRecentlyClosedTab(id: string): Promise<void> {
    ensureDbInitialized()
    recentlyClosedTabs.remove(id)
  }

  async clearRecentlyClosedTabs(): Promise<void> {
    ensureDbInitialized()
    recentlyClosedTabs.clear()
  }

  // OAuth Tokens
  async getOAuthToken(provider: string): Promise<any> {
    ensureDbInitialized()
    return oauthTokens.getByProvider(provider)
  }

  async getAllOAuthTokens(): Promise<any[]> {
    ensureDbInitialized()
    return oauthTokens.getAll()
  }

  async setOAuthToken(token: { id: string; provider: string; access_token: string; refresh_token?: string; expires_at?: number; scope?: string; user_id?: string; user_email?: string; user_name?: string; user_picture?: string }): Promise<void> {
    ensureDbInitialized()
    oauthTokens.create(token)
  }

  async updateOAuthToken(id: string, updates: { access_token?: string; refresh_token?: string; expires_at?: number; scope?: string; user_id?: string; user_email?: string; user_name?: string; user_picture?: string }): Promise<void> {
    ensureDbInitialized()
    oauthTokens.update(id, updates)
  }

  async removeOAuthToken(provider: string): Promise<void> {
    ensureDbInitialized()
    oauthTokens.delete(provider)
  }

  async clearAllOAuthTokens(): Promise<void> {
    ensureDbInitialized()
    oauthTokens.deleteAll()
  }

  // Sync Metadata
  async getSyncMetadata(key: string): Promise<string | undefined> {
    ensureDbInitialized()
    return syncMetadata.get(key)
  }

  async getAllSyncMetadata(): Promise<Record<string, string>> {
    ensureDbInitialized()
    return syncMetadata.getAll()
  }

  async setSyncMetadata(key: string, value: string): Promise<void> {
    ensureDbInitialized()
    syncMetadata.set(key, value)
  }

  async removeSyncMetadata(key: string): Promise<void> {
    ensureDbInitialized()
    syncMetadata.delete(key)
  }

  // Permissions
  async getPermissionPreferences(origin: string): Promise<Record<PermissionType, 'ask' | 'allow' | 'block'>> {
    ensureDbInitialized()
    const rows = permissions.getByOrigin(origin) as Array<{ permission: string; granted: number }>
    const prefs: Record<PermissionType, 'ask' | 'allow' | 'block'> = {
      'media': 'ask',
      'geolocation': 'ask',
      'notifications': 'ask',
      'clipboard-read': 'ask',
      'clipboard-sanitized-write': 'ask',
    }
    for (const row of rows) {
      if (row.permission in prefs) {
        prefs[row.permission as PermissionType] = row.granted ? 'allow' : 'block'
      }
    }
    return prefs
  }

  getPermissionPreference(origin: string, permission: PermissionType): 'ask' | 'allow' | 'block' {
    ensureDbInitialized()
    const row = permissions.get(origin, permission) as { granted: number } | undefined
    if (!row) return 'ask'
    return row.granted ? 'allow' : 'block'
  }

  async setPermissionPreference(origin: string, permission: PermissionType, value: 'ask' | 'allow' | 'block'): Promise<void> {
    ensureDbInitialized()
    if (value === 'ask') {
      permissions.delete(origin, permission)
    } else {
      permissions.set(origin, permission, value === 'allow')
    }
  }

  async clearPermissionPreferences(origin: string): Promise<void> {
    ensureDbInitialized()
    permissions.delete(origin)
  }

  // Database maintenance
  vacuum(): void {
    ensureDbInitialized()
    vacuumDb()
  }

  close(): void {
    closeDb()
  }
}

// Export singleton instance
export const browserStore = new BrowserStore()