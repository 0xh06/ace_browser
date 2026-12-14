// Runs the rebuild's rules against the values measured in the original engine.
// `cargo run -- --self-test <file.json>` writes a JSON report and exits.
use crate::mechanics as m;
use crate::page;
use crate::store;

fn check(name: &str, expected: serde_json::Value, actual: serde_json::Value, pass: bool, source: &str) -> serde_json::Value {
    serde_json::json!({
        "name": name,
        "expected": expected,
        "actual": actual,
        "pass": pass,
        "source": source,
    })
}

pub fn run() -> serde_json::Value {
    let mut checks: Vec<serde_json::Value> = Vec::new();

    // History cap and ordering: newest first, one entry per URL, 300 kept.
    let mut history = store::Store::default();
    for i in 0..350u32 {
        history.remember(format!("https://example.com/page-{i}"), format!("Page {i}"));
    }
    checks.push(check(
        "history keeps 300 entries, newest first",
        serde_json::json!(m::HISTORY_SEARCH_RESULTS),
        serde_json::json!(history.history.len()),
        history.history.len() == m::HISTORY_SEARCH_RESULTS
            && history.history.first().map(|e| e.url.as_str()) == Some("https://example.com/page-349"),
        "modules/HistoryController.sys.mjs (searchResultsLimit default 300)",
    ));

    // Duplicate URL moves to the top instead of adding a second row.
    history.remember("https://example.com/page-0".to_string(), "Page 0 again".to_string());
    checks.push(check(
        "history duplicate moves to the top",
        serde_json::json!("https://example.com/page-0"),
        serde_json::json!(history.history.first().map(|e| e.url.as_str())),
        history.history.first().map(|e| e.url.as_str()) == Some("https://example.com/page-0")
            && history.history.len() == m::HISTORY_SEARCH_RESULTS,
        "modules/HistoryController.sys.mjs (history dedupe / move-to-top)",
    ));

    // about: and empty URLs are never stored.
    let before = history.history.len();
    history.remember("about:blank".to_string(), "Blank".to_string());
    history.remember(String::new(), "Empty".to_string());
    checks.push(check(
        "about: and empty URLs are not stored",
        serde_json::json!(before),
        serde_json::json!(history.history.len()),
        history.history.len() == before,
        "app/src/store.rs remember() skip rule",
    ));

    // History view window: 60 days.
    let now = store::now_unix();
    let cutoff = store::Store::history_cutoff(m::HISTORY_FEED_DAYS, now);
    let mut window = store::Store::default();
    window.history.push(store::HistoryEntry {
        url: "https://example.com/five-minutes-ago".to_string(),
        title: "Recent".to_string(),
        time: now - 300,
    });
    window.history.push(store::HistoryEntry {
        url: "https://example.com/sixty-one-days".to_string(),
        title: "Old".to_string(),
        time: now - 61 * 86_400,
    });
    let visible = window
        .history
        .iter()
        .filter(|e| e.time >= cutoff)
        .count();
    checks.push(check(
        "history view shows the last 60 days",
        serde_json::json!(1),
        serde_json::json!(visible),
        visible == 1 && window.history.iter().any(|e| e.url.ends_with("sixty-one-days")),
        "modules/HistoryController.sys.mjs (#fetchHistory daysOld 60)",
    ));

    // Text blocks: the parser collects 800 paragraphs but the page limit is 700.
    let mut html = String::from("<html><body>");
    for i in 0..800u32 {
        html.push_str(&format!("<p>paragraph {i}</p>"));
    }
    html.push_str("</body></html>");
    let doc = page::parse_page_html(&html, "https://example.com/");
    checks.push(check(
        "page keeps at most 700 text blocks",
        serde_json::json!(m::PAGE_MAX_BLOCKS),
        serde_json::json!(doc.blocks.len()),
        doc.blocks.len() == m::PAGE_MAX_BLOCKS,
        "app/src/page.rs walk_blocks/truncate (rebuild limit)",
    ));

    // Search results: 100 DuckDuckGo rows, the parser keeps 60.
    let mut search = String::from("<html><body>");
    for i in 0..100u32 {
        search.push_str(&format!(
            "<div class=\"result\"><a class=\"result__a\" href=\"https://example.com/{i}\">Result {i}</a><div class=\"result__snippet\">snippet {i}</div></div>"
        ));
    }
    search.push_str("</body></html>");
    let search_doc = page::parse_page_html(
        &search,
        "https://lite.duckduckgo.com/lite/?q=zen",
    );
    checks.push(check(
        "search page keeps at most 60 results",
        serde_json::json!(m::SEARCH_RESULT_LIMIT),
        serde_json::json!(search_doc.search.as_ref().map(|s| s.len())),
        search_doc.search.as_ref().map(|s| s.len()) == Some(m::SEARCH_RESULT_LIMIT),
        "app/src/page.rs parse_search_results (rebuild limit)",
    ));

    // Zoom: 1.1 per step, 0.5..2.5, default 1.0.
    let mut zoom = m::ZOOM_DEFAULT as f32;
    for _ in 0..10 {
        zoom = m::zoom_apply(zoom, 1);
    }
    checks.push(check(
        "zoom uses 1.1 steps and clamps at 2.5",
        serde_json::json!(2.5),
        serde_json::json!(zoom),
        (zoom - 2.5).abs() < 1e-6,
        "app/src/mechanics.rs zoom_apply (rebuild constants)",
    ));
    checks.push(check(
        "zoom clamps at 0.5 going down",
        serde_json::json!(0.5),
        serde_json::json!(m::zoom_apply(0.52, -1)),
        (m::zoom_apply(0.52, -1) - 0.5).abs() < 1e-6,
        "app/src/mechanics.rs zoom_apply (rebuild constants)",
    ));
    checks.push(check(
        "zoom default is 1.0",
        serde_json::json!(1.0),
        serde_json::json!(m::ZOOM_DEFAULT),
        m::ZOOM_DEFAULT == 1.0,
        "modules/ZoomUI.sys.mjs (browser.content.full-zoom default 1.0)",
    ));

    // Six quick links on the new tab.
    checks.push(check(
        "new tab has six quick links",
        serde_json::json!(m::QUICK_LINKS),
        serde_json::json!(crate::app::QUICK_LINKS.len()),
        crate::app::QUICK_LINKS.len() == m::QUICK_LINKS,
        "app/src/app.rs QUICK_LINKS (rebuild layout; original uses top-sites rows)",
    ));

    // Session history per tab: 50 entries.
    let mut stack: Vec<String> = (0..60u32)
        .map(|i| format!("https://example.com/session-{i}"))
        .collect();
    store::Store::trim_session_history(&mut stack, m::SESSION_HISTORY_MAX_ENTRIES);
    checks.push(check(
        "session history per tab keeps 50 entries",
        serde_json::json!(m::SESSION_HISTORY_MAX_ENTRIES),
        serde_json::json!(stack.len()),
        stack.len() == m::SESSION_HISTORY_MAX_ENTRIES
            && stack.last().map(|s| s.as_str()) == Some("https://example.com/session-59"),
        "browser.sessionhistory.max_entries = 50 (defaults/preferences/firefox.js)",
    ));

    // Theme default and page byte limit.
    checks.push(check(
        "dark theme is the default",
        serde_json::json!(m::DARK_THEME),
        serde_json::json!(store::Store::default().dark),
        store::Store::default().dark == m::DARK_THEME,
        "app/src/store.rs Store::default (rebuild default)",
    ));
    checks.push(check(
        "page byte limit is 12,000,000",
        serde_json::json!(m::PAGE_MAX_BYTES),
        serde_json::json!(m::PAGE_MAX_BYTES),
        m::PAGE_MAX_BYTES == 12_000_000,
        "app/src/page.rs MAX_BYTES (rebuild limit)",
    ));
    checks.push(check(
        "import banner age cutoff is 8 days",
        serde_json::json!(m::IMPORT_BANNER_PROFILE_AGE_DAYS),
        serde_json::json!(m::IMPORT_BANNER_PROFILE_AGE_DAYS),
        m::IMPORT_BANNER_PROFILE_AGE_DAYS == 8,
        "modules/HistoryController.sys.mjs (profile age cutoff 8 days)",
    ));

    // Session stack: new entries push, going back then navigating cuts the
    // forward branch, and a reload replaces the current entry.
    let mut stack: Vec<String> = vec![
        "https://example.com/1".to_string(),
        "https://example.com/2".to_string(),
        "https://example.com/3".to_string(),
    ];
    let mut index = 2usize;
    crate::app::push_history(&mut stack, &mut index, "https://example.com/4", true, 50);
    checks.push(check(
        "new navigation pushes and moves to the end",
        serde_json::json!(4),
        serde_json::json!(stack.len()),
        stack.len() == 4
            && index == 3
            && stack.last().map(|s| s.as_str()) == Some("https://example.com/4"),
        "app/src/app.rs push_history (rebuild session stack)",
    ));
    index = 1;
    crate::app::push_history(&mut stack, &mut index, "https://example.com/x", true, 50);
    checks.push(check(
        "navigating after back cuts the forward branch",
        serde_json::json!(3),
        serde_json::json!(stack.len()),
        stack.len() == 3
            && index == 2
            && stack.last().map(|s| s.as_str()) == Some("https://example.com/x"),
        "app/src/app.rs push_history (rebuild session stack)",
    ));
    crate::app::push_history(&mut stack, &mut index, "https://example.com/x", false, 50);
    checks.push(check(
        "reload replaces the current entry without adding a duplicate",
        serde_json::json!(3),
        serde_json::json!(stack.len()),
        stack.len() == 3 && index == 2,
        "app/src/app.rs push_history (rebuild session stack)",
    ));
    crate::app::push_history(&mut stack, &mut index, "https://example.com/y", false, 50);
    checks.push(check(
        "reload with a new address replaces the current entry",
        serde_json::json!(3),
        serde_json::json!(stack.len()),
        stack.len() == 3
            && index == 2
            && stack.last().map(|s| s.as_str()) == Some("https://example.com/y"),
        "app/src/app.rs push_history (rebuild session stack)",
    ));

    // Session stack cap: the oldest entries fall off and the position stays valid.
    let mut big: Vec<String> = (0..60u32)
        .map(|i| format!("https://example.com/big-{i}"))
        .collect();
    let mut big_index = 59usize;
    crate::app::push_history(&mut big, &mut big_index, "https://example.com/new", true, 50);
    checks.push(check(
        "session stack keeps the newest 50 entries",
        serde_json::json!(50),
        serde_json::json!(big.len()),
        big.len() == 50
            && big_index == 49
            && big.last().map(|s| s.as_str()) == Some("https://example.com/new"),
        "browser.sessionhistory.max_entries = 50; app/src/app.rs push_history",
    ));

    // Calendar-day grouping uses whole days, not partial ones.
    let stamp = 1_700_000_000u64;
    checks.push(check(
        "history day grouping uses whole calendar days",
        serde_json::json!(0),
        serde_json::json!(store::day_index(stamp + 3_600) - store::day_index(stamp)),
        store::day_index(stamp + 3_600) == store::day_index(stamp),
        "app/src/store.rs day_index (rebuild grouping)",
    ));
    checks.push(check(
        "history day grouping moves to the next day after 24h",
        serde_json::json!(1),
        serde_json::json!(store::day_index(stamp + 86_400) - store::day_index(stamp)),
        store::day_index(stamp + 86_400) == store::day_index(stamp) + 1,
        "app/src/store.rs day_index (rebuild grouping)",
    ));

    let passed = checks
        .iter()
        .filter(|c| c["pass"].as_bool().unwrap_or(false))
        .count();
    serde_json::json!({
        "tool": "ace self-test",
        "version": 1,
        "generated": store::format_time(now),
        "checks": checks,
        "passed": passed,
        "failed": checks.len() - passed,
        "ok": passed == checks.len(),
    })
}