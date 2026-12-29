//! The shared folder receives only the authenticated, encrypted library.
//! Its random key stays in the Windows user's local profile, wrapped by DPAPI.
use super::*;
use base64::{engine::general_purpose::URL_SAFE_NO_PAD as B64, Engine};
use ring::{
    aead::{Aad, LessSafeKey, Nonce, UnboundKey, AES_256_GCM},
    rand::{SecureRandom, SystemRandom},
};
use windows::Win32::{
    Foundation::{LocalFree, HLOCAL},
    Security::Cryptography::{
        CryptProtectData, CryptUnprotectData, CRYPTPROTECT_UI_FORBIDDEN, CRYPT_INTEGER_BLOB,
    },
};

const FILE: &str = "ACE-compte-v1.bin";
const CONTEXT: &[u8] = b"ACE/bookmarks/account/v1";

fn random<const N: usize>() -> Result<[u8; N]> {
    let mut out = [0; N];
    SystemRandom::new()
        .fill(&mut out)
        .map_err(|_| "Génération impossible")?;
    Ok(out)
}
pub(crate) fn windows_key(bytes: &[u8], protect: bool) -> Result<Vec<u8>> {
    let input = CRYPT_INTEGER_BLOB {
        cbData: bytes.len().try_into()?,
        pbData: bytes.as_ptr().cast_mut(),
    };
    let mut output = CRYPT_INTEGER_BLOB::default();
    // Both DPAPI calls borrow their input and return a LocalAlloc buffer.
    unsafe {
        if protect {
            CryptProtectData(
                &input,
                None,
                None,
                None,
                None,
                CRYPTPROTECT_UI_FORBIDDEN,
                &mut output,
            )?;
        } else {
            CryptUnprotectData(
                &input,
                None,
                None,
                None,
                None,
                CRYPTPROTECT_UI_FORBIDDEN,
                &mut output,
            )?;
        }
        if output.pbData.is_null() {
            return Err("Clé absente".into());
        }
        let value = std::slice::from_raw_parts(output.pbData, output.cbData as usize).to_vec();
        let _ = LocalFree(Some(HLOCAL(output.pbData.cast())));
        Ok(value)
    }
}

#[derive(Serialize, Deserialize)]
pub(super) struct Connection {
    folder: PathBuf,
    protected: String,
}
#[derive(Serialize, Deserialize)]
struct Account {
    name: String,
    library: Library,
}
impl Connection {
    pub(super) fn new(folder: PathBuf, code: Option<&str>) -> Result<Self> {
        let key = match code {
            Some(code) => B64.decode(code)?.try_into().map_err(|_| "Code invalide")?,
            None => random::<32>()?,
        };
        Ok(Self {
            folder,
            protected: B64.encode(windows_key(&key, true)?),
        })
    }
    fn key(&self) -> Result<[u8; 32]> {
        windows_key(&B64.decode(&self.protected)?, false)?
            .try_into()
            .map_err(|_| "Clé invalide".into())
    }
    pub(super) fn code(&self) -> Result<String> {
        Ok(B64.encode(self.key()?))
    }
    fn cipher(&self) -> Result<LessSafeKey> {
        let key = UnboundKey::new(&AES_256_GCM, &self.key()?).map_err(|_| "Clé invalide")?;
        Ok(LessSafeKey::new(key))
    }
    fn encode(&self, account: &Account) -> Result<Vec<u8>> {
        self.seal(account, CONTEXT)
    }
    fn seal(&self, account: &impl Serialize, context: &[u8]) -> Result<Vec<u8>> {
        let nonce = random::<12>()?;
        let mut data = serde_json::to_vec(account)?;
        self.cipher()?
            .seal_in_place_append_tag(
                Nonce::assume_unique_for_key(nonce),
                Aad::from(context),
                &mut data,
            )
            .map_err(|_| "Écriture impossible")?;
        let mut result = nonce.to_vec();
        result.extend(data);
        if result.len() > 8_000_000 {
            return Err("Bibliothèque trop grande".into());
        }
        Ok(result)
    }
    fn decode(&self, bytes: &[u8]) -> Result<Account> {
        self.open(bytes, CONTEXT)
    }
    fn open<T: serde::de::DeserializeOwned>(&self, bytes: &[u8], context: &[u8]) -> Result<T> {
        if bytes.len() < 28 {
            return Err("Fichier incomplet".into());
        }
        let mut buffer = bytes[12..].to_vec();
        let raw = self
            .cipher()?
            .open_in_place(
                Nonce::try_assume_unique_for_key(&bytes[..12]).map_err(|_| "Fichier invalide")?,
                Aad::from(context),
                &mut buffer,
            )
            .map_err(|_| "Compte illisible")?;
        Ok(serde_json::from_slice(raw)?)
    }
    pub(super) fn sync(
        &self,
        local: &[Bookmark],
        base: &[String],
        create: Option<String>,
    ) -> Result<(Vec<Bookmark>, String)> {
        let path = self.folder.join(FILE);
        let (mut account, original) = if let Some(name) = create {
            if path.try_exists()? || self.folder.join("ACE-favoris-v1.json").try_exists()? {
                return Err("Choisis un autre dossier".into());
            }
            (
                Account {
                    name,
                    library: Library {
                        ace_bookmarks: 1,
                        items: vec![],
                    },
                },
                None,
            )
        } else {
            let meta = fs::symlink_metadata(&path)?;
            if !meta.is_file() || meta.is_symlink() || meta.len() > 8_000_000 {
                return Err("Compte invalide".into());
            }
            let raw = fs::read(&path)?;
            (self.decode(&raw)?, Some(raw))
        };
        if account.name.trim().is_empty()
            || account.name.chars().count() > 48
            || account.library.ace_bookmarks != 1
            || !account.library.items.iter().all(valid)
        {
            return Err("Compte invalide".into());
        }
        let result = merge(local, &account.library.items, base);
        if result.len() > 10000 {
            return Err("Trop de favoris".into());
        }
        let mut ordered = result.clone();
        ordered.sort_by(|a, b| a.url.cmp(&b.url));
        if original.is_none() || ordered != account.library.items {
            account.library.items = ordered;
            let bytes = self.encode(&account)?;
            if let Some(before) = original {
                if fs::read(&path)? != before {
                    return Err("Compte modifié".into());
                }
                atomic(&path, &bytes)?;
            } else {
                let mut first = tempfile::NamedTempFile::new_in(&self.folder)?;
                first.write_all(&bytes)?;
                first.as_file().sync_all()?;
                first.persist_noclobber(&path)?;
            }
        }
        Ok((result, account.name))
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn pair_and_merge() {
        let dir = tempfile::tempdir().unwrap();
        let first = Connection::new(dir.path().into(), None).unwrap();
        let item = Bookmark {
            title: "Projet ACE".into(),
            url: "https://intranet.example.org/".into(),
        };
        first
            .sync(
                std::slice::from_ref(&item),
                &[],
                Some("Compte exemple".into()),
            )
            .unwrap();
        let code = first.code().unwrap();
        assert!(!serde_json::to_string(&first).unwrap().contains(&code));
        let bytes = fs::read(dir.path().join(FILE)).unwrap();
        for word in [&item.title[..], &item.url, "Compte exemple", &code] {
            assert!(!bytes
                .windows(word.len())
                .any(|part| part == word.as_bytes()));
        }
        let second = Connection::new(dir.path().into(), Some(&code)).unwrap();
        let config = serde_json::to_vec(&second).unwrap();
        let second: Connection = serde_json::from_slice(&config).unwrap();
        let (items, name) = second.sync(&[], &[], None).unwrap();
        assert_eq!(items, std::slice::from_ref(&item));
        assert_eq!(name, "Compte exemple");
        assert!(second
            .sync(&[], std::slice::from_ref(&item.url), None)
            .unwrap()
            .0
            .is_empty());
        assert!(first
            .sync(
                std::slice::from_ref(&item),
                std::slice::from_ref(&item.url),
                None
            )
            .unwrap()
            .0
            .is_empty());
        assert!(!dir.path().join("ACE-favoris-v1.json").exists());
    }
    #[test]
    fn damaged_or_missing_library_is_never_replaced() {
        let dir = tempfile::tempdir().unwrap();
        let user = Connection::new(dir.path().into(), None).unwrap();
        let other = Connection::new(dir.path().into(), None).unwrap();
        assert!(user.sync(&[], &[], None).is_err());
        user.sync(&[], &[], Some("Test".into())).unwrap();
        assert!(other.sync(&[], &[], None).is_err());
        assert!(other.sync(&[], &[], Some("Autre".into())).is_err());
        let path = dir.path().join(FILE);
        let mut data = fs::read(&path).unwrap();
        data[20] ^= 1;
        fs::write(&path, &data).unwrap();
        assert!(user.sync(&[], &[], None).is_err());
        assert_eq!(data, fs::read(path).unwrap());
    }
}

const FLOW: &[u8] = b"ACE/flow/v1";
impl Connection {
    pub(super) fn flow(&self, msg: &Value) -> Result<Value> {
        let folder = self.folder.join("ACE-Flow");
        if !folder.try_exists()? {
            fs::create_dir(&folder)?;
        }
        let meta = fs::symlink_metadata(&folder)?;
        if !meta.is_dir() || meta.is_symlink() {
            return Err("Dossier Flow invalide".into());
        }
        if msg["action"] == "flow-send" {
            let page: Bookmark = serde_json::from_value(msg["page"].clone())?;
            if !valid(&page) {
                return Err("Adresse invalide".into());
            }
            let key = B64.encode(random::<16>()?);
            let mut file = tempfile::NamedTempFile::new_in(&folder)?;
            let mut value = serde_json::to_value(page)?;
            if let Some(target) = msg["target"].as_str().filter(|t| device_id(t)) {
                value["target"] = json!(target);
                value["from"] = msg["device"].clone()
            }
            file.write_all(&self.seal(&value, FLOW)?)?;
            file.persist_noclobber(folder.join(format!("{key}.bin")))?;
        }
        let mut pages = vec![];
        for item in fs::read_dir(&folder)?.take(1024) {
            let item = item?;
            let path = item.path();
            let Some(key) = path.file_stem().and_then(|x| x.to_str()) else {
                continue;
            };
            if path.extension().and_then(|x| x.to_str()) != Some("bin")
                || !B64.decode(key).is_ok_and(|v| v.len() == 16)
                || !item.file_type()?.is_file()
                || item.metadata()?.len() > 80000
            {
                continue;
            }
            let Ok(value) = self.open::<Value>(&fs::read(&path)?, FLOW) else {
                continue;
            };
            if !value["target"].is_null()
                && value["target"] != msg["device"]
                && value["from"] != msg["device"]
            {
                continue;
            }
            let Ok(page) = serde_json::from_value::<Bookmark>(value) else {
                continue;
            };
            if !valid(&page) {
                continue;
            }
            if msg["action"] == "flow-delete" && msg["key"] == key {
                fs::remove_file(path)?;
                continue;
            }
            pages.push(json!({"page":page,"key":key,"time":item.metadata()?.modified()?.duration_since(std::time::UNIX_EPOCH)?.as_secs()}));
        }
        pages.sort_by_key(|v| std::cmp::Reverse(v["time"].as_u64()));
        Ok(json!({"event":"flow","items":pages}))
    }
}

#[test]
fn flow_is_encrypted_and_separate() {
    let tmp = tempfile::tempdir().unwrap();
    let a = Connection::new(tmp.path().into(), None).unwrap();
    let b = Connection::new(tmp.path().into(), Some(&a.code().unwrap())).unwrap();
    let link = json!({"url":"https://example.org/unique-path","title":"Secret"});
    let result = a.flow(&json!({"action":"flow-send","page":link})).unwrap();
    let key = &result["items"][0]["key"];
    let data = fs::read(
        tmp.path()
            .join("ACE-Flow")
            .join(format!("{}.bin", key.as_str().unwrap())),
    )
    .unwrap();
    assert!(!String::from_utf8_lossy(&data).contains("unique-path"));
    assert!(b.decode(&data).is_err());
    assert_eq!(b.flow(&json!({})).unwrap()["items"][0]["page"], link);
    assert!(a
        .flow(&json!({"action":"flow-send","page":{"url":"https://me:p@site.test","title":"X"}}))
        .is_err());
    assert_eq!(
        b.flow(&json!({"action":"flow-delete","key":key})).unwrap()["items"],
        json!([])
    );
}

const DEVICES: &[u8] = b"ACE/device/v2";
fn device_id(s: &str) -> bool {
    s.len() == 32 && s.bytes().all(|b| b.is_ascii_hexdigit())
}
impl Connection {
    pub(super) fn devices(&self, msg: &Value) -> Result<Value> {
        let dir = self.folder.join("ACE-Devices");
        if !dir.try_exists()? {
            fs::create_dir(&dir)?
        }
        if !fs::symlink_metadata(&dir)?.is_dir() {
            return Err("Dossier invalide".into());
        }
        let key = msg["key"].as_str().unwrap_or_default();
        if device_id(key) {
            let path = dir.join(format!("{key}.bin"));
            match msg["action"].as_str() {
                Some("device-publish") => {
                    let data = &msg["data"];
                    if data["schema"] != 2 || data["id"] != key {
                        return Err("Profil invalide".into());
                    }
                    atomic(&path, &self.seal(data, DEVICES)?)?;
                }
                Some("device-delete") => {
                    if path.try_exists()? {
                        fs::remove_file(path)?
                    }
                }
                Some("device-read") => {
                    let meta = fs::symlink_metadata(&path)?;
                    if !meta.is_file() || meta.len() > 8000000 {
                        return Err("Profil invalide".into());
                    }
                    let data: Value = self.open(&fs::read(path)?, DEVICES)?;
                    if data["id"] != key {
                        return Err("Appareil inconnu".into());
                    }
                    return Ok(json!({"event":"backup-read","data":data}));
                }
                _ => {}
            }
        }
        let mut rows = vec![];
        for item in fs::read_dir(dir)?.take(64).flatten() {
            let path = item.path();
            let Some(id) = path.file_stem().and_then(|x| x.to_str()) else {
                continue;
            };
            if device_id(id)
                && path.extension().is_some_and(|v| v == "bin")
                && item.file_type()?.is_file()
                && item.metadata()?.len() <= 8000000
            {
                if let Ok(row) = self.open::<Value>(&fs::read(path.clone())?, DEVICES) {
                    if row["id"] == id {
                        rows.push(json!({"id":id,"name":row["name"],"time":row["time"]}))
                    }
                }
            }
        }
        Ok(json!({"event":"devices","items":rows}))
    }
}
#[test]
fn linked_devices_exchange_encrypted_snapshots() {
    let tmp = tempfile::tempdir().unwrap();
    let a = Connection::new(tmp.path().into(), None).unwrap();
    let b = Connection::new(tmp.path().into(), Some(&a.code().unwrap())).unwrap();
    let key = "1234567890abcdef1234567890abcdef";
    let data = json!({"schema":2,"id":key,"name":"Bureau","notes":[{"text":"privé"}]});
    let v = a
        .devices(&json!({"action":"device-publish","key":key,"data":data}))
        .unwrap();
    assert_eq!(v["items"][0]["name"], "Bureau");
    assert_eq!(
        b.devices(&json!({"action":"device-read","key":key}))
            .unwrap()["data"],
        data
    );
    assert_eq!(
        a.devices(&json!({"action":"device-delete","key":key}))
            .unwrap()["items"],
        json!([])
    );
}
