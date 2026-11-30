import { describe, expect, it } from 'vitest'
import { resolveNavigationInput } from './navigation'

describe('resolveNavigationInput', () => {
  it('uses HTTPS for domain names and HTTP for local development hosts', () => {
    expect(resolveNavigationInput('example.com', 'google')).toBe('https://example.com')
    expect(resolveNavigationInput('localhost:3000', 'google')).toBe('http://localhost:3000')
  })

  it('uses the selected search provider for queries and treats script schemes as text', () => {
    expect(resolveNavigationInput('privacy tools', 'brave')).toBe(
      'https://search.brave.com/search?q=privacy%20tools',
    )
    expect(resolveNavigationInput('javascript:alert(1)', 'duckduckgo')).toContain(
      'https://duckduckgo.com/?q=',
    )
  })

  it('accepts known internal pages and rejects unknown ones', () => {
    expect(resolveNavigationInput('browser://history', 'google')).toBe('browser://history')
    expect(() => resolveNavigationInput('browser://unknown', 'google')).toThrow('Page interne inconnue')
  })

  it('opens the internal new tab for an empty value', () => {
    expect(resolveNavigationInput('  ', 'google')).toBe('browser://newtab')
  })
})
