pub(crate) mod account;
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
pub(crate) fn atomic(path: &Path, data: &[u8]) -> Result<()> {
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
    if folder.join("ACE-compte-v1.bin").try_exists()? {
        return Err("Dossier réservé au compte ACE".into());
    }
    let path = folder.join("ACE-favoris-v1.json");
    let mut remote = Vec::new();
    let exists = path.try_exists()?;
    let mut original = None;
    if exists {
        if fs::symlink_metadata(&path)?.is_symlink() || fs::metadata(&path)?.len() > 8_000_000 {
            return Err("Fichier invalide".into());
        }
        let bytes = fs::read(&path)?;
        let lib: Library = serde_json::from_slice(&bytes)?;
        original = Some(bytes);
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
        // A cloud client may replace the local replica while we merge it.
        // Do not overwrite a newer snapshot. The next pass will read it again.
        if let Some(bytes) = original {
            if fs::read(&path)? != bytes {
                return Err("Favoris modifiés pendant la fusion".into());
            }
            atomic(&path, &content)?;
        } else {
            let mut first = tempfile::NamedTempFile::new_in(folder)?;
            first.write_all(&content)?;
            first.as_file().sync_all()?;
            first.persist_noclobber(&path)?;
        }
    }
    Ok(result)
}

#[derive(Serialize, Deserialize)]
#[serde(untagged)]
enum Config {
    Account(account::Connection),
    Plain(PathBuf),
}
static RUNNING: AtomicBool = AtomicBool::new(false);
struct SyncGuard;
impl Drop for SyncGuard {
    fn drop(&mut self) {
        RUNNING.store(false, Ordering::Release);
    }
}
pub fn flow(msg: Value, p: Proxy) {
    std::thread::spawn(move || {
        let run = || -> Result<Value> {
            let config: Config =
                serde_json::from_slice(&fs::read(store::root()?.join("sync-folder.json"))?)?;
            let Config::Account(account) = config else {
                return Err("Compte requis".into());
            };
            if msg["action"]
                .as_str()
                .is_some_and(|a| a.starts_with("device-"))
            {
                account.devices(&msg)
            } else {
                account.flow(&msg)
            }
        };
        emit(
            &p,
            run().unwrap_or_else(|_| json!({"event":if msg["action"].as_str().is_some_and(|a|a.starts_with("device-")){"devices"}else{"flow"},"error":true})),
        );
    });
}
pub fn command(msg: &Value, p: Proxy) -> Result<()> {
    if RUNNING.swap(true, Ordering::AcqRel) {
        return Err("Synchronisation en cours".into());
    }
    let guard = SyncGuard;
    let path = store::root()?.join("sync-folder.json");
    let action = msg["action"].as_str().unwrap_or("");
    if action == "sync-off" {
        if path.try_exists()? {
            fs::remove_file(&path)?;
        }
        emit(&p, json!({"event":"sync-off"}));
        return Ok(());
    }
    let create = action == "account-create";
    let secure = create || action == "account-link";
    let choose = secure || action == "sync-choose";
    let config: Config = if choose {
        if path.try_exists()?
            && (secure
                || matches!(
                    serde_json::from_slice::<Config>(&fs::read(&path)?)?,
                    Config::Account(_)
                ))
        {
            return Err("Déconnecte d’abord ce PC".into());
        }
        let Some(folder) = rfd::FileDialog::new()
            .set_title(if create {
                "Choisir un nouveau dossier partagé privé"
            } else {
                "Choisir le dossier partagé de favoris ACE"
            })
            .pick_folder()
        else {
            emit(&p, json!({"event":"sync-cancel"}));
            return Ok(());
        };
        if secure {
            let code = if create {
                None
            } else {
                Some(msg["code"].as_str().ok_or("Code absent")?)
            };
            Config::Account(account::Connection::new(folder, code)?)
        } else {
            Config::Plain(folder)
        }
    } else {
        if !path.try_exists()? {
            emit(&p, json!({"event":"sync-off"}));
            return Ok(());
        }
        serde_json::from_slice(&fs::read(&path)?)?
    };
    let local: Vec<Bookmark> = serde_json::from_value(msg["items"].clone())?;
    let base: Vec<String> = if choose {
        vec![]
    } else {
        serde_json::from_value(msg["base"].clone())?
    };
    let generation = msg["generation"].clone();
    let name = create.then(|| msg["name"].as_str().unwrap_or("").trim().to_owned());
    std::thread::spawn(move || {
        let run = || -> Result<Value> {
            let mut message = json!({"event":"synced","generation":generation,"choose":choose});
            match &config {
                Config::Plain(folder) => message["items"] = json!(sync(folder, &local, &base)?),
                Config::Account(connection) => {
                    let (items, alias) = connection.sync(&local, &base, name)?;
                    message["items"] = json!(items);
                    message["account"] = json!(alias);
                    if create {
                        message["code"] = json!(connection.code()?);
                    }
                }
            }
            if choose {
                atomic(&path, &serde_json::to_vec(&config)?)?;
            }
            Ok(message)
        };
        let result = run();
        drop(guard);
        emit(
            &p,
            result.unwrap_or_else(|_| json!({"event":"sync-error","generation":generation})),
        );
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

#[test]
fn two_pcs_share_additions_and_deletions_without_erasing_a_damaged_replica() {
    let dir = tempfile::tempdir().unwrap();
    let a = Bookmark {
        url: "https://a.test/".into(),
        title: "A".into(),
    };
    let b = Bookmark {
        url: "https://b.test/".into(),
        title: "B".into(),
    };
    let first = sync(dir.path(), std::slice::from_ref(&a), &[]).unwrap();
    let second = sync(dir.path(), std::slice::from_ref(&b), &[]).unwrap();
    let both = sync(dir.path(), &first, std::slice::from_ref(&a.url)).unwrap();
    let base = vec![a.url.clone(), b.url.clone()];
    assert_eq!(both.len(), 2);
    sync(dir.path(), std::slice::from_ref(&b), &base).unwrap();
    assert_eq!(sync(dir.path(), &second, &base).unwrap(), vec![b]);
    let file = dir.path().join("ACE-favoris-v1.json");
    fs::write(&file, b"incomplete").unwrap();
    assert!(sync(dir.path(), &both, &base).is_err());
    assert_eq!(fs::read(file).unwrap(), b"incomplete");
}
