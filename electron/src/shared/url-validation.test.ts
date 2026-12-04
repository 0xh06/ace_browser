import { describe, expect, it } from 'vitest'
import { isPrivateIp, validateUrl } from './url-validation'

describe('isPrivateIp', () => {
  // Localhost and loopback
  it('blocks localhost', () => {
    expect(isPrivateIp('localhost')).toBe(true)
  })
  it('blocks 127.0.0.1', () => {
    expect(isPrivateIp('127.0.0.1')).toBe(true)
  })
  it('blocks ::1', () => {
    expect(isPrivateIp('::1')).toBe(true)
  })
  it('blocks 0.0.0.0', () => {
    expect(isPrivateIp('0.0.0.0')).toBe(true)
  })

  // RFC 1918 private IPv4 ranges
  it('blocks 10.0.0.0/8', () => {
    expect(isPrivateIp('10.0.0.1')).toBe(true)
    expect(isPrivateIp('10.255.255.255')).toBe(true)
  })
  it('blocks 172.16.0.0/12', () => {
    expect(isPrivateIp('172.16.0.1')).toBe(true)
    expect(isPrivateIp('172.31.255.255')).toBe(true)
  })
  it('blocks 192.168.0.0/16', () => {
    expect(isPrivateIp('192.168.0.1')).toBe(true)
    expect(isPrivateIp('192.168.255.255')).toBe(true)
  })

  // Link-local
  it('blocks 169.254.0.0/16', () => {
    expect(isPrivateIp('169.254.0.1')).toBe(true)
    expect(isPrivateIp('169.254.255.255')).toBe(true)
  })

  // Loopback broader (127.0.0.0/8)
  it('blocks 127.x.x.x', () => {
    expect(isPrivateIp('127.0.0.1')).toBe(true)
    expect(isPrivateIp('127.1.2.3')).toBe(true)
  })

  // Current network (0.0.0.0/8)
  it('blocks 0.x.x.x', () => {
    expect(isPrivateIp('0.1.2.3')).toBe(true)
  })

  // IPv6 ULA (fc00::/7)
  it('blocks fdxx::', () => {
    expect(isPrivateIp('fd00::1')).toBe(true)
  })
  it('blocks fcxx::', () => {
    expect(isPrivateIp('fc00::1')).toBe(true)
  })

  // IPv6 Link-local (fe80::/10)
  it('blocks fe80::', () => {
    expect(isPrivateIp('fe80::1')).toBe(true)
  })

  // IPv6 loopback / unspecified
  it('blocks ::1', () => {
    expect(isPrivateIp('::1')).toBe(true)
  })
  it('blocks ::', () => {
    expect(isPrivateIp('::')).toBe(true)
  })

  // Allows public IPs
  it('allows public IPv4', () => {
    expect(isPrivateIp('8.8.8.8')).toBe(false)
    expect(isPrivateIp('1.1.1.1')).toBe(false)
    expect(isPrivateIp('172.15.0.1')).toBe(false) // Just outside 172.16/12
    expect(isPrivateIp('172.32.0.1')).toBe(false) // Just outside 172.16/12
  })

  it('allows public IPv6', () => {
    expect(isPrivateIp('2001:4860:4860::8888')).toBe(false)
    expect(isPrivateIp('2606:4700:4700::1111')).toBe(false)
  })

  it('allows hostnames', () => {
    expect(isPrivateIp('example.com')).toBe(false)
    expect(isPrivateIp('google.com')).toBe(false)
  })
})

describe('validateUrl', () => {
  // Valid URLs
  it('allows http URLs', () => {
    expect(validateUrl('http://example.com')).toEqual({ valid: true })
  })
  it('allows https URLs', () => {
    expect(validateUrl('https://example.com')).toEqual({ valid: true })
  })
  it('allows URLs with paths', () => {
    expect(validateUrl('https://example.com/path/to/page')).toEqual({ valid: true })
  })
  it('allows URLs with query strings', () => {
    expect(validateUrl('https://example.com?query=value')).toEqual({ valid: true })
  })
  it('allows URLs with ports', () => {
    expect(validateUrl('https://example.com:8443')).toEqual({ valid: true })
  })

  // Invalid protocols
  it('rejects javascript: protocol', () => {
    expect(validateUrl('javascript:alert(1)')).toEqual({
      valid: false,
      reason: 'Only http: and https: protocols are allowed',
    })
  })
  it('rejects data: protocol', () => {
    expect(validateUrl('data:text/html,<script>alert(1)</script>')).toEqual({
      valid: false,
      reason: 'Only http: and https: protocols are allowed',
    })
  })
  it('rejects file: protocol', () => {
    expect(validateUrl('file:///etc/passwd')).toEqual({
      valid: false,
      reason: 'Only http: and https: protocols are allowed',
    })
  })
  it('rejects ftp: protocol', () => {
    expect(validateUrl('ftp://example.com')).toEqual({
      valid: false,
      reason: 'Only http: and https: protocols are allowed',
    })
  })

  // Invalid URL format
  it('rejects malformed URLs', () => {
    expect(validateUrl('not a url')).toEqual({
      valid: false,
      reason: 'Invalid URL format',
    })
  })
  it('rejects empty string', () => {
    expect(validateUrl('')).toEqual({
      valid: false,
      reason: 'Invalid URL format',
    })
  })

  // SSRF prevention - blocks private IPs
  it('blocks localhost', () => {
    expect(validateUrl('http://localhost')).toEqual({
      valid: false,
      reason: 'Private and loopback addresses are blocked',
    })
  })
  it('blocks 127.0.0.1', () => {
    expect(validateUrl('http://127.0.0.1')).toEqual({
      valid: false,
      reason: 'Private and loopback addresses are blocked',
    })
  })
  it('blocks 10.x.x.x', () => {
    expect(validateUrl('http://10.0.0.1')).toEqual({
      valid: false,
      reason: 'Private and loopback addresses are blocked',
    })
  })
  it('blocks 172.16.x.x - 172.31.x.x', () => {
    expect(validateUrl('http://172.16.0.1')).toEqual({
      valid: false,
      reason: 'Private and loopback addresses are blocked',
    })
    expect(validateUrl('http://172.31.255.255')).toEqual({
      valid: false,
      reason: 'Private and loopback addresses are blocked',
    })
  })
  it('blocks 192.168.x.x', () => {
    expect(validateUrl('http://192.168.1.1')).toEqual({
      valid: false,
      reason: 'Private and loopback addresses are blocked',
    })
  })
  it('blocks 169.254.x.x (link-local)', () => {
    expect(validateUrl('http://169.254.0.1')).toEqual({
      valid: false,
      reason: 'Private and loopback addresses are blocked',
    })
  })

  // SSRF prevention - blocks cloud metadata endpoint
  it('blocks 169.254.169.254 (AWS/GCP/Azure metadata)', () => {
    expect(validateUrl('http://169.254.169.254')).toEqual({
      valid: false,
      reason: 'Metadata endpoints are blocked',
    })
    expect(validateUrl('http://169.254.169.254/latest/meta-data/')).toEqual({
      valid: false,
      reason: 'Metadata endpoints are blocked',
    })
  })

  // IPv6 private ranges
  it('blocks IPv6 ULA (fc00::/7)', () => {
    expect(validateUrl('http://[fc00::1]')).toEqual({
      valid: false,
      reason: 'Private and loopback addresses are blocked',
    })
    expect(validateUrl('http://[fd00::1]')).toEqual({
      valid: false,
      reason: 'Private and loopback addresses are blocked',
    })
  })
  it('blocks IPv6 link-local (fe80::/10)', () => {
    expect(validateUrl('http://[fe80::1]')).toEqual({
      valid: false,
      reason: 'Private and loopback addresses are blocked',
    })
  })
  it('blocks IPv6 loopback (::1)', () => {
    expect(validateUrl('http://[::1]')).toEqual({
      valid: false,
      reason: 'Private and loopback addresses are blocked',
    })
  })
  it('blocks IPv6 unspecified (::)', () => {
    expect(validateUrl('http://[::]')).toEqual({
      valid: false,
      reason: 'Private and loopback addresses are blocked',
    })
  })

  // browser: protocol (allowed only with allowBrowserProtocol=true)
  it('rejects browser: protocol by default', () => {
    expect(validateUrl('browser://newtab')).toEqual({
      valid: false,
      reason: 'Only http: and https: protocols are allowed',
    })
  })
  it('allows browser: protocol with allowBrowserProtocol=true', () => {
    expect(validateUrl('browser://newtab', true)).toEqual({ valid: true })
    expect(validateUrl('browser://history', true)).toEqual({ valid: true })
    expect(validateUrl('browser://settings', true)).toEqual({ valid: true })
  })

  // Allows public IPs
  it('allows public IPv4', () => {
    expect(validateUrl('http://8.8.8.8')).toEqual({ valid: true })
    expect(validateUrl('https://1.1.1.1')).toEqual({ valid: true })
  })

  it('allows hostnames', () => {
    expect(validateUrl('https://example.com')).toEqual({ valid: true })
    expect(validateUrl('https://google.com')).toEqual({ valid: true })
    expect(validateUrl('https://github.com')).toEqual({ valid: true })
  })
})