//! Journal local par exécutable. Aucun texte brut de Windows ou du réseau.
use super::{files::cache, CURRENT};
use crate::store::Result;
use serde::{Deserialize, Serialize};
use serde_json::{json, Value};
use std::{
    env,
    fs::File,
    io::Read,
    path::Path,
    time::{SystemTime, UNIX_EPOCH},
};

const NAME: &str = "diagnostic.json";
const MAX_ENTRIES: usize = 16;

#[derive(Clone, Copy, Serialize, Deserialize, Debug, PartialEq)]
#[serde(rename_all = "camelCase")]
pub(super) enum Outcome {
    Current,
    Ready,
    CheckFailed,
    DownloadFailed,
    PreparationFailed,
    Waiting,
    InstallFailed,
    Reboot,
    Installed,
    RelaunchFailed,
}

#[derive(Serialize, Deserialize)]
struct Entry {
    time: u64,
    from: String,
    version: Option<String>,
    outcome: Outcome,
    msi: Option<i32>,
}

fn version_only(value: &str) -> bool {
    value.len() <= 32
        && value.bytes().all(|b| b.is_ascii_digit() || b == b'.')
        && semver::Version::parse(value).is_ok()
}

fn read(dir: &Path) -> Result<Vec<Entry>> {
    let file = match File::open(dir.join(NAME)) {
        Ok(f) => f,
        Err(err) if err.kind() == std::io::ErrorKind::NotFound => return Ok(Vec::new()),
        Err(err) => return Err(err.into()),
    };
    let mut rows: Vec<Entry> = serde_json::from_reader(file.take(16_384))?;
    rows.retain(|e| version_only(&e.from) && e.version.as_deref().is_none_or(version_only));
    rows.truncate(MAX_ENTRIES);
    Ok(rows)
}

fn append(dir: &Path, outcome: Outcome, version: Option<&str>, msi: Option<i32>) -> Result<()> {
    let mut rows = read(dir).unwrap_or_default();
    rows.insert(
        0,
        Entry {
            time: SystemTime::now().duration_since(UNIX_EPOCH)?.as_secs(),
            from: CURRENT.into(),
            version: version.filter(|v| version_only(v)).map(str::to_owned),
            outcome,
            msi,
        },
    );
    rows.truncate(MAX_ENTRIES);
    let mut file = tempfile::NamedTempFile::new_in(dir)?;
    serde_json::to_writer(&mut file, &rows)?;
    file.persist(dir.join(NAME))?;
    Ok(())
}

// An unavailable diagnostic directory must never prevent an installation.
pub(super) fn record(dir: &Path, outcome: Outcome, version: &str, msi: Option<i32>) {
    let _ = append(dir, outcome, Some(version), msi);
}

pub(super) fn browser_record(outcome: Outcome, version: Option<&str>) {
    if !super::available() {
        return;
    }
    if let Ok(dir) = current_dir() {
        let _ = append(&dir, outcome, version, None);
    }
}

fn current_dir() -> Result<std::path::PathBuf> {
    cache(&env::current_exe()?.canonicalize()?)
}

fn failures(rows: &[Entry], version: &str) -> bool {
    rows.iter()
        .filter(|r| r.version.as_deref() == Some(version))
        .take_while(|r| r.outcome != Outcome::Installed)
        .filter(|r| r.outcome == Outcome::InstallFailed)
        .count()
        >= 2
}
pub(super) fn repeated_failure(version: &str) -> bool {
    super::available()
        && current_dir()
            .and_then(|dir| read(&dir))
            .is_ok_and(|rows| failures(&rows, version))
}
#[test]
fn failed_version_requires_confirmation_after_second_error() {
    let tmp = tempfile::tempdir().unwrap();
    for _ in 0..2 {
        record(tmp.path(), Outcome::InstallFailed, "2.0.0", Some(1603));
    }
    let rows = read(tmp.path()).unwrap();
    assert!(failures(&rows, "2.0.0"));
    assert!(!failures(&rows, "2.0.1"));
    record(tmp.path(), Outcome::Installed, "2.0.0", None);
    assert!(!failures(&read(tmp.path()).unwrap(), "2.0.0"));
}
pub fn snapshot() -> Value {
    if !super::available() {
        return json!([]);
    }
    match current_dir().and_then(|dir| read(&dir)) {
        Ok(rows) => json!(rows),
        Err(_) => Value::Null,
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn keeps_installer_result_across_checks_and_restarts() {
        let tmp = tempfile::tempdir().unwrap();
        let dir = tmp.path();
        record(dir, Outcome::InstallFailed, "0.7.0", Some(1618));
        append(dir, Outcome::Current, Some("0.6.5"), None).unwrap();
        let log = read(dir).unwrap();
        assert_eq!(log[0].outcome, Outcome::Current);
        assert_eq!(log[1].msi, Some(1618));
        assert!(read(tempfile::tempdir().unwrap().path())
            .unwrap()
            .is_empty());
    }

    #[test]
    fn rejects_free_text_and_recovers_from_a_damaged_log() {
        let tmp = tempfile::tempdir().unwrap();
        let dir = tmp.path();
        std::fs::write(dir.join(NAME), b"{").unwrap();
        for _ in 0..18 {
            append(dir, Outcome::CheckFailed, Some("0.6.5+private"), None).unwrap();
        }
        let rows = read(dir).unwrap();
        assert_eq!(rows.len(), MAX_ENTRIES);
        assert!(rows.iter().all(|r| r.version.is_none()));
    }
}
