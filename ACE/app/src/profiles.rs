use crate::store::{self, Result};
use serde_json::{json, Value};
use std::{
    env,
    fs::{self, File},
    path::{Path, PathBuf},
    process::Command,
    sync::OnceLock,
};

static KEY: OnceLock<String> = OnceLock::new();
pub fn current() -> &'static str {
    KEY.get_or_init(|| {
        let mut args = env::args().skip(1);
        if args.next().as_deref() == Some("--ace-profile") {
            args.next().unwrap_or_default()
        } else {
            String::new()
        }
    })
}
fn valid(key: &str) -> bool {
    key.len() == 18 && key.starts_with("p-") && key[2..].bytes().all(|b| b.is_ascii_alphanumeric())
}
fn folder(base: &Path, key: &str) -> Result<PathBuf> {
    if key.is_empty() {
        return Ok(base.to_owned());
    }
    if !valid(key) {
        return Err("Profil invalide".into());
    }
    let dir = base.join("Profiles").join(key);
    let meta = fs::symlink_metadata(&dir)?;
    if !meta.is_dir() || meta.is_symlink() || !dir.join("name.txt").is_file() {
        return Err("Profil indisponible".into());
    }
    Ok(dir)
}
pub fn root() -> Result<PathBuf> {
    folder(&store::base()?, current())
}
fn name(dir: &Path) -> Result<String> {
    if dir.join("name.txt").metadata()?.len() > 160 {
        return Err("Nom invalide".into());
    }
    Ok(fs::read_to_string(dir.join("name.txt"))?)
}
fn list(base: &Path) -> Result<Vec<Value>> {
    let mut rows = vec![json!({"key":"","name":"Principal"})];
    let parent = base.join("Profiles");
    if parent.exists() {
        for item in fs::read_dir(parent)? {
            let key = item?.file_name().to_string_lossy().into_owned();
            if let Ok(dir) = folder(base, &key) {
                if let Ok(label) = name(&dir) {
                    rows.push(json!({"key":key,"name":label}));
                }
            }
        }
    }
    Ok(rows)
}
pub fn info() -> Result<Value> {
    Ok(json!({"key":current(),"items":list(&store::base()?)?}))
}
pub fn busy_profile() -> Result<Option<String>> {
    busy_in(&store::base()?, current())
}
// The updater runs after its parent exits. Block on the same locks as ACE,
// including the main profile if the user has already opened it again.
pub fn wait_for_windows() -> Result<Vec<File>> {
    wait_in(&store::base()?)
}
fn wait_in(base: &Path) -> Result<Vec<File>> {
    let mut locks = Vec::new();
    // Take the main profile last so it can still reopen while an old window is active.
    for item in list(base)?.into_iter().rev() {
        let key = item["key"].as_str().ok_or("Profil inconnu")?;
        if let Some(file) = session_file(base, key)? {
            file.lock_shared()?;
            locks.push(file);
        }
    }
    Ok(locks)
}
fn session_file(base: &Path, key: &str) -> Result<Option<File>> {
    let path = folder(base, key)?.join("session.lock");
    match File::options().read(true).write(true).open(path) {
        Ok(file) => Ok(Some(file)),
        Err(err) if err.kind() == std::io::ErrorKind::NotFound => Ok(None),
        Err(err) => Err(err.into()),
    }
}
fn busy_in(base: &Path, own: &str) -> Result<Option<String>> {
    for item in list(base)? {
        let key = item["key"].as_str().unwrap_or_default();
        if key == own {
            continue;
        }
        let Some(file) = session_file(base, key)? else {
            continue;
        };
        match file.try_lock() {
            Ok(()) => {}
            Err(std::fs::TryLockError::WouldBlock) => {
                return Ok(Some(item["name"].as_str().unwrap_or("ACE").to_string()))
            }
            Err(std::fs::TryLockError::Error(err)) => return Err(err.into()),
        };
    }
    Ok(None)
}
pub fn isolated(kind: &str) -> Result<()> {
    let key = prepare(&store::base()?, kind)?;
    launch(key)
}
fn prepare(base: &Path, kind: &str) -> Result<&'static str> {
    let (key, label) = match kind {
        "work" => ("p-acework000000001", "Travail"),
        "games" => ("p-acegames00000001", "Gaming"),
        "personal" => ("p-acehome000000001", "Personnel"),
        _ => return Err("Espace inconnu".into()),
    };
    let parent = base.join("Profiles");
    fs::create_dir_all(&parent)?;
    let path = parent.join(key);
    if !path.try_exists()? {
        fs::create_dir(&path)?;
        fs::write(path.join("name.txt"), label)?;
    }
    folder(base, key)?;
    Ok(key)
}
pub fn launch(key: &str) -> Result<()> {
    let path = folder(&store::base()?, key)?;
    let lock = lock_profile(&path)?;
    drop(lock);
    let mut cmd = Command::new(env::current_exe()?);
    if !key.is_empty() {
        cmd.arg("--ace-profile").arg(key);
    }
    cmd.spawn()?;
    Ok(())
}
fn lock_profile(dir: &Path) -> Result<File> {
    let file = File::options()
        .create(true)
        .truncate(false)
        .write(true)
        .open(dir.join("session.lock"))?;
    match file.try_lock() {
        Ok(()) => {}
        Err(std::fs::TryLockError::WouldBlock) => {
            return Err("Ce profil est déjà ouvert. Reviens dans sa fenêtre ACE.".into())
        }
        Err(std::fs::TryLockError::Error(err)) => return Err(err.into()),
    }
    Ok(file)
}
pub struct Session {
    _lock: File,
    marker: PathBuf,
    pub interrupted: bool,
}
impl Session {
    pub fn open() -> Result<Self> {
        let dir = root()?;
        let lock = lock_profile(&dir)?;
        let marker = dir.join("running");
        let interrupted = marker.exists();
        fs::write(&marker, b"ACE")?;
        Ok(Self {
            _lock: lock,
            marker,
            interrupted,
        })
    }
    pub fn finish(&self) {
        let _ = fs::remove_file(&self.marker);
    }
}
#[test]
fn separated_profiles_and_lock() {
    let dir = tempfile::tempdir().unwrap();
    let base = dir.path();
    let key = "p-1234567890abcdef";
    assert!(folder(base, key).is_err());
    assert!(!base.join("Profiles").exists());
    let legacy = base.join("Profiles").join(key);
    fs::create_dir_all(&legacy).unwrap();
    fs::write(legacy.join("name.txt"), "Études").unwrap();
    let path = folder(base, key).unwrap();
    assert_ne!(base, path);
    assert_eq!(list(base).unwrap().len(), 2);
    assert_eq!(list(base).unwrap()[1]["name"], "Études");
    assert!(folder(base, "../").is_err());
    assert_eq!(busy_in(base, "").unwrap(), None);
    let held = lock_profile(&path).unwrap();
    assert_eq!(busy_in(base, "").unwrap().as_deref(), Some("Études"));
    assert_eq!(busy_in(base, key).unwrap(), None);
    assert!(lock_profile(&path).is_err());
    assert!(lock_profile(base).is_ok());
    let root = base.to_owned();
    let (tx, rx) = std::sync::mpsc::channel();
    let waiter = std::thread::spawn(move || tx.send(wait_in(&root).unwrap()).unwrap());
    assert!(rx
        .recv_timeout(std::time::Duration::from_millis(100))
        .is_err());
    drop(held);
    let guards = rx.recv_timeout(std::time::Duration::from_secs(3)).unwrap();
    waiter.join().unwrap();
    assert_eq!(guards.len(), 2);
    assert!(lock_profile(base).is_err());
    assert!(lock_profile(&path).is_err());
    drop(guards);
    assert_eq!(busy_in(base, "").unwrap(), None);
    assert!(lock_profile(&path).is_ok());
}

#[test]
fn spaces_have_distinct_roots() {
    let temp = tempfile::tempdir().unwrap();
    let base = temp.path();
    for kind in ["personal", "games", "work"] {
        let key = prepare(base, kind).unwrap();
        assert_eq!(key, prepare(base, kind).unwrap());
        assert_ne!(folder(base, key).unwrap(), base);
    }
    assert_eq!(list(base).unwrap().len(), 4);
    assert!(prepare(base, "..").is_err());
}
