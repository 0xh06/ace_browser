//! Windows services used by the trusted browser shell.
use crate::{
    app::{emit, Proxy},
    sharing::{account::windows_key, atomic},
    store::{self, Result},
};
use serde_json::{json, Value};
use std::{
    collections::HashSet,
    fs,
    io::Read,
    sync::{Mutex, RwLock},
    time::Duration,
};
use windows::{
    core::{factory, HSTRING},
    Security::Credentials::UI::{UserConsentVerificationResult, UserConsentVerifier},
    Win32::{
        Foundation::HWND,
        System::WinRT::IUserConsentVerifierInterop,
        UI::Shell::{SHQueryUserNotificationState, QUNS_RUNNING_D3D_FULL_SCREEN},
    },
};

pub fn gaming() -> bool {
    unsafe {
        SHQueryUserNotificationState().is_ok_and(|state| state == QUNS_RUNNING_D3D_FULL_SCREEN)
    }
}

// Require a fresh Windows Hello challenge on every command. No unlocked token
// is stored in the renderer or on disk.
pub fn vault(hwnd: HWND, msg: Value, p: Proxy) -> Result<()> {
    let interop = factory::<UserConsentVerifier, IUserConsentVerifierInterop>()?;
    let challenge: windows_future::IAsyncOperation<UserConsentVerificationResult> = unsafe {
        interop.RequestVerificationForWindowAsync(
            hwnd,
            &HSTRING::from("Accéder aux favoris privés d’ACE Vault"),
        )?
    };
    std::thread::spawn(move || {
        let result = match challenge.join() {
            Ok(UserConsentVerificationResult::Verified) => vault_data(&msg).ok(),
            _ => None,
        };
        emit(
            &p,
            json!({"event":"vault","request":msg["request"],"items":result}),
        );
    });
    Ok(())
}
fn vault_data(msg: &Value) -> Result<Vec<Value>> {
    vault_at(&store::root()?.join("vault.dpapi"), msg)
}
fn vault_at(path: &std::path::Path, msg: &Value) -> Result<Vec<Value>> {
    static LOCK: Mutex<()> = Mutex::new(());
    let _guard = LOCK.lock().map_err(|_| "Coffre occupé")?;

    let mut pages: Vec<Value> = if path.try_exists()? {
        if path.metadata()?.len() > 8_000_000 {
            return Err("Coffre invalide".into());
        }
        serde_json::from_slice(&windows_key(&fs::read(path)?, false)?)?
    } else {
        vec![]
    };
    let url = msg["url"].as_str().unwrap_or_default();
    if msg["action"] == "vault-list" {
        return Ok(pages);
    }
    let u = url::Url::parse(url)?;
    if url.len() > 8192
        || !matches!(u.scheme(), "http" | "https")
        || !u.username().is_empty()
        || u.password().is_some()
    {
        return Err("Adresse invalide".into());
    }
    pages.retain(|v| v["url"] != url);
    if msg["action"] == "vault-add" {
        pages.insert(0,json!({"url":url,"title":msg["title"].as_str().unwrap_or_default().chars().take(180).collect::<String>()}));
    }
    let encrypted = windows_key(&serde_json::to_vec(&pages)?, true)?;
    if encrypted.len() > 8_000_000 {
        return Err("Coffre plein".into());
    }
    atomic(path, &encrypted)?;
    Ok(pages)
}

static DOMAINS: RwLock<Option<HashSet<String>>> = RwLock::new(None);
fn parse_list(text: &str) -> Result<HashSet<String>> {
    let mut names = HashSet::new();
    for line in text
        .lines()
        .map(str::trim)
        .filter(|l| !l.is_empty() && !l.starts_with('#'))
    {
        if line.len() > 253
            || !line.contains('.')
            || !line.split('.').all(|part| {
                !part.is_empty()
                    && part.len() <= 63
                    && part
                        .bytes()
                        .all(|c| c.is_ascii_alphanumeric() || c == b'-' || c == b'_')
            })
        {
            return Err("Liste invalide".into());
        }
        names.insert(line.to_ascii_lowercase());
    }
    if names.is_empty() {
        return Err("Liste vide".into());
    }
    Ok(names)
}
fn matches(mut host: &str, names: &HashSet<String>) -> bool {
    loop {
        if names.contains(host) {
            return true;
        }
        let Some((_, tail)) = host.split_once('.') else {
            return false;
        };
        host = tail;
    }
}
pub fn has_list() -> bool {
    DOMAINS.read().is_ok_and(|set| set.is_some())
}
pub fn filtered(host: &str) -> bool {
    DOMAINS
        .read()
        .is_ok_and(|set| set.as_ref().is_some_and(|d| matches(host, d)))
}
fn filters(action: &str) -> Result<usize> {
    static SYNC: Mutex<()> = Mutex::new(());
    let _guard = SYNC.lock().map_err(|_| "Filtre occupé")?;
    if action == "filter-info" {
        return Ok(DOMAINS
            .read()
            .map_err(|_| "Filtre indisponible")?
            .as_ref()
            .map_or(0, HashSet::len));
    }
    let path = store::root()?.join("hagezi-light.txt");
    let names = match action {
        "filter-update" | "filter-strong" => {
            let mut raw = String::new();
            let tier = if action == "filter-strong" {
                "pro"
            } else {
                "light"
            };
            client()?.get(format!("https://raw.githubusercontent.com/hagezi/dns-blocklists/main/wildcard/{tier}-onlydomains.txt")).send()?.error_for_status()?.take(12_000_001).read_to_string(&mut raw)?;
            if raw.len() > 12_000_000 {
                return Err("Liste trop longue".into());
            }
            let names = parse_list(&raw)?;
            if names.len() < 1000 {
                return Err("Liste incomplète".into());
            }
            atomic(&path, raw.as_bytes())?;
            Some(names)
        }
        "filter-clear" => {
            if path.try_exists()? {
                fs::remove_file(path)?
            }
            None
        }
        _ if path.try_exists()? && path.metadata()?.len() <= 12_000_000 => {
            Some(parse_list(&fs::read_to_string(path)?)?)
        }
        _ => None,
    };
    let count = names.as_ref().map_or(0, HashSet::len);
    *DOMAINS.write().map_err(|_| "Filtre indisponible")? = names;
    Ok(count)
}
pub fn load_filters() {
    // Load before WebView2 creates a restored page and starts its first request.
    let _ = filters("load");
}
fn client() -> Result<reqwest::blocking::Client> {
    Ok(reqwest::blocking::Client::builder()
        .timeout(Duration::from_secs(18))
        .redirect(reqwest::redirect::Policy::none())
        .build()?)
}
fn weather(city: &str) -> Result<Value> {
    if city.is_empty() || city.chars().count() > 70 {
        return Err("Ville absente".into());
    }
    let api = client()?;
    let get = |url: &str, args: &[(&str, &str)]| -> Result<Value> {
        Ok(serde_json::from_reader(
            api.get(url)
                .query(args)
                .send()?
                .error_for_status()?
                .take(100_000),
        )?)
    };
    let geo = get(
        "https://geocoding-api.open-meteo.com/v1/search",
        &[("name", city), ("count", "1"), ("language", "fr")],
    )?;
    let place = &geo["results"][0];
    if !place["latitude"].is_number() || !place["longitude"].is_number() {
        return Err("Ville introuvable".into());
    }
    let forecast = get(
        "https://api.open-meteo.com/v1/forecast",
        &[
            ("latitude", &place["latitude"].to_string()),
            ("longitude", &place["longitude"].to_string()),
            ("current", "temperature_2m,weather_code"),
        ],
    )?;
    Ok(
        json!({"city":place["name"],"country":place["country_code"],"temp":forecast["current"]["temperature_2m"],"code":forecast["current"]["weather_code"]}),
    )
}
pub fn network(msg: Value, p: Proxy) {
    std::thread::spawn(move || {
        let action = msg["action"].as_str().unwrap_or_default();
        let reply = if action == "weather" {
            let city = msg["city"].as_str().unwrap_or_default();
            json!({"event":"weather","city":city,"data":weather(city).ok()})
        } else {
            json!({"event":"filters","count":filters(action).ok()})
        };
        emit(&p, reply);
    });
}

#[test]
fn filter_boundaries() {
    let names = parse_list("# list\nAds.Example.org\n").unwrap();
    assert!(matches("x.ads.example.org", &names));
    assert!(!matches("badads.example.org", &names));
    assert!(parse_list("<html>bad</html>").is_err());
}

#[test]
#[ignore = "Requires the public Open-Meteo API"]
fn forecast_live() {
    let data = weather("Casablanca").unwrap();
    assert!(data["temp"].is_number());
    assert_eq!(data["country"], "MA");
}
#[test]
#[ignore = "Downloads the optional HaGeZi Light list in an isolated profile"]
fn filters_live() {
    let root = std::path::PathBuf::from(std::env::var_os("ACE_PROFILE").unwrap());
    assert!(!root.exists());
    let n = filters("filter-update").unwrap();
    assert!(n > 1000);
    assert_eq!(filters("load").unwrap(), n);
    assert_eq!(filters("filter-clear").unwrap(), 0);
}

#[test]
fn vault_storage_is_separate_and_survives_reopen() {
    let tmp = tempfile::tempdir().unwrap();
    let path = tmp.path().join("vault.dpapi");
    let url = "https://example.org/hidden-page";
    let get = || vault_at(&path, &json!({"action":"vault-list"})).unwrap();
    assert!(get().is_empty());
    vault_at(
        &path,
        &json!({"action":"vault-add","title":"Favorite","url":url}),
    )
    .unwrap();
    assert_eq!(get()[0]["url"], url);
    assert!(!String::from_utf8_lossy(&fs::read(&path).unwrap()).contains(url));
    assert!(vault_at(
        &path,
        &json!({"action":"vault-add","url":"file:///C:/temp"})
    )
    .is_err());
    vault_at(&path, &json!({"action":"vault-remove","url":url})).unwrap();
    assert!(get().is_empty());
}
