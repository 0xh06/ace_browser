use crate::{
    app::{emit, Proxy},
    store::Result,
};
use serde_json::{json, Value};
use webview2_com::{Microsoft::Web::WebView2::Win32::*, *};
use windows::core::{Interface, BOOL, HSTRING, PWSTR};
use wry::{WebView, WebViewExtWindows};

pub fn permission(view: &WebView, msg: &Value, p: Proxy) -> Result<()> {
    let origin = url::Url::parse(&view.url()?)?
        .origin()
        .ascii_serialization();
    if !origin.starts_with("https://") || msg["origin"] != origin {
        return Err("Vérifie l’adresse HTTPS avant de modifier les permissions.".into());
    }
    let kind = match msg["kind"].as_str() {
        Some("camera") => COREWEBVIEW2_PERMISSION_KIND_CAMERA,
        Some("microphone") => COREWEBVIEW2_PERMISSION_KIND_MICROPHONE,
        Some("location") => COREWEBVIEW2_PERMISSION_KIND_GEOLOCATION,
        Some("notifications") => COREWEBVIEW2_PERMISSION_KIND_NOTIFICATIONS,
        _ => return Err("Permission inconnue".into()),
    };
    let state = if msg["deny"] == true {
        COREWEBVIEW2_PERMISSION_STATE_DENY
    } else {
        COREWEBVIEW2_PERMISSION_STATE_DEFAULT
    };
    unsafe {
        let profile = view.webview().cast::<ICoreWebView2_13>()?.Profile()?;
        profile
            .cast::<ICoreWebView2Profile4>()?
            .SetPermissionState(
                kind,
                &HSTRING::from(origin),
                state,
                &SetPermissionStateCompletedHandler::create(Box::new(move |hr| {
                    emit(&p, json!({"event":"permission","ok":hr.is_ok()}));
                    Ok(())
                })),
            )?;
    }
    Ok(())
}
fn result(p: &Proxy, ok: bool) {
    emit(p, json!({"event":"extension-result","ok":ok}));
}
pub fn extensions(view: &WebView, msg: &Value, p: Proxy) -> Result<()> {
    unsafe {
        let profile = view
            .webview()
            .cast::<ICoreWebView2_13>()?
            .Profile()?
            .cast::<ICoreWebView2Profile7>()?;
        if msg["action"] == "add-extension" {
            let path = if let Some(kind) = msg["builtin"].as_str() {
                let (manifest, script) = match kind {
                    "reading" => (
                        include_str!("../Extensions/reading/manifest.json"),
                        include_str!("../Extensions/reading/content.js"),
                    ),
                    "copy-link" => (
                        include_str!("../Extensions/copy-link/manifest.json"),
                        include_str!("../Extensions/copy-link/content.js"),
                    ),
                    _ => return Err("Extension inconnue".into()),
                };
                let path = crate::store::root()?.join("Bundled").join(kind);
                std::fs::create_dir_all(&path)?;
                crate::sharing::atomic(&path.join("manifest.json"), manifest.as_bytes())?;
                crate::sharing::atomic(&path.join("content.js"), script.as_bytes())?;
                path
            } else {
                let Some(path) = rfd::FileDialog::new()
                    .set_title("Choisir le dossier contenant manifest.json")
                    .pick_folder()
                else {
                    return Ok(());
                };
                path
            };
            let manifest = path.join("manifest.json");
            if !manifest.is_file() || manifest.metadata()?.len() > 1024 * 1024 {
                return Err("Le dossier doit contenir un manifest.json valide.".into());
            }
            let config: Value = serde_json::from_slice(&std::fs::read(manifest)?)?;
            if config["manifest_version"] != 3 {
                return Err("Choisis une extension Manifest V3.".into());
            }
            let registry = crate::store::root()?.join("Extensions");
            std::fs::create_dir_all(&registry)?;
            profile.AddBrowserExtension(
                &HSTRING::from(path.as_path()),
                &ProfileAddBrowserExtensionCompletedHandler::create(Box::new(
                    move |hr, extension| {
                        let mut ok = false;
                        if let Some(ext) = extension.filter(|_| hr.is_ok()) {
                            let mut raw = PWSTR::null();
                            ext.Id(&mut raw)?;
                            let id = take_pwstr(raw);
                            if valid_id(&id) {
                                ok = std::fs::write(registry.join(id), b"ACE").is_ok();
                            }
                        }
                        result(&p, ok);
                        Ok(())
                    },
                )),
            )?;
        } else {
            let remove = if msg["action"] == "remove-extension" {
                msg["extension"].as_str().map(str::to_owned)
            } else {
                None
            };
            let registry = crate::store::root()?.join("Extensions");
            profile.GetBrowserExtensions(&ProfileGetBrowserExtensionsCompletedHandler::create(
                Box::new(move |hr, list| {
                    let Some(list) = list.filter(|_| hr.is_ok()) else {
                        result(&p, false);
                        return Ok(());
                    };
                    let mut count = 0;
                    list.Count(&mut count)?;
                    let mut items = Vec::new();
                    for i in 0..count {
                        let ext = list.GetValueAtIndex(i)?;
                        let mut id = PWSTR::null();
                        ext.Id(&mut id)?;
                        let id = take_pwstr(id);
                        if !valid_id(&id) || !registry.join(&id).is_file() {
                            continue;
                        }
                        if remove.as_ref() == Some(&id) {
                            let notify = p.clone();
                            let marker = registry.join(&id);
                            ext.Remove(&BrowserExtensionRemoveCompletedHandler::create(Box::new(
                                move |hr| {
                                    if hr.is_ok() {
                                        let _ = std::fs::remove_file(&marker);
                                    }
                                    result(&notify, hr.is_ok());
                                    Ok(())
                                },
                            )))?;
                            return Ok(());
                        }
                        let mut name = PWSTR::null();
                        let mut enabled = BOOL::default();
                        ext.Name(&mut name)?;
                        let name = take_pwstr(name);
                        ext.IsEnabled(&mut enabled)?;
                        items.push(json!({"id":id,"name":name,"enabled":enabled.as_bool()}));
                    }
                    emit(&p, json!({"event":"extensions","items":items}));
                    Ok(())
                }),
            ))?;
        }
    }
    Ok(())
}
fn valid_id(id: &str) -> bool {
    id.len() == 32 && id.bytes().all(|c| (b'a'..=b'p').contains(&c))
}
