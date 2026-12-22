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
#[cfg(test)]
mod tests;
impl Database {
    pub fn open() -> Result<Self> {
        let path = root()?.join("ace.sqlite");
        let db = Self::init(Connection::open(&path)?).map_err(|e| format!(
            "Impossible de préparer les données dans {}.\n{e}\nConserve le dossier du profil. Vérifie l’espace libre et les droits d’écriture, puis relance ACE. Si le problème persiste, conserve une copie du dossier avant de demander de l’aide.",
            path.display()
        ))?;
        if db.load()?.is_null()
            && std::env::var_os("ACE_PROFILE").is_none()
            && crate::profiles::current().is_empty()
        {
            if let Some(dir) = std::env::var_os("APPDATA") {
                let legacy = PathBuf::from(dir).join("ACE/Settings/settings.json");
                if legacy.is_file() {
                    let mut data: Value = serde_json::from_slice(&std::fs::read(legacy)?)?;
                    if !data.is_object() {
                        return Err("Anciennes préférences illisibles. Conserve le fichier settings.json pour la récupération.".into());
                    }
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
        let db = Self(conn);
        let version: i64 =
            db.0.pragma_query_value(None, "user_version", |row| row.get(0))?;
        match version {
            1 => return Ok(db),
            0 => (),
            _ => return Err("Ce profil exige une version plus récente d’ACE.".into()),
        }
        let backup = db.backup_before_upgrade()?;
        if let Err(error) = db.migrate() {
            if let Some(file) = backup {
                let path = file.keep()?;
                return Err(format!(
                    "{error}\nMigration annulée. Copie vérifiée dans {}.",
                    path.display()
                )
                .into());
            }
            return Err(error);
        }
        // Drop the temporary copy after commit so cleared history cannot resurface.
        Ok(db)
    }
    fn backup_before_upgrade(&self) -> Result<Option<tempfile::TempPath>> {
        let existing: bool = self.0.query_row(
            "SELECT EXISTS(SELECT 1 FROM sqlite_schema WHERE type='table')",
            [],
            |r| r.get(0),
        )?;
        if !existing {
            return Ok(None);
        }
        let path = self
            .0
            .path()
            .filter(|s| !s.is_empty())
            .ok_or("Chemin du profil absent")?;
        let dir = std::path::Path::new(path)
            .parent()
            .ok_or("Dossier du profil absent")?;
        let file = tempfile::Builder::new()
            .prefix("ace-avant-migration-")
            .suffix(".sqlite")
            .tempfile_in(dir)?
            .into_temp_path();
        self.0
            .execute("VACUUM INTO ?1", [file.to_str().ok_or("Chemin illisible")?])?;
        let copy = Connection::open_with_flags(&file, rusqlite::OpenFlags::SQLITE_OPEN_READ_ONLY)?;
        let check: String = copy.pragma_query_value(None, "integrity_check", |r| r.get(0))?;
        if check != "ok" {
            return Err("Copie du profil endommagée. Migration annulée.".into());
        }
        Ok(Some(file))
    }
    fn migrate(&self) -> Result<()> {
        let tx = self.0.unchecked_transaction()?;
        tx.execute_batch("CREATE TABLE IF NOT EXISTS profile (id INTEGER PRIMARY KEY, state TEXT NOT NULL);
 CREATE TABLE IF NOT EXISTS history(url TEXT PRIMARY KEY,title TEXT NOT NULL, time INTEGER NOT NULL);
 CREATE TABLE IF NOT EXISTS visit_counts(url TEXT PRIMARY KEY,visits INTEGER NOT NULL);
 CREATE TABLE IF NOT EXISTS bookmarks(url TEXT PRIMARY KEY,title TEXT NOT NULL);")?;
        tx.pragma_update(None, "user_version", 1)?;
        self.load()?;
        tx.commit()?;
        Ok(())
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
        if !data.is_object() {
            return Err("Données du profil illisibles.".into());
        }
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
