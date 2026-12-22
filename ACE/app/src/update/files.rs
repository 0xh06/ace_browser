//! Chemins Windows, verrous par installation et remplacement atomique.
use super::{manifest::hash, LIMIT};
use crate::store::Result;
use std::{
    env,
    fs::{self, File, OpenOptions},
    io::{Read, Write},
    os::windows::fs::OpenOptionsExt,
    path::{Path, PathBuf},
    time::Duration,
};

fn local() -> Result<PathBuf> {
    Ok(PathBuf::from(
        env::var_os("LOCALAPPDATA").ok_or("LocalAppData absent")?,
    ))
}
pub(super) fn installed(exe: &Path) -> bool {
    local()
        .ok()
        .and_then(|p| {
            p.join("Programs")
                .join("ACE")
                .join("ACE.exe")
                .canonicalize()
                .ok()
        })
        .is_some_and(|p| p == exe)
}

fn cache_path(base: &Path, target: &Path) -> PathBuf {
    // Windows Installer rejects a forward slash inside a folder name (1324 / 1619).
    base.join("ACE")
        .join("Updates")
        .join(hash(target.as_os_str().as_encoded_bytes()))
}

pub(super) fn cache(target: &Path) -> Result<PathBuf> {
    // A portable copy and an MSI installation must not replace each other's helper.
    let dir = cache_path(&local()?, target);
    fs::create_dir_all(&dir)?;
    Ok(dir)
}
pub(super) fn worker_lock(dir: &Path) -> Result<Option<File>> {
    let lock = File::options()
        .write(true)
        .create(true)
        .truncate(false)
        .open(dir.join("install.lock"))?;
    match lock.try_lock() {
        Ok(()) => Ok(Some(lock)),
        Err(std::fs::TryLockError::WouldBlock) => Ok(None),
        Err(std::fs::TryLockError::Error(e)) => Err(e.into()),
    }
}

pub(super) fn locked(path: &Path) -> Result<File> {
    Ok(retry_sharing(|| {
        OpenOptions::new().read(true).share_mode(1).open(path)
    })?)
}
pub(super) fn retry_sharing<T>(
    mut attempt: impl FnMut() -> std::io::Result<T>,
) -> std::io::Result<T> {
    for _ in 0..10 {
        match attempt() {
            Err(e) if matches!(e.raw_os_error(), Some(32 | 33)) => {
                std::thread::sleep(Duration::from_millis(200));
            }
            result => return result,
        }
    }
    attempt()
}
pub(super) fn read(file: &File) -> Result<Vec<u8>> {
    let mut bytes = Vec::new();
    file.take(LIMIT + 1).read_to_end(&mut bytes)?;
    if bytes.len() as u64 > LIMIT {
        return Err("Taille incorrecte".into());
    }
    Ok(bytes)
}

pub(super) fn replace_portable(target: &Path, bytes: &[u8]) -> Result<()> {
    let mut staged = tempfile::Builder::new()
        .prefix("ACE-")
        .suffix(".exe")
        .tempfile_in(target.parent().ok_or("Dossier absent")?)?;
    staged.write_all(bytes)?;
    staged.as_file().sync_all()?;
    persist_executable(staged, target)
}

pub(super) fn persist_executable(staged: tempfile::NamedTempFile, target: &Path) -> Result<()> {
    let mut temp = staged.into_temp_path();
    // MoveFileExW also returns ERROR_ACCESS_DENIED for a file still being
    // released. Only retry this specific operation, never change permissions.
    for attempt in 0.. {
        match temp.persist(target) {
            Ok(()) => return Ok(()),
            Err(err) if attempt < 20 && matches!(err.error.raw_os_error(), Some(5 | 32 | 33)) => {
                temp = err.path;
                std::thread::sleep(Duration::from_millis(250));
            }
            Err(err) => return Err(err.error.into()),
        }
    }
    unreachable!()
}

#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn native_msi_cache_path_keeps_the_existing_directory() {
        let base = Path::new(r"C:\Users\Test ACE\AppData\Local");
        let target = base.join(r"Programs\ACE\ACE.exe");
        let dir = cache_path(base, &target);
        assert!(!dir.to_string_lossy().contains('/'));
        assert_eq!(dir.parent().unwrap(), base.join(r"ACE\Updates"));
    }

    #[test]
    fn sharing_failure_retries_only_transient_locks() {
        let mut codes = [32, 33, 5].into_iter();
        let err =
            retry_sharing::<()>(|| Err(std::io::Error::from_raw_os_error(codes.next().unwrap())))
                .unwrap_err();
        assert_eq!(err.raw_os_error(), Some(5));
    }
    #[test]
    fn portable_atomic_upgrade() {
        let dir = tempfile::tempdir().unwrap();
        let path = dir.path().join("ACE.exe");
        fs::write(&path, b"previous").unwrap();
        replace_portable(&path, b"next").unwrap();
        assert_eq!(fs::read(path).unwrap(), b"next");
    }
    #[test]
    fn only_one_worker_per_installation() {
        let dir = tempfile::tempdir().unwrap();
        let worker = worker_lock(dir.path()).unwrap().unwrap();
        assert!(worker_lock(dir.path()).unwrap().is_none());
        drop(worker);
        assert!(worker_lock(dir.path()).unwrap().is_some());
    }
    #[test]
    fn portable_retries_transient_lock() {
        let dir = tempfile::tempdir().unwrap();
        let path = dir.path().join("ACE.exe");
        fs::write(&path, b"previous").unwrap();
        let handle = locked(&path).unwrap();
        let release = std::thread::spawn(move || {
            std::thread::sleep(Duration::from_millis(350));
            drop(handle);
        });
        replace_portable(&path, b"new").unwrap();
        release.join().unwrap();
        assert_eq!(fs::read(path).unwrap(), b"new");
    }
}
