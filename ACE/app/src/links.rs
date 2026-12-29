//! The web association accepts exactly one HTTP(S) URL. Never parse it as CLI flags.
use crate::store::{self, Result};
use std::{fs, io::Write, path::Path, time::Duration};
pub fn safe(raw: &str) -> Option<String> {
    if raw.len() > 16384 || raw.contains(['\r', '\n', '\0', '"']) {
        return None;
    }
    let url = url::Url::parse(raw).ok()?;
    (matches!(url.scheme(), "https" | "http")
        && url.has_host()
        && url.username().is_empty()
        && url.password().is_none()
        && url.as_str().len() <= 16384)
        .then(|| url.to_string())
}
pub fn open(url: String) -> Result<()> {
    let root = store::root()?;
    let session = fs::File::options()
        .read(true)
        .write(true)
        .create(true)
        .truncate(false)
        .open(root.join("session.lock"))?;
    match session.try_lock() {
        Ok(()) => {
            drop(session);
            crate::app::run(Some(url), None, None)
        }
        Err(fs::TryLockError::WouldBlock) => {
            let inbox = root.join("web-links");
            fs::create_dir_all(&inbox)?;
            let mut tmp = tempfile::NamedTempFile::new_in(&inbox)?;
            tmp.write_all(url.as_bytes())?;
            let path = tmp.path().with_extension("link");
            tmp.persist_noclobber(path)?;
            Ok(())
        }
        Err(fs::TryLockError::Error(e)) => Err(e.into()),
    }
}
pub fn pending(inbox: &Path) -> Vec<String> {
    let mut links = Vec::new();
    let Ok(files) = fs::read_dir(inbox) else {
        return links;
    };
    for entry in files
        .flatten()
        .filter(|e| e.path().extension().is_some_and(|s| s == "link"))
        .take(32)
    {
        let path = entry.path();
        if let Ok(meta) = fs::symlink_metadata(&path) {
            if !meta.is_file() || meta.is_symlink() {
                continue;
            }
            let fresh = meta
                .modified()
                .ok()
                .and_then(|m| m.elapsed().ok())
                .is_some_and(|d| d < Duration::from_secs(90));
            let url = if fresh && meta.len() <= 16384 {
                fs::read_to_string(&path).ok().and_then(|s| safe(&s))
            } else {
                None
            };
            if fs::remove_file(path).is_ok() {
                links.extend(url);
            }
        }
    }
    links
}
#[test]
fn url_dispatch_is_web_only_and_single_use() {
    for bad in [
        "file:///C:/tmp",
        "javascript:alert(1)",
        "https://login:secret@example.org",
        "--apply-ace-update",
    ] {
        assert!(safe(bad).is_none())
    }
    let dir = tempfile::tempdir().unwrap();
    fs::write(dir.path().join("one.link"), "https://example.org/a?x=1").unwrap();
    assert_eq!(pending(dir.path()), vec!["https://example.org/a?x=1"]);
    assert!(pending(dir.path()).is_empty());
}
