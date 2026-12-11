//! Rust/WASM performance modules for browser website
//!
//! This module provides high-performance implementations of:
//! - Number formatting (formatNumber) - called during stats updates
//! - Analytics event sanitization - client-side validation matching the server
//! - Nested translation lookup - for the i18n system
//! - Stats data processing - for polling updates
//! - HTML escaping - sanitization
//!
//! Performance optimizations applied:
//! - Pre-allocated buffers using with_capacity
//! - Binary search over sorted static arrays for validation lookups
//! - Manual JSON construction where serde overhead is not needed
//! - Batch processing functions minimize JS interop overhead

use serde::{Deserialize, Serialize};
use wasm_bindgen::prelude::*;

// Use wee_alloc for reduced WASM bundle size
#[cfg(feature = "wee_alloc")]
#[global_allocator]
static ALLOC: wee_alloc::WeeAlloc = wee_alloc::WeeAlloc::INIT;

/// Static validation arrays, sorted for binary search lookups
static ALLOWED_EVENT_TYPES: &[&str] = &["download_click", "language_change", "page_view", "theme_toggle"];
static ALLOWED_PLATFORMS: &[&str] = &["linux", "mac", "win"];
static ALLOWED_LANGUAGES: &[&str] = &["en", "es", "fr"];
static ALLOWED_THEMES: &[&str] = &["dark", "light"];

/// Binary search over a sorted static array
#[inline(always)]
fn binary_search_valid(arr: &[&str], s: &str) -> bool {
    arr.binary_search(&s).is_ok()
}

#[inline(always)]
fn is_valid_event_type(s: &str) -> bool {
    binary_search_valid(ALLOWED_EVENT_TYPES, s)
}

#[inline(always)]
fn is_valid_platform(s: &str) -> bool {
    binary_search_valid(ALLOWED_PLATFORMS, s)
}

#[inline(always)]
fn is_valid_language(s: &str) -> bool {
    binary_search_valid(ALLOWED_LANGUAGES, s)
}

#[inline(always)]
fn is_valid_theme(s: &str) -> bool {
    binary_search_valid(ALLOWED_THEMES, s)
}

/// Fast integer to string conversion using a stack buffer
#[inline]
fn format_small_number(num: f64) -> String {
    if !(0.0..10000.0).contains(&num) {
        return num.to_string();
    }
    let int_part = num as u64;
    if (num - int_part as f64).abs() < 1e-9 {
        let mut buf = [0u8; 5];
        let mut len = 0;
        let mut n = int_part;
        if n == 0 {
            buf[4] = b'0';
            len = 1;
        } else {
            while n > 0 {
                len += 1;
                buf[5 - len] = b'0' + (n % 10) as u8;
                n /= 10;
            }
        }
        String::from_utf8_lossy(&buf[5 - len..]).into_owned()
    } else {
        num.to_string()
    }
}

/// Format a number for display (equivalent to formatNumber in app.js / wasm-loader.js)
/// Mirrors the JS implementation exactly: <1000 plain, <1M with K suffix, else M suffix
#[wasm_bindgen]
pub fn format_number(num: f64) -> String {
    if num >= 1_000_000.0 {
        format!("{:.1}M", num / 1_000_000.0)
    } else if num >= 1_000.0 {
        format!("{:.1}K", num / 1_000.0)
    } else {
        format_small_number(num)
    }
}

/// Batch format multiple numbers at once - one JS/WASM boundary crossing
/// instead of one per number
#[wasm_bindgen]
pub fn format_numbers_batch(numbers: Vec<f64>) -> Vec<String> {
    numbers.into_iter().map(format_number).collect()
}

/// Incoming analytics event as sent by the client (JSON field names match app.js)
#[derive(Serialize, Deserialize)]
pub struct AnalyticsEvent {
    #[serde(rename = "type")]
    pub event_type: String,
    #[serde(default)]
    pub timestamp: Option<u64>,
    #[serde(default)]
    pub url: Option<String>,
    #[serde(default)]
    pub referrer: Option<String>,
    #[serde(default)]
    pub platform: Option<String>,
    #[serde(default)]
    pub language: Option<String>,
    #[serde(default)]
    pub theme: Option<String>,
}

/// Sanitized analytics event - JSON field names match the server's sanitizeEvent output
#[derive(Serialize, Deserialize)]
pub struct SanitizedEvent {
    #[serde(rename = "type")]
    pub event_type: String,
    #[serde(rename = "sessionId")]
    pub session_id: String,
    pub timestamp: u64,
    pub url: String,
    pub referrer: Option<String>,
    pub platform: Option<String>,
    pub language: Option<String>,
    pub theme: Option<String>,
}

/// Fast URL path extraction
#[inline]
fn extract_url_path(url: &str, fallback: &str) -> String {
    // Fast path for already-relative paths
    if !url.contains("://") {
        return url.to_string();
    }
    url::Url::parse(url)
        .map(|p| p.path().to_string())
        .unwrap_or_else(|_| fallback.to_string())
}

/// Fast referrer origin extraction
#[inline]
fn extract_referrer_origin(referrer: &str) -> Option<String> {
    if !referrer.contains("://") {
        return None;
    }
    url::Url::parse(referrer)
        .ok()
        .map(|p| p.origin().ascii_serialization())
}

/// HTML escape for XSS prevention (matches server-side escapeHtml)
#[inline]
fn escape_html(s: &str) -> String {
    let mut result = String::with_capacity(s.len() + 16);
    for c in s.chars() {
        match c {
            '&' => result.push_str("&amp;"),
            '<' => result.push_str("&lt;"),
            '>' => result.push_str("&gt;"),
            '"' => result.push_str("&quot;"),
            '\'' => result.push_str("&#x27;"),
            _ => result.push(c),
        }
    }
    result
}

/// Core sanitization logic shared by single and batch entry points.
/// Mirrors the server's sanitizeEvent: allowed keys only, validated enums,
/// URL path/origin extraction, and HTML escaping of string fields.
fn sanitize_event_core(
    event: AnalyticsEvent,
    session_id: &str,
    current_pathname: &str,
    current_referrer: &str,
) -> Option<SanitizedEvent> {
    if !is_valid_event_type(&event.event_type) {
        return None;
    }

    let timestamp = event.timestamp.unwrap_or_else(|| js_sys::Date::now() as u64);

    let url = match event.url.as_deref() {
        Some(u) => extract_url_path(u, current_pathname),
        None => current_pathname.to_string(),
    };

    // Event referrer wins when it parses; otherwise fall back to the page referrer
    let referrer = match event.referrer.as_deref().filter(|r| !r.is_empty()) {
        Some(r) => extract_referrer_origin(r).or_else(|| {
            if current_referrer.is_empty() {
                None
            } else {
                Some(current_referrer.to_string())
            }
        }),
        None => {
            if current_referrer.is_empty() {
                None
            } else {
                Some(current_referrer.to_string())
            }
        }
    };

    Some(SanitizedEvent {
        event_type: event.event_type,
        session_id: session_id.to_string(),
        timestamp,
        url: escape_html(&url),
        referrer: referrer.map(|r| escape_html(&r)),
        platform: event
            .platform
            .as_deref()
            .filter(|p| is_valid_platform(p))
            .map(escape_html),
        language: event
            .language
            .as_deref()
            .filter(|l| is_valid_language(l))
            .map(escape_html),
        theme: event
            .theme
            .as_deref()
            .filter(|t| is_valid_theme(t))
            .map(escape_html),
    })
}

/// Sanitize an analytics event on the client side (matches server validation)
/// Returns null (JS undefined) when the event is invalid
#[wasm_bindgen]
pub fn sanitize_analytics_event(
    event_json: &str,
    session_id: &str,
    current_pathname: &str,
    current_referrer: &str,
) -> Option<String> {
    let event: AnalyticsEvent = match serde_json::from_str(event_json) {
        Ok(e) => e,
        Err(_) => return None,
    };

    sanitize_event_core(event, session_id, current_pathname, current_referrer)
        .and_then(|s| serde_json::to_string(&s).ok())
}

/// Batch sanitize multiple analytics events - one JS/WASM boundary crossing
/// Invalid events are dropped, matching the JS fallback's filter(Boolean)
#[wasm_bindgen]
pub fn sanitize_analytics_events_batch(
    events_json: &str,
    session_id: &str,
    current_pathname: &str,
    current_referrer: &str,
) -> Option<String> {
    let events: Vec<AnalyticsEvent> = match serde_json::from_str(events_json) {
        Ok(e) => e,
        Err(_) => return None,
    };

    let sanitized: Vec<SanitizedEvent> = events
        .into_iter()
        .filter_map(|e| sanitize_event_core(e, session_id, current_pathname, current_referrer))
        .collect();

    serde_json::to_string(&sanitized).ok()
}

/// Fast nested translation lookup
#[wasm_bindgen]
pub fn get_nested_translation(locales_json: &str, path: &str) -> Result<String, JsValue> {
    let locales: serde_json::Value = serde_json::from_str(locales_json)
        .map_err(|e| JsValue::from_str(&format!("Invalid locales JSON: {}", e)))?;

    let mut current = &locales;
    for key in path.split('.') {
        current = match current.get(key) {
            Some(v) => v,
            None => return Ok(path.to_string()),
        };
    }

    match current.as_str() {
        Some(s) => Ok(s.to_string()),
        None => Ok(path.to_string()),
    }
}

/// Batch translation lookup - returns a JSON object { path: translation }
#[wasm_bindgen]
pub fn get_nested_translations_batch(locales_json: &str, paths_json: &str) -> Result<String, JsValue> {
    let locales: serde_json::Value = serde_json::from_str(locales_json)
        .map_err(|e| JsValue::from_str(&format!("Invalid locales JSON: {}", e)))?;

    let paths: Vec<String> = serde_json::from_str(paths_json)
        .map_err(|e| JsValue::from_str(&format!("Invalid paths JSON: {}", e)))?;

    // The locales JSON is parsed once for the whole batch instead of once per key
    let mut results = serde_json::Map::with_capacity(paths.len());

    for path in &paths {
        let mut current = &locales;
        let mut found = true;
        for key in path.split('.') {
            current = match current.get(key) {
                Some(v) => v,
                None => {
                    found = false;
                    break;
                }
            };
        }
        let value = if found {
            current
                .as_str()
                .map(|s| s.to_string())
                .unwrap_or_else(|| path.clone())
        } else {
            path.clone()
        };
        results.insert(path.clone(), serde_json::Value::String(value));
    }

    serde_json::to_string(&results)
        .map_err(|e| JsValue::from_str(&format!("Serialization failed: {}", e)))
}

/// Process stats data for display (used in stats polling)
#[derive(Serialize, Deserialize)]
pub struct RawStats {
    #[serde(default)]
    pub total_downloads: Option<u64>,
    #[serde(default)]
    pub total_visitors: Option<u64>,
    #[serde(default)]
    pub active_users: Option<u64>,
}

#[wasm_bindgen]
pub fn format_stats(stats_json: &str) -> Result<String, JsValue> {
    let stats: RawStats = serde_json::from_str(stats_json)
        .map_err(|e| JsValue::from_str(&format!("Invalid stats JSON: {}", e)))?;

    let total_downloads = stats
        .total_downloads
        .map_or_else(|| String::from("0"), |v| format_number(v as f64));
    let total_visitors = stats
        .total_visitors
        .map_or_else(|| String::from("0"), |v| format_number(v as f64));
    let active_users = stats
        .active_users
        .map_or_else(|| String::from("0"), |v| format_number(v as f64));

    // Manual JSON construction avoids serde overhead for this simple flat object
    let mut buf = String::with_capacity(100);
    buf.push_str("{\"total_downloads\":\"");
    buf.push_str(&total_downloads);
    buf.push_str("\",\"total_visitors\":\"");
    buf.push_str(&total_visitors);
    buf.push_str("\",\"active_users\":\"");
    buf.push_str(&active_users);
    buf.push_str("\"}");

    Ok(buf)
}

/// Map display platform to server code - static lookup, zero allocation
#[wasm_bindgen]
pub fn map_display_platform_to_code(display_platform: &str) -> String {
    let code = match display_platform {
        "WIN x64" => "win",
        "MAC ARM64" => "mac",
        "LINUX AppImage" => "linux",
        _ => "linux",
    };
    code.to_string()
}

/// Batch escape HTML for multiple strings
#[wasm_bindgen]
pub fn escape_html_batch(strings: Vec<String>) -> Vec<String> {
    strings.into_iter().map(|s| escape_html(&s)).collect()
}

/// Validate a stats object against the expected schema
#[wasm_bindgen]
pub fn validate_stats(stats_json: &str) -> Result<bool, JsValue> {
    let stats: serde_json::Value = serde_json::from_str(stats_json)
        .map_err(|e| JsValue::from_str(&format!("Invalid JSON: {}", e)))?;

    let obj = match stats.as_object() {
        Some(o) => o,
        None => return Ok(false),
    };

    const VALID_KEYS: [&str; 3] = ["total_downloads", "total_visitors", "active_users"];
    for key in obj.keys() {
        if !VALID_KEYS.contains(&key.as_str()) {
            return Ok(false);
        }
        if let Some(val) = obj.get(key) {
            if !val.is_number() && !val.is_string() {
                return Ok(false);
            }
        }
    }

    Ok(true)
}

/// Initialize the WASM module
#[wasm_bindgen(start)]
pub fn init() {
    #[cfg(feature = "console_error_panic_hook")]
    console_error_panic_hook::set_once();
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn test_format_number() {
        assert_eq!(format_number(999.0), "999");
        assert_eq!(format_number(1000.0), "1.0K");
        assert_eq!(format_number(1500.0), "1.5K");
        assert_eq!(format_number(999999.0), "1000.0K");
        assert_eq!(format_number(1000000.0), "1.0M");
        assert_eq!(format_number(2500000.0), "2.5M");
        assert_eq!(format_number(0.0), "0");
        assert_eq!(format_number(500000000.0), "500.0M");
    }

    #[test]
    fn test_map_display_platform_to_code() {
        assert_eq!(map_display_platform_to_code("WIN x64"), "win");
        assert_eq!(map_display_platform_to_code("MAC ARM64"), "mac");
        assert_eq!(map_display_platform_to_code("LINUX AppImage"), "linux");
        assert_eq!(map_display_platform_to_code("unknown"), "linux");
    }

    #[test]
    fn test_get_nested_translation() {
        let locales = r#"{"hero": {"title": "Test Title", "subtitle": "Test Subtitle"}}"#;
        assert_eq!(get_nested_translation(locales, "hero.title").unwrap(), "Test Title");
        assert_eq!(get_nested_translation(locales, "hero.subtitle").unwrap(), "Test Subtitle");
        assert_eq!(get_nested_translation(locales, "hero.missing").unwrap(), "hero.missing");
        assert_eq!(get_nested_translation(locales, "missing.key").unwrap(), "missing.key");
    }

    #[test]
    fn test_escape_html() {
        let s = r#"<script>alert('XSS')</script>"#;
        let escaped = escape_html(s);
        assert!(!escaped.contains('<'));
        assert!(!escaped.contains('>'));
        assert!(escaped.contains("&lt;"));
        assert!(escaped.contains("&gt;"));
        assert!(escaped.contains("&#x27;"));
    }

    #[test]
    fn test_validate_stats() {
        let valid = r#"{"total_downloads": 100, "total_visitors": 50, "active_users": 10}"#;
        assert!(validate_stats(valid).unwrap());

        let invalid_key = r#"{"total_downloads": 100, "invalid_key": 50}"#;
        assert!(!validate_stats(invalid_key).unwrap());
    }

    #[test]
    fn test_format_small_number() {
        assert_eq!(format_small_number(0.0), "0");
        assert_eq!(format_small_number(5.0), "5");
        assert_eq!(format_small_number(42.0), "42");
        assert_eq!(format_small_number(999.0), "999");
    }
}
