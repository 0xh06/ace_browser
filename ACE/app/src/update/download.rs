//! Recherche de version et préparation du fichier temporaire en arrière-plan.
use super::{
    files::{cache, installed},
    manifest::{newer, verify, Signed},
    CheckResult, Ready, CURRENT,
};
use crate::{
    app::{emit, Event, Proxy},
    store::Result,
};
use serde_json::json;
use std::{
    env,
    io::{Read, Write},
    time::Duration,
};

const BASE: &str = "https://ace-browser-rho.vercel.app/downloads/";

fn get(
    client: &reqwest::blocking::Client,
    name: &str,
    limit: u64,
    progress: impl FnMut(u64),
) -> Result<Vec<u8>> {
    let response = client
        .get(format!("{BASE}{name}"))
        .header("Cache-Control", "no-cache")
        .send()?
        .error_for_status()?;
    if !response.status().is_success() {
        return Err("Réponse incorrecte".into());
    }
    read_bounded(response, limit, progress)
}

fn read_bounded(reader: impl Read, limit: u64, mut progress: impl FnMut(u64)) -> Result<Vec<u8>> {
    let mut data = Vec::new();
    let mut stream = reader.take(limit + 1);
    let mut buf = [0u8; 32768];
    let mut last = 0;
    loop {
        let n = stream.read(&mut buf)?;
        if n == 0 {
            break;
        }
        data.extend_from_slice(&buf[..n]);
        // Reserve 100% for the authenticated file.
        let percent = (data.len() as u64 * 100 / limit).min(99);
        if percent >= last + 2 || (percent == 99 && last != 99) {
            progress(percent);
            last = percent;
        }
    }
    if data.len() as u64 > limit {
        return Err("Fichier trop volumineux".into());
    }
    Ok(data)
}

fn check(p: &Proxy, published: &mut Option<String>) -> Result<Option<Ready>> {
    let client = reqwest::blocking::Client::builder()
        .https_only(true)
        .redirect(reqwest::redirect::Policy::none())
        .connect_timeout(Duration::from_secs(8))
        .timeout(Duration::from_secs(90))
        .build()?;
    let payload = get(&client, "update.json", 8192, |_| {})
        .map_err(|e| format!("Catalogue des mises à jour inaccessible. {e}"))?;
    let signed: Signed = serde_json::from_slice(&payload)?;
    let data = verify(&signed)?;
    *published = Some(data.version.clone());
    if !newer(&data.version, CURRENT)? {
        return Ok(None);
    }
    let target = env::current_exe()?.canonicalize()?;
    let msi = installed(&target);
    let (name, artifact) = if msi {
        (format!("ACE-{}-x64.msi", data.version), &data.msi)
    } else {
        ("ACE.exe".to_owned(), &data.exe)
    };
    let fetch = |retry: bool| -> Result<Vec<u8>> {
        let update = |percent| {
            emit(
                p,
                json!({"event":"update","status":"downloading","version":data.version,"percent":percent,"retry":retry}),
            )
        };
        update(0);
        let bytes = get(&client, &name, artifact.size, update)
            .map_err(|e| format!("Téléchargement de {name} interrompu. {e}"))?;
        artifact.check(&bytes)?;
        Ok(bytes)
    };
    let bytes = fetch(false).or_else(|_| fetch(true))?;
    let mut file = tempfile::Builder::new()
        .prefix("ace-")
        .suffix(if msi { ".msi" } else { ".bin" })
        .tempfile_in(cache(&target)?)?;
    file.write_all(&bytes)?;
    file.as_file().sync_all()?;
    let staged = super::files::read(&std::fs::File::open(file.path())?)?;
    artifact.check(&staged)?;
    Ok(Some(Ready {
        signed,
        version: data.version,
        file,
    }))
}

pub(super) fn start(proxy: Proxy) {
    std::thread::spawn(move || {
        let mut published = None;
        let result = check(&proxy, &mut published).map_err(|err| err.to_string());
        let _ = proxy.send_event(Event::Checked(CheckResult { published, result }));
    });
}

#[test]
fn progress_is_bounded_before_verification() {
    let mut seen = vec![];
    let body = vec![1; 150000];
    assert_eq!(
        read_bounded(&body[..], 150000, |v| seen.push(v)).unwrap(),
        body
    );
    assert!(seen.windows(2).all(|pair| pair[0] < pair[1]));
    assert_eq!(seen.last(), Some(&99));
    assert!(read_bounded(&body[..], 1000, |_| {}).is_err());
}
