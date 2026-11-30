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

  get settings(): BrowserSettings {
    const settingsRows = browserStore.settingsStore.cache || []
    const settings: BrowserSettings = {
      theme: 'system',
      searchEngine: 'google',
      homePage: 'browser://newtab',
      showBookmarksBar: true,
      clearDataOnExit: false,
      httpsOnly: false,
    }
    for (const row of settingsRows) {
      const key = row.key as keyof BrowserSettings
      if (key in settings) {
        const value = row.value
        if (key === 'theme') settings[key] = value as Theme
        else if (key === 'searchEngine') settings[key] = value as SearchEngine
        else if (key === 'homePage') settings[key] = value
        else if (typeof settings[key] === 'boolean') settings[key] = value === 'true'
      }
    }
    return settings
  }

  get bookmarks(): Bookmark[] {
    const rows = browserStore.bookmarksStore.cache || []
    return rows.map(row => ({
      id: row.id,
      title: row.title,
      url: row.url,
    }))
  }

  get history(): HistoryEntry[] {
    const rows = browserStore.historyStore.cache || []
    return rows.map(row => ({
      id: row.id,
      title: row.title,
      url: row.url,
      visitedAt: parseInt(row.visitedAt, 10),
    }))
  }

  get downloads(): DownloadEntry[] {
    const rows = browserStore.downloadsStore.cache || []
    return rows.map(row => ({
      id: row.id,
      filename: row.filename,
      path: row.path,
      receivedBytes: parseInt(row.receivedBytes, 10),
      totalBytes: parseInt(row.totalBytes, 10),
      state: row.state as DownloadEntry['state'],
    }))
  }

  get extensions(): ExtensionEntry[] {
    const rows = browserStore.extensionsStore.cache || []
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

  private async updateSetting(key: string, value: string): Promise<void> {
    const settings = this.settings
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
}