import type { SearchEngine } from '../shared/contracts'
import { INTERNAL_URL, isInternalRoute } from '../shared/routes'
import { validateUrl } from '../shared/url-validation'
import { navigationLogger } from '../shared/logger'

const searchUrls: Record<SearchEngine, string> = {
  google: 'https://www.google.com/search?q=',
  duckduckgo: 'https://duckduckgo.com/?q=',
  brave: 'https://search.brave.com/search?q=',
}

const keywordSearchUrls: Record<string, string> = {
  g: 'https://www.google.com/search?q=',
  ddg: 'https://duckduckgo.com/?q=',
  b: 'https://search.brave.com/search?q=',
  w: 'https://www.wikipedia.org/w/index.php?search=',
  gh: 'https://github.com/search?q=',
  so: 'https://stackoverflow.com/search?q=',
  mdn: 'https://developer.mozilla.org/search?q=',
}

export function resolveNavigationInput(input: string, searchEngine: SearchEngine): string {
  const value = input.trim()
  if (!value) return INTERNAL_URL('newtab')
  if (value.startsWith('browser://')) {
    const url = new URL(value)
    if (!isInternalRoute(url.hostname)) throw new Error('Page interne inconnue.')
    return url.toString()
  }
  if (/^https?:\/\//i.test(value)) {
    const url = new URL(value)
    if (!['http:', 'https:'].includes(url.protocol)) throw new Error('Protocole non pris en charge.')
    return url.toString()
  }

  const isLocalhost = /^(localhost|127(?:\.\d{1,3}){3})(:\d+)?(?:\/.*)?$/i.test(value)
  const looksLikeHost = !/\s/.test(value) && (
    isLocalhost || /^[\w-]+(?:\.[\w-]+)+(?:\:\d+)?(?:\/.*)?$/.test(value)
  )
  if (looksLikeHost) {
    const validation = validateUrl(`${isLocalhost ? 'http' : 'https'}://${value}`)
    if (!validation.valid) {
      navigationLogger.warn(`Navigation blocked: ${validation.reason}`)
      return INTERNAL_URL('newtab')
    }
    return `${isLocalhost ? 'http' : 'https'}://${value}`
  }

  // Check for search keywords (e.g., "g query", "ddq query", "b query")
  const parts = value.split(/\s+/)
  const keyword = parts[0].toLowerCase()
  if (keyword in keywordSearchUrls && parts.length > 1) {
    const query = parts.slice(1).join(' ')
    return `${keywordSearchUrls[keyword]}${encodeURIComponent(query)}`
  }

  const defaultUrl = `${searchUrls[searchEngine]}${encodeURIComponent(value)}`
  const validation = validateUrl(defaultUrl)
  if (!validation.valid) {
    navigationLogger.warn(`Navigation blocked: ${validation.reason}`)
    return INTERNAL_URL('newtab')
  }
  return defaultUrl
}
