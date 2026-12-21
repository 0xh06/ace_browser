use crate::{engine::allowed, page, store::Database};
use serde_json::{json, Value};

fn database_check() -> crate::store::Result<Value> {
    let db = Database::init(rusqlite::Connection::open_in_memory()?)?;
    db.save(&json!({"theme":"automatic","vertical_tabs":false,"sidebar_width":265,"tabs":[{"url":"https://a.com"},{"url":"https://private.example","private":true}],
 "history":[{"url":"https://a.com","title":"ACE","time":1},{"url":"https://a.com","title":"ACE","time":0},{"url":"https://private.example","private":true}],
 "bookmarks":[{"url":"https://a.com","title":"ACE"}]}))?;
    db.load()
}
pub fn run() -> Value {
    let mut checks = Vec::new();
    let mut check = |name: &str, pass: bool| checks.push(json!({"name":name,"pass":pass}));
    for url in [
        "https://example.com/a",
        "http://localhost:8080",
        "https://fr.wikipedia.org/",
    ] {
        check(url, allowed(url));
    }
    for x in ["file:///a", "about:blank", "invalid", ""] {
        check(&format!("Refus {x}"), !allowed(x));
    }
    let result = database_check();
    check("Base SQLite", result.is_ok());
    let profile = result.unwrap_or_default();
    check("Thème système", profile["theme"] == "automatic");
    check("Onglets horizontaux", profile["vertical_tabs"] == false);
    check("Largeur", profile["sidebar_width"] == 265);
    check(
        "Onglet privé exclu",
        profile["tabs"] == json!([{"url":"https://a.com"}]),
    );
    check(
        "Historique dédoublonné",
        profile["history"]
            .as_array()
            .is_some_and(|r| r.len() == 1 && r[0]["time"] == 1),
    );
    check("Favoris", profile["bookmarks"][0]["title"] == "ACE");
    let html = format!(
        "<title>ACE</title><div>Texte <span>direct</span></div>{}",
        "<p>ACE</p>".repeat(750)
    );
    let doc = page::parse_page_html(&html, "https://example.com");
    check("Titre", doc.title == "ACE");
    check("Limite du lecteur texte", doc.blocks.len() == 700);
    check(
        "Contenu des div",
        matches!(&doc.blocks[0],page::Block::Para(s) if s[0].text=="Texte"),
    );
    check(
        "Contenu des span",
        matches!(&doc.blocks[1],page::Block::Para(s) if s[0].text=="direct"),
    );
    let search = page::parse_page_html(
        &"<div class='result'><a class='result__a' href='/a'>ACE</a></div>".repeat(80),
        "https://duckduckgo.com",
    );
    check(
        "Résultats de recherche",
        search
            .search
            .as_ref()
            .is_some_and(|r| r.len() == 60 && r[0].url == "https://duckduckgo.com/a"),
    );
    check(
        "Icône Windows",
        image::load_from_memory(include_bytes!("../assets/icon.png"))
            .is_ok_and(|img| img.width() == 256),
    );
    check(
        "Identité ACE",
        include_str!("../assets/mark.svg").contains("Ace</title>"),
    );
    let passed = checks.iter().filter(|c| c["pass"] == true).count();
    json!({"tool":"ACE","checks":checks,"passed":passed,"failed":checks.len()-passed,"ok":passed==checks.len()})
}
#[test]
fn verification_complete() {
    let report = run();
    assert_eq!(report["failed"], 0, "{report}");
}
#[test]
fn clear_history_preserves_bookmarks() {
    let db = Database::init(rusqlite::Connection::open_in_memory().unwrap()).unwrap();
    db.save(&json!({"history":[{"url":"https://example.com/","visits":7}],"bookmarks":[{"url":"https://example.com/"}]})).unwrap();
    assert_eq!(db.load().unwrap()["history"][0]["visits"], 7);
    db.save(&json!({"history":[]})).unwrap();
    let data = db.load().unwrap();
    assert_eq!(data["history"], json!([]));
    assert_eq!(data["bookmarks"][0]["url"], "https://example.com/");
    db.save(&json!({"history":[{"url":"https://example.com/"}]}))
        .unwrap();
    assert_eq!(db.load().unwrap()["history"][0]["visits"], 1);
}
