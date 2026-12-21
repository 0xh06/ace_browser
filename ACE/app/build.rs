fn main() {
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
