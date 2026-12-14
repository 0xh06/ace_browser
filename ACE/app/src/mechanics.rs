// Constants and small pure helpers taken from the original Zen 1.26b engine.
//
// Sources (see app/MECHANICS.md for addresses and evidence ids):
//  - modules/HistoryController.sys.mjs: searchResultsLimit default 300, #fetchHistory
//    requests daysOld 60, import banner cutoff 8 days.
//  - defaults/preferences/firefox.js / xul.dll string table: browser.sessionhistory.max_entries = 50.
//  - page.rs rebuild limits: 700 text blocks and 12,000,000 bytes per page.
//  - app.rs rebuild zoom: step 1.1, range 0.5..2.5, default 1.0.
//  - new tab rebuild: six quick links.

pub const HISTORY_SEARCH_RESULTS: usize = 300;
pub const HISTORY_FEED_DAYS: u64 = 60;
pub const IMPORT_BANNER_PROFILE_AGE_DAYS: u64 = 8;
pub const SESSION_HISTORY_MAX_ENTRIES: usize = 50;

pub const PAGE_MAX_BLOCKS: usize = 700;
pub const PAGE_MAX_BYTES: usize = 12_000_000;
pub const SEARCH_RESULT_LIMIT: usize = 60;

pub const ZOOM_STEP: f64 = 1.1;
pub const ZOOM_MIN: f64 = 0.5;
pub const ZOOM_MAX: f64 = 2.5;
pub const ZOOM_DEFAULT: f64 = 1.0;

pub const QUICK_LINKS: usize = 6;
pub const DARK_THEME: bool = true;

pub fn zoom_apply(zoom: f32, direction: i32) -> f32 {
    let next = match direction {
        1 => (zoom as f64 * ZOOM_STEP).min(ZOOM_MAX),
        -1 => (zoom as f64 / ZOOM_STEP).max(ZOOM_MIN),
        _ => zoom as f64,
    };
    next as f32
}

pub fn trim_session_history(stack: &mut Vec<String>, max: usize) {
    if stack.len() > max {
        let excess = stack.len() - max;
        stack.drain(0..excess);
    }
}