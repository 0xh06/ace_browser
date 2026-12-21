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
fn create(base: &Path, label: &str) -> Result<String> {
    let label = label.trim();
    if label.is_empty() || label.chars().count() > 32 || label.chars().any(char::is_control) {
        return Err("Choisis un nom de 1 à 32 caractères.".into());
    }
    let rows = list(base)?;
    if rows
        .iter()
        .any(|r| r["name"].as_str().unwrap_or_default().to_lowercase() == label.to_lowercase())
    {
        return Err("Ce profil existe déjà.".into());
    }
    let parent = base.join("Profiles");
    fs::create_dir_all(&parent)?;
    let tmp = tempfile::Builder::new()
        .prefix("p-")
        .rand_bytes(16)
        .tempdir_in(&parent)?;
    fs::write(tmp.path().join("name.txt"), label)?;
    let dir = tmp.keep();
    Ok(dir.file_name().unwrap().to_string_lossy().into_owned())
}
pub fn info() -> Result<Value> {
    Ok(json!({"event":"profiles","key":current(),"items":list(&store::base()?)?}))
}
pub fn other_windows() -> Result<bool> {
    let base = store::base()?;
    for item in list(&base)? {
        let key = item["key"].as_str().unwrap_or_default();
        if key != current() && lock_profile(&folder(&base, key)?).is_err() {
            return Ok(true);
        }
    }
    Ok(false)
}
pub fn launch(msg: &Value) -> Result<()> {
    let base = store::base()?;
    let key = if let Some(label) = msg["name"].as_str() {
        create(&base, label)?
    } else {
        msg["key"].as_str().ok_or("Profil inconnu")?.to_owned()
    };
    let path = folder(&base, &key)?;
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
    file.try_lock()
        .map_err(|_| "Ce profil est déjà ouvert. Reviens dans sa fenêtre ACE.")?;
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
    let key = create(base, "Études").unwrap();
    let path = folder(base, &key).unwrap();
    assert_ne!(base, path);
    assert_eq!(list(base).unwrap().len(), 2);
    assert!(create(base, "études").is_err());
    assert!(folder(base, "../").is_err());
    let held = lock_profile(&path).unwrap();
    assert!(lock_profile(&path).is_err());
    assert!(lock_profile(base).is_ok());
    drop(held);
    assert!(lock_profile(&path).is_ok());
}
