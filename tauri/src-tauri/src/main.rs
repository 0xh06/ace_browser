// ============================================================================
// ACE Browser - Tauri 2 Main Entry Point
// ============================================================================

#![cfg_attr(
  all(not(debug_assertions), target_os = "windows"),
  windows_subsystem = "windows"
)]

pub mod commands;
pub mod contracts;
pub mod db;
pub mod protocol;
pub mod state;
pub mod window;

use commands::*;
use db::{init_db, init_profile_db, set_main_pool, set_private_pool};
use state::AppState;
use crate::contracts::WindowType;
use tauri::{Manager, WebviewUrl, WebviewWindowBuilder};

use std::sync::{Arc, RwLock};
use std::process::Command;

pub type AppHandle = tauri::AppHandle<tauri::Wry>;

#[tauri::command]
fn ping() -> String {
    String::from("pong")
}

#[tauri::command]
async fn get_app_version() -> Result<String, String> {
    Ok(env!("CARGO_PKG_VERSION").to_string())
}

#[tauri::command]
async fn open_external_url(app: AppHandle, url: String) -> Result<(), String> {
    let parsed = url::Url::parse(&url).map_err(|_| "Invalid URL".to_string())?;
    if !matches!(parsed.scheme(), "http" | "https") {
        return Err("Invalid URL: only http:// and https:// URLs are allowed".to_string());
    }

    let result = if cfg!(target_os = "windows") {
        Command::new("rundll32.exe")
            .arg("url.dll,FileProtocolHandler")
            .arg(parsed.as_str())
            .spawn()
    } else if cfg!(target_os = "macos") {
        Command::new("open").arg(parsed.as_str()).spawn()
    } else {
        Command::new("xdg-open").arg(parsed.as_str()).spawn()
    };

    result.map(|_| ()).map_err(|error| error.to_string())
}

async fn setup_event_handlers(app: &AppHandle) -> Result<(), Box<dyn std::error::Error>> {
    // Initialize databases on startup
    println!("🚀 Initializing databases...");

    match init_db(app).await {
        Ok(pool) => {
            set_main_pool(pool).await;
            println!("✅ Main database initialized");
        }
        Err(e) => {
            eprintln!("❌ Failed to initialize main database: {}", e);
            return Err(Box::new(e));
        }
    }

    // Initialize private database
    match init_profile_db(app, "private").await {
        Ok(pool) => {
            set_private_pool(pool).await;
            println!("✅ Private database initialized");
        }
        Err(e) => {
            eprintln!("❌ Failed to initialize private database: {}", e);
        }
    }

    Ok(())
}

async fn create_main_window(app: &AppHandle) -> Result<(), tauri::Error> {
    let window_label = "main";

    // Check if window already exists (Tauri 2 API)
    if app.get_webview_window(window_label).is_some() {
        println!("Window already exists, skipping creation");
        return Ok(());
    }

    WebviewWindowBuilder::new(app, window_label, WebviewUrl::App("index.html".into()))
        .title("ACE Browser")
        .inner_size(1200.0, 800.0)
        .min_inner_size(800.0, 600.0)
        .resizable(true)
        .fullscreen(false)
        .decorations(true)
        .build()?;

    // Load the browser protocol URL for the new tab page
    Ok(())
}

fn main() {
    tauri::Builder::default()
        .manage(Arc::new(RwLock::new(AppState::new())))
        .setup(|app| {
            tauri::async_runtime::block_on(async {
                let app_handle = app.handle().clone();
                setup_event_handlers(&app_handle).await?;
                create_main_window(&app_handle).await?;
                Ok(())
            })
        })
        .register_uri_scheme_protocol("browser", |_context, request| {
            protocol::handle_browser_protocol(request)
        })
        .invoke_handler(tauri::generate_handler![
            ping,
            get_app_version,
            open_external_url,
            // Window/Tab management
            create_tab,
            close_tab,
            navigate_tab,
            reload_tab,
            go_back,
            go_forward,
            get_tab_url,
            get_all_tabs,
            tab_exists,
            capture_screenshot,
            // Settings
            get_settings,
            get_setting,
            set_setting,
            // Bookmarks
            get_bookmarks,
            get_bookmark,
            create_bookmark,
            update_bookmark,
            delete_bookmark,
            reorder_bookmarks,
            get_bookmark_folders,
            get_all_bookmark_folders,
            get_bookmark_folder,
            create_bookmark_folder,
            update_bookmark_folder,
            delete_bookmark_folder,
            // History
            get_history,
            get_private_history,
            add_history_entry,
            add_private_history_entry,
            delete_history_entry,
            clear_history,
            clear_private_history,
            search_history,
            // Downloads
            get_downloads,
            get_download,
            create_download,
            create_private_download,
            get_private_downloads,
            update_download_progress,
            complete_download,
            cancel_download,
            interrupt_download,
            delete_download,
            clear_downloads,
            // Passwords
            get_passwords,
            get_password,
            create_password,
            update_password,
            delete_password,
            // Extensions
            get_extensions,
            get_extension,
            create_extension,
            update_extension,
            delete_extension,
            // Shortcuts
            get_shortcuts,
            get_shortcut,
            create_shortcut,
            update_shortcut,
            delete_shortcut,
            reorder_shortcuts,
            // Tab Groups
            get_tab_groups,
            get_tab_groups_for_window,
            get_all_tab_groups,
            get_tab_group,
            create_tab_group,
            update_tab_group,
            delete_tab_group,
            // Recently Closed Tabs
            get_recently_closed_tabs,
            add_recently_closed_tab,
            delete_recently_closed_tab,
            clear_recently_closed_tabs,
            // OAuth
            get_oauth_token,
            get_all_oauth_tokens,
            set_oauth_token,
            delete_oauth_token,
            // Sync
            get_sync_metadata,
            set_sync_metadata,
            delete_sync_metadata,
            // Permissions
            get_permissions,
            get_permission,
            set_permission,
            delete_permission,
            clear_origin_permissions,
            // Sessions
            get_session,
            get_sessions,
            create_session,
            update_session,
            delete_session,
        ])
        .run(tauri::generate_context!())
        .expect("error while running tauri application");
}