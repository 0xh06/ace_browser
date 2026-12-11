const express = require('express');
const path = require('path');
const cors = require('cors');
const cookieParser = require('cookie-parser');
const helmet = require('helmet');
const compression = require('compression');
const rateLimit = require('express-rate-limit');
const crypto = require('node:crypto');
const fs = require('node:fs');
const db = require('./database');

// Import shared international constants
const {
    SUPPORTED_LANGUAGES,
    DEFAULT_LANGUAGE,
    SPANISH_SPEAKING_COUNTRIES,
    ALLOWED_EVENT_TYPES,
    ALLOWED_DOWNLOAD_PLATFORMS,
    ALLOWED_LANGUAGES,
    ALLOWED_THEMES
} = require('./constants.cjs');

// ========================================
// I18N FLATTENING UTILITY
// Optimization #2: Flatten nested translations for O(1) lookup
// Converts nested objects like { "hero": { "title": "..." } } to
// flat keys like { "hero.title": "..." } for faster access
// ========================================
function flattenObject(obj, prefix = '') {
  const result = {};
  for (const [key, value] of Object.entries(obj)) {
    const newKey = prefix ? `${prefix}.${key}` : key;
    if (value && typeof value === 'object' && !Array.isArray(value)) {
      Object.assign(result, flattenObject(value, newKey));
    } else {
      result[newKey] = value;
    }
  }
  return result;
}

// Load locale files
function loadLocales() {
  const locales = {};
  const flattenedLocales = {};

  for (const lang of SUPPORTED_LANGUAGES) {
    const filePath = path.join(__dirname, 'locales', `${lang}.json`);
    try {
      const rawLocales = JSON.parse(fs.readFileSync(filePath, 'utf8'));
      locales[lang] = rawLocales;
      // Store flattened version for O(1) lookup in t() function
      flattenedLocales[lang] = flattenObject(rawLocales);
    } catch (err) {
      console.error(`Failed to load locale ${lang}:`, err);
      locales[lang] = {};
      flattenedLocales[lang] = {};
    }
  }
  return { locales, flattenedLocales };
}

const { locales: LOCALES, flattenedLocales: FLATTENED_LOCALES } = loadLocales();

const app = express();
const IP_HASH_SALT = process.env.IP_HASH_SALT || '';
const hasValidIpHashSalt = /^[0-9a-fA-F]{32}$/.test(IP_HASH_SALT);

if (!hasValidIpHashSalt) {
  console.warn('IP_HASH_SALT is not configured; IP-based tracking endpoints will return HTTP 503');
}

function requireIpHashSalt(req, res, next) {
  if (!hasValidIpHashSalt) {
    return res.status(503).json({ error: 'IP-based tracking is unavailable until IP_HASH_SALT is configured' });
  }
  next();
}

// Trust proxy for correct IP behind reverse proxy (nginx, Cloudflare, etc.)
// Trust first proxy only - prevents X-Forwarded-For spoofing
app.set('trust proxy', 1);

// ========================================
// HTTPS ENFORCEMENT
// Force HTTPS on all requests
// ========================================
app.use((req, res, next) => {
  const isSecure = req.secure || req.protocol === 'https' || process.env.NODE_ENV === 'development';
  const isVercel = !!process.env.VERCEL;

  // In development or on Vercel, allow HTTP
  if (!isSecure && (!isVercel || process.env.FORCE_HTTPS !== 'true')) {
    return next();
  }

  // Redirect HTTP to HTTPS
  if (!isSecure) {
    return res.redirect(301, `https://${req.headers.host}${req.url}`);
  }
  next();
});


// Generate CSRF token
function generateCsrfToken() {
  return crypto.randomBytes(32).toString('hex');
}

// Generate session ID
function generateSessionId() {
  return crypto.randomBytes(16).toString('hex');
}

// Validate the token through shared storage so separate function instances agree.
async function validateCsrfToken(token, ipHash, sessionId) {
  if (!sessionId) return false;
  const session = await db.get(
    'SELECT session_id FROM csrf_sessions WHERE csrf_token = ? AND ip_hash = ? AND session_id = ? AND expires > ?',
    [token, ipHash, sessionId, Date.now()]
  );
  return Boolean(session);
}

function storeCsrfTokenInDb(sessionId, token, ipHash, expires) {
  return db.batch([
    {
      sql: 'DELETE FROM csrf_sessions WHERE expires <= ?',
      args: [Date.now()]
    },
    {
      sql: 'INSERT OR REPLACE INTO csrf_sessions (session_id, csrf_token, ip_hash, expires, created_at) VALUES (?, ?, ?, ?, ?)',
      args: [sessionId, token, ipHash, expires, Date.now()]
    }
  ]);
}

// Generate nonce for inline scripts and CSP (must be BEFORE helmet)
app.use((req, res, next) => {
  res.locals.nonce = crypto.randomBytes(16).toString('base64');
  next();
});

// Helmet security headers
app.use(helmet({
  contentSecurityPolicy: {
    directives: {
      defaultSrc: ["'self'"],
      scriptSrc: ["'self'", (req, res) => `'nonce-${res.locals.nonce}'`],
      scriptSrcAttr: ["'unsafe-inline'"], // Required for inline event handlers (font preloading)
      styleSrc: ["'self'", (req, res) => `'nonce-${res.locals.nonce}'`, "'unsafe-inline'", "'sha256-751xxxIO+9Iy8hROZiM+84XeUw5uDx+yv15zDdENm44='", "'sha256-5CVRQCVFME4pD0QBE3klGCnLwAHHLo7rl1vVs9FNFFs='", 'fonts.googleapis.com'], // unsafe-inline for inline accessibility styles
      fontSrc: ["'self'", 'fonts.gstatic.com', 'fonts.googleapis.com'],
      imgSrc: ["'self'", 'data:', 'https:'],
      connectSrc: ["'self'"],
      frameSrc: ["'none'"],
      objectSrc: ["'none'"],
      baseUri: ["'self'"],
      formAction: ["'self'"],
      frameAncestors: ["'none'"],
      upgradeInsecureRequests: [], // Force HTTPS always
    },
  },
  hsts: {
    maxAge: 31536000,
    includeSubDomains: true,
    preload: true
  },
  referrerPolicy: { policy: 'strict-origin-when-cross-origin' },
  xContentTypeOptions: true,
  xFrameOptions: { action: 'deny' },
  xPermittedCrossDomainPolicies: { permittedPolicies: 'none' },
  xDownloadOptions: true,
  xDnsPrefetchControl: { allow: false },
  crossOriginEmbedderPolicy: false,
  crossOriginOpenerPolicy: { policy: 'same-origin' },
  crossOriginResourcePolicy: { policy: 'same-origin' },
}));

// Permissions-Policy header - controls browser features
// Limits access to sensitive APIs for better security
app.use((req, res, next) => {
  res.setHeader('Permissions-Policy', 'accelerometer=(), camera=(), geolocation=(), gyroscope=(), magnetometer=(), microphone=(), payment=(), usb=(), fullscreen=(),picture-in-picture=(), screen-wake-lock=(), web-share=()');
  next();
});

// X-Content-Type-Options header - prevents MIME sniffing
app.use((req, res, next) => {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  next();
});

// Compression middleware - Gzip/Brotli
// Compresses text-based responses for better performance
app.use(compression({
  threshold: 1024,  // Only compress responses > 1KB
  level: 6,         // Compression level (1-9)
  filter: (req, res) => {
    // Don't compress responses with dynamic cache-control
    if (res.getHeader('Cache-Control')?.includes('no-store')) return false;
    return compression.filter(req, res);
  }
}));

// Performance headers middleware
app.use((req, res, next) => {
  // Remove server identification
  res.removeHeader('X-Powered-By');

  // Add ETag support for cache validation
  res.setHeader('ETag', 'W/"' + crypto.createHash('md5').update(Date.now().toString()).digest('hex') + '"');

  next();
});

// Rate limiting with IP fallback for shared IPs (corporate NAT/VPN)
// Uses express-rate-limit's built-in ipKeyGenerator for proper IPv6 handling
function getRateLimitKey(req) {
  // Use the built-in ipKeyGenerator for proper IPv4/IPv6 handling
  // This is the recommended way to get IP for rate limiting
  const ip = rateLimit.ipKeyGenerator(req);

  // Add a hash of user-agent to differentiate users sharing the same IP
  const userAgent = req.headers['user-agent'] || '';
  const uaHash = crypto.createHash('sha256').update(userAgent).digest('hex').substring(0, 8);

  return `${ip}:${uaHash}`;
}

// Rate limiting - general API
const apiLimiter = rateLimit({
  windowMs: 60 * 1000,
  max: 60,
  keyGenerator: getRateLimitKey,
  message: { error: 'Too many requests, please try again later' },
  standardHeaders: true,
  legacyHeaders: false,
  handler: (req, res) => {
    res.status(429).json({ error: 'Too many requests, please try again later' });
  }
});

// Rate limiting - download endpoint (stricter)
const downloadLimiter = rateLimit({
  windowMs: 60 * 1000,
  max: 10,
  keyGenerator: getRateLimitKey,
  message: { error: 'Too many download requests, please try again later' },
  standardHeaders: true,
  legacyHeaders: false,
  handler: (req, res) => {
    res.status(429).json({ error: 'Too many download requests, please try again later' });
  }
});

// Rate limiting - visit tracking
const visitLimiter = rateLimit({
  windowMs: 60 * 1000,
  max: 30,
  keyGenerator: getRateLimitKey,
  message: { error: 'Too many requests, please try again later' },
  standardHeaders: true,
  legacyHeaders: false,
  handler: (req, res) => {
    res.status(429).json({ error: 'Too many requests, please try again later' });
  }
});

// Rate limiting - analytics endpoint
const analyticsLimiter = rateLimit({
  windowMs: 60 * 1000,
  max: 30,
  keyGenerator: getRateLimitKey,
  message: { error: 'Too many analytics requests, please try again later' },
  standardHeaders: true,
  legacyHeaders: false,
  handler: (req, res) => {
    res.status(429).json({ error: 'Too many analytics requests, please try again later' });
  }
});

// Rate limiting - csrf token endpoint
const csrfLimiter = rateLimit({
  windowMs: 60 * 1000,
  max: 10,
  keyGenerator: getRateLimitKey,
  message: { error: 'Too many CSRF token requests, please try again later' },
  standardHeaders: true,
  legacyHeaders: false,
  handler: (req, res) => {
    res.status(429).json({ error: 'Too many CSRF token requests, please try again later' });
  }
});

// CSRF protection middleware for state-changing endpoints
const csrfProtection = async (req, res, next) => {
  // Skip CSRF for GET requests
  if (req.method === 'GET') return next();

  if (!hasValidIpHashSalt) {
    return res.status(503).json({ error: 'IP-based tracking is unavailable until IP_HASH_SALT is configured' });
  }

  // Get token from header, body, or cookie (HttpOnly cookie is primary)
  const token = req.headers['x-csrf-token'] || req.body?._csrf || req.cookies?.csrf_token;
  const sessionId = req.cookies?.csrf_session;
  const ip = req.ip || req.connection.remoteAddress || 'unknown';
  const ipHash = hashIP(ip);

  try {
    if (!token || !(await validateCsrfToken(token, ipHash, sessionId))) {
      return res.status(403).json({ error: 'Invalid CSRF token' });
    }
    next();
  } catch (error) {
    console.error('CSRF validation failed:', error);
    next(error);
  }
};

// Middleware
app.use(cors({
  origin: process.env.NODE_ENV === 'production' ? false : '*',
  credentials: true
}));
app.use(express.json());
app.use(express.urlencoded({ extended: true }));
app.use(cookieParser());

for (const file of ['app.js', 'styles.css', 'manifest.json', 'sw.js']) {
  app.get(`/${file}`, (req, res, next) => {
    res.setHeader('Cache-Control', 'public, max-age=31536000'); // 1 year for immutable assets
    res.sendFile(path.join(__dirname, file), (error) => {
      if (error) next(error);
    });
  });
}
// Static file serving for images with long cache
app.use('/icons', express.static(path.join(__dirname, 'icons'), {
  maxAge: '1y',
  dotfiles: 'deny',
  setHeaders: (res, filePath) => {
    // Enable ETag and add immutable for better cache busting
    res.setHeader('Cache-Control', 'public, max-age=31536000, immutable');
  }
}));
app.get('/screenshot-desktop.png', (req, res, next) => {
  res.setHeader('Cache-Control', 'public, max-age=86400'); // 1 day
  res.sendFile(path.join(__dirname, 'screenshot-desktop.png'), (error) => {
    if (error) next(error);
  });
});
app.use('/locales', express.static(path.join(__dirname, 'locales'), {
  dotfiles: 'deny',
  index: false,
  maxAge: '1h', // Locales cache for 1 hour (can be updated with content changes)
  setHeaders: (res, filePath) => {
    if (filePath.endsWith('.json')) {
      res.setHeader('Content-Type', 'application/json; charset=utf-8');
      res.setHeader('Cache-Control', 'public, max-age=3600, stale-while-revalidate=86400');
    }
  }
}));

// Static file serving for WASM module (pkg directory)
app.use('/pkg', express.static(path.join(__dirname, 'pkg'), {
  dotfiles: 'deny',
  index: false,
  maxAge: '1y',
  setHeaders: (res, filePath) => {
    // Set proper content types for WASM files
    if (filePath.endsWith('.wasm')) {
      res.setHeader('Content-Type', 'application/wasm');
      res.setHeader('Cross-Origin-Embedder-Policy', 'unsafe-allow-unsafe');
      res.setHeader('Cross-Origin-Resource-Policy', 'same-origin');
    }
    if (filePath.endsWith('.js') || filePath.endsWith('.mjs')) {
      res.setHeader('Content-Type', 'application/javascript');
    }
  }
}));

// Serve og-image.svg with proper headers (use flame logo)
app.get('/og-image.svg', (req, res, next) => {
  res.setHeader('Content-Type', 'image/svg+xml');
  res.setHeader('Cache-Control', 'public, max-age=3600');
  res.setHeader('Vary', 'Accept-Encoding');
  res.sendFile(path.join(__dirname, 'logo-flame.svg'), (error) => {
    if (error) next(error);
  });
});

// Serve logo with proper headers (legacy logo.svg for backward compatibility)
app.get(['/logo.svg', '/favicon.ico'], (req, res, next) => {
  res.setHeader('Content-Type', 'image/svg+xml');
  res.setHeader('Cache-Control', 'public, max-age=31536000, immutable');
  res.setHeader('Vary', 'Accept-Encoding');
  res.sendFile(path.join(__dirname, 'logo-flame.svg'), (error) => {
    if (error) next(error);
  });
});

// Apply rate limiters to specific routes (order matters - specific routes first)
app.use('/api/download', downloadLimiter);
app.use('/api/visit', visitLimiter);
app.use('/api/analytics', analyticsLimiter);
app.use('/api/csrf-token', csrfLimiter);
app.use('/api/', apiLimiter);

// Apply CSRF protection to POST endpoints (including analytics now)
app.use('/api/download', csrfProtection);
app.use('/api/visit', csrfProtection);
app.use('/api/analytics', csrfProtection);

// ========================================
// I18N MIDDLEWARE
// ========================================
app.use((req, res, next) => {
  let lang = DEFAULT_LANGUAGE;

  // Match language code at start of path: /en, /en/, /en/anything
  const pathMatch = req.path.match(/^\/(en|fr|es)/);
  if (pathMatch) {
    lang = pathMatch[1];
  } else {
    const acceptLang = req.headers['accept-language'];
    if (acceptLang) {
      const preferred = acceptLang.split(',')[0].split('-')[0].toLowerCase();
      if (SUPPORTED_LANGUAGES.includes(preferred)) {
        lang = preferred;
      } else if (preferred === 'es') {
        // Handle Spanish - check if it should be es
        lang = 'es';
      }
    }
    // Geolocation-based fallback for Spanish-speaking countries
    if (lang === DEFAULT_LANGUAGE) {
      const geoCountry = req.headers['x-vercel-ip-country'] || req.headers['cf-ipcountry'];
      if (geoCountry && SPANISH_SPEAKING_COUNTRIES.includes(geoCountry.toUpperCase())) {
        lang = 'es';
      }
    }
    if (req.query.lang && SUPPORTED_LANGUAGES.includes(req.query.lang)) {
      lang = req.query.lang;
    }
  }

  req.lang = lang;
  req.t = (key) => {
    // Use flattened lookup for O(1) access
    const flattened = FLATTENED_LOCALES[lang];
    if (flattened && key in flattened) {
      return flattened[key];
    }
    // Fallback to nested traversal for non-flattened keys
    const keys = key.split('.');
    let value = LOCALES[lang];
    for (const k of keys) {
      if (value && typeof value === 'object' && k in value) {
        value = value[k];
      } else {
        return key;
      }
    }
    return typeof value === 'string' ? value : key;
  };

  res.locals.lang = lang;
  res.locals.locales = LOCALES[lang];
  res.locals.t = req.t;

  next();
});

// Download page - serve index.html with language injection
app.get('/download', (req, res, next) => {
  next();
});

// Root redirect to default language
app.get('/', (req, res) => {
  res.redirect('/fr');
});

// Language routes - pass to HTML injection middleware for proper lang attribute injection
app.get('/:lang(en|fr|es)', (req, res, next) => {
  next();
});

app.get('/:lang(en|fr|es)/', (req, res, next) => {
  next();
});

app.get('/:lang(en|fr|es)/*', (req, res, next) => {
  next();
});

// ========================================
// FOOTER PAGE ROUTES
// These pages serve the same index.html but with language context
// They are handled by the HTML injection middleware which serves index.html for all language routes
// ========================================
app.get('/:lang(en|fr|es)/changelog', (req, res, next) => {
  next(); // Will be handled by HTML injection middleware
});

app.get('/:lang(en|fr|es)/privacy', (req, res, next) => {
  next(); // Will be handled by HTML injection middleware
});

app.get('/:lang(en|fr|es)/terms', (req, res, next) => {
  next(); // Will be handled by HTML injection middleware
});

app.get('/:lang(en|fr|es)/cookies', (req, res, next) => {
  next(); // Will be handled by HTML injection middleware
});

app.get('/:lang(en|fr|es)/security-disclosure', (req, res, next) => {
  next(); // Will be handled by HTML injection middleware
});

app.get('/:lang(en|fr|es)/contact', (req, res, next) => {
  next(); // Will be handled by HTML injection middleware
});

// Also handle non-prefixed routes (redirect to default language)
app.get('/changelog', (req, res) => {
  res.redirect(`/fr/changelog`);
});

app.get('/privacy', (req, res) => {
  res.redirect(`/fr/privacy`);
});

app.get('/terms', (req, res) => {
  res.redirect(`/fr/terms`);
});

app.get('/cookies', (req, res) => {
  res.redirect(`/fr/cookies`);
});

app.get('/security-disclosure', (req, res) => {
  res.redirect(`/fr/security-disclosure`);
});

app.get('/contact', (req, res) => {
  res.redirect(`/fr/contact`);
});

// ========================================
// HTML INJECTION MIDDLEWARE (must run AFTER i18n middleware)
// Inject CSP nonce into HTML responses BEFORE static file serving
app.use(async (req, res, next) => {
  const accept = req.headers.accept || '';
  // Check if path starts with a supported language code
  const langMatch = req.path.match(/^\/(en|fr|es)/);
  const isLangRoute = Boolean(langMatch);
  const isHtmlRequest = accept.includes('text/html') ||
                        req.path === '/' ||
                        req.path === '/download' ||
                        req.path.endsWith('.html') ||
                        isLangRoute;

  if (isHtmlRequest) {
    try {
      let htmlPath;
      if (req.path === '/' || req.path === '') {
        htmlPath = path.join(__dirname, 'index.html');
      } else if (req.path === '/download') {
        htmlPath = path.join(__dirname, 'index.html');
      } else if (isLangRoute) {
        htmlPath = path.join(__dirname, 'index.html');
      } else if (req.path.endsWith('.html')) {
        htmlPath = path.join(__dirname, req.path);
      } else {
        return next();
      }

      const html = await fs.promises.readFile(htmlPath, 'utf8');

      const nonce = res.locals.nonce || '';
      // Detect language early for initial render (URL param > localStorage would require JS)
      let initialLang = DEFAULT_LANGUAGE;
      const urlParams = new URL(req.url, `http://${req.headers.host}`).searchParams;
      const urlLang = urlParams.get('lang');
      if (urlLang && SUPPORTED_LANGUAGES.includes(urlLang)) {
        initialLang = urlLang;
      } else if (SUPPORTED_LANGUAGES.includes(req.lang)) {
        initialLang = req.lang;
      }

      const modifiedHtml = html
        .replace('<meta name="csp-nonce" id="csp-nonce" content="">', `<meta name="csp-nonce" id="csp-nonce" content="${nonce}">`)
        .replace(/<html[^>]*lang="[^"]*"[^>]*>/, `<html lang="${initialLang}" data-theme="light">`)
        .replace('</head>', `<script nonce="${nonce}">window.__INITIAL_LANG__ = '${initialLang}';</script></head>`);

      res.set('Content-Type', 'text/html; charset=utf-8');
      return res.send(modifiedHtml);
    } catch (err) {
      return next();
    }
  }
  next();
});

// ========================================
// LOCALE API ENDPOINTS
// ========================================
app.get('/api/locales/:lang', (req, res) => {
  const lang = req.params.lang;
  if (!SUPPORTED_LANGUAGES.includes(lang)) {
    return res.status(404).json({ error: 'Language not supported' });
  }
  res.json(LOCALES[lang]);
});

app.get('/api/locales', (req, res) => {
  res.json({
    supported: SUPPORTED_LANGUAGES,
    default: DEFAULT_LANGUAGE,
    current: req.lang
  });
});

// ========================================
// ANALYTICS ENDPOINT (Privacy-first)
// ========================================

// Sanitize event data - prevent prototype pollution and XSS
function sanitizeEvent(event) {
  if (!event || typeof event !== 'object' || Array.isArray(event) || event.constructor !== Object) {
    return null;
  }

  const safeEvent = {};
  const allowedKeys = ['type', 'timestamp', 'url', 'referrer', 'platform', 'language', 'theme'];

  for (const key of allowedKeys) {
    if (Object.prototype.hasOwnProperty.call(event, key)) {
      safeEvent[key] = event[key];
    }
  }

  if (!ALLOWED_EVENT_TYPES.has(safeEvent.type)) {
    return null;
  }

  // Additional XSS prevention: escape HTML in string fields
  function escapeHtml(str) {
    if (typeof str !== 'string') return str;
    return str
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#x27;');
  }

  const sanitized = {
    type: safeEvent.type,
    timestamp: safeEvent.timestamp || Date.now(),
  };

  if (safeEvent.url && typeof safeEvent.url === 'string') {
    try {
      sanitized.url = new URL(safeEvent.url).pathname;
      sanitized.url = escapeHtml(sanitized.url);
    } catch (e) {
      // Invalid URL - skip
    }
  }

  if (safeEvent.referrer && typeof safeEvent.referrer === 'string') {
    try {
      sanitized.referrer = new URL(safeEvent.referrer).origin;
      sanitized.referrer = escapeHtml(sanitized.referrer);
    } catch (e) {
      // Invalid URL - skip
    }
  }

  if (safeEvent.platform && typeof safeEvent.platform === 'string' && ALLOWED_DOWNLOAD_PLATFORMS.has(safeEvent.platform)) {
    sanitized.platform = escapeHtml(safeEvent.platform);
  }
  if (safeEvent.language && typeof safeEvent.language === 'string' && ALLOWED_LANGUAGES.has(safeEvent.language)) {
    sanitized.language = escapeHtml(safeEvent.language);
  }
  if (safeEvent.theme && typeof safeEvent.theme === 'string' && ALLOWED_THEMES.has(safeEvent.theme)) {
    sanitized.theme = escapeHtml(safeEvent.theme);
  }

  return sanitized;
}

// Analytics endpoint - accepts batch of events or single event
app.post('/api/analytics', async (req, res) => {
  try {
    let events = [];

    if (Array.isArray(req.body.events)) {
      events = req.body.events;
    } else if (req.body.type) {
      events = [req.body];
    } else {
      return res.status(400).json({ error: 'Expected events array or single event object' });
    }

    const sanitizedEvents = events
      .map(sanitizeEvent)
      .filter(Boolean);

    if (sanitizedEvents.length === 0) {
      return res.status(400).json({ error: 'No valid events' });
    }

    await db.batch(sanitizedEvents.map((event) => ({
      sql: 'INSERT INTO analytics (type, data, timestamp) VALUES (?, ?, ?)',
      args: [event.type, JSON.stringify(event), event.timestamp]
    })));

    res.json({
      success: true,
      accepted: sanitizedEvents.length,
      rejected: events.length - sanitizedEvents.length
    });
  } catch (err) {
    console.error('Analytics error:', err);
    res.status(500).json({ error: 'Failed to process analytics' });
  }
});

// Get analytics stats (for admin/dashboard)
app.get('/api/analytics/stats', async (req, res) => {
  try {
    const rows = await db.all(
      `SELECT type, COUNT(*) as count, MIN(timestamp) as first, MAX(timestamp) as last
       FROM analytics
       GROUP BY type
       ORDER BY count DESC`
    );
    res.json({ events: rows });
  } catch (err) {
    console.error('Analytics stats error:', err);
    res.status(500).json({ error: 'Failed to fetch analytics stats' });
  }
});

// ========================================
// SITEMAP.XML ENDPOINT
// ========================================
// Static sitemap.xml (preferred for SEO - serves pre-built file)
// Can be disabled by setting SITEMAP_STATIC=false env var
const useStaticSitemap = process.env.SITEMAP_STATIC !== 'false';

if (useStaticSitemap) {
  app.get(['/sitemap.xml', '/:lang(en|fr|es)/sitemap.xml'], (req, res) => {
    res.set({
      'Content-Type': 'application/xml; charset=utf-8',
      'Cache-Control': 'public, max-age=3600, stale-while-revalidate=86400' // 1 hour cache
    });
    res.sendFile(path.join(__dirname, 'sitemap.xml'));
  });
} else {
  // Dynamic sitemap generation fallback
  app.get(['/sitemap.xml', '/:lang(en|fr|es)/sitemap.xml'], (req, res) => {
    const baseUrl = process.env.BASE_URL || 'https://browser.dev';
    const currentLang = req.lang || DEFAULT_LANGUAGE;

    const routes = [
      { path: '', changefreq: 'weekly', priority: 1.0 },
      { path: 'features', changefreq: 'monthly', priority: 0.8 },
      { path: 'security', changefreq: 'monthly', priority: 0.8 },
      { path: 'extensions', changefreq: 'monthly', priority: 0.8 },
      { path: 'download', changefreq: 'monthly', priority: 0.9 }
    ];

    let xml = '<?xml version="1.0" encoding="UTF-8"?>\n';
    xml += '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9" xmlns:xhtml="http://www.w3.org/1999/xhtml">\n';

    for (const route of routes) {
      const url = `${baseUrl}/${route.path}`;
      xml += '  <url>\n';
      xml += `    <loc>${url}</loc>\n`;
      xml += `    <changefreq>${route.changefreq}</changefreq>\n`;
      xml += `    <priority>${route.priority}</priority>\n`;

      for (const lang of SUPPORTED_LANGUAGES) {
        const altUrl = `${baseUrl}/${lang}/${route.path}`;
        const hreflang = lang === 'fr' ? 'fr-FR' : lang === 'es' ? 'es-ES' : 'en-US';
        xml += `    <xhtml:link rel="alternate" hreflang="${hreflang}" href="${altUrl}" />\n`;
      }
      xml += '  </url>\n';
    }

    xml += '</urlset>';

    res.set('Content-Type', 'application/xml; charset=utf-8');
    res.send(xml);
  });
}

// ========================================
// ROBOTS.TXT ENDPOINT
// ========================================
app.get(['/robots.txt', '/:lang(en|fr|es)/robots.txt'], (req, res) => {
  const baseUrl = process.env.BASE_URL || 'https://browser.dev';

  let txt = 'User-agent: *\n';
  txt += 'Allow: /\n\n';
  txt += `Sitemap: ${baseUrl}/sitemap.xml\n`;
  txt += `\n# Host\nHost: ${baseUrl.replace('https://', '')}\n`;

  res.set('Content-Type', 'text/plain; charset=utf-8');
  res.send(txt);
});

// ========================================
// OPTIMIZATION #3: Pre-routed download file check
// Uses pre-computed LOCAL_DOWNLOADS to avoid repeated fs.existsSync calls
// ========================================

// Pre-computed file info for downloads
const DOWNLOAD_FILES = {
  win: { name: 'ACE-win-x64.exe', type: 'application/octet-stream' },
  mac: { name: 'ACE-mac-arm64.dmg', type: 'application/x-apple-diskimage' },
  linux: { name: 'ACE-linux.AppImage', type: 'application/octet-stream' }
};

// Pre-check which download files exist locally at startup
const LOCAL_DOWNLOADS = {};
for (const [platform, info] of Object.entries(DOWNLOAD_FILES)) {
  const localPath = path.join(__dirname, 'downloads', info.name);
  LOCAL_DOWNLOADS[platform] = fs.existsSync(localPath);
}

// Simple IP hashing for privacy with validation
function hashIP(ip) {
  const salt = IP_HASH_SALT;
  if (!salt) {
    console.error('ERROR: IP_HASH_SALT environment variable is required but not set');
    throw new Error('IP_HASH_SALT environment variable is required');
  }
  // Validate salt length (should be 32 chars = 16 bytes hex)
  if (salt.length !== 32 || !/^[0-9a-fA-F]+$/.test(salt)) {
    console.error('ERROR: IP_HASH_SALT must be a 32-character hex string');
    throw new Error('IP_HASH_SALT must be a 32-character hex string');
  }
  return crypto.createHash('sha256').update(ip + salt).digest('hex').substring(0, 16);
}

// CSRF token endpoint with session binding and rate limiting
app.get('/api/csrf-token', requireIpHashSalt, async (req, res) => {
  try {
    const ip = req.ip || req.connection.remoteAddress || 'unknown';
    const ipHash = hashIP(ip);
    const sessionId = generateSessionId();
    const token = generateCsrfToken();
    const expires = Date.now() + 60 * 60 * 1000;

    await storeCsrfTokenInDb(sessionId, token, ipHash, expires);

    const isProduction = process.env.NODE_ENV === 'production';
    res.cookie('csrf_token', token, {
      httpOnly: true,
      secure: isProduction,
      sameSite: 'strict',
      maxAge: 60 * 60 * 1000,
      path: '/'
    });
    res.cookie('csrf_session', sessionId, {
      httpOnly: true,
      secure: isProduction,
      sameSite: 'strict',
      maxAge: 60 * 60 * 1000,
      path: '/'
    });

    res.json({ csrfToken: token });
  } catch (error) {
    console.error('Error creating CSRF token:', error);
    res.status(500).json({ error: 'Failed to create CSRF token' });
  }
});

// ========================================
// STATS CACHE WITH TTL
// Optimization #1: Cache stats to reduce database load
// The browser polls stats every 15 seconds (STATS_REFRESH_INTERVAL = 15000ms)
// Caching for 5 seconds reduces database queries by ~67%
// ========================================
const STATS_CACHE_TTL = 5000; // 5 seconds cache

// Stats cache structure
let statsCache = {
  data: null,
  timestamp: 0
};

// Fetch current stats from database (with caching)
async function fetchStats() {
  const now = Date.now();

  // Check cache first
  if (statsCache.data && (now - statsCache.timestamp) < STATS_CACHE_TTL) {
    return statsCache.data;
  }

  // Cache miss - fetch from database
  const [rows, activeUsers] = await Promise.all([
    db.all('SELECT key, value FROM stats WHERE key NOT IN (?, ?)', ['extensions_available', 'stars_count']),
    db.get("SELECT COUNT(*) AS count FROM visitors WHERE last_visit >= datetime('now', '-5 minutes')")
  ]);
  const stats = Object.fromEntries(rows.map((row) => [row.key, row.value]));
  stats.active_users = activeUsers.count;

  // Update cache
  statsCache = {
    data: stats,
    timestamp: now
  };

  return stats;
}

async function updateStat(key, delta) {
  await db.run(
    `INSERT INTO stats (key, value) VALUES (?, ?)
     ON CONFLICT(key) DO UPDATE SET value = stats.value + excluded.value, updated_at = CURRENT_TIMESTAMP`,
    [key, delta]
  );
  return fetchStats();
}

// Get stats (REST endpoint for initial load / fallback)
app.get('/api/stats', async (req, res) => {
  try {
    const stats = await fetchStats();
    res.json(stats);
  } catch (err) {
    console.error('Error fetching stats:', err);
    res.status(500).json({ error: 'Failed to fetch stats' });
  }
});

// Track visitor
app.post('/api/visit', async (req, res) => {
  try {
    const ip = req.ip || req.connection.remoteAddress || 'unknown';
    const ipHash = hashIP(ip);

    const result = await db.run('INSERT OR IGNORE INTO visitors (ip_hash) VALUES (?)', [ipHash]);
    if (result.rowsAffected === 1) {
      await updateStat('total_visitors', 1);
    } else {
      await db.run(
        'UPDATE visitors SET last_visit = CURRENT_TIMESTAMP, visit_count = visit_count + 1 WHERE ip_hash = ?',
        [ipHash]
      );
    }

    res.json({ success: true });
  } catch (err) {
    console.error('Error tracking visit:', err);
    res.status(500).json({ error: 'Failed to track visit' });
  }
});

// Serve download file (GET) - serves actual browser installer
// Optimization #3: Uses pre-computed LOCAL_DOWNLOADS to avoid repeated fs.existsSync calls
app.get('/api/download', requireIpHashSalt, async (req, res) => {
  try {
    const platform = req.query.platform;
    if (!platform || !ALLOWED_DOWNLOAD_PLATFORMS.has(platform)) {
      return res.status(400).json({ error: 'Invalid platform parameter' });
    }

    const ip = req.ip || req.connection.remoteAddress || 'unknown';
    const userAgent = req.get('User-Agent') || 'unknown';
    const ipHash = hashIP(ip);

    await db.run(
      'INSERT INTO downloads (platform, user_agent, ip_hash) VALUES (?, ?, ?)',
      [platform, userAgent, ipHash]
    );
    await updateStat('total_downloads', 1);

    // Use pre-computed download info
    const downloadInfo = DOWNLOAD_FILES[platform];

    // Use pre-checked file existence from LOCAL_DOWNLOADS
    if (LOCAL_DOWNLOADS[platform]) {
      const localPath = path.join(__dirname, 'downloads', downloadInfo.name);
      res.set({
        'Content-Type': downloadInfo.type,
        'Content-Disposition': `attachment; filename="${downloadInfo.name}"`,
        'Cache-Control': 'private, no-cache, no-store, must-revalidate',
        'Pragma': 'no-cache',
        'Expires': '0'
      });
      res.sendFile(localPath);
    } else {
      // Redirect to GitHub releases for actual download
      res.json({
        success: true,
        platform,
        filename: downloadInfo.name,
        download_url: `https://github.com/an06s/browser/releases/latest/download/${downloadInfo.name}`
      });
    }
  } catch (err) {
    console.error('Error tracking download:', err);
    res.status(500).json({ error: 'Failed to track download' });
  }
});

// Track download (POST) - alternative tracking endpoint
app.post('/api/download', async (req, res) => {
  try {
    const { platform } = req.body;

    if (!platform || !ALLOWED_DOWNLOAD_PLATFORMS.has(platform)) {
      return res.status(400).json({ error: 'Invalid platform parameter' });
    }

    const ip = req.ip || req.connection.remoteAddress || 'unknown';
    const userAgent = req.get('User-Agent') || 'unknown';
    const ipHash = hashIP(ip);

    await db.run(
      'INSERT INTO downloads (platform, user_agent, ip_hash) VALUES (?, ?, ?)',
      [platform, userAgent, ipHash]
    );
    await updateStat('total_downloads', 1);

    res.json({ success: true });
  } catch (err) {
    console.error('Error tracking download:', err);
    res.status(500).json({ error: 'Failed to track download' });
  }
});

module.exports = app;

if (require.main === module) {
  const port = process.env.PORT || 3000;
  db.ready.then(() => {
    app.listen(port, () => {
      console.log(`Website server running at http://localhost:${port}`);
    });
  }).catch((error) => {
    console.error('Website startup failed:', error);
    process.exitCode = 1;
  });
}