import { app, safeStorage } from 'electron'
import { randomUUID } from 'node:crypto'
import { migrateFromJson, browserStore, type BookmarkRow, type HistoryRow, type DownloadRow, type PasswordRow, type SettingRow, type ExtensionRow } from './storage/tsv-store'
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
  OAuthToken,
  SyncMetadata,
} from '../shared/contracts'

interface StoredPassword {
  id: string
  origin: string
  username: string
  encryptedPassword: string
  createdAt: string
}

export class BrowserStore {
  private writeQueue: Promise<void> = Promise.resolve()

  async load(): Promise<void> {
    await migrateFromJson()
    await Promise.all([
      browserStore.bookmarksStore.load(),
      browserStore.historyStore.load(),
      browserStore.downloadsStore.load(),
      browserStore.passwordsStore.load(),
      browserStore.settingsStore.load(),
      browserStore.extensionsStore.load(),
    ])
  }

  async getSettings(): Promise<BrowserSettings> {
    const settingsRows = await browserStore.settingsStore.load()
    const settings: BrowserSettings = {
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
    for (const row of settingsRows) {
      const key = row.key as keyof BrowserSettings
      if (key in settings) {
        const value = row.value
        // Handle ntpBackground object first (before boolean check)
        if (key === 'ntpBackground') {
          try {
            settings[key] = JSON.parse(value)
          } catch {
            // Keep default
          }
        }
        // Handle boolean settings
        else if (typeof settings[key] === 'boolean' ||
                 key === 'showBookmarksBar' || key === 'clearDataOnExit' ||
                 key === 'httpsOnly' || key === 'verticalTabs' ||
                 key === 'adaptiveToolbar' || key === 'focusMode' ||
                 key === 'readerModeEnabled' || key === 'reducedMotion' ||
                 key === 'highContrast' || key === 'sidebarOpen') {
          (settings[key] as boolean) = value === 'true'
        }
        // Handle string enum settings
        else if (key === 'theme') settings[key] = value as Theme
        else if (key === 'searchEngine') settings[key] = value as SearchEngine
        else if (key === 'density') settings[key] = value as Density
        else if (key === 'accentColor') settings[key] = value as AccentColor
        else if (key === 'homePage') settings[key] = value
        else if (key === 'sidebarView') settings[key] = value as BrowserSettings['sidebarView']
      }
    }
    return settings
  }

  async getBookmarks(): Promise<Bookmark[]> {
    const rows = await browserStore.bookmarksStore.load()
    return rows.map(row => ({
      id: row.id,
      title: row.title,
      url: row.url,
    }))
  }

  async getHistory(): Promise<HistoryEntry[]> {
    const rows = await browserStore.historyStore.load()
    return rows.map(row => ({
      id: row.id,
      title: row.title,
      url: row.url,
      visitedAt: parseInt(row.visitedAt, 10),
    }))
  }

  async getDownloads(): Promise<DownloadEntry[]> {
    const rows = await browserStore.downloadsStore.load()
    return rows.map(row => ({
      id: row.id,
      filename: row.filename,
      path: row.path,
      receivedBytes: parseInt(row.receivedBytes, 10),
      totalBytes: parseInt(row.totalBytes, 10),
      state: row.state as DownloadEntry['state'],
    }))
  }

  async getExtensions(): Promise<ExtensionEntry[]> {
    const rows = await browserStore.extensionsStore.load()
    return rows.map(row => ({
      id: row.id,
      name: row.name,
      version: row.version,
      path: row.path,
      enabled: row.enabled === 'true',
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

  setSetting(key: 'clearDataOnExit' | 'httpsOnly' | 'showBookmarksBar', value: boolean): Promise<void> {
    return this.updateSetting(key, value.toString())
  }

  async updateSetting(key: string, value: string): Promise<void> {
    const settings = await this.getSettings()
    const existing = await browserStore.settingsStore.find(key)
    if (existing) {
      await browserStore.settingsStore.update(key, { value })
    } else {
      await browserStore.settingsStore.add({ key, value })
    }
  }

  async addHistory(title: string, url: string): Promise<void> {
    if (!/^https?:\/\//i.test(url)) return Promise.resolve()
    await browserStore.historyStore.add({
      title: title || url,
      url,
      visitedAt: Date.now().toString(),
    })
  }

  async clearHistory(): Promise<void> {
    await browserStore.historyStore.clear()
  }

  async removeHistoryEntry(id: string): Promise<void> {
    await browserStore.historyStore.remove(id)
  }

  async addBookmark(title: string, url: string): Promise<void> {
    if (browserStore.bookmarksStore.cache?.some(item => item.url === url)) return Promise.resolve()
    await browserStore.bookmarksStore.add({
      title: title || url,
      url,
      createdAt: Date.now().toString(),
    })
  }

  async removeBookmark(id: string): Promise<void> {
    await browserStore.bookmarksStore.remove(id)
  }

  async saveDownload(item: DownloadEntry): Promise<void> {
    const rows = browserStore.downloadsStore.cache || []
    const filtered = rows.filter(entry => entry.id !== item.id)
    await browserStore.downloadsStore.save([
      {
        id: item.id,
        filename: item.filename,
        path: item.path,
        receivedBytes: item.receivedBytes.toString(),
        totalBytes: item.totalBytes.toString(),
        state: item.state,
        createdAt: Date.now().toString(),
      },
      ...filtered.map(entry => ({
        id: entry.id,
        filename: entry.filename,
        path: entry.path,
        receivedBytes: entry.receivedBytes,
        totalBytes: entry.totalBytes,
        state: entry.state,
        createdAt: entry.createdAt,
      })),
    ].slice(0, 200))
  }

  async updateDownload(item: DownloadEntry): Promise<void> {
    const rows = browserStore.downloadsStore.cache || []
    const updated = rows.map(entry => entry.id === item.id
      ? {
          id: item.id,
          filename: item.filename,
          path: item.path,
          receivedBytes: item.receivedBytes.toString(),
          totalBytes: item.totalBytes.toString(),
          state: item.state,
          createdAt: entry.createdAt,
        }
      : entry)
    await browserStore.downloadsStore.save(updated)
  }

  async addExtension(item: ExtensionEntry): Promise<void> {
    const rows = browserStore.extensionsStore.cache || []
    const filtered = rows.filter(entry => entry.id !== item.id)
    await browserStore.extensionsStore.save([
      {
        id: item.id,
        name: item.name,
        version: item.version,
        path: item.path,
        enabled: item.enabled.toString(),
      },
      ...filtered,
    ])
  }

  async removeExtension(id: string): Promise<void> {
    await browserStore.extensionsStore.remove(id)
  }

  listPasswords(): PasswordEntry[] {
    const rows = browserStore.passwordsStore.cache || []
    return rows.map(({ id, origin, username, createdAt }) => ({
      id,
      origin,
      username,
      createdAt: parseInt(createdAt, 10),
    }))
  }

  async addPassword(origin: string, username: string, password: string): Promise<void> {
    if (!safeStorage.isEncryptionAvailable()) throw new Error('Le chiffrement système est indisponible.')
    const encryptedPassword = safeStorage.encryptString(password).toString('base64')
    const current = browserStore.passwordsStore.cache?.find(entry => entry.origin === origin && entry.username === username)
    const item: StoredPassword = {
      id: current?.id ?? randomUUID(),
      origin,
      username,
      encryptedPassword,
      createdAt: current?.createdAt ?? Date.now().toString(),
    }
    const rows = browserStore.passwordsStore.cache || []
    const filtered = rows.filter(entry => entry.id !== item.id)
    await browserStore.passwordsStore.save([item, ...filtered])
  }

  revealPassword(id: string): string {
    if (!safeStorage.isEncryptionAvailable()) throw new Error('Le chiffrement système est indisponible.')
    const entry = browserStore.passwordsStore.cache?.find(item => item.id === id)
    if (!entry) throw new Error('Identifiant introuvable.')
    return safeStorage.decryptString(Buffer.from(entry.encryptedPassword, 'base64'))
  }

  async removePassword(id: string): Promise<void> {
    await browserStore.passwordsStore.remove(id)
  }

  // OAuth Token methods
  async setOAuthToken(token: OAuthToken): Promise<void> {
    const { oauthTokens } = await import('./database')
    const existing = oauthTokens.getByProvider(token.provider) as { id: string; provider: string; access_token: string; refresh_token?: string; expires_at?: number; scope?: string; user_id?: string; user_email?: string; user_name?: string; user_picture?: string } | undefined
    if (existing) {
      oauthTokens.update(existing.id, {
        access_token: token.access_token,
        refresh_token: token.refresh_token,
        expires_at: token.expires_at,
        scope: token.scope,
        user_id: token.user_id,
        user_email: token.user_email,
        user_name: token.user_name,
        user_picture: token.user_picture,
      })
    } else {
      oauthTokens.create({ ...token, id: token.id || randomUUID() })
    }
  }

  async updateOAuthToken(id: string, updates: Partial<OAuthToken>): Promise<void> {
    const { oauthTokens } = await import('./database')
    oauthTokens.update(id, updates)
  }

  async removeOAuthToken(provider: string): Promise<void> {
    const { oauthTokens } = await import('./database')
    oauthTokens.delete(provider)
  }

  async getOAuthToken(provider: string): Promise<OAuthToken | null> {
    const { oauthTokens } = await import('./database')
    const result = oauthTokens.getByProvider(provider) as { id: string; provider: string; access_token: string; refresh_token?: string; expires_at?: number; scope?: string; user_id?: string; user_email?: string; user_name?: string; user_picture?: string } | undefined
    return result || null
  }

  async getAllOAuthTokens(): Promise<OAuthToken[]> {
    const { oauthTokens } = await import('./database')
    return oauthTokens.getAll() as OAuthToken[]
  }

  async clearAllOAuthTokens(): Promise<void> {
    const { oauthTokens } = await import('./database')
    oauthTokens.deleteAll()
  }

  // Sync Metadata methods
  async setSyncMetadata(key: string, value: string): Promise<void> {
    const { syncMetadata } = await import('./database')
    syncMetadata.set(key, value)
  }

  async getSyncMetadata(key: string): Promise<string | undefined> {
    const { syncMetadata } = await import('./database')
    return syncMetadata.get(key)
  }

  async getAllSyncMetadata(): Promise<Record<string, string>> {
    const { syncMetadata } = await import('./database')
    return syncMetadata.getAll()
  }

  async removeSyncMetadata(key: string): Promise<void> {
    const { syncMetadata } = await import('./database')
    syncMetadata.delete(key)
  }
}