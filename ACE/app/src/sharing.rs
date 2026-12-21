use crate::{
    app::{emit, Proxy},
    store::{self, Result},
};
use serde::{Deserialize, Serialize};
use serde_json::{json, Value};
use std::{
    collections::{BTreeMap, HashSet},
    fs,
    io::Write,
    path::{Path, PathBuf},
    sync::atomic::{AtomicBool, Ordering},
};

#[derive(Clone, Debug, Deserialize, Serialize, PartialEq)]
struct Bookmark {
    url: String,
    title: String,
}
#[derive(Deserialize, Serialize)]
struct Library {
    ace_bookmarks: u32,
    items: Vec<Bookmark>,
}
fn valid(b: &Bookmark) -> bool {
    b.title.len() <= 4096
        && b.url.len() <= 8192
        && url::Url::parse(&b.url).is_ok_and(|url| {
            matches!(url.scheme(), "http" | "https")
                && url.has_host()
                && url.username().is_empty()
                && url.password().is_none()
        })
}
fn merge(local: &[Bookmark], remote: &[Bookmark], previous: &[String]) -> Vec<Bookmark> {
    let previous: HashSet<_> = previous.iter().collect();
    let mut items = BTreeMap::new();
    let local_keys: HashSet<_> = local.iter().map(|b| &b.url).collect();
    let remote_keys: HashSet<_> = remote.iter().map(|b| &b.url).collect();
    for b in local.iter().chain(remote) {
        if valid(b)
            && (!previous.contains(&b.url)
                || (local_keys.contains(&b.url) && remote_keys.contains(&b.url)))
        {
            items.insert(&b.url, b);
        }
    }
    let mut seen = HashSet::new();
    local
        .iter()
        .chain(remote)
        .filter_map(|b| {
            if !seen.insert(&b.url) {
                return None;
            }
            items.get(&b.url).map(|b| (*b).clone())
        })
        .collect()
}
fn atomic(path: &Path, data: &[u8]) -> Result<()> {
    let mut temp = tempfile::NamedTempFile::new_in(path.parent().ok_or("Dossier absent")?)?;
    temp.write_all(data)?;
    temp.as_file().sync_all()?;
    temp.persist(path)?;
    Ok(())
}
fn sync(folder: &Path, local: &[Bookmark], base: &[String]) -> Result<Vec<Bookmark>> {
    if !folder.is_dir() {
        return Err("Dossier inaccessible".into());
    }
    let path = folder.join("ACE-favoris-v1.json");
    let mut remote = Vec::new();
    let exists = path.try_exists()?;
    if exists {
        if fs::symlink_metadata(&path)?.is_symlink() || fs::metadata(&path)?.len() > 8_000_000 {
            return Err("Fichier invalide".into());
        }
        let lib: Library = serde_json::from_slice(&fs::read(&path)?)?;
        if lib.ace_bookmarks != 1 || !lib.items.iter().all(valid) {
            return Err("Format incorrect".into());
        }
        remote = lib.items;
    }
    let result = merge(local, &remote, if exists { base } else { &[] });
    if result.len() > 10000 {
        return Err("Trop de favoris".into());
    }
    let mut sorted = result.clone();
    sorted.sort_by(|a, b| a.url.cmp(&b.url));
    if !exists || remote != sorted {
        let content = serde_json::to_vec(&Library {
            ace_bookmarks: 1,
            items: sorted,
        })?;
        if content.len() > 8_000_000 {
            return Err("Bibliothèque trop grande".into());
        }
        atomic(&path, &content)?;
    }
    Ok(result)
}

static RUNNING: AtomicBool = AtomicBool::new(false);
pub fn command(msg: &Value, p: Proxy) -> Result<()> {
    let path = store::root()?.join("sync-folder.json");
    if msg["action"] == "sync-off" {
        if path.exists() {
            fs::remove_file(&path)?;
        }
        emit(&p, json!({"event":"sync-off"}));
        return Ok(());
    }
    let choose = msg["action"] == "sync-choose";
    let folder: PathBuf = if choose {
        let Some(folder) = rfd::FileDialog::new()
            .set_title("Choisir le dossier partagé de favoris ACE")
            .pick_folder()
        else {
            emit(&p, json!({"event":"sync-cancel"}));
            return Ok(());
        };
        folder
    } else {
        if !path.exists() {
            emit(&p, json!({"event":"sync-off"}));
            return Ok(());
        }
        serde_json::from_slice(&fs::read(&path)?)?
    };
    let local: Vec<Bookmark> = serde_json::from_value(msg["items"].clone())?;
    let base: Vec<String> = if choose {
        Vec::new()
    } else {
        serde_json::from_value(msg["base"].clone())?
    };
    let generation = msg["generation"].clone();
    if RUNNING.swap(true, Ordering::AcqRel) {
        return Err("Synchronisation en cours".into());
    }
    std::thread::spawn(move || {
        let result = sync(&folder, &local, &base).and_then(|items| {
            if choose {
                atomic(&path, &serde_json::to_vec(&folder)?)?;
            }
            Ok(items)
        });
        RUNNING.store(false, Ordering::Release);
        match result {
            Ok(items) => emit(
                &p,
                json!({"event":"synced","items":items,"generation":generation,"choose":choose}),
            ),
            Err(_) => emit(&p, json!({"event":"sync-error","generation":generation})),
        }
    });
    Ok(())
}
#[test]
fn bookmark_roundtrip() {
    let dir = tempfile::tempdir().unwrap();
    let a = Bookmark {
        url: "https://example.org/".into(),
        title: "Mon site".into(),
    };
    let b = Bookmark {
        url: "https://example.com/".into(),
        title: "Autre".into(),
    };
    let bad = Bookmark {
        url: "file:///document".into(),
        title: "Local".into(),
    };
    assert_eq!(
        sync(dir.path(), &[a.clone(), bad], &[]).unwrap(),
        vec![a.clone()]
    );
    assert_eq!(
        sync(dir.path(), std::slice::from_ref(&b), &[])
            .unwrap()
            .len(),
        2
    );
    assert_eq!(
        sync(dir.path(), &[], std::slice::from_ref(&a.url)).unwrap(),
        vec![b]
    );
}
