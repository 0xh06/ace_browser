//! Transfert au processus auxiliaire et installation après la fermeture des fenêtres.
use super::{
    files::{
        cache, installed, locked, persist_executable, read, replace_portable, retry_sharing,
        worker_lock,
    },
    journal::{record, Outcome},
    manifest::{newer, verify, Manifest, Signed},
    msi::{install_msi, Installation, InstallerError},
    notice, Ready, CURRENT,
};
use crate::store::Result;
use serde::{Deserialize, Serialize};
use std::{
    env,
    fs::{self, File},
    io::{Read, Write},
    path::{Path, PathBuf},
    process::{Command, Stdio},
};
use windows::Win32::{
    Foundation::{CloseHandle, WAIT_OBJECT_0},
    System::Threading::{OpenProcess, WaitForSingleObject, PROCESS_SYNCHRONIZE},
};

// The helper only accepts an authenticated upgrade of the exact ACE binary it was copied from.
// Paths and restart choices are never accepted from a web page or from the release feed.
#[derive(Serialize, Deserialize)]
struct Plan {
    signed: Signed,
    target: PathBuf,
    package: PathBuf,
    parent: u32,
    restart: bool,
}

impl Ready {
    pub(super) fn launch(self, restart: bool) -> Result<()> {
        let target = env::current_exe()?.canonicalize()?;
        let dir = cache(&target)?;
        if worker_lock(&dir)?.is_none() {
            if restart {
                return Err(
                    "Une installation attend déjà la fermeture de la dernière fenêtre.".into(),
                );
            }
            return Ok(());
        }
        let helper = dir.join("ACE-update.exe");
        let mut staged = tempfile::NamedTempFile::new_in(&dir)?;
        std::io::copy(&mut File::open(&target)?, &mut staged)?;
        persist_executable(staged, &helper)?;
        let guard = locked(&helper)?;
        if read(&guard)? != fs::read(&target)? {
            return Err("Assistant incorrect".into());
        }
        let package = self.file.path().to_owned();
        let plan = Plan {
            signed: self.signed,
            target,
            package,
            parent: std::process::id(),
            restart,
        };
        let mut child = Command::new(helper)
            .current_dir(&dir)
            .arg("--apply-ace-update")
            .stdin(Stdio::piped())
            .spawn()?;
        let mut pipe = child.stdin.take().ok_or("Communication impossible")?;
        serde_json::to_writer(&mut pipe, &plan)?;
        pipe.flush()?;
        let (file, _) = self.file.keep()?;
        drop(file);
        drop(pipe);
        Ok(())
    }
}

fn wait_for_parent(pid: u32) -> Result<()> {
    unsafe {
        if let Ok(handle) = OpenProcess(PROCESS_SYNCHRONIZE, false, pid) {
            let result = WaitForSingleObject(handle, 30000);
            CloseHandle(handle)?;
            if result != WAIT_OBJECT_0 {
                return Err(format!(
                    "Le processus ACE n° {pid} n’a pas terminé son arrêt après 30 secondes."
                )
                .into());
            }
        }
    }
    Ok(())
}

pub fn apply() -> Result<()> {
    let plan: Plan = serde_json::from_reader(std::io::stdin().take(32768))?;
    let data = verify(&plan.signed)?;
    let cache = cache(&plan.target)?;
    let dir = cache.canonicalize()?;
    let this = env::current_exe()?.canonicalize()?;
    if !newer(&data.version, CURRENT)?
        || this != dir.join("ACE-update.exe")
        || plan.target.canonicalize()? != plan.target
        || !plan
            .target
            .file_name()
            .is_some_and(|s| s.eq_ignore_ascii_case("ACE.exe"))
        || plan.package.canonicalize()?.parent() != Some(dir.as_path())
        || plan.package.parent() != Some(cache.as_path())
        || !plan
            .package
            .file_name()
            .is_some_and(|s| s.to_string_lossy().starts_with("ace-"))
    {
        return Err("Mise à jour incompatible".into());
    }
    let Some(_worker) = worker_lock(&dir)? else {
        return Ok(());
    };
    record(&cache, Outcome::Waiting, &data.version, None);
    install(&plan, &data, &cache, &this).inspect_err(|err| {
        let code = err.downcast_ref::<InstallerError>().and_then(|e| e.code);
        record(&cache, Outcome::InstallFailed, &data.version, code);
    })
}

fn install(plan: &Plan, data: &Manifest, cache: &Path, this: &Path) -> Result<()> {
    wait_for_parent(plan.parent)?;
    let windows = crate::profiles::wait_for_windows()?;
    let current = read(&locked(&plan.target)?)?;
    // A second window may already have installed this exact signed release.
    if data.exe.check(&current).is_ok() {
        record(cache, Outcome::Installed, &data.version, None);
        return Ok(());
    }
    if current != fs::read(this)? {
        return Err("Version locale modifiée".into());
    }
    let file = locked(&plan.package)?;
    let bytes = read(&file)?;
    let msi = installed(&plan.target);
    let installation = if msi {
        data.msi.check(&bytes)?;
        let result = install_msi(&plan.package, cache, false)?;
        if result == Installation::Complete && verified_install(&plan.target, data).is_err() {
            // Repair from the same locked and authenticated MSI, never from a URL.
            install_msi(&plan.package, cache, true)?
        } else {
            result
        }
    } else {
        data.exe.check(&bytes)?;
        portable_upgrade(&plan.target, &current, &bytes, |path| {
            verified_install(path, data)
        })?;
        Installation::Complete
    };
    drop(file);
    let _ = fs::remove_file(&plan.package);
    if installation == Installation::Reboot {
        record(cache, Outcome::Reboot, &data.version, None);
        notice("Windows doit redémarrer pour terminer la mise à jour d’ACE. Enregistre ton travail et redémarre le PC quand tu es prêt.",false);
        return Ok(());
    }
    let guard = verified_install(&plan.target, data)?;
    drop(windows);
    record(cache, Outcome::Installed, &data.version, None);
    if plan.restart {
        if let Err(err) = retry_sharing(|| Command::new(&plan.target).spawn()) {
            if !msi {
                drop(guard);
                replace_portable(&plan.target, &current)?;
                return Err(
                    format!("Relance impossible. Version précédente restaurée. {err}").into(),
                );
            }
            record(cache, Outcome::RelaunchFailed, &data.version, None);
            notice(&format!("ACE {} est installé. La relance automatique a échoué. Ouvre ACE manuellement.\n\n{err}",data.version),true);
        }
    }
    Ok(())
}

fn verified_install(target: &Path, data: &Manifest) -> Result<File> {
    let guard = locked(target)?;
    data.exe.check(&read(&guard)?)?;
    Ok(guard)
}

fn portable_upgrade(
    target: &Path,
    original: &[u8],
    bytes: &[u8],
    verify: impl Fn(&Path) -> Result<File>,
) -> Result<()> {
    replace_portable(target, bytes)?;
    if verify(target).is_err() {
        replace_portable(target, original)?;
        if read(&locked(target)?)? != original {
            return Err("Restauration impossible".into());
        }
        return Err("Échec de vérification. Version précédente restaurée.".into());
    }
    Ok(())
}

#[test]
fn failed_portable_upgrade_restores_exact_original() {
    let dir = tempfile::tempdir().unwrap();
    let target = dir.path().join("ACE.exe");
    fs::write(&target, b"previous").unwrap();
    assert!(portable_upgrade(&target, b"previous", b"bad", |_| Err("invalid".into())).is_err());
    assert_eq!(fs::read(&target).unwrap(), b"previous");
    portable_upgrade(&target, b"previous", b"valid", locked).unwrap();
    assert_eq!(fs::read(&target).unwrap(), b"valid");
}
