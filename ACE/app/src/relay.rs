//! Optional ACE Cloud connector. Only pairing invitations leave this module in clear.
use crate::{
    app::{emit, Proxy},
    sharing::{account::windows_key, atomic},
    store::{self, Result},
};
use base64::{
    engine::general_purpose::{STANDARD, URL_SAFE_NO_PAD as B64},
    Engine,
};
use ring::{
    aead::{Aad, LessSafeKey, Nonce, UnboundKey, AES_256_GCM},
    rand::{SecureRandom, SystemRandom},
};
use serde::{Deserialize, Serialize};
use serde_json::{json, Value};
use std::{fs, io::Read, path::Path, time::Duration};
#[derive(Serialize, Deserialize)]
struct Account {
    origin: String,
    auth: String,
    key: String,
}
impl Account {
    fn parse(link: &str) -> Result<Self> {
        let url = url::Url::parse(link.trim())?;
        if !(url.scheme() == "https"
            || url.scheme() == "http" && matches!(url.host_str(), Some("127.0.0.1" | "localhost")))
            || url.path() != "/"
            || url.query().is_some()
            || !url.username().is_empty()
            || url.password().is_some()
        {
            return Err("Utilise une invitation HTTPS.".into());
        }
        let (auth, key) = url
            .fragment()
            .and_then(|v| v.split_once('.'))
            .ok_or("Invitation incomplète")?;
        if B64.decode(auth)?.len() != 32 || B64.decode(key)?.len() != 32 {
            return Err("Invitation incorrecte".into());
        }
        Ok(Self {
            origin: url.origin().ascii_serialization(),
            auth: auth.into(),
            key: key.into(),
        })
    }
    fn post(&self, data: Value) -> Result<Value> {
        let res = reqwest::blocking::Client::builder()
            .no_proxy()
            .redirect(reqwest::redirect::Policy::none())
            .timeout(Duration::from_secs(15))
            .build()?
            .post(format!("{}/api", self.origin))
            .bearer_auth(&self.auth)
            .header("Content-Type", "application/json")
            .body(data.to_string())
            .send()?;
        match res.status().as_u16() {
            200 => Ok(serde_json::from_reader(res.take(5_600_000))?),
            409 => Err("Conflit de version".into()),
            403 => Err("Accès refusé".into()),
            _ => Err("Relais indisponible".into()),
        }
    }
    fn cipher(&self) -> Result<LessSafeKey> {
        Ok(LessSafeKey::new(
            UnboundKey::new(&AES_256_GCM, &B64.decode(&self.key)?).map_err(|_| "Clé invalide")?,
        ))
    }
    fn seal(&self, slot: &str, rev: u64, v: &Value) -> Result<String> {
        let mut nonce = [0u8; 12];
        SystemRandom::new()
            .fill(&mut nonce)
            .map_err(|_| "Génération impossible")?;
        let mut bytes = serde_json::to_vec(v)?;
        if bytes.len() > 4_000_000 {
            return Err("Données trop volumineuses".into());
        }
        self.cipher()?
            .seal_in_place_append_tag(
                Nonce::assume_unique_for_key(nonce),
                Aad::from(format!("ACE3/{slot}/{rev}").as_bytes()),
                &mut bytes,
            )
            .map_err(|_| "Chiffrement impossible")?;
        Ok(B64.encode([nonce.as_slice(), bytes.as_slice()].concat()))
    }
    fn open(&self, slot: &str, rev: u64, body: &str) -> Result<Value> {
        let mut bytes = B64.decode(body)?;
        if bytes.len() < 28 {
            return Err("Données invalides".into());
        }
        let (nonce, content) = bytes.split_at_mut(12);
        let clear = self
            .cipher()?
            .open_in_place(
                Nonce::try_assume_unique_for_key(nonce).map_err(|_| "Format invalide")?,
                Aad::from(format!("ACE3/{slot}/{rev}").as_bytes()),
                content,
            )
            .map_err(|_| "Copie illisible")?;
        Ok(serde_json::from_slice(clear)?)
    }
}
fn run(path: &Path, msg: &Value) -> Result<Value> {
    let op = msg["op"].as_str().unwrap_or_default();
    if op == "claim" {
        if path.try_exists()? {
            return Err("Compte déjà relié".into());
        }
        let mut a = Account::parse(msg["link"].as_str().unwrap_or_default())?;
        let res = a.post(json!({"op":"claim","name":msg["name"]}))?;
        a.auth = res["auth"]
            .as_str()
            .filter(|v| v.len() == 43)
            .ok_or("Accès invalide")?
            .into();
        atomic(path, &windows_key(&serde_json::to_vec(&a)?, true)?)?;
        return Ok(json!({"ok":true}));
    }
    if !path.try_exists()? {
        return Ok(json!({"unpaired":true}));
    }
    if op == "disconnect" {
        fs::remove_file(path)?;
        return Ok(json!({"unpaired":true}));
    }
    let a: Account = serde_json::from_slice(&windows_key(&fs::read(path)?, false)?)?;
    match op {
        "invite" | "backup" => {
            let invitation = a.post(json!({"op":op}))?;
            let token = invitation["invite"]
                .as_str()
                .filter(|x| B64.decode(x).is_ok_and(|k| k.len() == 32))
                .ok_or("Invitation invalide")?;
            let link = format!("{}/#{}.{}", a.origin, token, a.key);
            let svg = qrcode::QrCode::new(link.as_bytes())?
                .render::<qrcode::render::svg::Color>()
                .min_dimensions(240, 240)
                .build();
            Ok(json!({"link":link,"qr":STANDARD.encode(svg)}))
        }
        "list" => {
            let mut v = a.post(json!({"op":"list"}))?;
            v["origin"] = json!(a.origin);
            Ok(v)
        }
        "revoke" => a.post(json!({"op":"revoke","id":msg["device"]})),
        "send-file" | "save-file" => {
            let rev = msg["rev"]
                .as_u64()
                .filter(|v| *v < 9_007_199_254_740_991)
                .ok_or("Version invalide")?;
            if op == "send-file" {
                let Some(file) = rfd::FileDialog::new()
                    .set_title("Envoyer au groupe ACE")
                    .pick_file()
                else {
                    return Ok(json!({"cancelled":true}));
                };
                let mut bytes = Vec::new();
                fs::File::open(&file)?
                    .take(2_097_153)
                    .read_to_end(&mut bytes)?;
                if bytes.len() > 2_097_152 {
                    return Err("Fichier trop grand".into());
                }
                let name = file
                    .file_name()
                    .and_then(|v| v.to_str())
                    .unwrap_or("ACE.bin");
                let data = json!({"kind":"file","name":name,"data":B64.encode(bytes)});
                let body = a.seal("parcel", rev + 1, &data)?;
                a.post(json!({"op":"write","slot":"parcel","rev":rev,"body":body}))
            } else {
                let row = a.post(json!({"op":"read","slot":"parcel"}))?;
                if row["rev"] != rev {
                    return Err("Conflit de version".into());
                }
                let data = a.open("parcel", rev, row["body"].as_str().ok_or("Fichier absent")?)?;
                if data["kind"] != "file" {
                    return Err("Fichier absent".into());
                }
                let bytes = B64.decode(data["data"].as_str().ok_or("Fichier absent")?)?;
                if bytes.len() > 2_097_152 {
                    return Err("Fichier trop grand".into());
                }
                // Never let a remote filename choose a path or executable extension.
                if let Some(file) = rfd::FileDialog::new()
                    .set_file_name("ACE-recu.bin")
                    .save_file()
                {
                    fs::write(file, bytes)?;
                }
                Ok(json!({"ok":true}))
            }
        }
        "read" | "write" => {
            let slot = msg["slot"].as_str().ok_or("Adresse invalide")?;
            if op == "read" {
                let r = a.post(json!({"op":"read","slot":slot,"version":msg["version"]}))?;
                let rev = r["rev"].as_u64().ok_or("Version absente")?;
                let data = if rev == 0 {
                    Value::Null
                } else {
                    a.open(slot, rev, r["body"].as_str().ok_or("Copie absente")?)?
                };
                Ok(json!({"data":data,"rev":rev}))
            } else {
                let rev = msg["rev"]
                    .as_u64()
                    .filter(|v| *v < 9_007_199_254_740_991)
                    .ok_or("Version invalide")?;
                let body = a.seal(slot, rev + 1, &msg["data"])?;
                a.post(json!({"op":"write","slot":slot,"rev":rev,"body":body}))
            }
        }
        _ => Err("Action inconnue".into()),
    }
}
pub fn relay(msg: Value, p: Proxy) {
    std::thread::spawn(move || {
        let mut result =
            json!({"event":"relay","op":msg["op"],"request":msg["request"],"slot":msg["slot"]});
        match store::root().and_then(|dir| run(&dir.join("relay.bin"), &msg)) {
            Ok(v) => result["response"] = v,
            Err(e) => {
                result["error"] = json!(match e.to_string().as_str() {
                    "Conflit de version" =>
                        "Une autre modification est arrivée. Actualise avant de réessayer.",
                    "Accès refusé" => "Invitation expirée ou accès révoqué.",
                    "Fichier trop grand" => "Fichier limité à 2 Mio.",
                    "Données trop volumineuses" => "Copie limitée à 4 Mo.",
                    _ => "Connexion impossible. Vérifie le relais et l’invitation.",
                })
            }
        }
        emit(&p, result)
    });
}
#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn paired_relay_round_trip() {
        let value = json!({"title":"À lire","url":"https://example.org"});
        let part = B64.encode([42; 32]);
        let a = Account::parse(&format!("https://example.org/#{part}.{part}")).unwrap();
        let b = a.seal("links", 1, &value).unwrap();
        assert_eq!(a.open("links", 1, &b).unwrap(), value);
        assert!(a.open("board", 1, &b).is_err());
        assert!(Account::parse(&format!("http://example.org/#{part}.{part}")).is_err());
    }
}

#[test]
#[ignore = "requires the isolated local relay test fixture"]
fn native_relay() {
    let dir = tempfile::tempdir().unwrap();
    let path = dir.path().join("relay.bin");
    let op = |v: Value| run(&path, &v).unwrap();
    op(json!({"op":"claim","link":std::env::var("ACE_TEST_INVITE").unwrap(),"name":"PC"}));
    assert_eq!(op(json!({"op":"list"}))["owner"], true);
    let board = json!([{"kind":"note","text":"Bonjour"}]);
    op(json!({"op":"write","slot":"board","data":board,"rev":0}));
    assert_eq!(op(json!({"op":"read","slot":"board"}))["data"], board);
    assert!(op(json!({"op":"invite"}))["qr"]
        .as_str()
        .is_some_and(|v| v.len() > 100));
    op(json!({"op":"disconnect"}));
    assert!(!path.exists());
}
