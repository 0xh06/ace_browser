use crate::{
    app::{emit, Event, Proxy},
    store::Result,
};
use base64::{engine::general_purpose::STANDARD, Engine};
use ring::{
    digest::{digest, SHA256},
    signature::{UnparsedPublicKey, ECDSA_P256_SHA256_FIXED},
};
use semver::Version;
use serde::{Deserialize, Serialize};
use serde_json::json;
use std::{
    env,
    fs::{self, File, OpenOptions},
    io::{Read, Write},
    os::windows::fs::OpenOptionsExt,
    path::{Path, PathBuf},
    process::{Command, Stdio},
    time::Duration,
};
use windows::Win32::{
    Foundation::{CloseHandle, WAIT_OBJECT_0},
    System::Threading::{OpenProcess, WaitForSingleObject, PROCESS_SYNCHRONIZE},
};

const BASE: &str = "https://ace-browser-rho.vercel.app/downloads/";
const CURRENT: &str = env!("CARGO_PKG_VERSION");
const PUBLIC: &str = include_str!("../assets/update-public.txt");
const LIMIT: u64 = 64 * 1024 * 1024;

#[derive(Deserialize, Serialize)]
struct Signed {
    payload: String,
    signature: String,
}
#[derive(Deserialize)]
struct Artifact {
    size: u64,
    sha256: String,
}
#[derive(Deserialize)]
struct Manifest {
    product: String,
    version: String,
    exe: Artifact,
    msi: Artifact,
}

fn verified(signed: &Signed, public: &[u8]) -> Result<Manifest> {
    let bytes = STANDARD.decode(&signed.payload)?;
    UnparsedPublicKey::new(&ECDSA_P256_SHA256_FIXED, public)
        .verify(&bytes, &STANDARD.decode(&signed.signature)?)
        .map_err(|_| "Signature incorrecte")?;
    let data: Manifest = serde_json::from_slice(&bytes)?;
    let version = Version::parse(&data.version)?;
    if data.product != "ace-windows-x64-v1" || !version.pre.is_empty() || !version.build.is_empty()
    {
        return Err("Canal incorrect".into());
    }
    for file in [&data.exe, &data.msi] {
        if !(1..=LIMIT).contains(&file.size)
            || file.sha256.len() != 64
            || !file.sha256.bytes().all(|b| b.is_ascii_hexdigit())
        {
            return Err("Format incorrect".into());
        }
    }
    Ok(data)
}
fn manifest(signed: &Signed) -> Result<Manifest> {
    verified(signed, &STANDARD.decode(PUBLIC.trim())?)
}
fn newer(version: &str, current: &str) -> Result<bool> {
    Ok(Version::parse(version)? > Version::parse(current)?)
}
fn hash(bytes: &[u8]) -> String {
    digest(&SHA256, bytes)
        .as_ref()
        .iter()
        .map(|b| format!("{b:02x}"))
        .collect()
}
impl Artifact {
    fn check(&self, bytes: &[u8]) -> Result<()> {
        if bytes.len() as u64 != self.size || hash(bytes) != self.sha256 {
            return Err("Fichier de mise à jour incorrect".into());
        }
        Ok(())
    }
}

fn local() -> Result<PathBuf> {
    Ok(PathBuf::from(
        env::var_os("LOCALAPPDATA").ok_or("LocalAppData absent")?,
    ))
}
fn installed(exe: &Path) -> bool {
    local()
        .ok()
        .and_then(|p| p.join("Programs/ACE/ACE.exe").canonicalize().ok())
        .is_some_and(|p| p == exe)
}
fn cache() -> Result<PathBuf> {
    let dir = local()?.join("ACE/Updates");
    fs::create_dir_all(&dir)?;
    Ok(dir)
}
fn get(client: &reqwest::blocking::Client, name: &str, limit: u64) -> Result<Vec<u8>> {
    let response = client
        .get(format!("{BASE}{name}"))
        .header("Cache-Control", "no-cache")
        .send()?
        .error_for_status()?;
    if !response.status().is_success() {
        return Err("Réponse incorrecte".into());
    }
    let mut data = Vec::new();
    response.take(limit + 1).read_to_end(&mut data)?;
    if data.len() as u64 > limit {
        return Err("Fichier trop volumineux".into());
    }
    Ok(data)
}
pub struct Ready {
    signed: Signed,
    pub version: String,
    file: tempfile::NamedTempFile,
}
fn check(p: &Proxy) -> Result<Option<Ready>> {
    let client = reqwest::blocking::Client::builder()
        .https_only(true)
        .redirect(reqwest::redirect::Policy::none())
        .connect_timeout(Duration::from_secs(8))
        .timeout(Duration::from_secs(90))
        .build()?;
    let signed: Signed = serde_json::from_slice(&get(&client, "update.json", 8192)?)?;
    let data = manifest(&signed)?;
    if !newer(&data.version, CURRENT)? {
        return Ok(None);
    }
    let msi = installed(&env::current_exe()?.canonicalize()?);
    let (name, artifact) = if msi {
        (format!("ACE-{}-x64.msi", data.version), &data.msi)
    } else {
        ("ACE.exe".to_owned(), &data.exe)
    };
    emit(
        p,
        json!({"event":"update","status":"downloading","version":data.version}),
    );
    let bytes = get(&client, &name, artifact.size)?;
    artifact.check(&bytes)?;
    let mut file = tempfile::Builder::new()
        .prefix("ace-")
        .suffix(if msi { ".msi" } else { ".bin" })
        .tempfile_in(cache()?)?;
    file.write_all(&bytes)?;
    file.as_file().sync_all()?;
    Ok(Some(Ready {
        signed,
        version: data.version,
        file,
    }))
}

pub fn available() -> bool {
    option_env!("ACE_DISTRIBUTION") == Some("1")
        && env::var_os("ACE_PROFILE").is_none()
        && env::current_exe().is_ok_and(|p| {
            p.file_name()
                .is_some_and(|s| s.eq_ignore_ascii_case("ACE.exe"))
        })
}
pub fn start(proxy: Proxy) {
    std::thread::spawn(move || {
        let result = check(&proxy).map_err(|_| ());
        let _ = proxy.send_event(Event::Checked(result));
    });
}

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

fn locked(path: &Path) -> Result<File> {
    Ok(OpenOptions::new().read(true).share_mode(1).open(path)?)
}
fn read(file: &File) -> Result<Vec<u8>> {
    let mut bytes = Vec::new();
    file.take(LIMIT + 1).read_to_end(&mut bytes)?;
    if bytes.len() as u64 > LIMIT {
        return Err("Taille incorrecte".into());
    }
    Ok(bytes)
}
impl Ready {
    pub fn launch(self, restart: bool) -> Result<()> {
        let target = env::current_exe()?.canonicalize()?;
        let dir = cache()?;
        let helper = dir.join("ACE-update.exe");
        let mut staged = tempfile::NamedTempFile::new_in(&dir)?;
        std::io::copy(&mut File::open(&target)?, &mut staged)?;
        drop(staged.persist(&helper)?);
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
                return Err("ACE est encore ouvert".into());
            }
        }
    }
    Ok(())
}
fn replace_portable(target: &Path, bytes: &[u8]) -> Result<()> {
    let mut staged = tempfile::Builder::new()
        .prefix("ACE-")
        .suffix(".exe")
        .tempfile_in(target.parent().ok_or("Dossier absent")?)?;
    staged.write_all(bytes)?;
    staged.as_file().sync_all()?;
    staged.persist(target)?;
    Ok(())
}

pub fn apply() -> Result<()> {
    let plan: Plan = serde_json::from_reader(std::io::stdin().take(32768))?;
    let data = manifest(&plan.signed)?;
    let dir = cache()?.canonicalize()?;
    let this = env::current_exe()?.canonicalize()?;
    if !newer(&data.version, CURRENT)?
        || this != dir.join("ACE-update.exe")
        || plan.target.canonicalize()? != plan.target
        || !plan
            .target
            .file_name()
            .is_some_and(|s| s.eq_ignore_ascii_case("ACE.exe"))
        || plan.package.canonicalize()?.parent() != Some(dir.as_path())
        || plan.package.parent() != Some(cache()?.as_path())
        || !plan
            .package
            .file_name()
            .is_some_and(|s| s.to_string_lossy().starts_with("ace-"))
    {
        return Err("Mise à jour incompatible".into());
    }
    wait_for_parent(plan.parent)?;
    if read(&locked(&plan.target)?)? != fs::read(this)? {
        return Err("Version locale modifiée".into());
    }
    let file = locked(&plan.package)?;
    let bytes = read(&file)?;
    if installed(&plan.target) {
        data.msi.check(&bytes)?;
        let installer = PathBuf::from(env::var_os("SystemRoot").ok_or("Windows absent")?)
            .join("System32/msiexec.exe");
        let status = Command::new(installer)
            .arg("/i")
            .arg(&plan.package)
            .args([
                "/passive",
                "/norestart",
                "MSIRESTARTMANAGERCONTROL=DisableShutdown",
            ])
            .status()?;
        if !status.success() && status.code() != Some(3010) {
            return Err("Installation interrompue".into());
        }
    } else {
        data.exe.check(&bytes)?;
        replace_portable(&plan.target, &bytes)?;
    }
    drop(file);
    let _ = fs::remove_file(&plan.package);
    let guard = locked(&plan.target)?;
    data.exe.check(&read(&guard)?)?;
    if plan.restart {
        Command::new(&plan.target).spawn()?;
    }
    Ok(())
}

pub fn notify_failure() {
    unsafe {
        windows::Win32::UI::WindowsAndMessaging::MessageBoxW(
            None, windows::core::w!("La mise à jour n’a pas abouti. Ferme toutes les fenêtres ACE et réessaie depuis À propos, ou utilise le téléchargement manuel."),
            windows::core::w!("Mise à jour ACE"), windows::Win32::UI::WindowsAndMessaging::MB_ICONWARNING);
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use ring::{
        rand::SystemRandom,
        signature::{EcdsaKeyPair, KeyPair, ECDSA_P256_SHA256_FIXED_SIGNING},
    };

    #[test]
    fn signed_manifest_and_artifact() {
        let rng = SystemRandom::new();
        let alg = &ECDSA_P256_SHA256_FIXED_SIGNING;
        let doc = EcdsaKeyPair::generate_pkcs8(alg, &rng).unwrap();
        let key = EcdsaKeyPair::from_pkcs8(alg, doc.as_ref(), &rng).unwrap();
        let bytes = b"ACE";
        let file = json!({"size":3,"sha256":hash(bytes)});
        let payload = serde_json::to_vec(
            &json!({"product":"ace-windows-x64-v1","version":"0.5.0","exe":file,"msi":file}),
        )
        .unwrap();
        let mut envelope = Signed {
            payload: STANDARD.encode(&payload),
            signature: STANDARD.encode(key.sign(&rng, &payload).unwrap().as_ref()),
        };
        let data = verified(&envelope, key.public_key().as_ref()).unwrap();
        assert!(data.exe.check(bytes).is_ok());
        assert!(data.exe.check(b"BAD").is_err());
        assert!(data.exe.check(b"ACE2").is_err());
        assert!(manifest(&envelope).is_err());
        envelope.payload = STANDARD.encode(b"{}");
        assert!(verified(&envelope, key.public_key().as_ref()).is_err());
    }
    #[test]
    fn strict_version_order() {
        assert!(!newer("0.4.0", "0.4.0").unwrap());
        assert!(!newer("0.3.9", "0.4.0").unwrap());
        assert!(newer("0.10.0", "0.9.0").unwrap());
        assert!(newer("bad", "0.4.0").is_err());
    }
    #[test]
    fn portable_atomic_upgrade() {
        let dir = tempfile::tempdir().unwrap();
        let path = dir.path().join("ACE.exe");
        fs::write(&path, b"previous").unwrap();
        replace_portable(&path, b"next").unwrap();
        assert_eq!(fs::read(path).unwrap(), b"next");
    }
}
