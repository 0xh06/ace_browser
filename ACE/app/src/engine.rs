use crate::app::{emit, Event, Proxy};
use crate::store::Result;
use base64::Engine;
use serde_json::json;
use tao::window::Window;
use webview2_com::{Microsoft::Web::WebView2::Win32::*, *};
use windows::{
    core::{Interface, BOOL, HSTRING},
    Win32::UI::{Input::KeyboardAndMouse::GetKeyState, Shell::SHCreateStreamOnFileEx},
};
use wry::{
    NewWindowResponse, PageLoadEvent, WebView, WebViewBuilder, WebViewBuilderExtWindows,
    WebViewExtWindows,
};

pub fn allowed(s: &str) -> bool {
    url::Url::parse(s).is_ok_and(|u| matches!(u.scheme(), "https" | "http") && u.host().is_some())
}

// ExecuteScript does not await promises. Ask this WebView alone for the
// rasterized result, without exposing an IPC channel to the page.
pub fn site_icon(view: &WebView, id: u64, url: &str, proxy: Proxy) -> Result<()> {
    let core = view.webview();
    let mut uri = windows::core::PWSTR::null();
    unsafe { core.Source(&mut uri)? };
    let source = take_pwstr(uri);
    if source != url || !allowed(url) {
        return Ok(());
    }
    let params = json!({
        "expression":include_str!("../ui/site-icon.js"),
        "returnByValue":true, "awaitPromise":true, "silent":true, "timeout":5000
    });
    let callback = CallDevToolsProtocolMethodCompletedHandler::create(Box::new(
        move |status, raw| {
            if status.is_ok() && raw.len() < 89000 {
                if let Ok(result) = serde_json::from_str::<serde_json::Value>(&raw) {
                    if let Some(icon) = result["result"]["value"]
                        .as_str()
                        .filter(|s| s.len() < 88000 && s.starts_with("data:image/png;base64,"))
                    {
                        emit(
                            &proxy,
                            json!({"event":"icon","id":id,"url":source,"icon":icon,"enhanced":true}),
                        );
                    }
                }
            }
            Ok(())
        },
    ));
    unsafe {
        core.CallDevToolsProtocolMethod(
            windows::core::w!("Runtime.evaluate"),
            &HSTRING::from(params.to_string()),
            &callback,
        )?;
    }
    Ok(())
}

pub struct Options<'a> {
    pub private: bool,
    pub diagnostic: bool,
    pub policy: &'a crate::desktop::Policy,
    pub pdf: bool,
}
pub fn create(
    window: &Window,
    shell: &WebView,
    id: u64,
    url: &str,
    proxy: Proxy,
    options: Options<'_>,
) -> Result<WebView> {
    let Options {
        private,
        diagnostic,
        policy,
        pdf,
    } = options;
    if !(allowed(url) || pdf && url.starts_with("file:///")) {
        return Err("Adresse non prise en charge".into());
    }
    let (p1, p2, p3) = (proxy.clone(), proxy.clone(), proxy.clone());
    let builder = WebViewBuilder::new()
        .with_environment(shell.environment())
        .with_devtools(true)
        .with_incognito(private)
        .with_visible(false)
        .with_focused(false);
    let builder = if diagnostic {
        builder.with_html(include_str!("../tests/diagnostic.html"))
    } else {
        builder.with_url(url)
    };
    let source = url.to_string();
    let view = builder
        .with_initialization_script(include_str!("../ui/page-activity.js"))
        .with_initialization_script(r#"document.addEventListener('click',e=>{
            if (!e.isTrusted || !e.altKey || e.button!==0) return;
            const link=e.target.closest?.('a[href]');
            if(link && /^https?:$/.test(link.protocol)){ e.preventDefault();e.stopImmediatePropagation();window.open(link.href,'_blank','noopener'); }
        },true)"#)
        .with_initialization_script(r#"document.addEventListener('keydown',e=>{
            if(!e.isTrusted||!e.altKey||e.ctrlKey||e.shiftKey||e.code!=='KeyV'||e.repeat)return;
            const v=[...document.querySelectorAll('video')].find(v=>!v.paused&&v.readyState>0&&!v.disablePictureInPicture);
            if(document.pictureInPictureElement)document.exitPictureInPicture().catch(()=>{});
            else if(v&&document.pictureInPictureEnabled)v.requestPictureInPicture().catch(()=>{});
        })"#)
        .with_navigation_handler(move |s| {
            if pdf {return s.split('#').next()==Some(source.as_str())}
            allowed(&s) || s == "about:blank" || (diagnostic && s.starts_with("data:text/html"))
        })
        .with_document_title_changed_handler(move |title| {
            emit(&p1, json!({"event":"title", "id":id, "title":title}));
        })
        .with_on_page_load_handler(move |ev, url| {
            if allowed(&url) {
                let event = if matches!(ev, PageLoadEvent::Started) {
                    "start"
                } else {
                    "finish"
                };
                emit(&p2, json!({"event":event, "id":id, "url":url}));
            }
        })
        .with_new_window_req_handler(move |url, _| {
            if allowed(&url) {
                let kind=if unsafe{GetKeyState(18)}<0 {"peek"} else {"popup"};
                emit(&p3, json!({"event":kind, "id":id, "url":url}));
            }
            NewWindowResponse::Deny
        })
        .build_as_child(window)?;
    if policy.transfers.attach(&view, id, proxy.clone()).is_err() {
        emit(&proxy, json!({"event":"unsupported","id":id}));
    }
    if !pdf && crate::desktop::attach(&view, id, policy, proxy.clone()).is_err() {
        emit(&proxy, json!({"event":"unsupported","id":id}));
    }

    // Keep COM calls on the WebView2 thread. Dispatch UI changes through Tao.
    unsafe {
        let core = view.webview();
        if let Ok(settings) = core.Settings()?.cast::<ICoreWebView2Settings9>() {
            settings.SetIsNonClientRegionSupportEnabled(false)?;
        }
        let mut token = 0;
        // WebView2 expands the HTML element inside its child view. The host
        // still owns the monitor, window and sibling panes, including Peek.
        let p = proxy.clone();
        core.add_ContainsFullScreenElementChanged(
            &ContainsFullScreenElementChangedEventHandler::create(Box::new(move |web, _| {
                if let Some(web) = web {
                    let mut enabled = BOOL::default();
                    web.ContainsFullScreenElement(&mut enabled)?;
                    emit(
                        &p,
                        json!({"event":"web-fullscreen","id":id,"enabled":enabled.as_bool()}),
                    );
                }
                Ok(())
            })),
            &mut token,
        )?;
        let p = proxy.clone();
        view.controller().add_GotFocus(
            &FocusChangedEventHandler::create(Box::new(move |_, _| {
                emit(&p, json!({"event":"focused", "id":id}));
                Ok(())
            })),
            &mut token,
        )?;
        let p = proxy.clone();
        core.add_HistoryChanged(
            &HistoryChangedEventHandler::create(Box::new(move |web, _| {
                if let Some(web) = web {
                    let (mut back, mut forward) = (BOOL::default(), BOOL::default());
                    web.CanGoBack(&mut back)?;
                    web.CanGoForward(&mut forward)?;
                    let mut uri = windows::core::PWSTR::null();
                    web.Source(&mut uri)?;
                    let url = take_pwstr(uri);
                    if allowed(&url) {
                        emit(
                            &p,
                            json!({
                                "event":"location","id":id,"url":url,
                                "back":back.as_bool(),"forward":forward.as_bool()
                            }),
                        );
                    }
                }
                Ok(())
            })),
            &mut token,
        )?;
        if let Ok(v) = core.cast::<ICoreWebView2_15>() {
            let p = proxy.clone();
            let on_icon = FaviconChangedEventHandler::create(Box::new(move |web, _| {
                let Some(web) = web else { return Ok(()) };
                let mut uri = windows::core::PWSTR::null();
                web.Source(&mut uri)?;
                let url = take_pwstr(uri);
                let p = p.clone();
                let read = GetFaviconCompletedHandler::create(Box::new(move |status, stream| {
                    if let (Ok(()), Some(stream)) = (status, stream) {
                        let mut buf = vec![0u8; 65536];
                        let mut n = 0;
                        stream
                            .Read(buf.as_mut_ptr().cast(), buf.len() as u32, Some(&mut n))
                            .ok()?;
                        if n > 0 && n < 65536 {
                            let data = base64::engine::general_purpose::STANDARD
                                .encode(&buf[..n as usize]);
                            let icon = format!("data:image/png;base64,{data}");
                            emit(&p, json!({"event":"icon", "id":id, "icon":icon, "url":url}));
                        }
                    }
                    Ok(())
                }));
                web.cast::<ICoreWebView2_15>()?
                    .GetFavicon(COREWEBVIEW2_FAVICON_IMAGE_FORMAT_PNG, &read)?;
                Ok(())
            }));
            v.add_FaviconChanged(&on_icon, &mut token)?;
        }
        let p = proxy.clone();
        core.add_WindowCloseRequested(
            &WindowCloseRequestedEventHandler::create(Box::new(move |_, _| {
                emit(&p, json!({"event":"close","id":id}));
                Ok(())
            })),
            &mut token,
        )?;
        view.controller().add_AcceleratorKeyPressed(
            &AcceleratorKeyPressedEventHandler::create(Box::new(move |_, args| {
                if let Some(args) = args {
                    let mut kind = COREWEBVIEW2_KEY_EVENT_KIND::default();
                    args.KeyEventKind(&mut kind)?;
                    if kind == COREWEBVIEW2_KEY_EVENT_KIND_KEY_DOWN
                        || kind == COREWEBVIEW2_KEY_EVENT_KIND_SYSTEM_KEY_DOWN
                    {
                        let mut key = 0;
                        args.VirtualKey(&mut key)?;
                        let ctrl = GetKeyState(17) < 0;
                        let shift = GetKeyState(16) < 0;
                        let alt = GetKeyState(18) < 0;
                        // Ctrl+F stays native, including the empty result case.
                        if key == 122
                            || key == 27
                            || (ctrl && shift && !alt && matches!(key, 65 | 112..=119))
                            || (alt && !ctrl && key == 70)
                            || (ctrl
                                && !alt
                                && matches!(
                                    key,
                                    9 | 49
                                        ..=57
                                            | 66
                                            | 68
                                            | 72
                                            | 74
                                            | 75
                                            | 76
                                            | 78
                                            | 79
                                            | 69
                                            | 77
                                            | 82
                                            | 84
                                            | 87
                                            | 188
                                            | 187
                                            | 189
                                            | 48
                                            | 107
                                            | 109
                                ))
                        {
                            if key != 27 {
                                args.SetHandled(true)?;
                            }
                            emit(
                                &proxy,
                                json!({"event":"key","code":key,"shift":shift,"id":id}),
                            );
                        }
                    }
                }
                Ok(())
            })),
            &mut token,
        )?;
    }
    Ok(view)
}

pub fn sleep(view: &WebView, id: u64, p: Proxy) -> Result<()> {
    unsafe {
        let core = view.webview();
        let suspend = core.cast::<ICoreWebView2_3>()?;
        let check = HSTRING::from(include_str!("../ui/sleep-check.js"));
        let completed = ExecuteScriptCompletedHandler::create(Box::new(move |status, value| {
            if status.is_ok() && (value == "1" || value == "2") {
                let discardable = value == "2";
                let proxy = p.clone();
                let handler = TrySuspendCompletedHandler::create(Box::new(
                    move |status, suspended| {
                        emit(
                            &proxy,
                            json!({"event":"suspended","id":id,"ok":status.is_ok() && suspended, "discardable":discardable}),
                        );
                        Ok(())
                    },
                ));
                if suspend.TrySuspend(&handler).is_ok() {
                    return Ok(());
                }
            }
            emit(&p, json!({"event":"suspended","id":id,"ok":false}));
            Ok(())
        }));
        core.ExecuteScript(&check, &completed)?;
    }
    Ok(())
}
pub fn control(view: &WebView, action: &str, scale: f64) -> Result<()> {
    match action {
        "back" => view.go_back()?,
        "forward" => view.go_forward()?,
        "reload" => view.reload()?,
        "zoom" => view.zoom(scale.clamp(0.5, 2.5))?,
        "focus" => view.focus()?,
        "exit-web-fullscreen" => view.evaluate_script(
            "if (document.fullscreenElement) document.exitFullscreen().catch(()=>{});",
        )?,
        "stop" => unsafe { view.webview().Stop()? },
        "devtools"=>unsafe {view.webview().OpenDevToolsWindow()?},
        "downloads" => unsafe {
            view.webview()
                .cast::<ICoreWebView2_9>()?
                .OpenDefaultDownloadDialog()?
        },
        "mute" | "unmute" => unsafe {view.webview().cast::<ICoreWebView2_8>()?.SetIsMuted(action=="mute")?},
        "media-forward"|"media-back"=>view.evaluate_script(&format!("(()=>{{const all=[...document.querySelectorAll('video,audio')];const el=all.find(e=>!e.paused)||all.find(e=>e.currentTime>0);if(el&&Number.isFinite(el.duration))el.currentTime=Math.min(el.duration,Math.max(0,el.currentTime+({})))}})()",if action=="media-forward"{10}else{-10}))?,
        "media-toggle"=>view.evaluate_script("(()=>{const all=[...document.querySelectorAll('audio,video')];const e=all.find(v=>!v.paused&&!v.ended)||all.find(v=>v.currentTime>0&&!v.ended);if(!e)return;if(e.paused)e.play().catch(()=>{});else e.pause()})()")?,
        "print" => view.evaluate_script("window.print()")?,
        "trim" => unsafe {
            if let Ok(v)=view.webview().cast::<ICoreWebView2_19>(){let _=v.SetMemoryUsageTargetLevel(COREWEBVIEW2_MEMORY_USAGE_TARGET_LEVEL_LOW);}
        },
        "wake" => unsafe {
          if let Ok(v)=view.webview().cast::<ICoreWebView2_19>(){let _=v.SetMemoryUsageTargetLevel(COREWEBVIEW2_MEMORY_USAGE_TARGET_LEVEL_NORMAL);}
          view.webview().cast::<ICoreWebView2_3>()?.Resume()?
        },
        _ => {}
    }
    Ok(())
}

pub fn screenshot(view: &WebView, path: &str, proxy: Proxy) -> Result<()> {
    let file = std::path::absolute(path)?;
    if let Some(parent) = file.parent() {
        std::fs::create_dir_all(parent)?;
    }
    unsafe {
        let stream = SHCreateStreamOnFileEx(&HSTRING::from(file.as_path()), 0x1011, 0, true, None)?;
        view.webview().CapturePreview(
            COREWEBVIEW2_CAPTURE_PREVIEW_IMAGE_FORMAT_PNG,
            &stream,
            &CapturePreviewCompletedHandler::create(Box::new(move |status| {
                let _ = proxy.send_event(Event::Exit(if status.is_ok() { 0 } else { 1 }));
                Ok(())
            })),
        )?;
    }
    Ok(())
}

pub fn capture(view: &WebView, file: &std::path::Path, proxy: Proxy) -> Result<()> {
    unsafe {
        let stream = SHCreateStreamOnFileEx(&HSTRING::from(file), 0x1011, 0, true, None)?;
        view.webview().CapturePreview(
            COREWEBVIEW2_CAPTURE_PREVIEW_IMAGE_FORMAT_PNG,
            &stream,
            &CapturePreviewCompletedHandler::create(Box::new(move |status| {
                emit(&proxy, json!({"event":"captured","ok":status.is_ok()}));
                Ok(())
            })),
        )?;
    }
    Ok(())
}
