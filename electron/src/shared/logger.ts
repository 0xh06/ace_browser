/**
 * Structured logger for the Electron application.
 * Replaces console.log/error/warn with configurable, structured logging.
 */

export type LogLevel = 'debug' | 'info' | 'warn' | 'error'

export interface LogEntry {
  timestamp: string
  level: LogLevel
  message: string
  context?: Record<string, unknown>
  error?: Error
}

export interface LoggerOptions {
  minLevel?: LogLevel
  prefix?: string
  onLog?: (entry: LogEntry) => void
}

const LEVELS: Record<LogLevel, number> = {
  debug: 0,
  info: 1,
  warn: 2,
  error: 3,
}

let globalOptions: LoggerOptions = {
  minLevel: process.env.NODE_ENV === 'production' ? 'info' : 'debug',
}

/**
 * Configure global logger options
 */
export function configureLogger(options: LoggerOptions): void {
  globalOptions = { ...globalOptions, ...options }
}

/**
 * Create a logger instance with optional prefix
 */
export function createLogger(prefix?: string, options?: LoggerOptions): Logger {
  const opts = { ...globalOptions, ...options, prefix: prefix ?? globalOptions.prefix }
  return new Logger(opts)
}

class Logger {
  private options: Required<LoggerOptions>

  constructor(options: LoggerOptions) {
    this.options = {
      minLevel: options.minLevel ?? globalOptions.minLevel!,
      prefix: options.prefix ?? '',
      onLog: options.onLog ?? defaultLogHandler,
    }
  }

  private shouldLog(level: LogLevel): boolean {
    return LEVELS[level] >= LEVELS[this.options.minLevel]
  }

  private log(level: LogLevel, message: string, context?: Record<string, unknown>, error?: Error): void {
    if (!this.shouldLog(level)) return

    const entry: LogEntry = {
      timestamp: new Date().toISOString(),
      level,
      message: this.options.prefix ? `[${this.options.prefix}] ${message}` : message,
      context,
      error,
    }

    this.options.onLog(entry)
  }

  debug(message: string, context?: Record<string, unknown>): void {
    this.log('debug', message, context)
  }

  info(message: string, context?: Record<string, unknown>): void {
    this.log('info', message, context)
  }

  warn(message: string, context?: Record<string, unknown>, error?: Error): void {
    this.log('warn', message, context, error)
  }

  error(message: string, context?: Record<string, unknown>, error?: Error): void {
    this.log('error', message, context, error)
  }

  // Convenience method for errors with Error objects
  errorWithError(message: string, error: Error, context?: Record<string, unknown>): void {
    this.log('error', message, context, error)
  }
}

function defaultLogHandler(entry: LogEntry): void {
  const prefix = entry.timestamp
  const message = entry.message
  const contextStr = entry.context ? ` ${JSON.stringify(entry.context)}` : ''
  const errorStr = entry.error ? ` ${entry.error.stack ?? entry.error.message}` : ''

  switch (entry.level) {
    case 'debug':
      console.debug(`${prefix} DEBUG: ${message}${contextStr}${errorStr}`)
      break
    case 'info':
      console.info(`${prefix} INFO: ${message}${contextStr}${errorStr}`)
      break
    case 'warn':
      console.warn(`${prefix} WARN: ${message}${contextStr}${errorStr}`)
      break
    case 'error':
      console.error(`${prefix} ERROR: ${message}${contextStr}${errorStr}`)
      break
  }
}

// Default logger instance for convenience
export const logger = createLogger()

// Context-specific loggers
export const navigationLogger = createLogger('Navigation')
export const browserHostLogger = createLogger('BrowserHost')
export const indexLogger = createLogger('Index')
export const rendererLogger = createLogger('Renderer')
export const syncLogger = createLogger('Sync')
export const oauthLogger = createLogger('OAuth')
export const extensionLogger = createLogger('Extension')
export const storageLogger = createLogger('Storage')