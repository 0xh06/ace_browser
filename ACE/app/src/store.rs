use rusqlite::{params, Connection};
use serde_json::{json, Value};
use std::path::PathBuf;

pub type Result<T> = std::result::Result<T, Box<dyn std::error::Error>>;

pub fn root() -> Result<PathBuf> {
    crate::profiles::root()
}
pub fn base() -> Result<PathBuf> {
    let dir = if let Some(path) = std::env::var_os("ACE_PROFILE") {
        PathBuf::from(path)
    } else {
        PathBuf::from(std::env::var_os("LOCALAPPDATA").ok_or("LOCALAPPDATA absent")?)
            .join("ACE")
            .join("Profil")
    };
    std::fs::create_dir_all(&dir)?;
    Ok(dir)
}
pub struct Database(Connection);
impl Database {
    pub fn open() -> Result<Self> {
        let db = Self::init(Connection::open(root()?.join("ace.sqlite"))?)?;
        if db.load()?.is_null()
            && std::env::var_os("ACE_PROFILE").is_none()
            && crate::profiles::current().is_empty()
        {
            if let Some(dir) = std::env::var_os("APPDATA") {
                let legacy = PathBuf::from(dir).join("ACE/Settings/settings.json");
                if legacy.is_file() {
                    let mut data: Value = serde_json::from_slice(&std::fs::read(legacy)?)?;
                    if data.get("theme").is_none() {
                        data["theme"] = json!(if data["dark"] == false {
                            "light"
                        } else {
                            "dark"
                        });
                    }
                    db.save(&data)?;
                }
            }
        }
        Ok(db)
    }
    pub fn init(conn: Connection) -> Result<Self> {
        conn.execute_batch("CREATE TABLE IF NOT EXISTS profile (id INTEGER PRIMARY KEY, state TEXT NOT NULL);
 CREATE TABLE IF NOT EXISTS history(url TEXT PRIMARY KEY,title TEXT NOT NULL, time INTEGER NOT NULL);
 CREATE TABLE IF NOT EXISTS visit_counts(url TEXT PRIMARY KEY,visits INTEGER NOT NULL);
 CREATE TABLE IF NOT EXISTS bookmarks(url TEXT PRIMARY KEY,title TEXT NOT NULL);")?;
        Ok(Self(conn))
    }
    pub fn load(&self) -> Result<Value> {
        use rusqlite::OptionalExtension;
        let raw: Option<String> = self
            .0
            .query_row("SELECT state FROM profile WHERE id=1", [], |r| r.get(0))
            .optional()?;
        let Some(raw) = raw else {
            return Ok(Value::Null);
        };
        let mut data: Value = serde_json::from_str(&raw)?;
        for (key, sql) in [
            (
                "history",
                "SELECT h.url,h.title,h.time,coalesce(v.visits,1) FROM history h LEFT JOIN visit_counts v ON v.url=h.url ORDER BY h.time DESC,h.rowid ASC LIMIT 300",
            ),
            (
                "bookmarks",
                "SELECT url,title,0,0 FROM bookmarks ORDER BY rowid",
            ),
        ] {
            let mut statement = self.0.prepare(sql)?;
            let rows = statement.query_map([], |r| {
                let mut item=json!({"url":r.get::<_,String>(0)?,"title":r.get::<_,String>(1)?,"time":r.get::<_,i64>(2)?});
                if key=="history" { item["visits"]=json!(r.get::<_,i64>(3)?); }
                Ok(item)
            })?;
            data[key] = Value::Array(rows.collect::<rusqlite::Result<Vec<_>>>()?);
        }
        Ok(data)
    }
    pub fn save(&self, data: &Value) -> Result<()> {
        let mut clean = data.as_object().ok_or("Profil illisible")?.clone();
        let tx = self.0.unchecked_transaction()?;
        for (key, delete, insert) in [
            (
                "history",
                "DELETE FROM history",
                "INSERT OR IGNORE INTO history VALUES (?1,?2,?3)",
            ),
            (
                "bookmarks",
                "DELETE FROM bookmarks",
                "INSERT OR IGNORE INTO bookmarks VALUES (?1,?2)",
            ),
        ] {
            if let Some(Value::Array(rows)) = clean.remove(key) {
                tx.execute(delete, [])?;
                if key == "history" {
                    tx.execute("DELETE FROM visit_counts", [])?;
                }
                let mut stmt = tx.prepare_cached(insert)?;
                let mut counts =
                    tx.prepare_cached("INSERT OR IGNORE INTO visit_counts VALUES (?1,?2)")?;
                for row in rows
                    .iter()
                    .filter(|r| {
                        r["private"] != true
                            && r["url"].as_str().is_some_and(crate::engine::allowed)
                    })
                    .take(if key == "history" { 300 } else { usize::MAX })
                {
                    let url = row["url"].as_str().unwrap_or_default();
                    let title = row["title"].as_str().unwrap_or(url);
                    if key == "history" {
                        stmt.execute(params![url, title, row["time"].as_i64().unwrap_or(0)])?;
                        let visits = row["visits"].as_i64().unwrap_or(1);
                        if visits > 1 {
                            counts.execute(params![url, visits])?;
                        }
                    } else {
                        stmt.execute(params![url, title])?;
                    }
                }
            }
        }
        if let Some(tabs) = clean.get_mut("tabs").and_then(Value::as_array_mut) {
            tabs.retain(|t| t["private"] != true);
        }
        tx.execute(
            "INSERT OR REPLACE INTO profile VALUES (1,?1)",
            [serde_json::to_string(&clean)?],
        )?;
        tx.commit()?;
        Ok(())
    }
}
