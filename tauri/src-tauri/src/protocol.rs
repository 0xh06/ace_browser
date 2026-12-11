// ============================================================================
// ACE Browser - Custom Protocol Handler
// Handles browser:// URLs (newtab, app, bookmarks, etc.)
// ============================================================================

use tauri::{AppHandle, Manager, Url};
use tauri::http::response::Body;

/// Handler for browser:// protocol URLs
pub async fn handle_browser_protocol(
    app: AppHandle,
    request: tauri::http::Request,
) -> Result<tauri::http::Response<Body<String>>, tauri::http::ErrorResponse> {
    let uri = request.uri().clone();
    let url = uri.to_string();

    // Validate this is a browser:// URL
    if !url.starts_with("browser://") {
        return Err(tauri::http::ErrorResponse::new(400, "Invalid protocol"));
    }

    // Parse the URL to determine what content to serve
    let parsed = url.parse::<Url>().map_err(|e| {
        tauri::http::ErrorResponse::new(400, format!("Invalid URL: {}", e))
    })?;

    let host = parsed.host_str().unwrap_or("");
    let path = parsed.path();

    match host {
        "newtab" => {
            // Return the New Tab Page HTML
            let html = get_newtab_html();
            Ok(tauri::http::Response::builder()
                .status(200)
                .header("Content-Type", "text/html; charset=utf-8")
                .body(Body::from(html))
                .map_err(|e| tauri::http::ErrorResponse::new(500, e.to_string()))?)
        }
        "app" => {
            // Root app URL - serves the main HTML
            let html = get_app_html();
            Ok(tauri::http::Response::builder()
                .status(200)
                .header("Content-Type", "text/html; charset=utf-8")
                .body(Body::from(html))
                .map_err(|e| tauri::http::ErrorResponse::new(500, e.to_string()))?)
        }
        "bookmarks" | "bookmarks.html" => {
            // Serve bookmarks page
            let html = get_bookmarks_html();
            Ok(tauri::http::Response::builder()
                .status(200)
                .header("Content-Type", "text/html; charset=utf-8")
                .body(Body::from(html))
                .map_err(|e| tauri::http::ErrorResponse::new(500, e.to_string()))?)
        }
        "history" | "history.html" => {
            // Serve history page
            let html = get_history_html();
            Ok(tauri::http::Response::builder()
                .status(200)
                .header("Content-Type", "text/html; charset=utf-8")
                .body(Body::from(html))
                .map_err(|e| tauri::http::ErrorResponse::new(500, e.to_string()))?)
        }
        "downloads" | "downloads.html" => {
            // Serve downloads page
            let html = get_downloads_html();
            Ok(tauri::http::Response::builder()
                .status(200)
                .header("Content-Type", "text/html; charset=utf-8")
                .body(Body::from(html))
                .map_err(|e| tauri::http::ErrorResponse::new(500, e.to_string()))?)
        }
        "settings" | "settings.html" => {
            // Serve settings page
            let html = get_settings_html();
            Ok(tauri::http::Response::builder()
                .status(200)
                .header("Content-Type", "text/html; charset=utf-8")
                .body(Body::from(html))
                .map_err(|e| tauri::http::ErrorResponse::new(500, e.to_string()))?)
        }
        "" | "/" => {
            // Default to newtab for root browser://
            let html = get_newtab_html();
            Ok(tauri::http::Response::builder()
                .status(200)
                .header("Content-Type", "text/html; charset=utf-8")
                .body(Body::from(html))
                .map_err(|e| tauri::http::ErrorResponse::new(500, e.to_string()))?)
        }
        _ => {
            // Unknown host
            Err(tauri::http::ErrorResponse::new(404, format!("Unknown browser protocol host: {}", host)))
        }
    }
}

/// Get the New Tab Page HTML
fn get_newtab_html() -> String {
    r#"<!DOCTYPE html>
<html lang="en">
<head>
    <meta charset="UTF-8">
    <meta name="viewport" content="width=device-width, initial-scale=1.0">
    <title>New Tab - ACE Browser</title>
    <style>
        body {
            margin: 0;
            padding: 20px;
            font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Oxygen, Ubuntu, sans-serif;
            background: linear-gradient(135deg, #1e293b 0%, #0f172a 100%);
            color: white;
            min-height: 100vh;
        }
        .container {
            max-width: 800px;
            margin: 0 auto;
        }
        h1 { color: #ffffff; margin-bottom: 20px; }
    </style>
</head>
<body>
    <div class="container">
        <h1>ACE Browser</h1>
        <p>New Tab Page</p>
    </div>
</body>
</html>"#.to_string()
}

/// Get the main app HTML
fn get_app_html() -> String {
    r#"<!DOCTYPE html>
<html lang="en">
<head>
    <meta charset="UTF-8">
    <meta name="viewport" content="width=device-width, initial-scale=1.0">
    <title>ACE Browser</title>
</head>
<body>
    <div id="root"></div>
</body>
</html>"#.to_string()
}

/// Get the bookmarks page HTML
fn get_bookmarks_html() -> String {
    r#"<!DOCTYPE html>
<html lang="en">
<head>
    <meta charset="UTF-8">
    <meta name="viewport" content="width=device-width, initial-scale=1.0">
    <title>Bookmarks - ACE Browser</title>
</head>
<body>
    <div id="root">
        <h1>Bookmarks</h1>
    </div>
</body>
</html>"#.to_string()
}

/// Get the history page HTML
fn get_history_html() -> String {
    r#"<!DOCTYPE html>
<html lang="en">
<head>
    <meta charset="UTF-8">
    <meta name="viewport" content="width=device-width, initial-scale=1.0">
    <title>History - ACE Browser</title>
</head>
<body>
    <div id="root">
        <h1>History</h1>
    </div>
</body>
</html>"#.to_string()
}

/// Get the downloads page HTML
fn get_downloads_html() -> String {
    r#"<!DOCTYPE html>
<html lang="en">
<head>
    <meta charset="UTF-8">
    <meta name="viewport" content="width=device-width, initial-scale=1.0">
    <title>Downloads - ACE Browser</title>
</head>
<body>
    <div id="root">
        <h1>Downloads</h1>
    </div>
</body>
</html>"#.to_string()
}

/// Get the settings page HTML
fn get_settings_html() -> String {
    r#"<!DOCTYPE html>
<html lang="en">
<head>
    <meta charset="UTF-8">
    <meta name="viewport" content="width=device-width, initial-scale=1.0">
    <title>Settings - ACE Browser</title>
</head>
<body>
    <div id="root">
        <h1>Settings</h1>
    </div>
</body>
</html>"#.to_string()
}