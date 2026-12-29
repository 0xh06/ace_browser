use crate::{
    app::{emit, Proxy},
    store::{self, Result},
};
use serde_json::{json, Value};
use std::{fs, path::PathBuf};
use webview2_com::{Microsoft::Web::WebView2::Win32::*, *};
use windows::{
    core::{factory, Interface, HSTRING, PWSTR},
    Security::Credentials::UI::{UserConsentVerificationResult, UserConsentVerifier},
    Win32::{
        Foundation::HWND,
        System::{
            Power::{GetSystemPowerStatus, SYSTEM_POWER_STATUS},
            WinRT::IUserConsentVerifierInterop,
        },
        UI::{
            Input::KeyboardAndMouse::{RegisterHotKey, MOD_ALT, MOD_NOREPEAT, MOD_SHIFT},
            WindowsAndMessaging::{GetMessageW, MSG, WM_HOTKEY},
        },
    },
};
use wry::{WebView, WebViewExtWindows};

pub fn mini_shortcut(p: Proxy) {
    std::thread::spawn(move || unsafe {
        if RegisterHotKey(None, 1402, MOD_ALT | MOD_SHIFT | MOD_NOREPEAT, 0x4D).is_err() {
            return;
        }
        let mut msg = MSG::default();
        while GetMessageW(&mut msg, None, WM_HOTKEY, WM_HOTKEY).0 > 0 {
            emit(&p, json!({"event":"mini-request"}));
        }
    });
}
pub fn power() -> bool {
    let mut status = SYSTEM_POWER_STATUS::default();
    unsafe { GetSystemPowerStatus(&mut status).is_ok() && status.ACLineStatus == 0 }
}
pub fn unlock(hwnd: HWND, p: Proxy) -> Result<()> {
    let api = factory::<UserConsentVerifier, IUserConsentVerifierInterop>()?;
    let check: windows_future::IAsyncOperation<UserConsentVerificationResult> = unsafe {
        api.RequestVerificationForWindowAsync(hwnd, &HSTRING::from("Déverrouiller ACE"))?
    };
    std::thread::spawn(move || {
        emit(
            &p,
            json!({"event":"hello","ok":matches!(check.join(),Ok(UserConsentVerificationResult::Verified))}),
        )
    });
    Ok(())
}
pub fn cleanup(view: &WebView, p: Proxy, exit: bool) -> Result<()> {
    unsafe {
        let profile = view
            .webview()
            .cast::<ICoreWebView2_13>()?
            .Profile()?
            .cast::<ICoreWebView2Profile2>()?;
        let cache = COREWEBVIEW2_BROWSING_DATA_KINDS_DISK_CACHE;
        let kinds = if exit {
            cache
                | COREWEBVIEW2_BROWSING_DATA_KINDS_ALL_SITE
                | COREWEBVIEW2_BROWSING_DATA_KINDS_BROWSING_HISTORY
                | COREWEBVIEW2_BROWSING_DATA_KINDS_DOWNLOAD_HISTORY
        } else {
            cache
        };
        profile.ClearBrowsingData(
            kinds,
            &ClearBrowsingDataCompletedHandler::create(Box::new(move |hr| {
                emit(&p, json!({"event":"purged","exit":exit,"ok":hr.is_ok()}));
                Ok(())
            })),
        )?;
    }
    Ok(())
}
pub fn cookies(view: &WebView, msg: &Value, p: Proxy) -> Result<()> {
    let url = view.url()?;
    let origin = url::Url::parse(&url)?.origin().ascii_serialization();
    if origin != msg["origin"] || !crate::engine::allowed(&url) {
        return Err("Adresse modifiée".into());
    }
    let remove = msg["remove"].clone();
    let id = msg["id"].clone();
    unsafe {
        let manager = view
            .webview()
            .cast::<ICoreWebView2_13>()?
            .Profile()?
            .cast::<ICoreWebView2Profile5>()?
            .CookieManager()?;
        let store = manager.clone();
        manager.GetCookies(&HSTRING::from(url),&GetCookiesCompletedHandler::create(Box::new(move|status,items|{
 let mut rows=vec![];
 if let Some(items)=items.filter(|_|status.is_ok()){
 let mut n=0;items.Count(&mut n)?;
 for i in 0..n{
 let c=items.GetValueAtIndex(i)?;
 let mut field=PWSTR::null();c.Name(&mut field)?;let name=take_pwstr(field);
 c.Domain(&mut field)?;let domain=take_pwstr(field);
 c.Path(&mut field)?;let path=take_pwstr(field);
 let row=json!({"name":name,"domain":domain,"path":path});
 if row==remove{store.DeleteCookie(&c)?;}else{rows.push(row)}
 }
 }
 emit(&p,json!({"event":"cookies","id":id,"origin":origin,"rows":rows,"ok":status.is_ok()}));Ok(())
 })))?;
    }
    Ok(())
}
pub fn temporary(view: &WebView, msg: &Value) -> Result<()> {
    let origin = url::Url::parse(&view.url()?)?
        .origin()
        .ascii_serialization();
    if origin != msg["origin"] || !origin.starts_with("https://") {
        return Err("Site modifié".into());
    }
    let kind = match msg["kind"].as_str() {
        Some("camera") => COREWEBVIEW2_PERMISSION_KIND_CAMERA,
        Some("microphone") => COREWEBVIEW2_PERMISSION_KIND_MICROPHONE,
        Some("location") => COREWEBVIEW2_PERMISSION_KIND_GEOLOCATION,
        Some("notifications") => COREWEBVIEW2_PERMISSION_KIND_NOTIFICATIONS,
        _ => return Err("Permission inconnue".into()),
    };
    let started = std::time::Instant::now();
    let used = std::rc::Rc::new(std::cell::Cell::new(false));
    let token = std::rc::Rc::new(std::cell::Cell::new(0));
    let expire = token.clone();
    let mut key = 0;
    unsafe {
        view.webview().add_PermissionRequested(
            &PermissionRequestedEventHandler::create(Box::new(move |web, args| {
                let (Some(web), Some(args)) = (web, args) else {
                    return Ok(());
                };
                if used.get() || started.elapsed().as_secs() >= 60 {
                    let _ = web.remove_PermissionRequested(expire.get());
                    return Ok(());
                }
                let mut requested = COREWEBVIEW2_PERMISSION_KIND::default();
                args.PermissionKind(&mut requested)?;
                if requested != kind {
                    return Ok(());
                }
                let mut ptr = PWSTR::null();
                args.Uri(&mut ptr)?;
                let source = take_pwstr(ptr);
                web.Source(&mut ptr)?;
                let page = take_pwstr(ptr);
                if [source, page].iter().all(|s| {
                    url::Url::parse(s).is_ok_and(|u| u.origin().ascii_serialization() == origin)
                }) {
                    args.cast::<ICoreWebView2PermissionRequestedEventArgs3>()?
                        .SetSavesInProfile(false)?;
                    args.SetState(COREWEBVIEW2_PERMISSION_STATE_ALLOW)?;
                    used.set(true);
                    let _ = web.remove_PermissionRequested(expire.get());
                }
                Ok(())
            })),
            &mut key,
        )?;
    }
    token.set(key);
    Ok(())
}
pub fn board_file(msg: &Value) -> Result<PathBuf> {
    let key = msg["file"].as_str().ok_or("PDF absent")?;
    if key.len() != 32 || !key.bytes().all(|b| b.is_ascii_hexdigit()) {
        return Err("Identifiant invalide".into());
    }
    let path = store::root()?.join("Canvas").join(format!("{key}.pdf"));
    if !fs::symlink_metadata(&path)?.file_type().is_file() {
        return Err("PDF absent".into());
    }
    Ok(path)
}
pub fn attach_pdf(p: Proxy) -> Result<()> {
    let Some(path) = rfd::FileDialog::new()
        .add_filter("PDF", &["pdf"])
        .pick_file()
    else {
        return Ok(());
    };
    if path.metadata()?.len() > 25_000_000 {
        return Err("PDF limité à 25 Mo".into());
    }
    let data = fs::read(&path)?;
    if !data.starts_with(b"%PDF-") {
        return Err("PDF invalide".into());
    }
    let key = ring::digest::digest(&ring::digest::SHA256, &data).as_ref()[..16]
        .iter()
        .map(|b| format!("{b:02x}"))
        .collect::<String>();
    let dir = store::root()?.join("Canvas");
    fs::create_dir_all(&dir)?;
    crate::sharing::atomic(&dir.join(format!("{key}.pdf")), &data)?;
    emit(
        &p,
        json!({"event":"board-file","key":key,"name":path.file_name().unwrap_or_default().to_string_lossy()}),
    );
    Ok(())
}
pub fn backup(msg: &Value, p: Proxy) -> Result<()> {
    if msg["action"] == "backup" {
        let Some(path) = rfd::FileDialog::new()
            .set_file_name("ACE-profil.ace")
            .add_filter("Sauvegarde ACE", &["ace"])
            .save_file()
        else {
            return Ok(());
        };
        if !path
            .extension()
            .is_some_and(|v| v.eq_ignore_ascii_case("ace"))
        {
            return Err("Extension .ace requise".into());
        }
        let data = crate::sharing::account::windows_key(&serde_json::to_vec(&msg["data"])?, true)?;
        if data.len() > 16_000_000 {
            return Err("Sauvegarde trop volumineuse".into());
        }
        crate::sharing::atomic(&path, &data)?;
        emit(&p, json!({"event":"backup-ok"}));
    } else if let Some(path) = rfd::FileDialog::new()
        .add_filter("Sauvegarde ACE", &["ace"])
        .pick_file()
    {
        if path.metadata()?.len() > 16_000_000 {
            return Err("Fichier invalide".into());
        }
        let data: Value = serde_json::from_slice(&crate::sharing::account::windows_key(
            &fs::read(path)?,
            false,
        )?)?;
        emit(&p, json!({"event":"backup-read","data":data}));
    }
    Ok(())
}
