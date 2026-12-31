//! Live operations stay on the WebView2 UI thread. Never send a full file path to the shell.
use super::*;
use serde_json::Value;
use std::{cell::RefCell, path::Path, time::Instant};

type Operations = HashMap<(u64, u64), ICoreWebView2DownloadOperation>;
#[derive(Default, Clone)]
pub struct Registry(Rc<RefCell<Operations>>, pub(crate) Rc<Cell<bool>>);

fn destination(path: &Path) -> Option<std::path::PathBuf> {
    let kind = match path.extension()?.to_str()?.to_ascii_lowercase().as_str() {
        "pdf" | "docx" | "txt" | "pptx" | "md" | "xlsx" | "csv" => "Documents",
        "jpg" | "jpeg" | "png" | "gif" | "webp" | "avif" => "Images",
        "mp4" | "mkv" | "webm" | "mp3" | "wav" | "flac" => "Multimédia",
        "7z" | "zip" | "tar" | "gz" => "Archives",
        _ => return None,
    };
    let folder = path.parent()?.join(format!("ACE - {kind}"));
    if !path.is_absolute() {
        return None;
    }
    std::fs::create_dir_all(&folder).ok()?;
    if !folder.symlink_metadata().ok()?.is_dir() {
        return None;
    }
    let file = folder.join(path.file_name()?);
    if file.try_exists().ok()? {
        None
    } else {
        Some(file)
    }
}

impl Registry {
    pub fn forget(&self, id: u64) {
        self.0.borrow_mut().retain(|(tab, _), _| *tab != id);
    }
    pub fn control(&self, id: u64, msg: &Value) -> Result<()> {
        let key = (id, msg["transfer"].as_u64().ok_or("Téléchargement absent")?);
        let op = self
            .0
            .borrow()
            .get(&key)
            .cloned()
            .ok_or("Téléchargement terminé")?;
        unsafe {
            match msg["command"].as_str() {
                Some("pause") => op.Pause()?,
                Some("resume") => {
                    let mut can = BOOL::default();
                    op.CanResume(&mut can)?;
                    if !can.as_bool() {
                        return Err("Reprise indisponible".into());
                    }
                    op.Resume()?
                }
                Some("cancel") => op.Cancel()?,
                _ => return Err("Commande inconnue".into()),
            }
        }
        Ok(())
    }
    pub fn attach(&self, view: &WebView, id: u64, p: Proxy) -> Result<()> {
        let weak = Rc::downgrade(&self.0);
        let sort = self.1.clone();
        unsafe {
            let mut token = 0;
            view.webview().cast::<ICoreWebView2_4>()?.add_DownloadStarting(
                &DownloadStartingEventHandler::create(Box::new(move|_,args|{
                    let (Some(args),Some(reg))=(args,weak.upgrade()) else{return Ok(())};
                    if sort.get(){
                        let mut raw=PWSTR::null();
                        if args.ResultFilePath(&mut raw).is_ok(){
                            if let Some(path)=destination(Path::new(&take_pwstr(raw))){
                                let _=args.SetResultFilePath(&HSTRING::from(path.as_os_str()));
                            }
                        }
                    }
                    let op=args.DownloadOperation()?;
                    static NEXT:std::sync::atomic::AtomicU64=std::sync::atomic::AtomicU64::new(1);
                    let transfer=NEXT.fetch_add(1,std::sync::atomic::Ordering::Relaxed);
                    let mut token=0;
                    let sample=Rc::new(Cell::new((Instant::now(),0i64)));
                    let start=sample.clone();
                    let progress=p.clone();
                    op.add_BytesReceivedChanged(&BytesReceivedChangedEventHandler::create(Box::new(move|op,_|{
                        if let Some(op)=op {
                            let (then,previous)=start.get();
                            let time=then.elapsed().as_secs_f64();
                            if time>=0.25 {
                                let mut state=COREWEBVIEW2_DOWNLOAD_STATE::default();
                                op.State(&mut state)?;
                                if state==COREWEBVIEW2_DOWNLOAD_STATE_IN_PROGRESS {
                                    let mut bytes=0;
                                    op.BytesReceived(&mut bytes)?;
                                    let speed=((bytes-previous).max(0) as f64/time) as i64;
                                    start.set((Instant::now(),bytes));
                                    report(&op,&progress,id,transfer,speed,false)?;
                                }
                            }
                        }
                        Ok(())
                    })),&mut token)?;
                    let done=p.clone();
                    let registry=weak.clone();
                    op.add_StateChanged(&StateChangedEventHandler::create(Box::new(move|op,_|{
                        let (Some(op),Some(reg))=(op,registry.upgrade()) else{return Ok(())};
                        let mut state=COREWEBVIEW2_DOWNLOAD_STATE::default();
                        op.State(&mut state)?;
                        let mut can=BOOL::default();
                        if state==COREWEBVIEW2_DOWNLOAD_STATE_INTERRUPTED { op.CanResume(&mut can)?; }
                        if state==COREWEBVIEW2_DOWNLOAD_STATE_IN_PROGRESS || can.as_bool() {
                            let mut bytes=0;
                            op.BytesReceived(&mut bytes)?;
                            sample.set((Instant::now(),bytes));
                            report(&op,&done,id,transfer,0,can.as_bool())?;
                        } else if reg.borrow_mut().remove(&(id,transfer)).is_some(){
                            emit(&done,json!({"event":"progress","id":id,"transfer":transfer,"percent":null}));
                            emit(&done,json!({"event":"download","id":id,"transfer":transfer,"name":name(&op),"ok":state==COREWEBVIEW2_DOWNLOAD_STATE_COMPLETED}));
                        }
                        Ok(())
                    })),&mut token)?;
                    reg.borrow_mut().insert((id,transfer),op.clone());
                    report(&op,&p,id,transfer,0,false)?;
                    Ok(())
                })),&mut token)?;
        }
        Ok(())
    }
}

fn name(op: &ICoreWebView2DownloadOperation) -> String {
    let mut raw = PWSTR::null();
    if unsafe { op.ResultFilePath(&mut raw) }.is_ok() {
        if let Some(name) = Path::new(&take_pwstr(raw)).file_name() {
            return name.to_string_lossy().into_owned();
        }
    }
    "Fichier".into()
}

fn report(
    op: &ICoreWebView2DownloadOperation,
    p: &Proxy,
    id: u64,
    transfer: u64,
    speed: i64,
    paused: bool,
) -> windows::core::Result<()> {
    let (mut received, mut total) = (0, 0);
    unsafe {
        op.BytesReceived(&mut received)?;
        op.TotalBytesToReceive(&mut total)?;
    }
    let percent = if total > 0 {
        (received as f64 * 100. / total as f64).clamp(0., 100.) as i32
    } else {
        0
    };
    emit(
        p,
        json!({"event":"progress","id":id,"transfer":transfer,"name":name(op),"percent":percent,"received":received,"total":total,"speed":speed,"paused":paused}),
    );
    Ok(())
}
