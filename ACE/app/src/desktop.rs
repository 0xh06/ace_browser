use crate::{
    app::{emit, Proxy},
    store::Result,
};
use base64::Engine;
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
];

fn blocked(url: &str) -> bool {
    url::Url::parse(url).ok().is_some_and(|u| {
        u.host_str().is_some_and(|host| {
            BLOCKED.iter().any(|domain| {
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
        let settings = core.Settings()?.cast::<ICoreWebView2Settings4>()?;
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
        let enabled = policy.block.clone();
        let p = proxy.clone();
        core.add_WebResourceRequested(
            &WebResourceRequestedEventHandler::create(Box::new(move |_, args| {
                if !enabled.get() {
                    return Ok(());
                }
                if let Some(args) = args {
                    let mut uri = PWSTR::null();
                    args.Request()?.Uri(&mut uri)?;
                    let url = take_pwstr(uri);
                    if blocked(&url) {
                        let response = env.CreateWebResourceResponse(
                            None,
                            204,
                            w!("No Content"),
                            w!("Cache-Control: no-store"),
                        )?;
                        args.SetResponse(&response)?;
                        emit(&p, json!({"event":"blocked","id":id}));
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
        let p = proxy;
        let next_download = Cell::new(0_u64);
        core.cast::<ICoreWebView2_4>()?.add_DownloadStarting(
            &DownloadStartingEventHandler::create(Box::new(move |_, args| {
                if let Some(args) = args {
                    let op = args.DownloadOperation()?;
                    let p2 = p.clone();
                    let mut tok = 0;
                    let last = Cell::new(-1);
                    let transfer = next_download.get() + 1;
                    next_download.set(transfer);
                    emit(&p, json!({"event":"progress","id":id,"transfer":transfer,"percent":0}));
                    op.add_BytesReceivedChanged(
                        &BytesReceivedChangedEventHandler::create(Box::new(move |op, _| {
                            if let Some(op) = op {
                                let mut state = COREWEBVIEW2_DOWNLOAD_STATE::default();
                                op.State(&mut state)?;
                                if state != COREWEBVIEW2_DOWNLOAD_STATE_IN_PROGRESS {
                                    return Ok(());
                                }
                                let mut received = 0;
                                let mut total = 0i64;
                                op.BytesReceived(&mut received)?;
                                op.TotalBytesToReceive(&mut total)?;
                                let n = if total > 0 {
                                    (received as f64 * 100. / total as f64).clamp(0., 100.) as i32
                                } else {
                                    0
                                };
                                if last.replace(n) != n {
                                    emit(&p2, json!({"event":"progress","id":id,"transfer":transfer,"percent":n}));
                                }
                            }
                            Ok(())
                        })),
                        &mut tok,
                    )?;
                    let done = p.clone();
                    op.add_StateChanged(
                        &StateChangedEventHandler::create(Box::new(move |op, _| {
                            if let Some(op) = op {
                                let mut state = COREWEBVIEW2_DOWNLOAD_STATE::default();
                                op.State(&mut state)?;
                                let percent = (state == COREWEBVIEW2_DOWNLOAD_STATE_IN_PROGRESS).then_some(0);
                                emit(&done, json!({"event":"progress","id":id,"transfer":transfer,"percent":percent}));
                            }
                            Ok(())
                        })),
                        &mut tok,
                    )?;
                }
                Ok(())
            })),
            &mut token,
        )?;
    }
    Ok(())
}

fn working_set(pid: i32) -> Option<usize> {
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
        let _ = CloseHandle(handle);
        ok.then_some(info.WorkingSetSize)
    }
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
                                rows.push(json!({"ids":tabs,"bytes":working_set(pid)}));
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
    assert!(!blocked("https://notdoubleclick.net/"));
    assert!(!blocked("https://example.com/?url=hotjar.com"));
}
