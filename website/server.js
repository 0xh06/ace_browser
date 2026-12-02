const express = require('express');
const path = require('path');
const sqlite3 = require('sqlite3').verbose();
const cors = require('cors');

const app = express();
const PORT = process.env.PORT || 3000;

// Initialize SQLite database
const db = new sqlite3.Database('website-stats.db');

// Create tables if they don't exist
db.serialize(() => {
  db.run(`
    CREATE TABLE IF NOT EXISTS stats (
      key TEXT PRIMARY KEY,
      value INTEGER NOT NULL,
      updated_at DATETIME DEFAULT CURRENT_TIMESTAMP
    )
  `);

  db.run(`
    CREATE TABLE IF NOT EXISTS downloads (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      platform TEXT NOT NULL,
      user_agent TEXT,
      ip_hash TEXT,
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP
    )
  `);

  db.run(`
    CREATE TABLE IF NOT EXISTS visitors (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      ip_hash TEXT UNIQUE NOT NULL,
      first_visit DATETIME DEFAULT CURRENT_TIMESTAMP,
      last_visit DATETIME DEFAULT CURRENT_TIMESTAMP,
      visit_count INTEGER DEFAULT 1
    )
  `);

  // Initialize default stats if not present
  const defaultStats = {
    total_downloads: 0,
    total_visitors: 0,
    active_users: 0,
  };

  for (const [key, value] of Object.entries(defaultStats)) {
    db.get('SELECT 1 FROM stats WHERE key = ?', [key], (err, row) => {
      if (err) {
        console.error('Error checking stat:', err);
        return;
      }
      if (!row) {
        db.run('INSERT INTO stats (key, value) VALUES (?, ?)', [key, value], (err) => {
          if (err) console.error('Error inserting default stat:', err);
        });
      }
    });
  }
});

// Middleware
app.use(cors());
app.use(express.json());
app.use(express.static(path.join(__dirname)));

// Simple IP hashing for privacy
function hashIP(ip) {
  const crypto = require('crypto');
  return crypto.createHash('sha256').update(ip + 'nova-browser-salt').digest('hex').substring(0, 16);
}

// Get stats
app.get('/api/stats', (req, res) => {
  db.all('SELECT key, value FROM stats WHERE key NOT IN (?, ?)', ['extensions_available', 'stars_count'], (err, rows) => {
    if (err) {
      console.error('Error fetching stats:', err);
      return res.status(500).json({ error: 'Failed to fetch stats' });
    }
    const stats = {};
    for (const row of rows) {
      stats[row.key] = row.value;
    }
    res.json(stats);
  });
});

// Track visitor
app.post('/api/visit', (req, res) => {
  try {
    const ip = req.ip || req.connection.remoteAddress || 'unknown';
    const ipHash = hashIP(ip);

    // Check if visitor exists
    db.get('SELECT * FROM visitors WHERE ip_hash = ?', [ipHash], (err, visitor) => {
      if (err) {
        console.error('Error tracking visit:', err);
        return res.status(500).json({ error: 'Failed to track visit' });
      }

      if (visitor) {
        // Update last visit and increment count
        db.run('UPDATE visitors SET last_visit = CURRENT_TIMESTAMP, visit_count = visit_count + 1 WHERE ip_hash = ?', [ipHash]);
      } else {
        // New visitor
        db.run('INSERT INTO visitors (ip_hash) VALUES (?)', [ipHash]);
        // Increment total visitors
        db.run('UPDATE stats SET value = value + 1, updated_at = CURRENT_TIMESTAMP WHERE key = ?', ['total_visitors']);
      }

      res.json({ success: true });
    });
  } catch (err) {
    console.error('Error tracking visit:', err);
    res.status(500).json({ error: 'Failed to track visit' });
  }
});

// Track download
app.post('/api/download', (req, res) => {
  try {
    const { platform } = req.body;
    const ip = req.ip || req.connection.remoteAddress || 'unknown';
    const userAgent = req.get('User-Agent') || 'unknown';
    const ipHash = hashIP(ip);

    // Record download
    db.run('INSERT INTO downloads (platform, user_agent, ip_hash) VALUES (?, ?, ?)', [platform, userAgent, ipHash]);

    // Increment total downloads
    db.run('UPDATE stats SET value = value + 1, updated_at = CURRENT_TIMESTAMP WHERE key = ?', ['total_downloads']);

    res.json({ success: true });
  } catch (err) {
    console.error('Error tracking download:', err);
    res.status(500).json({ error: 'Failed to track download' });
  }
});

// Serve the main page
app.get('/', (req, res) => {
  res.sendFile(path.join(__dirname, 'index.html'));
});

app.listen(PORT, () => {
  console.log(`Website server running at http://localhost:${PORT}`);
});