// Small persistent store: history, bookmarks and the appearance setting.
use crate::mechanics as m;
use serde::{Deserialize, Serialize};
use std::path::{Path, PathBuf};

#[derive(Clone, Debug, Serialize, Deserialize)]
pub struct HistoryEntry {
    pub url: String,
    pub title: String,
    pub time: u64,
}

#[derive(Clone, Debug, Serialize, Deserialize)]
pub struct Bookmark {
    pub url: String,
    pub title: String,
}

#[derive(Clone, Debug, Serialize, Deserialize)]
pub struct Store {
    pub history: Vec<HistoryEntry>,
    pub bookmarks: Vec<Bookmark>,
    pub dark: bool,
    pub vertical_tabs: bool,
}

impl Default for Store {
    fn default() -> Self {
        Self {
            history: Vec::new(),
            bookmarks: Vec::new(),
            dark: true,
                        vertical_tabs: true,
        }
    }
}

fn paths() -> Option<(PathBuf, PathBuf)> {
    let env_dir = |name: &str| std::env::var_os(name).filter(|v| !v.is_empty()).map(PathBuf::from);
    let dir = env_dir("APPDATA")
        .or_else(|| env_dir("XDG_DATA_HOME"))
        .or_else(|| {
            let home = env_dir("HOME")?;
            Some(if cfg!(target_os = "macos") {
                home.join("Library").join("Application Support")
            } else {
                home.join(".local").join("share")
            })
        })?;
    Some((dir.join("ace").join("store.json"), dir.join("ZenRebuild")))
}

fn load_from(path: &Path, legacy: &Path) -> Store {
    let contents = match std::fs::read_to_string(path) {
        Ok(contents) => Some(contents),
        Err(error) if error.kind() == std::io::ErrorKind::NotFound => {
            std::fs::read_to_string(legacy).ok()
        }
        Err(_) => None,
    };
    contents
        .and_then(|contents| serde_json::from_str(&contents).ok())
        .unwrap_or_default()
}

pub fn load() -> Store {
    let Some((path, legacy)) = paths() else {
        return Store::default();
    };
    load_from(&path, &legacy)
}

pub fn save(store: &Store) {
    let Some((path, _)) = paths() else {
        return;
    };
    if let Some(dir) = path.parent() {
        let _ = std::fs::create_dir_all(dir);
    }
    if let Ok(text) = serde_json::to_string_pretty(store) {
        let _ = std::fs::write(path, text);
    }
}

impl Store {
    pub fn remember(&mut self, url: String, title: String) {
        if url.is_empty() || url.starts_with("about:") {
            return;
        }
        self.history.retain(|e| e.url != url);
        self.history.insert(
            0,
            HistoryEntry {
                url,
                title,
                time: now_unix(),
            },
        );
        self.history.truncate(m::HISTORY_SEARCH_RESULTS);
            }

            /// The history view shows the feed the engine asks for: the last 60 days.
            pub fn history_cutoff(days: u64, now: u64) -> u64 {
                now.saturating_sub(days.saturating_mul(86_400))
            }

            /// Per-tab session history is capped at 50 entries.
            pub fn trim_session_history(stack: &mut Vec<String>, max: usize) {
                m::trim_session_history(stack, max);
            }

            pub fn bookmark(&self, url: &str) -> bool {
        self.bookmarks.iter().any(|b| b.url == url)
    }

    pub fn add_bookmark(&mut self, url: String, title: String) {
        if url.is_empty() || url.starts_with("about:") || self.bookmark(&url) {
            return;
        }
        self.bookmarks.push(Bookmark { url, title });
    }

    pub fn remove_bookmark(&mut self, url: &str) {
            self.bookmarks.retain(|b| b.url != url);
        }

        pub fn clear_bookmarks(&mut self) {
            self.bookmarks.clear();
        }

        pub fn clear_history(&mut self) {
            self.history.clear();
        }
    }

pub fn now_unix() -> u64 {
    std::time::SystemTime::now()
        .duration_since(std::time::UNIX_EPOCH)
        .map(|d| d.as_secs())
        .unwrap_or(0)
}

/// Unix time as "YYYY-MM-DD HH:MM" (no external calendar crate).
pub fn format_time(unix: u64) -> String {
    let days = (unix / 86_400) as i64;
    let secs = unix % 86_400;
    let (year, month, day) = civil_from_days(days);
    let hour = secs / 3600;
    let minute = (secs % 3600) / 60;
    format!(
        "{:04}-{:02}-{:02} {:02}:{:02}",
        year,
        month,
        day,
        hour,
        minute
    )
}

/// The calendar day (midnight UTC) a Unix timestamp belongs to.
pub fn day_index(unix: u64) -> i64 {
    (unix / 86_400) as i64
}

/// The calendar date of a Unix timestamp as "YYYY-MM-DD".
pub fn format_day(unix: u64) -> String {
    let (year, month, day) = civil_from_days((unix / 86_400) as i64);
    format!("{year:04}-{month:02}-{day:02}")
}

fn civil_from_days(z: i64) -> (i64, u32, u32) {
    let z = z + 719_468;
    let era = if z >= 0 { z } else { z - 146_096 } / 146_097;
    let doe = z - era * 146_097;
    let yoe = (doe - doe / 1460 + doe / 36_524 - doe / 146_096) / 365;
    let year = yoe + era * 400;
    let doy = doe - (365 * yoe + yoe / 4 - yoe / 100);
    let mp = (5 * doy + 2) / 153;
    let day = (doy - (153 * mp + 2) / 5 + 1) as u32;
    let month = if mp < 10 { mp + 3 } else { mp - 9 } as u32;
    (if month <= 2 { year + 1 } else { year }, month, day)
}

#[cfg(test)]
mod tests {
    use super::{load_from, Store};
    use std::path::{Path, PathBuf};
    use std::sync::atomic::{AtomicU64, Ordering};

    static NEXT_TEMP_DIR: AtomicU64 = AtomicU64::new(0);

    fn test_paths() -> (PathBuf, PathBuf, PathBuf) {
        let nonce = std::time::SystemTime::now()
            .duration_since(std::time::UNIX_EPOCH)
            .unwrap()
            .as_nanos();
        let dir = std::env::temp_dir().join(format!(
            "ace-store-test-{}-{}-{nonce}",
            std::process::id(),
            NEXT_TEMP_DIR.fetch_add(1, Ordering::Relaxed)
        ));
        std::fs::create_dir_all(&dir).unwrap();
        (
            dir.clone(),
            dir.join("ace").join("store.json"),
            dir.join("ZenRebuild"),
        )
    }

    fn write_store(path: &Path, dark: bool) {
        std::fs::create_dir_all(path.parent().unwrap()).unwrap();
        let mut store = Store::default();
        store.dark = dark;
        std::fs::write(path, serde_json::to_vec(&store).unwrap()).unwrap();
    }

    #[test]
    fn load_from_prefers_new_store_file() {
        let (dir, path, legacy) = test_paths();
        write_store(&path, false);
        write_store(&legacy, true);
        assert!(!load_from(&path, &legacy).dark);
        std::fs::remove_dir_all(dir).unwrap();
    }

    #[test]
    fn load_from_reads_legacy_when_new_file_is_missing() {
        let (dir, path, legacy) = test_paths();
        write_store(&legacy, false);
        assert!(!load_from(&path, &legacy).dark);
        std::fs::remove_dir_all(dir).unwrap();
    }

    #[test]
    fn load_from_defaults_when_both_files_are_missing() {
        let (dir, path, legacy) = test_paths();
        let store = load_from(&path, &legacy);
        assert!(store.dark);
        assert!(store.vertical_tabs);
        assert!(store.history.is_empty());
        assert!(store.bookmarks.is_empty());
        std::fs::remove_dir_all(dir).unwrap();
    }
}