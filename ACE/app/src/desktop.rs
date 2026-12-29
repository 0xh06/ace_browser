use crate::{
    app::{emit, Proxy},
    store::Result,
};
use base64::Engine;
pub mod transfers;
use serde_json::json;
use std::{
    cell::Cell,
    collections::{HashMap, HashSet},
    rc::Rc,
};
use tao::platform::windows::WindowExtWindows;
use webview2_com::{Microsoft::Web::WebView2::Win32::*, *};
use windows::{
    core::{w, Interface, BOOL, HSTRING, PWSTR},
    Win32::{
        Foundation::{CloseHandle, HWND},
        Graphics::Dwm::{
            DwmSetWindowAttribute, DWMWA_SYSTEMBACKDROP_TYPE, DWMWA_USE_IMMERSIVE_DARK_MODE,
        },
        System::{
            Com::STREAM_SEEK_SET,
            ProcessStatus::{K32GetProcessMemoryInfo, PROCESS_MEMORY_COUNTERS},
            Threading::{OpenProcess, PROCESS_QUERY_INFORMATION, PROCESS_VM_READ},
        },
        UI::Shell::SHCreateMemStream,
    },
};
use wry::{WebView, WebViewExtWindows};

#[derive(Clone)]
pub struct Policy {
    pub block: Rc<Cell<bool>>,
    pub passwords: bool,
    pub autofill: bool,
    pub exceptions: Rc<std::cell::RefCell<HashSet<String>>>,
    pub transfers: transfers::Registry,
}

pub fn mica(window: &tao::window::Window, on: bool, dark: bool) -> bool {
    let hwnd = HWND(window.hwnd() as _);
    let backdrop = if on { 2i32 } else { 1i32 };
    let theme = i32::from(dark);
    unsafe {
        let _ = DwmSetWindowAttribute(
            hwnd,
            DWMWA_USE_IMMERSIVE_DARK_MODE,
            (&theme as *const i32).cast(),
            4,
        );
        DwmSetWindowAttribute(
            hwnd,
            DWMWA_SYSTEMBACKDROP_TYPE,
            (&backdrop as *const i32).cast(),
            4,
        )
        .is_ok()
    }
}

const BLOCKED: &[&str] = &[
    "doubleclick.net",
    "googlesyndication.com",
    "googleadservices.com",
    "adservice.google.com",
    "google-analytics.com",
    "googletagservices.com",
    "ads-twitter.com",
    "ads.linkedin.com",
    "adnxs.com",
    "adsrvr.org",
    "amazon-adsystem.com",
    "criteo.com",
    "criteo.net",
    "scorecardresearch.com",
    "quantserve.com",
    "taboola.com",
    "outbrain.com",
    "hotjar.com",
    "hotjar.io",
    "clarity.ms",
    "mixpanel.com",
    "segment.io",
    "rubiconproject.com",
    "pubmatic.com",
    "moatads.com",
    "demdex.net",
    "casalemedia.com",
    "openx.net",
    "smartadserver.com",
    "sharethrough.com",
    "adform.net",
    "adsafeprotected.com",
    "adroll.com",
    "mathtag.com",
    "advertising.com",
    "analytics.tiktok.com",
    "analytics.twitter.com",
    "adtech.de",
    "bat.bing.com",
    "analytics.google.com",
    "ads.facebook.com",
    "adservice.google.fr",
    "pixel.facebook.com",
    "googletagmanager.com",
    "pixel.wp.com",
    "ads.pinterest.com",
    "snap.licdn.com",
    "tr.snapchat.com",
    "analytics.yahoo.com",
    "ads.tiktok.com",
    "analytics.reddit.com",
    "events.reddit.com",
    "fullstory.com",
    "mouseflow.com",
    "ads.yahoo.com",
    "tracking.epicgames.com",
    "smetrics.adobe.com",
];

fn blocked(url: &str) -> bool {
    url::Url::parse(url).ok().is_some_and(|u| {
        u.host_str().is_some_and(|host| {
            let host = host.trim_end_matches('.');
            crate::hub::filtered(host)
                || BLOCKED.iter().any(|domain| {
                    host == *domain || host.strip_suffix(domain).is_some_and(|s| s.ends_with('.'))
                })
        })
    })
}
pub fn preferences(view: &WebView, policy: &Policy) -> Result<()> {
    unsafe {
        let core = view.webview();
        let profile = core.cast::<ICoreWebView2_13>()?.Profile()?;
        let mut private = BOOL::default();
        profile.IsInPrivateModeEnabled(&mut private)?;
        if let Ok(reputation) = core.Settings()?.cast::<ICoreWebView2Settings8>() {
            let _ = reputation.SetIsReputationCheckingRequired(true);
        }
        let settings = core.Settings()?.cast::<ICoreWebView2Settings4>()?;
        settings.SetIsGeneralAutofillEnabled(policy.autofill && !private.as_bool())?;
        settings.SetIsPasswordAutosaveEnabled(policy.passwords && !private.as_bool())?;
        if let Ok(p) = profile.cast::<ICoreWebView2Profile3>() {
            let _ = p.SetPreferredTrackingPreventionLevel(if policy.block.get() {
                COREWEBVIEW2_TRACKING_PREVENTION_LEVEL_STRICT
            } else {
                COREWEBVIEW2_TRACKING_PREVENTION_LEVEL_BALANCED
            });
        }
    }
    Ok(())
}
pub fn clear_passwords(shell: &WebView, p: Proxy) -> Result<()> {
    unsafe {
        let profile = shell.webview().cast::<ICoreWebView2_13>()?.Profile()?;
        profile.cast::<ICoreWebView2Profile2>()?.ClearBrowsingData(
            COREWEBVIEW2_BROWSING_DATA_KINDS_PASSWORD_AUTOSAVE,
            &ClearBrowsingDataCompletedHandler::create(Box::new(move |hr| {
                emit(&p, json!({"event":"cleared","ok":hr.is_ok()}));
                Ok(())
            })),
        )?;
    }
    Ok(())
}

// WebView2 only reports URLs matching a registered filter. For large lists
// use one HTTP(S) pattern and perform suffix lookups in the local domain set.
pub fn refresh_filter(view: &WebView) -> Result<()> {
    unsafe {
        let core = view.webview();
        let pattern = w!("http*://*");
        let _ =
            core.RemoveWebResourceRequestedFilter(pattern, COREWEBVIEW2_WEB_RESOURCE_CONTEXT_ALL);
        if crate::hub::has_list() {
            core.AddWebResourceRequestedFilter(pattern, COREWEBVIEW2_WEB_RESOURCE_CONTEXT_ALL)?;
        }
    }
    Ok(())
}
pub fn attach(view: &WebView, id: u64, policy: &Policy, proxy: Proxy) -> Result<()> {
    preferences(view, policy)?;
    unsafe {
        let core = view.webview();
        let env = view.environment();
        let mut token = 0;
        let menu = env.cast::<ICoreWebView2Environment9>()?;
        let notify = proxy.clone();
        core.cast::<ICoreWebView2_11>()?.add_ContextMenuRequested(
            &ContextMenuRequestedEventHandler::create(Box::new(move |_, args| {
                let Some(args) = args else { return Ok(()) };
                let target = args.ContextMenuTarget()?;
                for (label, action) in [
                    ("Mode lecture ACE", "reader"),
                    ("Surligner dans ACE Notes", "hub-mark"),
                    ("Capturer la page", "capture-page"),
                    ("Résumer avec ACE AI", "summary"),
                ] {
                    let command = menu.CreateContextMenuItem(
                        &HSTRING::from(label),
                        None,
                        COREWEBVIEW2_CONTEXT_MENU_ITEM_KIND_COMMAND,
                    )?;
                    let p = notify.clone();
                    let mut token = 0;
                    command.add_CustomItemSelected(
                        &CustomItemSelectedEventHandler::create(Box::new(move |_, _| {
                            emit(&p, json!({"event":"page-action","id":id,"action":action}));
                            Ok(())
                        })),
                        &mut token,
                    )?;
                    let items = args.MenuItems()?;
                    let mut len = 0;
                    items.Count(&mut len)?;
                    items.InsertValueAtIndex(len, &command)?;
                }
                let mut link = BOOL::default();
                target.HasLinkUri(&mut link)?;
                if !link.as_bool() {
                    return Ok(());
                }
                let mut raw = PWSTR::null();
                target.LinkUri(&mut raw)?;
                let url = take_pwstr(raw);
                if !crate::engine::allowed(&url) {
                    return Ok(());
                }
                let item = menu.CreateContextMenuItem(
                    w!("Ouvrir dans ACE Peek"),
                    None,
                    COREWEBVIEW2_CONTEXT_MENU_ITEM_KIND_COMMAND,
                )?;
                let p = notify.clone();
                let mut token = 0;
                item.add_CustomItemSelected(
                    &CustomItemSelectedEventHandler::create(Box::new(move |_, _| {
                        emit(&p, json!({"event":"peek","id":id,"url":url}));
                        Ok(())
                    })),
                    &mut token,
                )?;
                args.MenuItems()?.InsertValueAtIndex(0, &item)?;
                Ok(())
            })),
            &mut token,
        )?;
        // Restrict interception to the hosts on the list to keep ordinary page loads native.
        for domain in BLOCKED {
            for sub in ["", "*."] {
                core.AddWebResourceRequestedFilter(
                    &HSTRING::from(format!("*://{sub}{domain}/*")),
                    COREWEBVIEW2_WEB_RESOURCE_CONTEXT_ALL,
                )?;
            }
        }
        refresh_filter(view)?;
        let enabled = policy.block.clone();
        let exceptions = policy.exceptions.clone();
        let mut private = BOOL::default();
        core.cast::<ICoreWebView2_13>()?
            .Profile()?
            .IsInPrivateModeEnabled(&mut private)?;
        let p = proxy.clone();
        core.add_WebResourceRequested(
            &WebResourceRequestedEventHandler::create(Box::new(move |source, args| {
                if !enabled.get() {
                    return Ok(());
                }
                if let Some(args) = args {
                    let mut uri = PWSTR::null();
                    args.Request()?.Uri(&mut uri)?;
                    let url = take_pwstr(uri);
                    if !private.as_bool() && !exceptions.borrow().is_empty() {
                        if let Some(web) = source {
                            let mut src = PWSTR::null();
                            web.Source(&mut src)?;
                            if url::Url::parse(&take_pwstr(src)).is_ok_and(|u| exceptions.borrow().contains(&u.origin().ascii_serialization())) {
                                return Ok(());
                            }
                        }
                    }
                    if blocked(&url) {
                        let response = env.CreateWebResourceResponse(
                            None,
                            204,
                            w!("No Content"),
                            w!("Cache-Control: no-store"),
                        )?;
                        args.SetResponse(&response)?;
                        emit(&p, json!({"event":"blocked","id":id,"host":url::Url::parse(&url).ok().and_then(|u|u.host_str().map(str::to_owned))}));
                    }
                }
                Ok(())
            })),
            &mut token,
        )?;
        let p = proxy.clone();
        if let Ok(audio) = core.cast::<ICoreWebView2_8>() {
            audio.add_IsDocumentPlayingAudioChanged(
                &IsDocumentPlayingAudioChangedEventHandler::create(Box::new(move |web, _| {
                    if let Some(web) = web {
                        let mut playing = BOOL::default();
                        web.cast::<ICoreWebView2_8>()?
                            .IsDocumentPlayingAudio(&mut playing)?;
                        emit(
                            &p,
                            json!({"event":"audio","id":id,"playing":playing.as_bool()}),
                        );
                    }
                    Ok(())
                })),
                &mut token,
            )?;
        }
    }
    Ok(())
}

fn working_set(pid: i32) -> Option<(usize, Option<f64>)> {
    use std::time::Instant;
    use windows::Win32::{Foundation::FILETIME, System::Threading::GetProcessTimes};
    thread_local! {
        static PREVIOUS: std::cell::RefCell<HashMap<(i32,u64),(Instant,u64)>> = Default::default();
    }
    fn ticks(t: FILETIME) -> u64 {
        (u64::from(t.dwHighDateTime) << 32) | u64::from(t.dwLowDateTime)
    }

    unsafe {
        let handle = OpenProcess(
            PROCESS_QUERY_INFORMATION | PROCESS_VM_READ,
            false,
            pid as u32,
        )
        .ok()?;
        let mut info = PROCESS_MEMORY_COUNTERS::default();
        let size = std::mem::size_of_val(&info) as u32;
        let ok = K32GetProcessMemoryInfo(handle, &mut info, size).as_bool();
        let [mut created, mut exited, mut kernel, mut user] = [FILETIME::default(); 4];
        let timed =
            GetProcessTimes(handle, &mut created, &mut exited, &mut kernel, &mut user).is_ok();
        let _ = CloseHandle(handle);
        let cpu = if timed {
            let now = Instant::now();
            let used = ticks(kernel) + ticks(user);
            PREVIOUS.with_borrow_mut(|samples| {
                samples.retain(|_, (then, _)| now.duration_since(*then).as_secs() < 15);
                let (then, last) = samples.insert((pid, ticks(created)), (now, used))?;
                let seconds = now.duration_since(then).as_secs_f64();
                let cores = std::thread::available_parallelism().ok()?.get() as f64;
                (seconds >= 0.1).then(|| {
                    (used.saturating_sub(last) as f64 / (seconds * 100_000. * cores)).min(100.)
                })
            })
        } else {
            None
        };
        ok.then_some((info.WorkingSetSize, cpu))
    }
}

#[cfg(test)]
pub fn benchmark_working_set(shell: &WebView) -> Result<usize> {
    let mut pids = HashSet::from([std::process::id() as i32]);
    unsafe {
        let infos = shell
            .environment()
            .cast::<ICoreWebView2Environment8>()?
            .GetProcessInfos()?;
        let mut count = 0;
        infos.Count(&mut count)?;
        for index in 0..count {
            let mut pid = 0;
            infos.GetValueAtIndex(index)?.ProcessId(&mut pid)?;
            pids.insert(pid);
        }
    }
    Ok(pids
        .into_iter()
        .filter_map(working_set)
        .map(|(bytes, _)| bytes)
        .sum())
}

pub fn memory(shell: &WebView, views: &HashMap<u64, WebView>, proxy: Proxy) -> Result<()> {
    let mut ids = HashMap::new();
    unsafe {
        for (&id, view) in views {
            let mut frame = 0;
            if view
                .webview()
                .cast::<ICoreWebView2_20>()?
                .FrameId(&mut frame)
                .is_ok()
            {
                ids.insert(frame, id);
            }
        }
        shell
            .environment()
            .cast::<ICoreWebView2Environment13>()?
            .GetProcessExtendedInfos(&GetProcessExtendedInfosCompletedHandler::create(Box::new(
                move |_, infos| {
                    let mut rows = Vec::new();
                    if let Some(infos) = infos {
                        let mut count = 0;
                        infos.Count(&mut count)?;
                        for i in 0..count {
                            let proc = infos.GetValueAtIndex(i)?;
                            let mut pid = 0;
                            proc.ProcessInfo()?.ProcessId(&mut pid)?;
                            let mut tabs = HashSet::new();
                            let Ok(frames) = proc.AssociatedFrameInfos() else {
                                continue;
                            };
                            let it = frames.GetIterator()?;
                            let mut more = BOOL::default();
                            it.HasCurrent(&mut more)?;
                            while more.as_bool() {
                                if let Ok(frame) =
                                    it.GetCurrent()?.cast::<ICoreWebView2FrameInfo2>()
                                {
                                    let mut n = 0;
                                    if frame.FrameId(&mut n).is_ok() {
                                        if let Some(id) = ids.get(&n) {
                                            tabs.insert(*id);
                                        }
                                    }
                                }
                                it.MoveNext(&mut more)?;
                            }
                            if !tabs.is_empty() {
                                let (bytes, cpu) = working_set(pid).unwrap_or_default();
                                rows.push(json!({"pid":pid,"ids":tabs,"bytes":bytes,"cpu":cpu}));
                            }
                        }
                    }
                    emit(&proxy, json!({"event":"memory","rows":rows}));
                    Ok(())
                },
            )))?;
    }
    Ok(())
}

pub fn thumbnail(view: &WebView, id: u64, proxy: Proxy) -> Result<()> {
    let url = view.url()?.to_string();
    unsafe {
        let stream = SHCreateMemStream(None).ok_or("Aperçu indisponible")?;
        let copy = stream.clone();
        view.webview().CapturePreview(COREWEBVIEW2_CAPTURE_PREVIEW_IMAGE_FORMAT_PNG,&stream,
            &CapturePreviewCompletedHandler::create(Box::new(move|hr|{
                hr?;
                copy.Seek(0,STREAM_SEEK_SET,None)?;
                let mut buffer=Vec::new();
                let mut block=vec![0u8;65536];
                loop{
                    let mut n=0;
                    copy.Read(block.as_mut_ptr().cast(),block.len() as u32,Some(&mut n)).ok()?;
                    if n==0 || buffer.len()>12_000_000 {break}
                    buffer.extend_from_slice(&block[..n as usize]);
                }
                std::thread::spawn(move||{
                    if let Ok(img)=image::load_from_memory(&buffer){
                        let mut small=std::io::Cursor::new(Vec::new());
                        if img.thumbnail(320,200).write_to(&mut small,image::ImageFormat::Png).is_ok(){
                            let data=base64::engine::general_purpose::STANDARD.encode(small.into_inner());
                            emit(&proxy,json!({"event":"thumbnail","id":id,"url":url,"image":format!("data:image/png;base64,{data}")}));
                        }
                    }
                });
                Ok(())
            })))?;
    }
    Ok(())
}
#[test]
fn blocklist_matches_host_boundaries() {
    assert!(blocked("https://ads.doubleclick.net/ad"));
    assert!(blocked("https://doubleclick.net/"));
    assert!(blocked("https://events.reddit.com/metrics"));
    assert!(!blocked("https://reddit.com/"));
    assert!(!blocked("https://notdoubleclick.net/"));
    assert!(!blocked("https://example.com/?url=hotjar.com"));
}
