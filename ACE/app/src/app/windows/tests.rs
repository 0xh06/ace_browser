use super::*;
mod endurance;
#[test]
fn disconnected_monitor_requires_repositioning() {
    let main = (0, 0, 1920, 1080);
    let other = (-1600, 0, 1600, 900);
    assert!(reachable(-1450, 50, 900, &[main, other]));
    assert!(!reachable(-1450, 50, 900, &[main]));
    assert!(reachable(-600, 50, 900, &[main]));
    assert!(!reachable(20, -500, 900, &[main]));
}
use tao::platform::{run_return::EventLoopExtRunReturn, windows::EventLoopBuilderExtWindows};

// Run this test alone with ACE_PROFILE pointing at a new, empty test directory.
// Use the bundled diagnostic document instead of loading an external site.
#[test]
#[ignore = "Requires a dedicated ACE_PROFILE and a Windows desktop"]
fn three_windows_ten_transfers() {
    let dir = std::path::PathBuf::from(std::env::var_os("ACE_PROFILE").expect("isolated profile"));
    assert!(!dir.exists());
    let mut events = EventLoopBuilder::<(u64, Event)>::with_user_event()
        .with_any_thread(true)
        .build();
    let session = crate::profiles::Session::open().unwrap();
    let db = Database::open().unwrap();
    let mut desktop = Desktop::new(
        session,
        db,
        json!({"auto_updates":false}),
        json!({"event":"init","capture":false}),
        events.create_proxy(),
        false,
    )
    .unwrap();
    desktop.open_initial(&events).unwrap();
    let limit = std::time::Instant::now() + Duration::from_secs(45);
    let mut started = std::collections::HashSet::new();
    let mut moves = 0;
    let mut owner = 1;
    let mut moving = false;
    let mut finished = false;
    let mut error = None;
    events.run_return(|event, target, flow| {
        *flow = ControlFlow::WaitUntil(limit);
        // Tao can drain queued saves after Exit. Never issue an eleventh move.
        if finished || error.is_some() || std::time::Instant::now() >= limit {
            *flow = ControlFlow::Exit;
            return;
        }
        if let TaoEvent::UserEvent((id, event)) = event {
            let save = matches!(&event,Event::Command(m) if m["action"]=="save");
            let received = matches!(&event,Event::Command(m) if id == owner && m["state"]["tabs"].as_array().is_some_and(|tabs|
                tabs.iter().any(|t| t["url"] == "https://diagnostic.ace.invalid/")
            ));
            let result = match event {
                Event::Command(msg) => desktop.command(id, msg, target, flow),
                event => desktop.handle(id, event, target, flow, None),
            };
            if let Err(e) = result {
                error = Some(e.to_string());
                *flow = ControlFlow::Exit;
                return;
            }
            if !save {
                return;
            }
            if started.insert(id) {
                if id == 1 {
                    desktop.open[&1]
                        .shell
                        .evaluate_script("shortcut(78,false);shortcut(78,false)")
                        .unwrap();
                }
                if started.len() == 3 {
                    desktop.open[&1]
                        .shell
                        .evaluate_script("navigate('https://diagnostic.ace.invalid/');act('star')")
                        .unwrap();
                }
                return;
            }
            if started.len() != 3 || !received {
                return;
            }
            let views: Vec<u64> = desktop
                .open
                .iter()
                .filter(|(_, w)| !w.routes.is_empty())
                .map(|(k, _)| *k)
                .collect();
            let copies: Vec<u64> = (1..=3)
                .filter(|&key| {
                    desktop.state.state(key)["tabs"]
                        .as_array()
                        .is_some_and(|tabs| {
                            tabs.iter()
                                .any(|t| t["url"] == "https://diagnostic.ace.invalid/")
                        })
                })
                .collect();
            if views != [owner] || copies != [owner] {
                return;
            }
            if moving {
                moves += 1;
            }
            if moves == 10 {
                finished = true;
                *flow = ControlFlow::Exit;
                return;
            }
            let dest = owner % 3 + 1;
            let script = format!("moveTo(active().id+'/{dest}')");
            desktop.open[&owner].shell.evaluate_script(&script).unwrap();
            moving = true;
            owner = dest;
        }
    });
    assert!(
        finished,
        "Windows: {started:?}, moves: {moves}, error: {error:?}"
    );
    assert_eq!(desktop.open[&owner].routes.len(), 1);
    assert_eq!(moves, 10);
    assert_eq!(owner, 2);
    assert_eq!(
        desktop.db.load().unwrap()["bookmarks"]
            .as_array()
            .unwrap()
            .len(),
        1
    );
    desktop.session.finish();
}

#[test]
#[ignore = "Requires a fresh ACE_PROFILE and WebView2"]
fn extra_filter_intercepts_resources() {
    let root = std::path::PathBuf::from(std::env::var_os("ACE_PROFILE").unwrap());
    assert!(root.is_absolute() && !root.exists());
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
    let limit = std::time::Instant::now() + Duration::from_secs(15);
    let mut step = 0;
    events.run_return(|event,target,flow|{
        *flow=ControlFlow::WaitUntil(limit);
        if std::time::Instant::now()>=limit||step==3{*flow=ControlFlow::Exit;return}
        let TaoEvent::UserEvent((id,event))=event else{return};
        if let Event::Command(m)=&event{
            if step==0 && m["action"]=="save"{
                desktop.open[&1].shell.evaluate_script("navigate('https://diagnostic.ace.invalid/')").unwrap();
                step=1;
            }
        }
        if let Event::Notify(m)=&event{
            if m["event"]=="blocked"&&m["host"]=="ads.optional.invalid"{step=3;*flow=ControlFlow::Exit;}
        }
        desktop.handle(id,event,target,flow,None).unwrap();
        if step==1{
            if let Some(view)=desktop.open[&1].views.values().next(){
                std::fs::write(root.join("hagezi-light.txt"),"optional.invalid\n").unwrap();
                crate::hub::load_filters();
                crate::desktop::refresh_filter(view).unwrap();
                view.evaluate_script("(()=>{const load=()=>{window.probe=new Image();probe.src='https://ads.optional.invalid/test.png'}; if(document.readyState==='complete')load();else window.addEventListener('load',load)})()").unwrap();
                step=2;
            }
        }
    });
    desktop.session.finish();
    assert_eq!(step, 3);
}

#[test]
#[ignore = "Isolated WebView2 benchmark, requires ACE_PROFILE"]
fn session_benchmark() {
    let dir = std::path::PathBuf::from(std::env::var_os("ACE_PROFILE").unwrap());
    assert!(dir.is_absolute() && !dir.exists());
    let mut events = EventLoopBuilder::<(u64, Event)>::with_user_event()
        .with_any_thread(true)
        .build();
    for count in [10, 50, 100, 500] {
        let start = std::time::Instant::now();
        let session = crate::profiles::Session::open().unwrap();
        let rows:Vec<_>=(1..=count).map(|id|json!({"id":id,"title":format!("Test {id}"),"url":format!("https://diagnostic.ace.invalid/{id}"),"space":"Personnel"})).collect();
        let mut desktop = Desktop::new(
            session,
            Database::open().unwrap(),
            json!({"auto_updates":false,"previews":false,"tabs":rows,"active":1}),
            json!({"event":"init","capture":false}),
            events.create_proxy(),
            false,
        )
        .unwrap();
        desktop.open_initial(&events).unwrap();
        let limit = start + Duration::from_secs(35);
        let mut ready = None;
        let mut done = false;
        events.run_return(|event, target, flow| {
            *flow = ControlFlow::WaitUntil(limit);
            if done || std::time::Instant::now() >= limit {
                *flow = ControlFlow::Exit;
                return;
            }
            let TaoEvent::UserEvent((id, event)) = event else { return };
            if let Event::Command(m) = &event {
                let window = &desktop.open[&1];
                if m["action"] == "save" && ready.is_none()
                    && m["state"]["tabs"].as_array().is_some_and(|a| a.len() == count) {
                    assert_eq!(window.views.len(), 1);
                    ready = Some(start.elapsed().as_millis());
                    window.shell.evaluate_script(
                        "(()=>{const t=performance.now();for(let i=0;i<20;i++)strip();send('bench-done',{average:(performance.now()-t)/20})})()"
                    ).unwrap();
                }
                if m["action"] == "bench-done" {
                    let bytes = crate::desktop::benchmark_working_set(&window.shell).unwrap();
                    println!("tabs={count} shell_ms={} strip_ms={} views={} working_set_mib={:.1}",
                             ready.unwrap(), m["average"], window.views.len(), bytes as f64 / 1048576.);
                    done = true;
                    *flow = ControlFlow::Exit;
                    return;
                }
            }
            desktop.handle(id, event, target, flow, None).unwrap();
        });
        desktop.session.finish();
        assert!(done);
    }
}

#[test]
fn screen_placement_is_relative_to_each_display() {
    assert_eq!(super::placement(1920, 1080, 0), (0, 54, 960, 972));
    assert_eq!(super::placement(1920, 1080, 1), (192, 54, 1536, 972));
    assert_eq!(super::placement(1920, 1080, 2), (960, 54, 960, 972));
}

#[test]
#[ignore = "Requires ACE_PROFILE and a Windows desktop"]
fn turbo_lifecycle() {
    let dir = std::path::PathBuf::from(std::env::var_os("ACE_PROFILE").unwrap());
    assert!(dir.is_absolute() && !dir.exists());
    let mut events = EventLoopBuilder::<(u64, Event)>::with_user_event()
        .with_any_thread(true)
        .build();
    let mut desktop = Desktop::new(
        crate::profiles::Session::open().unwrap(),
        Database::open().unwrap(),
        json!({"auto_updates":false,"previews":false,"suspend":true}),
        json!({"event":"init","capture":false}),
        events.create_proxy(),
        false,
    )
    .unwrap();
    desktop.open_initial(&events).unwrap();
    let limit = std::time::Instant::now() + Duration::from_secs(60);
    let mut step = 0;
    events.run_return(|event, target, flow| {
        *flow = ControlFlow::WaitUntil(limit);
        if std::time::Instant::now() >= limit || step == 4 {
            *flow = ControlFlow::Exit;
            return;
        }
        let TaoEvent::UserEvent((id,event)) = event else { return };
        if let Event::Command(m) = &event {
            let window = &desktop.open[&1];
            match (step, m["action"].as_str().unwrap_or_default()) {
                (0, "save") => {
                    step = 1;
                    window.shell.evaluate_script(r#"
                        (async()=>{
                          const image = new Image();
                          image.src="http://acewall.localhost/alpes-night.webp";
                          await image.decode().catch(()=>{});
                          act("lab-editor");
                          setTimeout(()=>send("turbo-ready",{photo:image.naturalWidth,editor:!!document.getElementById("one-doc")}),1200);
                        })()"#).unwrap();
                }
                (1, "turbo-ready") => {
                    assert!(m["photo"].as_u64().unwrap_or_default() > 0, "{m}");
                    assert_eq!(m["editor"], true);
                    step = 2;
                    window.shell.evaluate_script(r#"
                        dismiss();
                        for(let i=0;i<10;i++) add(false,"https://diagnostic.ace.invalid/"+i);
                        setTimeout(()=>send("turbo-loaded"),4500)"#).unwrap();
                }
                (2, "turbo-loaded") => {
                    assert_eq!(window.views.len(),10);
                    println!("before_mib={:.1}", crate::desktop::benchmark_working_set(&window.shell).unwrap() as f64/1048576.);
                    step = 3;
                    // Diagnostic views use local HTML. Model a restorable HTTP address and advance the idle clocks.
                    window.shell.evaluate_script(r#"
                        for(const t of s.tabs) if(t.live) {
                          t.url="https://diagnostic.ace.invalid/"+t.id;
                          t.used=1; t.loading=false;
                        }
                        suspendIdle();
                        const poll=setInterval(()=>{
                          if(s.tabs.filter(t=>t.suspendedAt).length!==9) return;
                          clearInterval(poll);
                          for(const t of s.tabs) if(t.suspendedAt)t.suspendedAt=1;
                          suspendIdle();
                          setTimeout(()=>send("turbo-freed"),2500);
                        },100);
                    "#).unwrap();
                }
                (3,"turbo-freed")=>{
                    assert_eq!(window.views.len(),1);
                    println!("after_mib={:.1}", crate::desktop::benchmark_working_set(&window.shell).unwrap() as f64/1048576.);
                    step=4;
                    *flow=ControlFlow::Exit;
                    return;
                }
                _=>{}
            }
        }
        desktop.handle(id,event,target,flow,None).unwrap();
    });
    desktop.session.finish();
    assert_eq!(step, 4);
}
