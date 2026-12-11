// ============================================================================
// ACE Browser - Custom Protocol Handler
// Handles browser:// URLs (newtab, app, bookmarks, etc.)
// ============================================================================

use tauri::http::{Request, Response, StatusCode};

fn response(status: StatusCode, content_type: &str, body: String) -> Response<Vec<u8>> {
    Response::builder()
        .status(status)
        .header("Content-Type", content_type)
        .body(body.into_bytes())
        .expect("static protocol response headers are valid")
}

/// Handler for browser:// protocol URLs
pub fn handle_browser_protocol(request: Request<Vec<u8>>) -> Response<Vec<u8>> {
    let uri = request.uri();

    if uri.scheme_str() != Some("browser") {
        return response(
            StatusCode::BAD_REQUEST,
            "text/plain; charset=utf-8",
            "Invalid protocol".to_string(),
        );
    }

    let host = uri.host().unwrap_or("");

    match host {
        "newtab" => response(StatusCode::OK, "text/html; charset=utf-8", get_newtab_html()),
        "app" => response(StatusCode::OK, "text/html; charset=utf-8", get_app_html()),
        "bookmarks" | "bookmarks.html" => {
            response(StatusCode::OK, "text/html; charset=utf-8", get_bookmarks_html())
        }
        "history" | "history.html" => {
            response(StatusCode::OK, "text/html; charset=utf-8", get_history_html())
        }
        "downloads" | "downloads.html" => {
            response(StatusCode::OK, "text/html; charset=utf-8", get_downloads_html())
        }
        "settings" | "settings.html" => {
            response(StatusCode::OK, "text/html; charset=utf-8", get_settings_html())
        }
        "" => response(StatusCode::OK, "text/html; charset=utf-8", get_newtab_html()),
        _ => response(
            StatusCode::NOT_FOUND,
            "text/plain; charset=utf-8",
            format!("Unknown browser protocol host: {}", host),
        ),
    }
}

/// Get the New Tab Page HTML
fn get_newtab_html() -> String {
    // New tab page embeds the main React app but focuses on newtab content
    r#"<!DOCTYPE html>
<html lang="fr">
<head>
    <meta charset="UTF-8">
    <meta name="viewport" content="width=device-width, initial-scale=1.0">
    <title>Nouvelle Onglet - ACE Browser</title>
    <link rel="stylesheet" href="/styles/main.css">
</head>
<body>
    <div id="root"></div>
    <script type="module" src="/src/main.tsx"></script>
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