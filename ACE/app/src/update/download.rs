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

fn check(p: &Proxy, published: &mut Option<String>) -> Result<Option<Ready>> {
    let client = reqwest::blocking::Client::builder()
        .https_only(true)
        .redirect(reqwest::redirect::Policy::none())
        .connect_timeout(Duration::from_secs(8))
        .timeout(Duration::from_secs(90))
        .build()?;
    let payload = get(&client, "update.json", 8192)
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
    emit(
        p,
        json!({"event":"update","status":"downloading","version":data.version}),
    );
    let bytes = get(&client, &name, artifact.size)
        .map_err(|e| format!("Téléchargement de {name} interrompu. {e}"))?;
    artifact.check(&bytes)?;
    let mut file = tempfile::Builder::new()
        .prefix("ace-")
        .suffix(if msi { ".msi" } else { ".bin" })
        .tempfile_in(cache(&target)?)?;
    file.write_all(&bytes)?;
    file.as_file().sync_all()?;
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
