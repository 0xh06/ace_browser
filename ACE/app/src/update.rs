//! Coordination des mises à jour entre le navigateur et le processus auxiliaire.
mod download;
mod files;
mod helper;
mod journal;
mod manifest;
mod msi;

use crate::app::Proxy;
pub use helper::apply;
pub use journal::snapshot;
use journal::Outcome;
use manifest::Signed;
use serde_json::{json, Value};
use std::env;
use windows::{
    core::HSTRING,
    Win32::UI::WindowsAndMessaging::{MessageBoxW, MB_ICONINFORMATION, MB_ICONWARNING},
};

const CURRENT: &str = env!("CARGO_PKG_VERSION");
const LIMIT: u64 = 64 * 1024 * 1024;

pub fn install_mode() -> &'static str {
    if option_env!("ACE_DISTRIBUTION") != Some("1") {
        "Version de développement"
    } else if env::current_exe()
        .and_then(|exe| exe.canonicalize())
        .is_ok_and(|exe| files::installed(&exe))
    {
        "Installation Windows (MSI)"
    } else {
        "Copie autonome (ACE.exe)"
    }
}

pub fn available() -> bool {
    option_env!("ACE_DISTRIBUTION") == Some("1")
        && env::var_os("ACE_PROFILE").is_none()
        && env::current_exe().is_ok_and(|p| {
            p.file_name()
                .is_some_and(|s| s.eq_ignore_ascii_case("ACE.exe"))
        })
}

pub struct Ready {
    signed: Signed,
    version: String,
    file: tempfile::NamedTempFile,
}

pub struct CheckResult {
    // Only set after verification of the release manifest.
    published: Option<String>,
    result: std::result::Result<Option<Ready>, String>,
}

enum Phase {
    Idle,
    Checking,
    Discarding,
    Ready(Ready),
}

pub struct Updater {
    automatic: bool,
    phase: Phase,
    manual_only: bool,
}

impl Updater {
    pub fn new(automatic: bool) -> Self {
        Self {
            automatic,
            phase: Phase::Idle,
            manual_only: false,
        }
    }

    pub fn set_automatic(&mut self, enabled: bool) {
        self.automatic = enabled;
        if enabled && self.discarding() {
            self.phase = Phase::Checking;
        } else if !enabled {
            self.phase = match self.phase {
                Phase::Checking | Phase::Discarding => Phase::Discarding,
                _ => Phase::Idle,
            };
        }
    }

    pub fn discarding(&self) -> bool {
        matches!(self.phase, Phase::Discarding)
    }

    pub fn start(&mut self, proxy: &Proxy, manual: bool) -> bool {
        if manual && self.discarding() {
            self.phase = Phase::Checking;
            return true;
        }
        if !matches!(self.phase, Phase::Idle) || !(self.automatic || manual) {
            return false;
        }
        self.phase = Phase::Checking;
        download::start(proxy.clone());
        true
    }

    pub fn checked(&mut self, check: CheckResult) -> Value {
        let previous = std::mem::replace(&mut self.phase, Phase::Idle);
        if matches!(previous, Phase::Discarding) {
            return json!({"event":"update","status":"idle"});
        }
        let outcome = match &check.result {
            Ok(Some(_)) => Outcome::Ready,
            Ok(None) => Outcome::Current,
            Err(_) if check.published.is_some() => Outcome::DownloadFailed,
            Err(_) => Outcome::CheckFailed,
        };
        journal::browser_record(outcome, check.published.as_deref());
        let mut response = match check.result {
            Ok(Some(ready)) => {
                self.manual_only = journal::repeated_failure(&ready.version);
                let status = json!({"event":"update","status":"ready","version":ready.version,"manualOnly":self.manual_only});
                self.phase = Phase::Ready(ready);
                status
            }
            Ok(None) => json!({"event":"update","status":"current"}),
            Err(detail) => json!({"event":"update","status":"error","detail":detail}),
        };
        if let Some(version) = check.published {
            response["version"] = json!(version);
        }
        response["journal"] = snapshot();
        response
    }

    pub fn can_install(&self, restart: bool) -> bool {
        (restart || (self.automatic && !self.manual_only)) && matches!(self.phase, Phase::Ready(_))
    }

    pub fn launch(&mut self, restart: bool) -> crate::store::Result<()> {
        let Phase::Ready(ready) = std::mem::replace(&mut self.phase, Phase::Idle) else {
            return Err("Aucune mise à jour prête.".into());
        };
        let version = ready.version.clone();
        ready.launch(restart).inspect_err(|_| {
            journal::browser_record(Outcome::PreparationFailed, Some(&version));
        })
    }
}

pub(crate) fn notice(text: &str, warning: bool) {
    unsafe {
        MessageBoxW(
            None,
            &HSTRING::from(text),
            windows::core::w!("Mise à jour ACE"),
            if warning {
                MB_ICONWARNING
            } else {
                MB_ICONINFORMATION
            },
        );
    }
}

pub fn notify_failure(stage: &str, error: &dyn std::error::Error) {
    let text = format!("ACE {CURRENT} · {stage}\n\n{error}\n\nVérifie la version dans À propos. Téléchargement manuel sur https://ace-browser-rho.vercel.app/download/");
    notice(&text, true);
}

#[cfg(test)]
mod tests {
    use super::*;

    fn ready() -> Ready {
        Ready {
            signed: serde_json::from_value(json!({"payload":"","signature":""})).unwrap(),
            version: "1.0.0".to_owned(),
            file: tempfile::NamedTempFile::new().unwrap(),
        }
    }
    fn downloaded(file: Ready) -> CheckResult {
        CheckResult {
            published: Some(file.version.clone()),
            result: Ok(Some(file)),
        }
    }

    #[test]
    fn reactivating_during_check_keeps_the_verified_result() {
        let mut updater = Updater::new(true);
        updater.phase = Phase::Checking;
        updater.set_automatic(false);
        updater.set_automatic(true);
        assert_eq!(updater.checked(downloaded(ready()))["status"], "ready");
        assert!(updater.can_install(false));
    }

    #[test]
    fn disabling_discards_a_late_download() {
        let mut updater = Updater::new(true);
        updater.phase = Phase::Checking;
        updater.set_automatic(false);
        assert!(updater.discarding());
        let file = ready();
        let path = file.file.path().to_owned();
        assert_eq!(updater.checked(downloaded(file))["status"], "idle");
        assert!(!path.exists());
        assert!(!updater.can_install(true));
    }

    #[test]
    fn manual_download_requires_an_explicit_restart() {
        let mut updater = Updater::new(false);
        assert_eq!(updater.checked(downloaded(ready()))["status"], "ready");
        assert!(!updater.can_install(false));
        assert!(updater.can_install(true));
        updater.set_automatic(true);
        assert!(updater.can_install(false));
        updater.set_automatic(false);
        assert!(!updater.can_install(true));
    }
}
