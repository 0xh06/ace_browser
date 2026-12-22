//! Lecture du manifeste signé et vérification des fichiers téléchargés.
use super::LIMIT;
use crate::store::Result;
use base64::{engine::general_purpose::STANDARD, Engine};
use ring::{
    digest::{digest, SHA256},
    signature::{UnparsedPublicKey, ECDSA_P256_SHA256_FIXED},
};
use semver::Version;
use serde::{Deserialize, Serialize};

const PUBLIC: &str = include_str!("../../assets/update-public.txt");

#[derive(Deserialize, Serialize)]
pub(super) struct Signed {
    payload: String,
    signature: String,
}
#[derive(Deserialize)]
pub(super) struct Artifact {
    pub(super) size: u64,
    sha256: String,
}
#[derive(Deserialize)]
pub(super) struct Manifest {
    product: String,
    pub(super) version: String,
    pub(super) exe: Artifact,
    pub(super) msi: Artifact,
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
pub(super) fn verify(signed: &Signed) -> Result<Manifest> {
    verified(signed, &STANDARD.decode(PUBLIC.trim())?)
}
pub(super) fn newer(version: &str, current: &str) -> Result<bool> {
    Ok(Version::parse(version)? > Version::parse(current)?)
}
pub(super) fn hash(bytes: &[u8]) -> String {
    digest(&SHA256, bytes)
        .as_ref()
        .iter()
        .map(|b| format!("{b:02x}"))
        .collect()
}
impl Artifact {
    pub(super) fn check(&self, bytes: &[u8]) -> Result<()> {
        if bytes.len() as u64 != self.size || hash(bytes) != self.sha256 {
            return Err("Fichier de mise à jour incorrect".into());
        }
        Ok(())
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use ring::{
        rand::SystemRandom,
        signature::{EcdsaKeyPair, KeyPair, ECDSA_P256_SHA256_FIXED_SIGNING},
    };
    use serde_json::json;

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
        assert!(verify(&envelope).is_err());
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
}
