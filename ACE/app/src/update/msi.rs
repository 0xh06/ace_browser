//! Exécution de Windows Installer et traitement des codes de retour.
use crate::store::Result;
use std::{
    env,
    path::{Path, PathBuf},
    process::Command,
    time::Duration,
};

#[derive(Debug, PartialEq)]
pub(super) enum Installation {
    Complete,
    Reboot,
}

#[derive(Debug)]
pub(super) struct InstallerError {
    pub code: Option<i32>,
    message: String,
}

impl std::fmt::Display for InstallerError {
    fn fmt(&self, f: &mut std::fmt::Formatter<'_>) -> std::fmt::Result {
        f.write_str(&self.message)
    }
}

impl std::error::Error for InstallerError {}

fn run_installer(
    mut run: impl FnMut() -> std::io::Result<i32>,
    delay: Duration,
) -> Result<Installation> {
    for attempt in 0..=3 {
        let code = run()?;
        match code {
            0 => return Ok(Installation::Complete),
            3010 | 1641 => return Ok(Installation::Reboot),
            1618 if attempt < 3 => std::thread::sleep(delay * (1 << attempt)),
            _ => {
                let detail = match code {
                    1602 => "Installation annulée.",
                    1603 => "Windows a interrompu l’installation. Consulte le journal pour identifier la cause.",
                    1618 => "Une autre installation est en cours. Attends sa fin puis réessaie.",
                    1619 | 1620 => "Windows ne peut pas ouvrir le paquet. Télécharge le MSI depuis le site ACE.",
                    1625 => "Une règle de ce PC interdit l’installation. Contacte son administrateur.",
                    1638 => "Une autre version existe déjà. Vérifie la version dans À propos.",
                    _ => "Vérifie le journal Application de Windows, source MsiInstaller.",
                };
                return Err(InstallerError {
                    code: Some(code),
                    message: format!("Windows Installer (MSI {code}) · {detail}"),
                }
                .into());
            }
        }
    }
    unreachable!()
}

fn installer_path(path: &Path) -> Result<PathBuf> {
    // Normalize even a mixed LOCALAPPDATA value. Keep a regular DOS path,
    // since canonicalize() can return a verbatim path unsuitable for MSI.
    use std::os::windows::ffi::{OsStrExt, OsStringExt};
    let units: Vec<_> = path
        .as_os_str()
        .encode_wide()
        .map(|c| if c == b'/' as u16 { b'\\' as u16 } else { c })
        .collect();
    let native = PathBuf::from(std::ffi::OsString::from_wide(&units));
    if !native.is_absolute() {
        return Err("Chemin Windows Installer incomplet".into());
    }
    Ok(native)
}

pub(super) fn install_msi(package: &Path, cache: &Path, repair: bool) -> Result<Installation> {
    let installer = PathBuf::from(env::var_os("SystemRoot").ok_or("Windows absent")?)
        .join("System32")
        .join("msiexec.exe");
    let log = tempfile::Builder::new()
        .prefix("ACE-install-")
        .suffix(".log")
        .tempfile_in(cache)?
        .into_temp_path();
    let mut command = Command::new(installer);
    command
        .arg(if repair { "/fa" } else { "/i" })
        .arg(installer_path(package)?)
        .args([
            "/qn",
            "/norestart",
            "MSIRESTARTMANAGERCONTROL=DisableShutdown",
        ])
        .arg("/L*v")
        .arg(installer_path(&log)?);
    match run_installer(
        || command.status().map(|s| s.code().unwrap_or(-1)),
        Duration::from_secs(5),
    ) {
        Ok(status) => Ok(status),
        Err(err) => {
            let detail = match log.keep() {
                Ok(path) => format!("Journal local de Windows Installer\n{}", path.display()),
                Err(_) => {
                    "Consulte le journal Application de Windows, source MsiInstaller.".to_owned()
                }
            };
            Err(InstallerError {
                code: err.downcast_ref::<InstallerError>().and_then(|e| e.code),
                message: format!("{err}\n\n{detail}"),
            }
            .into())
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn handles_mixed_separators_and_spaces() {
        let p = installer_path(Path::new(r"C:\Été 1\ACE/Updates\abc\ace-test.msi")).unwrap();
        assert_eq!(p.as_os_str(), r"C:\Été 1\ACE\Updates\abc\ace-test.msi");
        assert!(installer_path(Path::new("relative.msi")).is_err());
    }

    #[test]
    fn msi_success_reboot_and_transient_contention() {
        for code in [3010, 1641] {
            assert_eq!(
                run_installer(|| Ok(code), Duration::ZERO).unwrap(),
                Installation::Reboot
            );
        }
        let mut codes = [1618, 1618, 0].into_iter();
        assert_eq!(
            run_installer(|| Ok(codes.next().unwrap()), Duration::ZERO).unwrap(),
            Installation::Complete
        );
        assert_eq!(codes.len(), 0);
    }
    #[test]
    fn msi_reports_exact_failure_and_bounds_retries() {
        for code in [1602, 1603, 1618, 1619, 1620, 1625, 1638, 9999] {
            let mut attempts = 0;
            let err = run_installer(
                || {
                    attempts += 1;
                    Ok(code)
                },
                Duration::ZERO,
            )
            .unwrap_err();
            assert_eq!(attempts, if code == 1618 { 4 } else { 1 });
            assert!(err.to_string().contains(&format!("MSI {code}")));
            assert_eq!(
                err.downcast_ref::<InstallerError>().unwrap().code,
                Some(code)
            );
        }
    }
}
