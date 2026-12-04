import { describe, it, expect, beforeEach, vi } from 'vitest'
import { INTERNAL_URL } from '../shared/routes'

// Mock dependencies before importing the module under test
vi.mock('../shared/url-validation', () => ({
  validateUrl: vi.fn(),
}))

vi.mock('../shared/routes', async () => {
  const actual = await vi.importActual('../shared/routes')
  return {
    ...actual,
    isInternalRoute: vi.fn(),
  }
})

vi.mock('../shared/logger', () => ({
  navigationLogger: {
    warn: vi.fn(),
    info: vi.fn(),
    debug: vi.fn(),
    error: vi.fn(),
  },
}))

import { resolveNavigationInput } from './navigation'
import { validateUrl } from '../shared/url-validation'
import { isInternalRoute } from '../shared/routes'
import { navigationLogger } from '../shared/logger'

const mockValidateUrl = vi.mocked(validateUrl)
const mockIsInternalRoute = vi.mocked(isInternalRoute)
const mockNavigationLogger = vi.mocked(navigationLogger)

describe('resolveNavigationInput', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    // Default mocks
    mockValidateUrl.mockReturnValue({ valid: true })
    mockIsInternalRoute.mockReturnValue(true)
  })

  describe('empty/whitespace input', () => {
    it('returns browser://newtab for empty string', () => {
      expect(resolveNavigationInput('', 'google')).toBe(INTERNAL_URL('newtab'))
    })

    it('returns browser://newtab for whitespace only', () => {
      expect(resolveNavigationInput('  ', 'google')).toBe(INTERNAL_URL('newtab'))
    })

    it('returns browser://newtab for tabs and newlines', () => {
      expect(resolveNavigationInput('\t\n', 'google')).toBe(INTERNAL_URL('newtab'))
    })

    it('trims leading/trailing whitespace before processing', () => {
      expect(resolveNavigationInput('  example.com  ', 'google')).toBe('https://example.com')
    })
  })

  describe('browser:// protocol with internal routes', () => {
    const validRoutes = ['newtab', 'history', 'downloads', 'bookmarks', 'passwords', 'extensions', 'settings', 'sync', 'ai']

    it.each(validRoutes)('accepts browser://%s', (route) => {
      mockIsInternalRoute.mockReturnValue(true)
      expect(resolveNavigationInput(`browser://${route}`, 'google')).toBe(`browser://${route}`)
    })

    it('throws "Page interne inconnue" for invalid internal route', () => {
      mockIsInternalRoute.mockReturnValue(false)
      expect(() => resolveNavigationInput('browser://unknown', 'google')).toThrow('Page interne inconnue.')
    })

    it('calls isInternalRoute with the hostname from browser:// URL', () => {
      resolveNavigationInput('browser://history', 'google')
      expect(mockIsInternalRoute).toHaveBeenCalledWith('history')
    })
  })

  describe('http:// and https:// URLs', () => {
    it('passes through https:// URLs (adds trailing slash)', () => {
      expect(resolveNavigationInput('https://example.com', 'google')).toBe('https://example.com/')
    })

    it('passes through http:// URLs (adds trailing slash)', () => {
      expect(resolveNavigationInput('http://example.com', 'google')).toBe('http://example.com/')
    })

    it('passes through https:// with paths', () => {
      expect(resolveNavigationInput('https://example.com/path/to/page', 'google')).toBe('https://example.com/path/to/page')
    })

    it('passes through https:// with query parameters (adds trailing slash before ?)', () => {
      expect(resolveNavigationInput('https://example.com?foo=bar', 'google')).toBe('https://example.com/?foo=bar')
    })

    it('passes through https:// with ports (adds trailing slash)', () => {
      expect(resolveNavigationInput('https://example.com:8443', 'google')).toBe('https://example.com:8443/')
    })

    it('passes through https:// with path and query', () => {
      expect(resolveNavigationInput('https://example.com/path?query=value', 'google')).toBe('https://example.com/path?query=value')
    })
  })

  describe('unsupported protocols (treated as search queries)', () => {
    it('treats ftp:// as search query', () => {
      expect(resolveNavigationInput('ftp://example.com', 'google')).toBe('https://www.google.com/search?q=ftp%3A%2F%2Fexample.com')
    })

    it('treats javascript: scheme as search query', () => {
      expect(resolveNavigationInput('javascript:alert(1)', 'duckduckgo')).toContain('https://duckduckgo.com/?q=')
    })

    it('treats data: scheme as search query', () => {
      expect(resolveNavigationInput('data:text/html,<script>alert(1)</script>', 'google')).toContain('https://www.google.com/search?q=')
    })

    it('treats file: scheme as search query', () => {
      expect(resolveNavigationInput('file:///etc/passwd', 'google')).toContain('https://www.google.com/search?q=')
    })
  })

  describe('SSRF prevention - localhost and loopback blocked', () => {
    it('blocks localhost and returns browser://newtab', () => {
      mockValidateUrl.mockReturnValue({ valid: false, reason: 'Private and loopback addresses are blocked' })
      expect(resolveNavigationInput('localhost', 'google')).toBe(INTERNAL_URL('newtab'))
    })

    it('blocks localhost with port and returns browser://newtab', () => {
      mockValidateUrl.mockReturnValue({ valid: false, reason: 'Private and loopback addresses are blocked' })
      expect(resolveNavigationInput('localhost:3000', 'google')).toBe(INTERNAL_URL('newtab'))
    })

    it('blocks localhost with path and returns browser://newtab', () => {
      mockValidateUrl.mockReturnValue({ valid: false, reason: 'Private and loopback addresses are blocked' })
      expect(resolveNavigationInput('localhost/path', 'google')).toBe(INTERNAL_URL('newtab'))
    })

    it('blocks 127.0.0.1 and returns browser://newtab', () => {
      mockValidateUrl.mockReturnValue({ valid: false, reason: 'Private and loopback addresses are blocked' })
      expect(resolveNavigationInput('127.0.0.1', 'google')).toBe(INTERNAL_URL('newtab'))
    })

    it('blocks 127.0.0.1 with port and returns browser://newtab', () => {
      mockValidateUrl.mockReturnValue({ valid: false, reason: 'Private and loopback addresses are blocked' })
      expect(resolveNavigationInput('127.0.0.1:8080', 'google')).toBe(INTERNAL_URL('newtab'))
    })

    it('logs warning when SSRF blocked for localhost', () => {
      mockValidateUrl.mockReturnValue({ valid: false, reason: 'Private and loopback addresses are blocked' })
      resolveNavigationInput('localhost', 'google')
      expect(mockNavigationLogger.warn).toHaveBeenCalledWith(
        'Navigation blocked: Private and loopback addresses are blocked'
      )
    })

    it('logs warning when SSRF blocked for 127.0.0.1', () => {
      mockValidateUrl.mockReturnValue({ valid: false, reason: 'Private and loopback addresses are blocked' })
      resolveNavigationInput('127.0.0.1', 'google')
      expect(mockNavigationLogger.warn).toHaveBeenCalledWith(
        'Navigation blocked: Private and loopback addresses are blocked'
      )
    })
  })

  describe('SSRF prevention - private IPv4 ranges blocked', () => {
    const privateIpv4Cases = [
      { ip: '10.0.0.1', desc: '10.0.0.0/8' },
      { ip: '10.255.255.255', desc: '10.0.0.0/8 upper bound' },
      { ip: '172.16.0.1', desc: '172.16.0.0/12 lower bound' },
      { ip: '172.31.255.255', desc: '172.16.0.0/12 upper bound' },
      { ip: '192.168.0.1', desc: '192.168.0.0/16' },
      { ip: '192.168.255.255', desc: '192.168.0.0/16 upper bound' },
      { ip: '169.254.0.1', desc: '169.254.0.0/16 link-local' },
      { ip: '169.254.255.255', desc: '169.254.0.0/16 upper bound' },
      { ip: '127.1.2.3', desc: '127.0.0.0/8 loopback broader' },
      { ip: '0.0.0.1', desc: '0.0.0.0/8 current network' },
    ]

    it.each(privateIpv4Cases)('blocks $desc ($ip)', ({ ip }) => {
      mockValidateUrl.mockReturnValue({ valid: false, reason: 'Private and loopback addresses are blocked' })
      expect(resolveNavigationInput(ip, 'google')).toBe(INTERNAL_URL('newtab'))
    })

    it('logs warning for each private IPv4 blocked', () => {
      mockValidateUrl.mockReturnValue({ valid: false, reason: 'Private and loopback addresses are blocked' })
      resolveNavigationInput('10.0.0.1', 'google')
      expect(mockNavigationLogger.warn).toHaveBeenCalledWith(
        'Navigation blocked: Private and loopback addresses are blocked'
      )
    })
  })

  describe('SSRF prevention - IPv6 private ranges blocked', () => {
    const privateIpv6Cases = [
      { ip: 'fc00::1', desc: 'ULA fc00::/7' },
      { ip: 'fd00::1', desc: 'ULA fd00::/7' },
      { ip: 'fe80::1', desc: 'Link-local fe80::/10' },
      { ip: 'febf::1', desc: 'Link-local febf::/10 upper' },
      { ip: '::1', desc: 'Loopback ::1' },
      { ip: '::', desc: 'Unspecified ::' },
    ]

    it.each(privateIpv6Cases)('blocks $desc ($ip)', ({ ip }) => {
      mockValidateUrl.mockReturnValue({ valid: false, reason: 'Private and loopback addresses are blocked' })
      // IPv6 needs brackets in URL
      expect(resolveNavigationInput(`[${ip}]`, 'google')).toBe(INTERNAL_URL('newtab'))
    })

    it('logs warning for IPv6 private addresses blocked', () => {
      mockValidateUrl.mockReturnValue({ valid: false, reason: 'Private and loopback addresses are blocked' })
      resolveNavigationInput('[::1]', 'google')
      expect(mockNavigationLogger.warn).toHaveBeenCalledWith(
        'Navigation blocked: Private and loopback addresses are blocked'
      )
    })
  })

  describe('SSRF prevention - cloud metadata endpoint blocked', () => {
    it('blocks 169.254.169.254 and returns browser://newtab', () => {
      mockValidateUrl.mockReturnValue({ valid: false, reason: 'Metadata endpoints are blocked' })
      expect(resolveNavigationInput('169.254.169.254', 'google')).toBe(INTERNAL_URL('newtab'))
    })

    it('blocks 169.254.169.254 with path and returns browser://newtab', () => {
      mockValidateUrl.mockReturnValue({ valid: false, reason: 'Metadata endpoints are blocked' })
      expect(resolveNavigationInput('169.254.169.254/latest/meta-data', 'google')).toBe(INTERNAL_URL('newtab'))
    })

    it('logs warning when metadata endpoint blocked', () => {
      mockValidateUrl.mockReturnValue({ valid: false, reason: 'Metadata endpoints are blocked' })
      resolveNavigationInput('169.254.169.254', 'google')
      expect(mockNavigationLogger.warn).toHaveBeenCalledWith(
        'Navigation blocked: Metadata endpoints are blocked'
      )
    })
  })

  describe('valid public hostnames', () => {
    it('adds https:// prefix to bare domain', () => {
      expect(resolveNavigationInput('example.com', 'google')).toBe('https://example.com')
    })

    it('adds https:// prefix to subdomain', () => {
      expect(resolveNavigationInput('sub.example.com', 'google')).toBe('https://sub.example.com')
    })

    it('adds https:// prefix to multi-level subdomain', () => {
      expect(resolveNavigationInput('a.b.c.example.com', 'google')).toBe('https://a.b.c.example.com')
    })

    it('preserves port when specified', () => {
      expect(resolveNavigationInput('example.com:8080', 'google')).toBe('https://example.com:8080')
    })

    it('preserves path when specified', () => {
      expect(resolveNavigationInput('example.com/path', 'google')).toBe('https://example.com/path')
    })

    it('preserves path and query when specified', () => {
      expect(resolveNavigationInput('example.com/path?query=value', 'google')).toBe('https://example.com/path?query=value')
    })

    it('preserves port and path when both specified', () => {
      expect(resolveNavigationInput('example.com:8080/path', 'google')).toBe('https://example.com:8080/path')
    })

    it('works with google.com', () => {
      expect(resolveNavigationInput('google.com', 'google')).toBe('https://google.com')
    })

    it('calls validateUrl with https:// prefixed URL', () => {
      resolveNavigationInput('example.com', 'google')
      expect(mockValidateUrl).toHaveBeenCalledWith('https://example.com')
    })

    it('calls validateUrl with http:// for localhost-like input', () => {
      // The code detects localhost via regex and uses http://
      mockValidateUrl.mockReturnValue({ valid: true })
      resolveNavigationInput('localhost:3000', 'google')
      expect(mockValidateUrl).toHaveBeenCalledWith('http://localhost:3000')
    })
  })

  describe('search keywords', () => {
    const keywordTests = [
      { keyword: 'g', engine: 'https://www.google.com/search?q=', desc: 'google' },
      { keyword: 'ddg', engine: 'https://duckduckgo.com/?q=', desc: 'duckduckgo' },
      { keyword: 'b', engine: 'https://search.brave.com/search?q=', desc: 'brave' },
      { keyword: 'w', engine: 'https://www.wikipedia.org/w/index.php?search=', desc: 'wikipedia' },
      { keyword: 'gh', engine: 'https://github.com/search?q=', desc: 'github' },
      { keyword: 'so', engine: 'https://stackoverflow.com/search?q=', desc: 'stackoverflow' },
      { keyword: 'mdn', engine: 'https://developer.mozilla.org/search?q=', desc: 'mdn' },
    ]

    it.each(keywordTests)('builds correct $desc search URL for "$keyword query"', ({ keyword, engine }) => {
      const query = 'test query'
      const expected = `${engine}${encodeURIComponent(query)}`
      expect(resolveNavigationInput(`${keyword} ${query}`, 'google')).toBe(expected)
    })

    it('handles case insensitive keyword matching (uppercase)', () => {
      expect(resolveNavigationInput('G test', 'google')).toBe('https://www.google.com/search?q=test')
      expect(resolveNavigationInput('DDG test', 'google')).toBe('https://duckduckgo.com/?q=test')
      expect(resolveNavigationInput('B test', 'google')).toBe('https://search.brave.com/search?q=test')
      expect(resolveNavigationInput('W test', 'google')).toBe('https://www.wikipedia.org/w/index.php?search=test')
      expect(resolveNavigationInput('GH test', 'google')).toBe('https://github.com/search?q=test')
      expect(resolveNavigationInput('SO test', 'google')).toBe('https://stackoverflow.com/search?q=test')
      expect(resolveNavigationInput('MDN test', 'google')).toBe('https://developer.mozilla.org/search?q=test')
    })

    it('handles mixed case keyword matching', () => {
      expect(resolveNavigationInput('Gh test', 'google')).toBe('https://github.com/search?q=test')
      expect(resolveNavigationInput('MdN test', 'google')).toBe('https://developer.mozilla.org/search?q=test')
    })

    it('treats keyword without query as regular search', () => {
      // Single word "g" should be treated as search query, not keyword
      expect(resolveNavigationInput('g', 'google')).toBe('https://www.google.com/search?q=g')
    })

    it('treats keyword with only whitespace as regular search', () => {
      expect(resolveNavigationInput('g   ', 'google')).toBe('https://www.google.com/search?q=g')
    })

    it('handles multi-word queries correctly', () => {
      expect(resolveNavigationInput('g hello world', 'google')).toBe('https://www.google.com/search?q=hello%20world')
      expect(resolveNavigationInput('ddg foo bar baz', 'google')).toBe('https://duckduckgo.com/?q=foo%20bar%20baz')
    })

    it('encodes special characters in query', () => {
      expect(resolveNavigationInput('g test & special', 'google')).toBe('https://www.google.com/search?q=test%20%26%20special')
    })
  })

  describe('default search engine', () => {
    it('uses google as default search engine', () => {
      expect(resolveNavigationInput('test query', 'google')).toBe('https://www.google.com/search?q=test%20query')
    })

    it('uses duckduckgo when selected', () => {
      expect(resolveNavigationInput('test query', 'duckduckgo')).toBe('https://duckduckgo.com/?q=test%20query')
    })

    it('uses brave when selected', () => {
      expect(resolveNavigationInput('test query', 'brave')).toBe('https://search.brave.com/search?q=test%20query')
    })

    it('encodes query for default search', () => {
      expect(resolveNavigationInput('hello world', 'google')).toBe('https://www.google.com/search?q=hello%20world')
    })

    it('calls validateUrl with default search URL', () => {
      resolveNavigationInput('test', 'google')
      expect(mockValidateUrl).toHaveBeenCalledWith('https://www.google.com/search?q=test')
    })

    it('logs warning and returns newtab when default search URL is invalid', () => {
      mockValidateUrl.mockReturnValue({ valid: false, reason: 'Invalid URL format' })
      expect(resolveNavigationInput('test', 'google')).toBe(INTERNAL_URL('newtab'))
      expect(mockNavigationLogger.warn).toHaveBeenCalledWith('Navigation blocked: Invalid URL format')
    })
  })

  describe('validateUrl integration', () => {
    it('calls validateUrl for host-like inputs', () => {
      resolveNavigationInput('example.com', 'google')
      expect(mockValidateUrl).toHaveBeenCalledWith('https://example.com')
    })

    it('calls validateUrl for localhost-like inputs with http://', () => {
      resolveNavigationInput('localhost:3000', 'google')
      expect(mockValidateUrl).toHaveBeenCalledWith('http://localhost:3000')
    })

    it('calls validateUrl for default search URLs', () => {
      resolveNavigationInput('search query', 'google')
      expect(mockValidateUrl).toHaveBeenCalledWith('https://www.google.com/search?q=search%20query')
    })

    it('does not call validateUrl for browser:// URLs', () => {
      mockIsInternalRoute.mockReturnValue(true)
      resolveNavigationInput('browser://history', 'google')
      expect(mockValidateUrl).not.toHaveBeenCalled()
    })

    it('does not call validateUrl for http:// URLs', () => {
      resolveNavigationInput('http://example.com', 'google')
      expect(mockValidateUrl).not.toHaveBeenCalled()
    })

    it('does not call validateUrl for https:// URLs', () => {
      resolveNavigationInput('https://example.com', 'google')
      expect(mockValidateUrl).not.toHaveBeenCalled()
    })
  })

  describe('edge cases', () => {
    it('handles input with only special characters as search', () => {
      expect(resolveNavigationInput('!@#$%', 'google')).toBe('https://www.google.com/search?q=!%40%23%24%25')
    })

    it('handles very long input as search', () => {
      const longInput = 'a'.repeat(1000)
      expect(resolveNavigationInput(longInput, 'google')).toContain('https://www.google.com/search?q=')
    })

    it('handles input with spaces at start and end', () => {
      expect(resolveNavigationInput('  example.com  ', 'google')).toBe('https://example.com')
    })

    it('treats single word without keyword as search', () => {
      expect(resolveNavigationInput('hello', 'google')).toBe('https://www.google.com/search?q=hello')
    })

    it('handles underscore in hostname', () => {
      // Note: underscore is technically invalid in hostnames but the regex allows it
      expect(resolveNavigationInput('my_site.com', 'google')).toBe('https://my_site.com')
    })

    it('handles hyphen in hostname', () => {
      expect(resolveNavigationInput('my-site.com', 'google')).toBe('https://my-site.com')
    })

    it('handles numeric TLD-like input', () => {
      expect(resolveNavigationInput('example.123', 'google')).toBe('https://example.123')
    })
  })
})