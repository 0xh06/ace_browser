fn main() {
    println!("cargo:rerun-if-changed=ui");
    println!("cargo:rerun-if-changed=assets/mark.svg");
    println!("cargo:rerun-if-changed=../../ace-website/app/public/images/alpes.webp");
    println!("cargo:rerun-if-changed=../../ace-website/app/public/images/alpes-night.webp");
    println!("cargo:rerun-if-changed=../../ace-website/app/public/origin");
    let out = std::path::PathBuf::from(std::env::var_os("OUT_DIR").unwrap());
    std::fs::write(out.join("shell.html"), build_html()).expect("Interface ACE");
    println!("cargo:rerun-if-changed=assets/ace.ico");
    tauri_winres::WindowsResource::new()
        .set_icon("assets/ace.ico")
        .set("FileDescription", "ACE")
        .set("ProductName", "ACE")
        .set("OriginalFilename", "ace.exe")
        .set("InternalName", "ace")
        .compile()
        .expect("Icône ACE");
}
fn build_html() -> String {
    use base64::Engine;
    include_str!("ui/index.html")
        .replace("/*SHORTCUTS*/", include_str!("ui/shortcuts.js"))
        .replace("/*STYLE*/", include_str!("ui/style.css"))
        .replace("/*MODEL*/", include_str!("ui/model.js"))
        .replace("/*WINDOWS*/", include_str!("ui/windows.js"))
        .replace("/*ONE*/", include_str!("ui/one.js"))
        .replace("/*SEARCH*/", include_str!("ui/search.js"))
        .replace("/*PRODUCTIVITY*/", include_str!("ui/productivity.js"))
        .replace("/*CLEAN*/", include_str!("ui/clean.js"))
        .replace("/*INFINITY*/", include_str!("ui/infinity.js"))
        .replace("/*AURORA*/", include_str!("ui/aurora.js"))
        .replace("/*ORBIT*/", include_str!("ui/orbit.js"))
        .replace("/*RELAY*/", include_str!("ui/relay.js"))
        .replace("/*INFINITY-CSS*/", include_str!("ui/infinity.css"))
        .replace("/*AURORA-CSS*/", include_str!("ui/aurora.css"))
        .replace("/*DESK*/", include_str!("ui/desk.js"))
        .replace("/*SERVICES*/", include_str!("ui/services.js"))
        .replace("/*LANGUAGES*/", include_str!("ui/languages.js"))
        .replace("/*DESK-STYLE*/", include_str!("ui/desk-style.css"))
        .replace("/*HUB*/", include_str!("ui/hub.js"))
        .replace("/*GLASS*/", include_str!("ui/glass.css"))
        .replace("/*DASHBOARD*/", include_str!("ui/dashboard.js"))
        .replace("/*FEATURES*/", include_str!("ui/features.js"))
        .replace("/*WORKSPACE*/", include_str!("ui/workspace.js"))
        .replace("/*DESIGN*/", include_str!("ui/design.css"))
        .replace("/*UPDATES*/", include_str!("ui/updates.js"))
        .replace("/*APP*/", include_str!("ui/app.js"))
        .replace("<!--MARK-->", include_str!("assets/mark.svg"))
        .replace("{{VERSION}}", env!("CARGO_PKG_VERSION"))
        .replace(
            "{{ALPES}}",
            &base64::engine::general_purpose::STANDARD.encode(include_bytes!(
                "../../ace-website/app/public/images/alpes.webp"
            )),
        )
        .replace(
            "{{NUIT}}",
            &base64::engine::general_purpose::STANDARD.encode(include_bytes!(
                "../../ace-website/app/public/images/alpes-night.webp"
            )),
        )
        .replace(
            "/*ORIGIN*/",
            include_str!("../../ace-website/app/public/origin/engine.js"),
        )
        .replace(
            "/*CATALOG*/",
            include_str!("../../ace-website/app/public/origin/catalog.js"),
        )
}
