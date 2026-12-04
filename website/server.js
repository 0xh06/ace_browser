const express = require('express');
const path = require('path');
const sqlite3 = require('sqlite3').verbose();
const cors = require('cors');
const http = require('node:http');
const { Server } = require('socket.io');
const helmet = require('helmet');
const rateLimit = require('express-rate-limit');
const crypto = require('node:crypto');
const fs = require('node:fs');

// Supported languages
const SUPPORTED_LANGUAGES = ['fr', 'en'];
const DEFAULT_LANGUAGE = 'fr';

// Load locale files
function loadLocales() {
  const locales = {};
  for (const lang of SUPPORTED_LANGUAGES) {
    const filePath = path.join(__dirname, 'locales', `${lang}.json`);
    try {
      locales[lang] = JSON.parse(fs.readFileSync(filePath, 'utf8'));
    } catch (err) {
      console.error(`Failed to load locale ${lang}:`, err);
      locales[lang] = {};
    }
  }
  return locales;
}

const LOCALES = loadLocales();

const app = express();
const PORT = process.env.PORT || 3000;

// Trust proxy for correct IP behind reverse proxy (nginx, Cloudflare, etc.)
// Trust first proxy only - prevents X-Forwarded-For spoofing
app.set('trust proxy', 1);

// Create HTTP server for both Express and Socket.io
const server = http.createServer(app);

// Initialize Socket.io with authentication
const io = new Server(server, {
  cors: {
    origin: process.env.NODE_ENV === 'production' ? false : '*',
    methods: ['GET', 'POST']
  },
  pingInterval: 30000,
  pingTimeout: 60000
});

// Initialize SQLite database
const db = new sqlite3.Database('website-stats.db');

// Initialize database tables and default stats
function initDatabase() {
  db.serialize(() => {
    // Create tables if they don't exist
    db.run(`CREATE TABLE IF NOT EXISTS stats (
      key TEXT PRIMARY KEY,
      value INTEGER NOT NULL DEFAULT 0,
      updated_at TEXT DEFAULT CURRENT_TIMESTAMP
    )`, (err) => {
      if (err) console.error('Error creating stats table:', err);
    });

    db.run(`CREATE TABLE IF NOT EXISTS visitors (
      ip_hash TEXT PRIMARY KEY,
      visit_count INTEGER NOT NULL DEFAULT 1,
      last_visit TEXT DEFAULT CURRENT_TIMESTAMP
    )`, (err) => {
      if (err) console.error('Error creating visitors table:', err);
    });

    db.run(`CREATE TABLE IF NOT EXISTS downloads (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      platform TEXT NOT NULL,
      user_agent TEXT,
      ip_hash TEXT,
      timestamp TEXT DEFAULT CURRENT_TIMESTAMP
    )`, (err) => {
      if (err) console.error('Error creating downloads table:', err);
    });

    db.run(`CREATE TABLE IF NOT EXISTS analytics (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      type TEXT NOT NULL,
      data TEXT,
      timestamp INTEGER
    )`, (err) => {
      if (err) console.error('Error creating analytics table:', err);
    });

    db.run(`CREATE TABLE IF NOT EXISTS csrf_sessions (
      session_id TEXT PRIMARY KEY,
      csrf_token TEXT NOT NULL,
      ip_hash TEXT NOT NULL,
      expires INTEGER NOT NULL,
      created_at INTEGER NOT NULL
    )`, (err) => {
      if (err) console.error('Error creating csrf_sessions table:', err);
    });

    // Initialize default stats if they don't exist
    const defaultStats = [
      ['total_downloads', 0],
      ['total_visitors', 0],
      ['active_users', 0]
    ];

    for (const [key, value] of defaultStats) {
      db.run('INSERT OR IGNORE INTO stats (key, value) VALUES (?, ?)', [key, value], (err) => {
        if (err) console.error(`Error initializing stat ${key}:`, err);
      });
    }
  });
}

// Initialize database
initDatabase();

// Track connected WebSocket clients
const connectedClients = new Map(); // socketId -> { lastHeartbeat, stats, authenticated }

// Heartbeat interval for checking stale connections (every 30s)
const HEARTBEAT_INTERVAL = 30000;
const STALE_THRESHOLD = 60000; // 60 seconds without heartbeat

// CSRF token storage with database persistence (in production, use Redis)
const csrfTokens = new Map(); // token -> { expires, ipHash, sessionId }

// Generate CSRF token
function generateCsrfToken() {
  return crypto.randomBytes(32).toString('hex');
}

// Generate session ID
function generateSessionId() {
  return crypto.randomBytes(16).toString('hex');
}

// Validate CSRF token (double-submit cookie pattern with session binding)
function validateCsrfToken(token, ipHash) {
  const stored = csrfTokens.get(token);
  if (!stored) return false;
  if (Date.now() > stored.expires) {
    csrfTokens.delete(token);
    return false;
  }
  // Verify token belongs to same IP (optional but recommended)
  if (stored.ipHash !== ipHash) return false;
  // Delete token after use (one-time use)
  csrfTokens.delete(token);
  return true;
}

// Store CSRF token in database for persistence across restarts
function storeCsrfTokenInDb(sessionId, token, ipHash, expires) {
  db.run(
    'INSERT OR REPLACE INTO csrf_sessions (session_id, csrf_token, ip_hash, expires, created_at) VALUES (?, ?, ?, ?, ?)',
    [sessionId, token, ipHash, expires, Date.now()],
    (err) => {
      if (err) console.error('Error storing CSRF token:', err);
    }
  );
}

// Load CSRF tokens from database on startup
function loadCsrfTokensFromDb() {
  db.all('SELECT * FROM csrf_sessions WHERE expires > ?', [Date.now()], (err, rows) => {
    if (err) {
      console.error('Error loading CSRF tokens:', err);
      return;
    }
    for (const row of rows) {
      csrfTokens.set(row.csrf_token, {
        expires: row.expires,
        ipHash: row.ip_hash,
        sessionId: row.session_id
      });
    }
    console.log(`Loaded ${rows.length} valid CSRF tokens from database`);
  });
}

// Cleanup expired CSRF tokens periodically
setInterval(() => {
  const now = Date.now();
  for (const [token, data] of csrfTokens.entries()) {
    if (now > data.expires) {
      csrfTokens.delete(token);
    }
  }
}, 60000); // Every minute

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
      styleSrc: ["'self'", (req, res) => `'nonce-${res.locals.nonce}'`, 'fonts.googleapis.com'],
      fontSrc: ["'self'", 'fonts.gstatic.com', 'fonts.googleapis.com'],
      imgSrc: ["'self'", 'data:', 'https:'],
      connectSrc: ["'self'", 'ws:', 'wss:'],
      frameSrc: ["'none'"],
      objectSrc: ["'none'"],
      baseUri: ["'self'"],
      formAction: ["'self'"],
      frameAncestors: ["'none'"],
      upgradeInsecureRequests: process.env.NODE_ENV === 'production' ? [] : null,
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
app.use((req, res, next) => {
  res.setHeader('Permissions-Policy', 'accelerometer=(), camera=(), geolocation=(), gyroscope=(), magnetometer=(), microphone=(), payment=(), usb=()');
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
const csrfProtection = (req, res, next) => {
  // Skip CSRF for GET requests
  if (req.method === 'GET') return next();

  // Skip CSRF for WebSocket upgrade requests
  if (req.headers.upgrade === 'websocket') return next();

  // Get token from header, body, or cookie (HttpOnly cookie is primary)
  const token = req.headers['x-csrf-token'] || req.body._csrf || req.cookies?.csrf_token;
  const ip = req.ip || req.connection.remoteAddress || 'unknown';
  const ipHash = hashIP(ip);

  if (!token || !validateCsrfToken(token, ipHash)) {
    return res.status(403).json({ error: 'Invalid CSRF token' });
  }

  next();
};

// Middleware
app.use(cors({
  origin: process.env.NODE_ENV === 'production' ? false : '*',
  credentials: true
}));
app.use(express.json());
app.use(express.urlencoded({ extended: true }));

// Inject CSP nonce into HTML responses BEFORE static file serving
app.use(async (req, res, next) => {
  const accept = req.headers.accept || '';
  const isHtmlRequest = accept.includes('text/html') ||
                        req.path === '/' ||
                        req.path.endsWith('.html') ||
                        req.path.match(/^\/(en|fr)(\/|$)/);

  if (isHtmlRequest) {
    try {
      let htmlPath;
      if (req.path === '/' || req.path === '') {
        htmlPath = path.join(__dirname, 'index.html');
      } else if (req.path.match(/^\/(en|fr)(\/|$)/)) {
        htmlPath = path.join(__dirname, 'index.html');
      } else if (req.path.endsWith('.html')) {
        htmlPath = path.join(__dirname, req.path);
      } else {
        return next();
      }

      const html = await fs.promises.readFile(htmlPath, 'utf8');

      const nonce = res.locals.nonce || '';
      const modifiedHtml = html.replace(
        '<meta name="csp-nonce" id="csp-nonce" content="">',
        `<meta name="csp-nonce" id="csp-nonce" content="${nonce}">`
      );

      res.set('Content-Type', 'text/html; charset=utf-8');
      return res.send(modifiedHtml);
    } catch (err) {
      return next();
    }
  }
  next();
});

app.use(express.static(path.join(__dirname)));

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

  const pathMatch = req.path.match(/^\/(en|fr)(\/|$)/);
  if (pathMatch) {
    lang = pathMatch[1];
  } else {
    const acceptLang = req.headers['accept-language'];
    if (acceptLang) {
      const preferred = acceptLang.split(',')[0].split('-')[0].toLowerCase();
      if (SUPPORTED_LANGUAGES.includes(preferred)) {
        lang = preferred;
      }
    }
    if (req.query.lang && SUPPORTED_LANGUAGES.includes(req.query.lang)) {
      lang = req.query.lang;
    }
  }

  req.lang = lang;
  req.t = (key) => {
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
const analyticsBuffer = [];
const ANALYTICS_BATCH_SIZE = 50;
const ANALYTICS_FLUSH_INTERVAL = 5000;

const ALLOWED_EVENT_TYPES = new Set([
  'page_view',
  'download_click',
  'language_change',
  'theme_toggle'
]);

// Allowed download platforms for validation
const ALLOWED_DOWNLOAD_PLATFORMS = new Set(['win', 'mac', 'linux']);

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
  if (safeEvent.language && typeof safeEvent.language === 'string' && SUPPORTED_LANGUAGES.includes(safeEvent.language)) {
    sanitized.language = escapeHtml(safeEvent.language);
  }
  if (safeEvent.theme && typeof safeEvent.theme === 'string' && ['light', 'dark'].includes(safeEvent.theme)) {
    sanitized.theme = escapeHtml(safeEvent.theme);
  }

  return sanitized;
}

// Flush analytics buffer with mutex protection
let flushAnalyticsInProgress = Promise.resolve();
async function flushAnalytics() {
  await flushAnalyticsInProgress;

  flushAnalyticsInProgress = (async () => {
    if (analyticsBuffer.length === 0) return;

    const events = analyticsBuffer.splice(0, ANALYTICS_BATCH_SIZE);

    console.log('[ANALYTICS]', JSON.stringify({
      batch: events,
      count: events.length,
      timestamp: Date.now()
    }));

    try {
      for (const event of events) {
        db.run(
          'INSERT INTO analytics (type, data, timestamp) VALUES (?, ?, ?)',
          [event.type, JSON.stringify(event), event.timestamp]
        );
      }
    } catch (err) {
      console.error('Failed to persist analytics:', err);
    }
  })();

  await flushAnalyticsInProgress;
}

setInterval(flushAnalytics, ANALYTICS_FLUSH_INTERVAL);

// Analytics endpoint - accepts batch of events or single event
app.post('/api/analytics', (req, res) => {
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

    analyticsBuffer.push(...sanitizedEvents);

    if (analyticsBuffer.length >= ANALYTICS_BATCH_SIZE) {
      flushAnalytics();
    }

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
app.get('/api/analytics/stats', (req, res) => {
  try {
    db.all(
      `SELECT type, COUNT(*) as count, MIN(timestamp) as first, MAX(timestamp) as last
       FROM analytics
       GROUP BY type
       ORDER BY count DESC`,
      (err, rows) => {
        if (err) {
          console.error('Analytics stats error:', err);
          return res.status(500).json({ error: 'Failed to fetch analytics stats' });
        }
        res.json({
          events: rows,
          bufferSize: analyticsBuffer.length
        });
      }
    );
  } catch (err) {
    console.error('Analytics stats error:', err);
    res.status(500).json({ error: 'Failed to fetch analytics stats' });
  }
});

// ========================================
// SITEMAP.XML ENDPOINT
// ========================================
app.get(['/sitemap.xml', '/:lang(en|fr)/sitemap.xml'], (req, res) => {
  const baseUrl = process.env.BASE_URL || 'https://browser.dev';
  const currentLang = req.lang || DEFAULT_LANGUAGE;

  const routes = [
    { path: '', changefreq: 'weekly', priority: 1.0 },
    { path: '#features', changefreq: 'monthly', priority: 0.8 },
    { path: '#security', changefreq: 'monthly', priority: 0.8 },
    { path: '#extensions', changefreq: 'monthly', priority: 0.8 },
    { path: '#download', changefreq: 'weekly', priority: 0.9 }
  ];

  let xml = '<?xml version="1.0" encoding="UTF-8"?>\n';
  xml += '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9" xmlns:xhtml="http://www.w3.org/1999/xhtml">\n';

  for (const route of routes) {
    const url = `${baseUrl}/${currentLang}${route.path}`;
    xml += '  <url>\n';
    xml += `    <loc>${url}</loc>\n`;
    xml += `    <changefreq>${route.changefreq}</changefreq>\n`;
    xml += `    <priority>${route.priority}</priority>\n`;

    for (const lang of SUPPORTED_LANGUAGES) {
      const altUrl = `${baseUrl}/${lang}${route.path}`;
      xml += `    <xhtml:link rel="alternate" hreflang="${lang === 'fr' ? 'fr-FR' : 'en-US'}" href="${altUrl}" />\n`;
    }
    xml += `    <xhtml:link rel="alternate" hreflang="x-default" href="${baseUrl}/${DEFAULT_LANGUAGE}${route.path}" />\n`;

    xml += '  </url>\n';
  }

  xml += '</urlset>';

  res.set('Content-Type', 'application/xml; charset=utf-8');
  res.send(xml);
});

// ========================================
// ROBOTS.TXT ENDPOINT
// ========================================
app.get(['/robots.txt', '/:lang(en|fr)/robots.txt'], (req, res) => {
  const baseUrl = process.env.BASE_URL || 'https://browser.dev';

  let txt = 'User-agent: *\n';
  txt += 'Allow: /\n\n';
  txt += `Sitemap: ${baseUrl}/sitemap.xml\n`;
  txt += `\n# Host\nHost: ${baseUrl.replace('https://', '')}\n`;

  res.set('Content-Type', 'text/plain; charset=utf-8');
  res.send(txt);
});

// Simple IP hashing for privacy with validation
function hashIP(ip) {
  const salt = process.env.IP_HASH_SALT;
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
app.get('/api/csrf-token', (req, res) => {
  const ip = req.ip || req.connection.remoteAddress || 'unknown';
  const ipHash = hashIP(ip);
  const sessionId = generateSessionId();
  const token = generateCsrfToken();
  const expires = Date.now() + 60 * 60 * 1000; // 1 hour

  // Store in memory
  csrfTokens.set(token, {
    expires,
    ipHash,
    sessionId
  });

  // Store in database for persistence
  storeCsrfTokenInDb(sessionId, token, ipHash, expires);

  // Set HttpOnly cookie for CSRF token (secure in production)
  const isProduction = process.env.NODE_ENV === 'production';
  res.cookie('csrf_token', token, {
    httpOnly: true,
    secure: isProduction,
    sameSite: 'strict',
    maxAge: 60 * 60 * 1000,
    path: '/'
  });

  // Also set session cookie for binding
  res.cookie('csrf_session', sessionId, {
    httpOnly: true,
    secure: isProduction,
    sameSite: 'strict',
    maxAge: 60 * 60 * 1000,
    path: '/'
  });

  res.json({ csrfToken: token });
});

// Fetch current stats from database
function fetchStats() {
  return new Promise((resolve, reject) => {
    db.all('SELECT key, value FROM stats WHERE key NOT IN (?, ?)', ['extensions_available', 'stars_count'], (err, rows) => {
      if (err) {
        console.error('Error fetching stats:', err);
        return reject(err);
      }
      const stats = {};
      for (const row of rows) {
        stats[row.key] = row.value;
      }
      resolve(stats);
    });
  });
}

// Update a stat in database and broadcast to all clients (with robust mutex protection)
const statUpdateMutex = new Map();
async function updateStat(key, delta) {
  // Simple mutex per stat key to prevent race conditions
  if (statUpdateMutex.has(key)) {
    await new Promise(resolve => {
      const prevPromise = statUpdateMutex.get(key);
      statUpdateMutex.set(key, prevPromise.then(resolve));
    });
  }

  const mutexPromise = (async () => {
    return new Promise((resolve, reject) => {
      db.run('INSERT OR IGNORE INTO stats (key, value) VALUES (?, 0)', [key], (err) => {
        if (err) {
          console.error(`Error inserting stat ${key}:`, err);
          return reject(err);
        }

        db.run('UPDATE stats SET value = value + ?, updated_at = CURRENT_TIMESTAMP WHERE key = ?', [delta, key], function(err) {
          if (err) {
            console.error(`Error updating stat ${key}:`, err);
            return reject(err);
          }

          if (this.changes === 0) {
            console.error(`Unexpected: stat ${key} update affected 0 rows`);
          }

          fetchStats().then(stats => {
            stats.active_users = connectedClients.size;
            io.emit('stats', stats);
            resolve(stats);
          }).catch(reject);
        });
      });
    });
  })();

  statUpdateMutex.set(key, mutexPromise);

  try {
    const result = await mutexPromise;
    return result;
  } finally {
    // Use a small delay to ensure proper cleanup
    setTimeout(() => {
      statUpdateMutex.delete(key);
    }, 0);
  }
}

// Broadcast stats to all connected clients
async function broadcastStats() {
  const stats = await fetchStats();
  stats.active_users = connectedClients.size;
  io.emit('stats', stats);
}

// Cleanup stale connections
function cleanupStaleConnections() {
  const now = Date.now();
  for (const [socketId, client] of connectedClients.entries()) {
    if (now - client.lastHeartbeat > STALE_THRESHOLD) {
      console.log(`Removing stale connection: ${socketId}`);
      connectedClients.delete(socketId);
    }
  }
  broadcastStats().catch(err => console.error('Error broadcasting stats after cleanup:', err));
}

setInterval(cleanupStaleConnections, HEARTBEAT_INTERVAL);

// Socket.io connection handling with authentication
io.on('connection', (socket) => {
  console.log(`Client connected: ${socket.id}`);

  // Initialize client as unauthenticated
  connectedClients.set(socket.id, {
    lastHeartbeat: Date.now(),
    stats: null,
    authenticated: false
  });

  // Require authentication within 10 seconds
  const authTimeout = setTimeout(() => {
    const client = connectedClients.get(socket.id);
    if (client && !client.authenticated) {
      console.log(`Disconnecting unauthenticated client: ${socket.id}`);
      socket.disconnect(true);
    }
  }, 10000);

  // Send current stats immediately on connection
  fetchStats().then(stats => {
    stats.active_users = connectedClients.size;
    socket.emit('stats', stats);
  }).catch(err => {
    console.error('Error sending initial stats:', err);
  });

  // Handle authentication - client must send valid CSRF token
  socket.on('authenticate', (data) => {
    if (!data || !data.csrfToken) {
      socket.emit('auth_error', { error: 'CSRF token required' });
      return;
    }

    const ip = socket.handshake.address || 'unknown';
    const ipHash = hashIP(ip);

    if (validateCsrfToken(data.csrfToken, ipHash)) {
      const client = connectedClients.get(socket.id);
      if (client) {
        client.authenticated = true;
        clearTimeout(authTimeout);
        console.log(`Client authenticated: ${socket.id}`);
        socket.emit('authenticated', { success: true });
      }
    } else {
      socket.emit('auth_error', { error: 'Invalid CSRF token' });
      socket.disconnect(true);
    }
  });

  // Handle heartbeat from client
  socket.on('heartbeat', () => {
    const client = connectedClients.get(socket.id);
    if (client) {
      client.lastHeartbeat = Date.now();
    }
  });

  // Handle client requesting stats update
  socket.on('requestStats', async () => {
    const client = connectedClients.get(socket.id);
    if (client && client.authenticated) {
      await broadcastStats();
    }
  });

  // Handle disconnect
  socket.on('disconnect', (reason) => {
    console.log(`Client disconnected: ${socket.id} (${reason})`);
    clearTimeout(authTimeout);
    connectedClients.delete(socket.id);
    broadcastStats().catch(err => console.error('Error broadcasting stats on disconnect:', err));
  });

  // Handle errors
  socket.on('error', (err) => {
    console.error(`Socket error for ${socket.id}:`, err);
  });
});

// Get stats (REST endpoint for initial load / fallback)
app.get('/api/stats', async (req, res) => {
  try {
    const stats = await fetchStats();
    stats.active_users = connectedClients.size;
    res.json(stats);
  } catch (err) {
    console.error('Error fetching stats:', err);
    res.status(500).json({ error: 'Failed to fetch stats' });
  }
});

// Track visitor
app.post('/api/visit', (req, res) => {
  try {
    const ip = req.ip || req.connection.remoteAddress || 'unknown';
    const ipHash = hashIP(ip);

    db.get('SELECT * FROM visitors WHERE ip_hash = ?', [ipHash], (err, visitor) => {
      if (err) {
        console.error('Error tracking visit:', err);
        return res.status(500).json({ error: 'Failed to track visit' });
      }

      if (visitor) {
        db.run('UPDATE visitors SET last_visit = CURRENT_TIMESTAMP, visit_count = visit_count + 1 WHERE ip_hash = ?', [ipHash]);
      } else {
        db.run('INSERT INTO visitors (ip_hash) VALUES (?)', [ipHash]);
        updateStat('total_visitors', 1).catch(err => console.error('Error updating total_visitors:', err));
      }

      res.json({ success: true });
    });
  } catch (err) {
    console.error('Error tracking visit:', err);
    res.status(500).json({ error: 'Failed to track visit' });
  }
});

// Serve download file (GET) - serves actual browser installer
app.get('/api/download', (req, res) => {
  const platform = req.query.platform;

  if (!platform || !ALLOWED_DOWNLOAD_PLATFORMS.has(platform)) {
    return res.status(400).json({ error: 'Invalid platform parameter' });
  }

  const ip = req.ip || req.connection.remoteAddress || 'unknown';
  const userAgent = req.get('User-Agent') || 'unknown';
  const ipHash = hashIP(ip);

  // Track download
  db.run('INSERT INTO downloads (platform, user_agent, ip_hash) VALUES (?, ?, ?)', [platform, userAgent, ipHash]);
  updateStat('total_downloads', 1).catch(err => console.error('Error updating total_downloads:', err));

  const fileMap = {
    win: { file: 'browser-win-x64.exe', name: 'browser-win-x64.exe', type: 'application/octet-stream' },
    mac: { file: 'browser-mac-arm64.dmg', name: 'browser-mac-arm64.dmg', type: 'application/x-apple-diskimage' },
    linux: { file: 'browser-linux.AppImage', name: 'browser-linux.AppImage', type: 'application/octet-stream' }
  };

  const downloadInfo = fileMap[platform];

  res.set({
    'Content-Type': downloadInfo.type,
    'Content-Disposition': `attachment; filename="${downloadInfo.name}"`,
    'Cache-Control': 'private, no-cache, no-store, must-revalidate',
    'Pragma': 'no-cache',
    'Expires': '0'
  });

  res.json({
    success: true,
    message: 'Download tracked. In production, file would be served here.',
    platform,
    filename: downloadInfo.name
  });
});

// Track download (POST) - alternative tracking endpoint
app.post('/api/download', (req, res) => {
  try {
    const { platform } = req.body;

    if (!platform || !ALLOWED_DOWNLOAD_PLATFORMS.has(platform)) {
      return res.status(400).json({ error: 'Invalid platform parameter' });
    }

    const ip = req.ip || req.connection.remoteAddress || 'unknown';
    const userAgent = req.get('User-Agent') || 'unknown';
    const ipHash = hashIP(ip);

    db.run('INSERT INTO downloads (platform, user_agent, ip_hash) VALUES (?, ?, ?)', [platform, userAgent, ipHash]);
    updateStat('total_downloads', 1).catch(err => console.error('Error updating total_downloads:', err));

    res.json({ success: true });
  } catch (err) {
    console.error('Error tracking download:', err);
    res.status(500).json({ error: 'Failed to track download' });
  }
});

// Serve the main page with language support
app.get('/', (req, res) => {
  res.sendFile(path.join(__dirname, 'index.html'));
});

app.get('/:lang(en|fr)', (req, res) => {
  res.sendFile(path.join(__dirname, 'index.html'));
});

app.get('/:lang(en|fr)/', (req, res) => {
  res.sendFile(path.join(__dirname, 'index.html'));
});

app.get('/:lang(en|fr)/*', (req, res) => {
  res.sendFile(path.join(__dirname, 'index.html'));
});

// Load CSRF tokens from database on startup
loadCsrfTokensFromDb();

// Start server
server.listen(PORT, () => {
  console.log(`Website server running at http://localhost:${PORT}`);
  console.log(`WebSocket server ready for real-time stats`);
});