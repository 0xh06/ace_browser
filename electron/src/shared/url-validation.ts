/**
 * Shared URL validation for SSRF prevention.
 * Single source of truth for both main and preload processes.
 */

// Extract hostname from URL, handling IPv6 brackets
function extractHostname(parsed: URL): string {
  // URL.hostname already strips brackets for IPv6, but let's be safe
  return parsed.hostname.replace(/^\[|\]$/g, '')
}

export function isPrivateIp(hostname: string): boolean {
  // Block localhost and loopback
  if (['localhost', '127.0.0.1', '::1', '0.0.0.0'].includes(hostname)) {
    return true
  }

  // Block private IPv4 ranges (RFC 1918)
  const ipv4 = hostname.match(/^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})$/)
  if (ipv4) {
    const [, a, b, c, d] = ipv4.map(Number)
    // 10.0.0.0/8
    if (a === 10) return true
    // 172.16.0.0/12 (172.16.0.0 - 172.31.255.255)
    if (a === 172 && b >= 16 && b <= 31) return true
    // 192.168.0.0/16
    if (a === 192 && b === 168) return true
    // 169.254.0.0/16 (link-local)
    if (a === 169 && b === 254) return true
    // 127.0.0.0/8 (loopback - broader check)
    if (a === 127) return true
    // 0.0.0.0/8 (current network)
    if (a === 0) return true
  }

  // Block IPv6 private ranges
  // ULA (fc00::/7) - fc00::/8 and fd00::/8
  if (/^f[cd][0-9a-f]{2}:/i.test(hostname)) return true
  // Link-local (fe80::/10) - fe80:: to febf::
  if (/^fe[89ab][0-9a-f]:/i.test(hostname)) return true
  // Loopback (::1) and unspecified (::)
  if (hostname === '::1' || hostname === '::') return true

  return false
}

export function validateUrl(url: string, allowBrowserProtocol = false): { valid: boolean; reason?: string } {
  try {
    const parsed = new URL(url)
    const hostname = extractHostname(parsed)

    // Allow browser: protocol for internal pages (renderer only)
    if (allowBrowserProtocol && parsed.protocol === 'browser:') {
      return { valid: true }
    }

    if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
      return { valid: false, reason: 'Only http: and https: protocols are allowed' }
    }

    // Block cloud metadata endpoints (169.254.169.254) - check FIRST before private IP check
    if (hostname === '169.254.169.254') {
      return { valid: false, reason: 'Metadata endpoints are blocked' }
    }

    // Prevent SSRF: block localhost, loopback, private IPs
    if (isPrivateIp(hostname)) {
      return { valid: false, reason: 'Private and loopback addresses are blocked' }
    }

    // Additional public IP validation for edge cases
    // Block hostnames with underscores (invalid in DNS)
    if (hostname.includes('_')) {
      return { valid: false, reason: 'Invalid hostname format' }
    }

    return { valid: true }
  } catch {
    return { valid: false, reason: 'Invalid URL format' }
  }
}