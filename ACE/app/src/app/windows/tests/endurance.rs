//! Native WebView2 exercise. Run only with a fresh, isolated ACE_PROFILE.
//! Test builds load ACE's bundled diagnostic document instead of querying a live search provider.
use super::*;
use ::windows::core::{Interface, HSTRING};
use ::windows::Win32::System::WindowsProgramming::QueryUnbiasedInterruptTime;
use std::{fs, path::Path, sync::mpsc, time::Instant};
use webview2_com::{
    DownloadStartingEventHandler, Microsoft::Web::WebView2::Win32::ICoreWebView2_4,
};

const PLAYER: &str = "https://diagnostic.ace.invalid/player";
const VIDEO: &str = r#"(()=>{
    if(!document.body || document.readyState!=='complete')return null;
    if(!window.testVideo){
        const canvas=document.createElement('canvas');
        canvas.width=160;canvas.height=90;
        const ctx=canvas.getContext('2d');
        const v=window.testVideo=document.createElement('video');
        v.muted=true;v.playsInline=true;
        document.body.replaceChildren(canvas,v);
        v.srcObject=canvas.captureStream(8);
        window.draw=()=>{
            ctx.fillStyle='#18181b';ctx.fillRect(0,0,160,90);
            ctx.fillStyle='#f76f53';ctx.fillRect((performance.now()/10)%140,30,20,20);
        };
        draw();setInterval(draw,125);
        v.play();
    }
    draw();
    const v=window.testVideo;
    return v.paused || !v.videoWidth || v.ended ? null : v.currentTime;
})()"#;

fn direct_download(view: &WebView, path: &Path) {
    let dest = HSTRING::from(path);
    unsafe {
        let mut token = 0;
        view.webview()
            .cast::<ICoreWebView2_4>()
            .unwrap()
            .add_DownloadStarting(
                &DownloadStartingEventHandler::create(Box::new(move |_, args| {
                    if let Some(args) = args {
                        args.SetResultFilePath(&dest)?;
                        args.SetHandled(true)?;
                    }
                    Ok(())
                })),
                &mut token,
            )
            .unwrap();
    }
}

#[test]
#[ignore = "Requires a fresh ACE_PROFILE and a Windows desktop. Runs for two hours."]
fn native_endurance() {
    exercise(120, 60);
}

#[test]
#[ignore = "Short rehearsal of the native endurance test, requires a fresh ACE_PROFILE"]
fn native_rehearsal() {
    exercise(4, 5);
}

// Unlike the event-loop clock, this Windows counter excludes time spent asleep.
fn awake_time() -> Duration {
    let mut ticks = 0;
    assert!(unsafe { QueryUnbiasedInterruptTime(&mut ticks) }.as_bool());
    Duration::from_nanos(ticks * 100)
}

fn exercise(total_cycles: u64, period: u64) {
    let dir = std::path::PathBuf::from(std::env::var_os("ACE_PROFILE").expect("isolated profile"));
    assert!(dir.is_absolute() && !dir.exists());
    let mut events = EventLoopBuilder::<(u64, Event)>::with_user_event()
        .with_any_thread(true)
        .build();
    let session = crate::profiles::Session::open().unwrap();
    let files = tempfile::tempdir_in(&dir).unwrap();
    let mut desktop = Desktop::new(
        session,
        Database::open().unwrap(),
        json!({"auto_updates":false,"suspend":false,"previews":false}),
        json!({"event":"init","capture":false}),
        events.create_proxy(),
        false,
    )
    .unwrap();
    desktop.open_initial(&events).unwrap();
    let mut tick = Instant::now();
    let mut next_check = Duration::ZERO;
    let mut start = None;
    let mut opened = std::collections::HashSet::new();
    let (tx, rx) = mpsc::channel::<f64>();
    let mut media = 0.0;
    let mut heartbeat = awake_time();
    let mut owner = 1;
    let mut cycles = 0;
    let mut searches = 0;
    let mut downloads = 0;
    let mut bound = None;
    let mut finished = false;
    events.run_return(|event,target,flow|{
        if finished { *flow=ControlFlow::Exit; return; }
        *flow=ControlFlow::WaitUntil(tick);
        if let TaoEvent::UserEvent((id,event))=event {
            let first_save=matches!(&event, Event::Command(m) if m["action"]=="save") && opened.insert(id);
            if let Event::Command(m)=&event {
                if id==3 && m["action"]=="open" {
                    assert_eq!(m["url"],format!("https://search.brave.com/search?q=endurance%20{cycles}"));
                    searches+=1;
                }
            }
            if let Event::Notify(m)=&event {
                if m["event"]=="download" {
                    assert_eq!(id,3);
                    assert_eq!(m["ok"],true,"{m}");
                    let path=files.path().join(format!("cycle-{cycles}.txt"));
                    let bytes=fs::read(&path).unwrap();
                    assert_eq!(bytes.len(),1024*1024);
                    assert!(bytes.iter().all(|b| *b==65+(cycles%26) as u8));
                    fs::remove_file(path).unwrap();
                    downloads+=1;
                }
            }
            match event {
                Event::Command(m)=>desktop.command(id,m,target,flow),
                e=>desktop.handle(id,e,target,flow,None),
            }.unwrap();
            if first_save && id==1 {
                desktop.open[&1].shell.evaluate_script("shortcut(78,false);shortcut(78,false)").unwrap();
            }
            if first_save && opened.len()==3 {
                desktop.open[&1].shell.evaluate_script(&format!("navigate('{PLAYER}');act('star')")).unwrap();
            }
        }
        let now=Instant::now();
        if now<tick {return;}
        tick=now+Duration::from_millis(500);
        *flow=ControlFlow::WaitUntil(tick);
        let now=awake_time();
        for time in rx.try_iter(){
            assert!(time>=media,"video restarted after reparenting");
            if time>media {
                media=time;
                heartbeat=now;
                start.get_or_insert(now);
            }
        }
        assert!(now-heartbeat<Duration::from_secs(30),"no video progress for 30s");
        if let Some(view)=desktop.open.get(&owner).and_then(|w|w.views.values().next()) {
            let tx=tx.clone();
            view.evaluate_script_with_callback(VIDEO,move|value|{
                if let Ok(t)=value.parse::<f64>(){let _=tx.send(t);}
            }).unwrap();
        }
        let Some(start)=start else{return};
        let elapsed=(now-start).as_secs();
        if let Some((&id,view))=desktop.open[&3].views.iter().next() {
            if bound!=Some(id) {
                direct_download(view,&files.path().join(format!("cycle-{cycles}.txt")));
                bound=Some(id);
            }
            if downloads<cycles {
                view.evaluate_script(&format!(r#"if(document.body && document.readyState==='complete' && !window.sent){{
                    window.sent=true;
                    const a=document.createElement('a');
                    a.download='cycle-{cycles}.txt';
                    a.href=URL.createObjectURL(new Blob([new Uint8Array(1048576).fill({})],{{type:'text/plain'}}));
                    document.body.append(a);a.click();
                }}"#,65+cycles%26)).unwrap();
            }
        }
        if now<next_check{return;}
        if cycles>0 {
            assert_eq!(searches,cycles);
            assert_eq!(downloads,cycles);
            assert_eq!(desktop.open[&owner].views.len(),1);
            assert!(desktop.open[&(3-owner)].views.is_empty());
            let saved=Windows::load(desktop.db.load().unwrap());
            assert_eq!(saved.count(),3);
            assert_eq!(saved.state(owner)["bookmarks"][0]["url"],PLAYER);
            assert_eq!(saved.state(owner)["tabs"][0]["url"],PLAYER);
            assert_eq!(saved.state(3)["tabs"][0]["url"],format!("https://search.brave.com/search?q=endurance%20{cycles}"));
            println!("seconds={elapsed} video={media:.2} windows=3 moves={cycles} searches={searches} downloads={downloads}");
        }
        if cycles==total_cycles {
            assert!(media>=elapsed as f64*0.95);
            finished=true;
            *flow=ControlFlow::Exit;
            return;
        }
        cycles+=1;
        // A delayed tick must never shorten the next download's time budget.
        next_check=now+Duration::from_secs(period);
        let dest=3-owner;
        desktop.open[&owner].shell.evaluate_script(&format!("moveTo(active().id+'/{dest}')")).unwrap();
        owner=dest;
        desktop.open[&3].shell.evaluate_script(&format!("if(active().url)act('close');address.value='endurance {cycles}';address.form.requestSubmit()")).unwrap();
    });
    assert!(finished);
    desktop.session.finish();
}

#[test]
#[ignore = "Requires an isolated ACE_PROFILE and a Windows desktop"]
fn download_pause_resume() {
    use std::{
        io::{Read, Write},
        net::TcpListener,
    };
    let dir = std::path::PathBuf::from(std::env::var_os("ACE_PROFILE").expect("isolated profile"));
    assert!(dir.is_absolute() && !dir.exists());
    let server = TcpListener::bind("127.0.0.1:0").unwrap();
    let url = format!("http://{}/fixture.txt", server.local_addr().unwrap());
    let worker = std::thread::spawn(move || {
        let (mut stream, _) = server.accept().unwrap();
        let mut request = [0; 4096];
        assert!(stream.read(&mut request).unwrap() > 0);
        stream.write_all(b"HTTP/1.1 200 OK\r\nContent-Type: text/plain\r\nContent-Disposition: attachment; filename=fixture.txt\r\nContent-Length: 2097152\r\nConnection: close\r\n\r\n").unwrap();
        for _ in 0..128 {
            stream.write_all(&[b'A'; 16384]).unwrap();
            std::thread::sleep(Duration::from_millis(22));
        }
    });
    let mut events = EventLoopBuilder::<(u64, Event)>::with_user_event()
        .with_any_thread(true)
        .build();
    let session = crate::profiles::Session::open().unwrap();
    let mut desktop = Desktop::new(
        session,
        Database::open().unwrap(),
        json!({"auto_updates":false}),
        json!({"event":"init","capture":false}),
        events.create_proxy(),
        false,
    )
    .unwrap();
    desktop.open_initial(&events).unwrap();
    let path = dir.join("fixture.txt");
    let limit = Instant::now() + Duration::from_secs(25);
    let mut phase = 0;
    let mut detached = false;
    events.run_return(|event,target,flow|{
        *flow=ControlFlow::WaitUntil(limit);
        if Instant::now()>=limit||phase==5{*flow=ControlFlow::Exit;return;}
        let TaoEvent::UserEvent((id,event))=event else{return};
        let mut command=None;
        match &event{
            Event::Command(m) if phase==0 && m["action"]=="save"=>{
                desktop.open[&1].shell.evaluate_script("navigate('https://diagnostic.ace.invalid/')").unwrap();
                phase=1;
            }
            Event::Notify(m) if m["event"]=="progress"=>{
                if phase==2 && m["speed"].as_i64().unwrap_or(0)>0 {
                    command=Some(("pause",m.clone()));phase=3;
                }else if phase==3 && m["paused"]==true {
                    desktop.open[&1].shell.evaluate_script("act('close')").unwrap();
                    command=Some(("resume",m.clone()));phase=4;
                }
            }
            Event::Command(m) if m["action"]=="detach"=>detached=true,
            Event::Notify(m) if m["event"]=="download"=>{
                assert_eq!(m["ok"],true);
                assert_eq!(phase,4);
                phase=5;
                *flow=ControlFlow::Exit;
            }
            _=>{}
        }
        desktop.handle(id,event,target,flow,None).unwrap();
        if phase==1 {
            if let Some(view)=desktop.open[&1].views.values().next(){
                direct_download(view,&path);
                view.load_url(&url).unwrap();
                phase=2;
            }
        }
        if let Some((action,m))=command{
            desktop.command(id,json!({"action":"transfer","id":m["id"],"transfer":m["transfer"],"command":action}),target,flow).unwrap();
        }
    });
    assert_eq!(phase, 5);
    assert!(detached);
    worker.join().unwrap();
    let bytes = fs::read(&path).unwrap();
    assert_eq!(bytes.len(), 2097152);
    assert!(bytes.iter().all(|b| *b == b'A'));
    desktop.session.finish();
}
