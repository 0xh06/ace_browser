use crate::app::{emit, Proxy};
use reqwest::blocking::Client;
use serde_json::{json, Value};
use std::{
    io::Read,
    sync::{
        atomic::{AtomicUsize, Ordering},
        OnceLock,
    },
    time::Duration,
};

pub fn configured() -> bool {
    key().is_some()
}

fn key() -> Option<String> {
    std::env::var("BRAVE_SEARCH_API_KEY")
        .ok()
        .filter(|k| !k.trim().is_empty())
}

fn decode(data: &Value, suggest: bool) -> Option<Vec<Value>> {
    if suggest {
        return Some(
            data.get(1)?
                .as_array()?
                .iter()
                .filter_map(Value::as_str)
                .filter(|s| !s.is_empty() && s.len() <= 320)
                .take(6)
                .map(Value::from)
                .collect(),
        );
    }
    Some(data.pointer("/web/results")?.as_array()?.iter().filter_map(|item| {
        let url = item["url"].as_str()?;
        let title = item["title"].as_str()?;
        if !crate::engine::allowed(url) || url.len() > 4096 { return None; }
        Some(json!({
            "url":url,
            "title":title.chars().take(200).collect::<String>(),
            "description":item["description"].as_str().unwrap_or("").chars().take(500).collect::<String>()
        }))
    }).take(10).collect())
}

fn fetch(q: &str, suggest: bool) -> Option<Vec<Value>> {
    static CLIENT: OnceLock<Option<Client>> = OnceLock::new();
    let client = CLIENT
        .get_or_init(|| {
            Client::builder()
                .redirect(reqwest::redirect::Policy::none())
                .user_agent(concat!("ACE/", env!("CARGO_PKG_VERSION")))
                .build()
                .ok()
        })
        .as_ref()?;
    let request = if suggest {
        client
            .get("https://www.startpage.com/osuggestions")
            .query(&[("q", q)])
            .timeout(Duration::from_secs(3))
    } else {
        let mut token = reqwest::header::HeaderValue::from_str(key()?.trim()).ok()?;
        token.set_sensitive(true);
        client
            .get("https://api.search.brave.com/res/v1/web/search")
            .header("X-Subscription-Token", token)
            .query(&[
                ("q", q),
                ("search_lang", "fr"),
                ("text_decorations", "false"),
                ("count", "10"),
            ])
            .timeout(Duration::from_secs(10))
    };
    let response = request
        .header("Accept", "application/json")
        .header("Accept-Language", "fr")
        .send()
        .ok()?;
    if !response.status().is_success() {
        return None;
    }
    let limit = if suggest { 65536 } else { 2_000_000 };
    let data: Value = serde_json::from_reader(response.take(limit)).ok()?;
    decode(&data, suggest)
}

// Keep network work off the WebView thread. Only the shell can send these commands.
pub fn start(proxy: Proxy, msg: &Value, suggest: bool) {
    static SUGGEST: AtomicUsize = AtomicUsize::new(0);
    static SEARCH: AtomicUsize = AtomicUsize::new(0);
    let running = if suggest { &SUGGEST } else { &SEARCH };
    let mut reply = json!({"event":if suggest {"suggestions"} else {"results"}, "id":msg["id"],"request":msg["request"]});
    let q = msg["query"].as_str().unwrap_or_default().trim();
    if q.is_empty()
        || q.chars().count() > if suggest { 100 } else { 400 }
        || (suggest && msg["private"] != false)
        || running
            .try_update(Ordering::Relaxed, Ordering::Relaxed, |n| {
                (n < 4).then_some(n + 1)
            })
            .is_err()
    {
        emit(&proxy, reply);
        return;
    }
    let query = q.to_string();
    std::thread::spawn(move || {
        let data = fetch(&query, suggest);
        running.fetch_sub(1, Ordering::Relaxed);
        reply["items"] = json!(data);
        emit(&proxy, reply);
    });
}

#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    #[ignore = "Requires a live Startpage connection"]
    fn live_startpage() {
        let items = fetch("paris", true).expect("Startpage response");
        assert!(!items.is_empty());
    }
    #[test]
    fn extracts_only_supported_results() {
        let response = json!({"web":{"results":[
            {"title":"Un résultat","url":"https://example.com/","description":"Bonjour"},
            {"title":"Autre","url":"file:///example"},
            {"url":"https://example.org/"}
        ]}});
        let items = decode(&response, false).unwrap();
        assert_eq!(items.len(), 1);
        assert_eq!(items[0]["description"], "Bonjour");
        assert!(decode(&json!({"error":true}), false).is_none());
    }
    #[test]
    fn extracts_opensearch_strings() {
        let items = decode(&json!(["par", ["paris", 12, null, "parc"]]), true).unwrap();
        assert_eq!(items, vec![json!("paris"), json!("parc")]);
    }
}
