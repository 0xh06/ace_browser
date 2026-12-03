const sqlite3 = require('sqlite3').verbose();
const db = new sqlite3.Database('website-stats.db');

db.serialize(() => {
  db.run(`
    CREATE TABLE IF NOT EXISTS analytics (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      type TEXT NOT NULL,
      data TEXT NOT NULL,
      timestamp INTEGER NOT NULL,
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP
    )
  `, (err) => {
    if (err) {
      console.error('Error creating analytics table:', err);
    } else {
      console.log('Analytics table created successfully');
    }

    db.run(`
      CREATE INDEX IF NOT EXISTS idx_analytics_type ON analytics(type)
    `, (err) => {
      if (err) {
        console.error('Error creating index:', err);
      } else {
        console.log('Analytics index created successfully');
      }

      db.run(`
        CREATE INDEX IF NOT EXISTS idx_analytics_timestamp ON analytics(timestamp)
      `, (err) => {
        if (err) {
          console.error('Error creating timestamp index:', err);
        } else {
          console.log('Timestamp index created successfully');
        }
        db.close();
      });
    });
  });
});