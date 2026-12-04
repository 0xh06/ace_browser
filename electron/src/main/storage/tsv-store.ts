import { app } from 'electron'
import { mkdir, readFile, writeFile, rename, unlink } from 'node:fs/promises'
import { dirname, join } from 'node:path'
import { randomUUID } from 'node:crypto'
import { storageLogger } from '../../shared/logger'

const DATA_DIR = join(app.getPath('userData'), 'storage')

interface TsvRow {
  [key: string]: string
}

function escapeTsv(value: unknown): string {
  const str = String(value ?? '')
  return str.replace(/[\t\n\r"]/g, (char) => {
    switch (char) {
      case '\t': return '\\t'
      case '\n': return '\\n'
      case '\r': return '\\r'
      case '"': return '""'
      default: return char
    }
  })
}

function unescapeTsv(value: string): string {
  return value
    .replace(/\\t/g, '\t')
    .replace(/\\n/g, '\n')
    .replace(/\\r/g, '\r')
    .replace(/""/g, '"')
}

function parseTsvLine(line: string): string[] {
  const result: string[] = []
  let current = ''
  let inQuotes = false

  for (let i = 0; i < line.length; i++) {
    const char = line[i]
    if (char === '"' && (i === 0 || line[i - 1] !== '\\')) {
      inQuotes = !inQuotes
    } else if (char === '\t' && !inQuotes) {
      result.push(unescapeTsv(current))
      current = ''
    } else {
      current += char
    }
  }
  result.push(unescapeTsv(current))
  return result
}

function stringifyTsvRow(row: TsvRow, columns: string[]): string {
  return columns.map(col => escapeTsv(row[col] || '')).join('\t')
}

function parseTsv(content: string, columns: string[]): TsvRow[] {
  const lines = content.trim().split('\n')
  if (lines.length === 0) return []

  const header = parseTsvLine(lines[0])
  if (header.length !== columns.length) {
    throw new Error(`TSV header mismatch: expected ${columns.length} columns, got ${header.length}`)
  }

  return lines.slice(1).map(line => {
    const values = parseTsvLine(line)
    const row: TsvRow = {}
    columns.forEach((col, i) => {
      row[col] = values[i] || ''
    })
    return row
  })
}

export class TsvStore<T extends TsvRow> {
  private readonly filePath: string
  private readonly columns: string[]
  private writeQueue: Promise<void> = Promise.resolve()
  private _cache: T[] | null = null

  constructor(name: string, columns: string[]) {
    this.filePath = join(DATA_DIR, `${name}.tsv`)
    this.columns = columns
  }

  get cache(): T[] | null {
    return this._cache
  }

  async load(): Promise<T[]> {
    if (this._cache) return this._cache

    try {
      const content = await readFile(this.filePath, 'utf-8')
      this._cache = parseTsv(content, this.columns) as T[]
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code === 'ENOENT') {
        this._cache = []
      } else {
        throw error
      }
    }
    return this._cache!
  }

  async save(items: T[]): Promise<void> {
    this.writeQueue = this.writeQueue.catch(() => undefined).then(async () => {
      const temporary = `${this.filePath}.tmp`
      await mkdir(dirname(this.filePath), { recursive: true })

      const header = this.columns.join('\t')
      const rows = items.map(item => stringifyTsvRow(item, this.columns))
      const content = [header, ...rows].join('\n') + '\n'

      await writeFile(temporary, content, { mode: 0o600 })
      await rename(temporary, this.filePath)

      this._cache = items
    })
    return this.writeQueue
  }

  async add(item: Omit<T, 'id'> & { id?: string }): Promise<T> {
    const items = await this.load()
    const newItem = { ...item, id: item.id || randomUUID() } as unknown as T
    await this.save([newItem, ...items])
    return newItem
  }

  async remove(id: string): Promise<void> {
    const items = await this.load()
    await this.save(items.filter(item => item.id !== id))
  }

  async update(id: string, updates: Partial<T>): Promise<T | null> {
    const items = await this.load()
    const index = items.findIndex(item => item.id === id)
    if (index === -1) return null

    items[index] = { ...items[index], ...updates }
    await this.save(items)
    return items[index]
  }

  async find(id: string): Promise<T | null> {
    const items = await this.load()
    return items.find(item => item.id === id) || null
  }

  async findAll(predicate: (item: T) => boolean): Promise<T[]> {
    const items = await this.load()
    return items.filter(predicate)
  }

  async clear(): Promise<void> {
    await this.save([])
  }

  invalidateCache(): void {
    this._cache = null
  }
}

export const bookmarkColumns = ['id', 'title', 'url', 'createdAt'] as const
export const historyColumns = ['id', 'title', 'url', 'visitedAt'] as const
export const downloadColumns = ['id', 'filename', 'path', 'receivedBytes', 'totalBytes', 'state', 'createdAt'] as const
export const passwordColumns = ['id', 'origin', 'username', 'encryptedPassword', 'createdAt'] as const
export const settingColumns = ['key', 'value'] as const
export const extensionColumns = ['id', 'name', 'version', 'path', 'enabled'] as const

export type BookmarkRow = { id: string; title: string; url: string; createdAt: string }
export type HistoryRow = { id: string; title: string; url: string; visitedAt: string }
export type DownloadRow = { id: string; filename: string; path: string; receivedBytes: string; totalBytes: string; state: string; createdAt: string }
export type PasswordRow = { id: string; origin: string; username: string; encryptedPassword: string; createdAt: string }
export type SettingRow = { key: string; value: string }
export type ExtensionRow = { id: string; name: string; version: string; path: string; enabled: string }

export const bookmarksStore = new TsvStore<BookmarkRow>('bookmarks', [...bookmarkColumns])
export const historyStore = new TsvStore<HistoryRow>('history', [...historyColumns])
export const downloadsStore = new TsvStore<DownloadRow>('downloads', [...downloadColumns])
export const passwordsStore = new TsvStore<PasswordRow>('passwords', [...passwordColumns])
export const settingsStore = new TsvStore<SettingRow>('settings', [...settingColumns])
export const extensionsStore = new TsvStore<ExtensionRow>('extensions', [...extensionColumns])

export const browserStore = {
  bookmarksStore,
  historyStore,
  downloadsStore,
  passwordsStore,
  settingsStore,
  extensionsStore,
}

export async function migrateFromJson(): Promise<void> {
  const oldPath = join(app.getPath('userData'), 'browser-data.json')

  try {
    const content = await readFile(oldPath, 'utf-8')
    const data = JSON.parse(content) as {
      bookmarks?: BookmarkRow[]
      history?: HistoryRow[]
      downloads?: DownloadRow[]
      passwords?: PasswordRow[]
      settings?: SettingRow[]
      extensions?: ExtensionRow[]
    }

    if (data.bookmarks?.length) {
      await bookmarksStore.save(data.bookmarks)
    }
    if (data.history?.length) {
      await historyStore.save(data.history)
    }
    if (data.downloads?.length) {
      await downloadsStore.save(data.downloads)
    }
    if (data.passwords?.length) {
      await passwordsStore.save(data.passwords)
    }
    if (data.settings?.length) {
      await settingsStore.save(data.settings)
    }
    if (data.extensions?.length) {
      await extensionsStore.save(data.extensions)
    }

    // Rename old file as backup
    await rename(oldPath, `${oldPath}.bak.${Date.now()}`)
    storageLogger.info('Migration from JSON to TSV completed successfully')
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code !== 'ENOENT') {
      storageLogger.error('Migration failed', undefined, error as Error)
      throw error
    }
  }
}