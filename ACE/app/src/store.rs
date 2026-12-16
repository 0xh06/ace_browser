// Small persistent store: history, bookmarks and the appearance setting.
use crate::mechanics as m;
use serde::{Deserialize, Serialize};
use std::path::PathBuf;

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

/// Return a per-user data path on the current platform.
fn path() -> Option<PathBuf> {
    #[cfg(target_os = "windows")]
    {
        return std::env::var_os("APPDATA").map(|dir| PathBuf::from(dir).join("Ace"));
    }

    #[cfg(target_os = "macos")]
    {
        return std::env::var_os("HOME")
            .map(|home| PathBuf::from(home).join("Library/Application Support/Ace"));
    }

    #[cfg(all(unix, not(target_os = "macos")))]
    {
        if let Some(dir) = std::env::var_os("XDG_DATA_HOME") {
            return Some(PathBuf::from(dir).join("ace"));
        }
        return std::env::var_os("HOME")
            .map(|home| PathBuf::from(home).join(".local/share/ace"));
    }

    #[allow(unreachable_code)]
    None
}

fn data_file() -> Option<PathBuf> {
    path().map(|dir| dir.join("browser.json"))
}

pub fn load() -> Store {
    let Some(p) = data_file() else {
        return Store::default();
    };
    match std::fs::read_to_string(&p) {
        Ok(text) => match serde_json::from_str(&text) {
            Ok(store) => store,
            Err(err) => {
                eprintln!("Could not parse Ace data at {}: {err}", p.display());
                Store::default()
            }
        },
        Err(err) if err.kind() == std::io::ErrorKind::NotFound => Store::default(),
        Err(err) => {
            eprintln!("Could not read Ace data at {}: {err}", p.display());
            Store::default()
        }
    }
}

/// Persist via a temporary file so a crash cannot leave a truncated JSON store.
pub fn save(store: &Store) {
    let Some(p) = data_file() else {
        eprintln!("Could not save Ace data: no per-user data directory is available");
        return;
    };
    let Some(dir) = p.parent() else {
        eprintln!("Could not save Ace data: invalid data path {}", p.display());
        return;
    };
    let result = (|| -> std::io::Result<()> {
        std::fs::create_dir_all(dir)?;
        let text = serde_json::to_vec_pretty(store).map_err(std::io::Error::other)?;
        let temporary = p.with_extension("json.tmp");
        std::fs::write(&temporary, text)?;
        if let Err(err) = std::fs::rename(&temporary, &p) {
            let _ = std::fs::remove_file(&temporary);
            return Err(err);
        }
        Ok(())
    })();
    if let Err(err) = result {
        eprintln!("Could not save Ace data at {}: {err}", p.display());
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
    format!("{:04}-{:02}-{:02} {:02}:{:02}", year, month, day, hour, minute)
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
