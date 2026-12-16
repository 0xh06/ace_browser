// Fetching a page and turning its HTML into blocks of text the interface can draw.
use crate::mechanics as m;
use ego_tree::NodeRef;
use scraper::node::{Element, Node};
use scraper::{ElementRef, Html};
use std::io::Read;

/// A pointer into the parsed document's tree.
type NRef<'a> = NodeRef<'a, Node>;
use std::sync::OnceLock;
use std::time::Duration;
use url::Url;

#[derive(Clone, Debug)]
pub struct Span {
    pub text: String,
    pub href: Option<String>,
}

#[derive(Clone, Debug)]
pub enum Block {
    Heading { level: u8, spans: Vec<Span> },
    Para(Vec<Span>),
    ListItem(Vec<Span>),
    Code(String),
    Quote(Vec<Span>),
    Image { alt: String, src: Option<String> },
    Table { rows: Vec<Vec<Vec<Span>>>, header: bool },
    Line,
}

#[derive(Clone, Debug)]
pub struct SearchResult {
    pub title: String,
    pub url: String,
    pub snippet: String,
}

#[derive(Clone, Debug)]
pub struct BinaryInfo {
    pub content_type: String,
    pub len: u64,
}

#[derive(Clone, Debug, Default)]
pub struct PageDoc {
    pub url: String,
    pub final_url: String,
    pub title: String,
    pub blocks: Vec<Block>,
    pub search: Option<Vec<SearchResult>>,
    pub binary: Option<BinaryInfo>,
    }

impl PageDoc {
    pub fn is_empty(&self) -> bool {
        self.blocks.is_empty() && self.search.is_none() && self.binary.is_none()
    }
}

const MAX_BLOCKS: usize = m::PAGE_MAX_BLOCKS;
const MAX_BYTES: usize = m::PAGE_MAX_BYTES;
const MAX_IMAGE_BYTES: usize = 8 * 1024 * 1024;

fn client(private: bool) -> Result<&'static reqwest::blocking::Client, String> {
    static CLIENT: OnceLock<Result<reqwest::blocking::Client, String>> = OnceLock::new();
    static PRIVATE_CLIENT: OnceLock<Result<reqwest::blocking::Client, String>> = OnceLock::new();
    let cell = if private { &PRIVATE_CLIENT } else { &CLIENT };
    cell.get_or_init(|| {
        reqwest::blocking::Client::builder()
            .user_agent("Mozilla/5.0 (X11; Windows NT 10.0; Win64; x64) ace/1.0")
            .timeout(Duration::from_secs(25))
            .redirect(reqwest::redirect::Policy::limited(5))
            .cookie_store(!private)
            .build()
            .map_err(|e| format!("Unable to start the network client: {e}"))
    })
    .as_ref()
    .map_err(Clone::clone)
}

pub fn fetch(url: &str, private: bool) -> Result<PageDoc, String> {
    let response = client(private)?
        .get(url)
        .send().map_err(|e| {
        if e.is_timeout() { "This page is taking too long to respond.".to_string() }
        else if e.is_builder() { format!("Invalid address: {url}") }
        else { format!("Unable to load this page: {e}") }
    })?;

    let status = response.status();
    let final_url = response.url().to_string();
    let content_type = response
        .headers()
        .get(reqwest::header::CONTENT_TYPE)
        .and_then(|v| v.to_str().ok())
        .unwrap_or("")
        .to_string();

    if !status.is_success() {
        return Err(format!("The server responded with error {}.", status.as_u16()));
    }

    let bytes = response
        .bytes().map_err(|e| {
        if e.is_timeout() { "This page is taking too long to respond.".to_string() }
        else if e.is_builder() { format!("Invalid address: {url}") }
        else { format!("Unable to load this page: {e}") }
    })?;

    if bytes.len() > MAX_BYTES {
        return Err("This page is too large to show.".to_string());
    }

    let html_page = content_type.contains("text/html")
        || content_type.contains("application/xhtml+xml")
        || content_type.is_empty();

    if !html_page {
        return Ok(PageDoc {
            url: url.to_string(),
            final_url,
            binary: Some(BinaryInfo {
                content_type: if content_type.is_empty() {
                    "application/octet-stream".to_string()
                } else {
                    content_type
                },
                len: bytes.len() as u64,
            }),
            ..Default::default()
        });
    }

    let html = String::from_utf8_lossy(&bytes);
    let mut doc = parse_html(&html, &final_url);
    doc.url = url.to_string();
    doc.final_url = final_url.clone();

    if doc.is_empty() && is_search_url(&final_url) {
        // A search page we did not recognise: still show what text was there.
        doc.blocks.push(Block::Para(vec![Span {
            text: "No search results could be read from this page.".to_string(),
            href: None,
        }]));
    }
    Ok(doc)
}

pub fn fetch_bytes(url: &str, private: bool) -> Result<Vec<u8>, String> {
    let response = client(private)?
        .get(url)
        .send()
        .map_err(|e| format!("Unable to load image: {e}"))?;
    if !response.status().is_success() {
        return Err(format!(
            "The server responded with error {}.",
            response.status().as_u16()
        ));
    }
    if response.content_length().is_some_and(|len| len > MAX_IMAGE_BYTES as u64) {
        return Err("Image is too large to show.".to_string());
    }
    let mut bytes = Vec::new();
    response
        .take((MAX_IMAGE_BYTES + 1) as u64)
        .read_to_end(&mut bytes)
        .map_err(|e| format!("Unable to load image: {e}"))?;
    if bytes.len() > MAX_IMAGE_BYTES {
        return Err("Image is too large to show.".to_string());
    }
    Ok(bytes)
}

pub fn is_search_url(url: &str) -> bool {
    url.contains("duckduckgo.com")
        || url.contains("html.duckduckgo.com")
        || url.contains("lite.duckduckgo.com")
}

pub fn parse_page_html(html: &str, base: &str) -> PageDoc {
    parse_html(html, base)
}

fn parse_html(html: &str, base: &str) -> PageDoc {
    let document = Html::parse_document(html);
    let base_url = Url::parse(base).ok().or_else(|| Url::parse("https://localhost/").ok());
    let Some(base_url) = base_url else {
        return PageDoc { url: base.to_string(), final_url: base.to_string(), title: short_url(base), ..Default::default() };
    };
    let title = scraper::Selector::parse("title").ok()
        .and_then(|selector| document.select(&selector).next().map(|e| element_text(&e)))
        .unwrap_or_default();

    if is_search_url(base) {
        if let Some(results) = parse_search_results(&document, &base_url) {
            if !results.is_empty() {
                return PageDoc {
                    url: base.to_string(),
                    final_url: base.to_string(),
                    title: if title.is_empty() { "Search".to_string() } else { title },
                    search: Some(results),
                    ..Default::default()
                };
            }
        }
    }

    let root = document.tree.root();

    let mut blocks = Vec::new();
    let select_all = |css: &str| {
        scraper::Selector::parse(css)
            .map(|selector| {
                document
                    .select(&selector)
                    .filter(|el| {
                        !is_page_chrome(el.value())
                            && !el.ancestors().filter_map(|a| a.value().as_element()).any(|a| {
                                matches!(a.name(), "nav" | "aside" | "footer" | "header")
                                    || is_hidden_or_chrome_role(a)
                            })
                    })
                    .collect::<Vec<_>>()
            })
            .unwrap_or_default()
    };
    let main = select_all("main, [role=main]").into_iter().next().or_else(|| {
        let articles = select_all("article");
        (articles.len() == 1)
            .then(|| articles[0])
            .filter(|article| {
                std::iter::once(*article)
                    .chain(article.ancestors().filter_map(ElementRef::wrap))
                    .all(|el| matches!(el.value().name(), "html" | "body") || !has_chrome_words(el.value()))
            })
    });
    match main {
        Some(main) => walk_blocks(&main, &base_url, &mut blocks),
        None => walk_blocks(&root, &base_url, &mut blocks),
    }
    blocks.truncate(MAX_BLOCKS);

    PageDoc {
        url: base.to_string(),
        final_url: base.to_string(),
        title: if title.is_empty() {
            short_url(base)
        } else {
            title
        },
        blocks,
        ..Default::default()
    }
}

fn parse_search_results(
    document: &Html,
    base_url: &Url,
) -> Option<Vec<SearchResult>> {
    let result_sel = scraper::Selector::parse(".result").ok()?;
    let link_sel = scraper::Selector::parse(".result__a, .result-link, h3 a").ok()?;
    let snippet_sel = scraper::Selector::parse(".result__snippet, .result__snippet .lang, .b_caption p, .description").ok()?;

    let mut out = Vec::new();
    for row in document.select(&result_sel) {
        let link = row.select(&link_sel).next();
        let Some(link) = link else { continue };
        let href = match link.value().attr("href") {
            Some(h) => match base_url.join(h) {
                Ok(u) => u.to_string(),
                Err(_) => continue,
            },
            None => continue,
        };
        // DuckDuckGo wraps links in a redirect; follow the real address.
        let target = if href.contains("uddg=") {
            let real = Url::parse(&href).ok().and_then(|u| {
                u.query_pairs()
                    .find(|(k, _)| k == "uddg")
                    .map(|(_, v)| v.to_string())
            });
            match real {
                Some(real) => base_url
                    .join(&real)
                    .ok()
                    .map(|u| u.to_string())
                    .unwrap_or(href),
                None => href,
            }
        } else {
            href
        };
        let title = element_text(&link);
        if title.is_empty() {
            continue;
        }
        let snippet = row
            .select(&snippet_sel)
            .next()
            .map(|el| element_text(&el))
            .unwrap_or_default();
        out.push(SearchResult {
            title,
            url: target,
            snippet,
        });
        if out.len() >= m::SEARCH_RESULT_LIMIT {
                    break;
                }
    }
    Some(out)
}

fn is_hidden_or_chrome_role(el: &scraper::node::Element) -> bool {
    el.attr("hidden").is_some()
        || el.attr("aria-hidden") == Some("true")
        || matches!(
            el.attr("role"),
            Some("navigation" | "banner" | "contentinfo" | "menu" | "menubar" | "search" | "dialog")
        )
}

/// Menus, language pickers, tables of contents and hidden elements are site
/// chrome, not article text.
fn is_page_chrome(el: &scraper::node::Element) -> bool {
    if is_hidden_or_chrome_role(el) {
        return true;
    }
    !matches!(el.name(), "html" | "main" | "article" | "body") && has_chrome_words(el)
}

fn has_chrome_words(el: &scraper::node::Element) -> bool {
    const WORDS: &[&str] = &[
        "nav", "navbar", "navbox", "navigation", "menu", "dropdown", "sidebar", "footer", "toc",
        "breadcrumb", "breadcrumbs", "portlet", "noprint", "editsection", "cookie", "skip",
    ];
    [el.attr("class"), el.attr("id")]
        .into_iter()
        .flatten()
        .flat_map(|v| v.split(|c: char| c.is_whitespace() || c == '-' || c == '_'))
        .any(|w| WORDS.contains(&w.to_ascii_lowercase().as_str()))
}

fn walk_blocks(node: &NRef<'_>, base: &Url, out: &mut Vec<Block>) {
    for child in node.children() {
        let Some(el) = child.value().as_element() else {
            if child.value().is_text() {
                let text = node_text(&child);
                if !text.is_empty() { out.push(Block::Para(vec![Span { text, href: None }])); }
            }
            continue;
        };
        if is_page_chrome(el) {
            continue;
        }
        let name = el.name();
        match name {
            "script" | "style" | "noscript" | "template" | "svg" | "head" | "link" | "meta"
            | "iframe" | "canvas" | "object" | "embed" | "nav" | "footer" | "aside" | "button"
            | "select" => continue,
            "a" => {
                let href = resolve_element(el, base);
                let text = node_text(&child);
                if !text.is_empty() {
                    out.push(Block::Para(vec![Span { text, href }]));
                } else {
                    walk_blocks(&child, base, out);
                }
            }
            "h1" | "h2" | "h3" | "h4" | "h5" | "h6" => {
                let level = name.get(1..).and_then(|s| s.parse::<u8>().ok()).unwrap_or(2);
                let spans = inline_spans(&child, base);
                if !spans.is_empty() {
                    out.push(Block::Heading { level, spans });
                }
            }
            "p" => {
                let spans = inline_spans(&child, base);
                if !spans.is_empty() {
                    out.push(Block::Para(spans));
                }
            }
            "li" => {
                let spans = inline_spans(&child, base);
                if !spans.is_empty() {
                    out.push(Block::ListItem(spans));
                }
            }
            "pre" | "code" => {
                let text = node_text(&child);
                let text = text.trim();
                if !text.is_empty() {
                    out.push(Block::Code(text.to_string()));
                }
            }
            "blockquote" => {
                let spans = inline_spans(&child, base);
                if !spans.is_empty() {
                    out.push(Block::Quote(spans));
                }
            }
            "table" => {
                let nested_table = child.descendants().filter_map(|node| node.value().as_element())
                    .any(|descendant| descendant.name() == "table" && !std::ptr::eq(descendant, el));
                let rows: Vec<_> = child.descendants().filter(|row| {
                    row.value().as_element().is_some_and(|row_el| row_el.name() == "tr")
                        && row.ancestors()
                            .filter_map(|ancestor| ancestor.value().as_element())
                            .find(|ancestor| ancestor.name() == "table")
                            .is_some_and(|ancestor| std::ptr::eq(ancestor, el))
                }).collect();
                let layout_table = nested_table || rows.iter().all(|row| {
                    row.children().filter(|cell| {
                        cell.value().as_element().is_some_and(|cell_el| {
                            matches!(cell_el.name(), "th" | "td")
                        })
                    }).count() <= 1
                });
                if layout_table {
                    walk_blocks(&child, base, out);
                    continue;
                }
                let mut table_rows = Vec::new();
                let mut header = false;
                for row in rows {
                    let cells: Vec<_> = row.children().filter(|cell| {
                        cell.value().as_element().is_some_and(|cell_el| {
                            matches!(cell_el.name(), "th" | "td")
                        })
                    }).take(12).collect();
                    let spans: Vec<Vec<Span>> = cells.iter()
                        .map(|cell| inline_spans(cell, base))
                        .collect();
                    if spans.iter().all(|cell| cell.iter().all(|span| span.text.trim().is_empty())) {
                        continue;
                    }
                    if table_rows.is_empty() {
                        header = cells.iter().all(|cell| {
                            cell.value().as_element().is_some_and(|cell_el| cell_el.name() == "th")
                        });
                    }
                    table_rows.push(spans);
                    if table_rows.len() >= 200 {
                        break;
                    }
                }
                if !table_rows.is_empty() {
                    out.push(Block::Table { rows: table_rows, header });
                }
            }
            "br" => out.push(Block::Line),
            "img" => {
                let alt = el.attr("alt").unwrap_or("").trim();
                out.push(Block::Image {
                    alt: if alt.is_empty() {
                        "image".to_string()
                    } else {
                        alt.to_string()
                    },
                    src: resolve_image(el, base),
                });
            }
            "tr" => {
                let mut cells = Vec::new();
                for cell in child.children() {
                    let Some(cell_el) = cell.value().as_element() else {
                        continue;
                    };
                    if cell_el.name() == "th" || cell_el.name() == "td" {
                        let text = node_text(&cell);
                        if !text.is_empty() {
                            cells.push(text);
                        }
                    }
                }
                if !cells.is_empty() {
                    out.push(Block::Para(vec![Span {
                        text: cells.join("   |   "),
                        href: None,
                    }]));
                }
            }
            _ => walk_blocks(&child, base, out),
        }
    }
}

fn resolve_image(el: &Element, base: &Url) -> Option<String> {
    let src = el.attr("src").map(str::trim).filter(|src| !src.is_empty());
    let srcset = el.attr("srcset").and_then(|srcset| {
        srcset.split(',').next().and_then(|candidate| candidate.split_whitespace().next())
    });
    let candidates = [src, srcset, el.attr("data-src").map(str::trim)];
    for candidate in candidates.into_iter().flatten() {
        if candidate.is_empty() || candidate.get(..5).is_some_and(|scheme| scheme.eq_ignore_ascii_case("data:")) {
            continue;
        }
        if let Ok(url) = base.join(candidate) {
            return Some(url.to_string());
        }
    }
    None
}

fn inline_spans(node: &NRef<'_>, base: &Url) -> Vec<Span> {
    let mut spans = Vec::new();
    collect_inline(node, base, &mut spans);
    normalize_spans(spans)
}

fn collect_inline(node: &NRef<'_>, base: &Url, out: &mut Vec<Span>) {
    for child in node.children() {
        match child.value().as_element() {
            Some(el) => match el.name() {
                "script" | "style" | "noscript" | "template" | "svg" => {}
                "a" => {
                    let href = resolve_element(el, base);
                    let text = node_text(&child);
                    if !text.is_empty() {
                        out.push(Span { text, href });
                    }
                }
                "br" => out.push(Span {
                    text: "\n".to_string(),
                    href: None,
                }),
                "p" | "div" | "li" | "blockquote" | "tr" | "td" | "th" | "dd" | "dt" => {
                    let gap = || Span { text: " ".to_string(), href: None };
                    out.push(gap());
                    collect_inline(&child, base, out);
                    out.push(gap());
                }
                _ => collect_inline(&child, base, out),
            },
            None => {
                if let Some(text) = child.value().as_text() {
                    if !text.is_empty() {
                        out.push(Span { text: text.to_string(), href: None });
                    }
                }
            }
        }
    }
}

fn node_text(node: &NRef<'_>) -> String {
    fn walk(n: &NRef<'_>, out: &mut String) {
        if let Some(text) = n.value().as_text() {
            out.push_str(text);
        }
        let block = match n.value().as_element().map(|el| el.name()) {
            Some("script" | "style" | "noscript" | "template" | "svg") => return,
            Some("li" | "div" | "p" | "br" | "tr" | "td" | "th" | "dd" | "dt") => true,
            _ => false,
        };
        if block {
            out.push(' ');
        }
        for child in n.children() {
            walk(&child, out);
        }
        if block {
            out.push(' ');
        }
    }
    let mut raw = String::new();
    walk(node, &mut raw);
    raw.split_whitespace().collect::<Vec<_>>().join(" ")
}

fn resolve_element(el: &Element, base: &Url) -> Option<String> {
    let href = el.attr("href")?;
    let href = href.trim();
    let blocked_scheme = href.split_once(':').map(|(scheme, _)|
        ["javascript", "mailto", "tel", "data"].iter().any(|blocked| scheme.eq_ignore_ascii_case(blocked))
    ).unwrap_or(false);
    if href.is_empty() || href.starts_with('#') || blocked_scheme { return None; }
    base.join(href).ok().map(|u| u.to_string())
}

fn element_text(el: &ElementRef) -> String {
    el.text()
        .flat_map(|t| t.split_whitespace())
        .collect::<Vec<_>>()
        .join(" ")
}


/// Collapse runs of whitespace to one space, keeping a single space at either
/// edge so text stays separated from the links around it.
fn collapse_ws(text: &str) -> String {
    let body = text.split_whitespace().collect::<Vec<_>>().join(" ");
    if body.is_empty() {
        return if text.is_empty() { String::new() } else { " ".to_string() };
    }
    let lead = if text.starts_with(char::is_whitespace) { " " } else { "" };
    let trail = if text.ends_with(char::is_whitespace) { " " } else { "" };
    format!("{lead}{body}{trail}")
}

fn normalize_spans(spans: Vec<Span>) -> Vec<Span> {
    let mut out: Vec<Span> = Vec::new();
    for span in spans {
        let mut text = if span.href.is_some() {
            span.text.split_whitespace().collect::<Vec<_>>().join(" ")
        } else {
            collapse_ws(&span.text)
        };
        let ends_with_space = out.last().is_none_or(|last| last.text.ends_with(' '));
        if ends_with_space {
            text = text.trim_start().to_string();
        }
        if text.is_empty() {
            continue;
        }
        if let Some(last) = out.last_mut() {
            if last.href == span.href {
                last.text.push_str(&text);
                continue;
            }
        }
        out.push(Span { text, href: span.href });
    }
    while let Some(last) = out.last_mut() {
        let trimmed = last.text.trim_end().len();
        last.text.truncate(trimmed);
        if !last.text.is_empty() {
            break;
        }
        out.pop();
    }
    out
}

pub fn short_url(url: &str) -> String {
    url.trim_end_matches('/')
        .trim_start_matches("https://")
        .trim_start_matches("http://")
        .to_string()
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn links_keep_surrounding_spaces() {
        let doc = parse_page_html(
            "<p>Rust is a <a href='/x'>language</a>, <b>fast</b> and <a href='/y'>safe</a> .</p>",
            "https://example.com/",
        );
        let Some(Block::Para(spans)) = doc.blocks.first() else {
            panic!("expected a paragraph");
        };
        let text: String = spans.iter().map(|s| s.text.as_str()).collect();
        assert_eq!(text, "Rust is a language, fast and safe .");
        assert_eq!(spans[1].text, "language");
    }

    #[test]
    fn skips_menus_and_inline_styles() {
        let doc = parse_page_html(
            "<main><div class='vector-dropdown'><a href='/fr'>Français</a></div>\
             <table><tr><td><style>.x{}</style><ul><li>A</li><li>B</li></ul></td></tr></table></main>",
            "https://example.com/",
        );
        let text = format!("{:?}", doc.blocks);
        assert!(!text.contains("Français"));
        assert!(!text.contains(".x{}"));
        assert!(text.contains("A B"));
    }

    #[test]
    fn nested_paragraphs_stay_separated() {
        let doc = parse_page_html("<li><p>first</p><p>second</p></li>", "https://example.com/");
        let Some(Block::ListItem(spans)) = doc.blocks.first() else {
            panic!("expected a list item: {:?}", doc.blocks);
        };
        let text: String = spans.iter().map(|s| s.text.as_str()).collect();
        assert_eq!(text, "first second");
    }

    #[test]
    fn main_landmark_wins_and_article_lists_stay_whole() {
        let doc = parse_page_html(
            "<article><p>teaser</p></article><main><p>body</p></main>",
            "https://example.com/",
        );
        let text = format!("{:?}", doc.blocks);
        assert!(text.contains("body") && !text.contains("teaser"));

        let doc = parse_page_html(
            "<article><p>visible</p></article><main hidden><p>secret</p></main>",
            "https://example.com/",
        );
        let text = format!("{:?}", doc.blocks);
        assert!(text.contains("visible") && !text.contains("secret"));

        let doc = parse_page_html(
            "<div><p>story</p></div><aside><article class='sidebar'><p>teaser</p></article></aside>",
            "https://example.com/",
        );
        let text = format!("{:?}", doc.blocks);
        assert!(text.contains("story") && !text.contains("teaser"), "{text}");

        let doc = parse_page_html(
            "<html class='vector-toc-available'><body><div class='page-container'><main><p>wiki</p></main></div></body></html>",
            "https://example.com/",
        );
        assert!(format!("{:?}", doc.blocks).contains("wiki"));

        let doc = parse_page_html(
            "<div class='sidebar-layout'><main><p>docs</p></main><div class='sidebar'>links</div></div>",
            "https://example.com/",
        );
        let text = format!("{:?}", doc.blocks);
        assert!(text.contains("docs") && !text.contains("links"), "{text}");

        let doc = parse_page_html(
            "<main><article class='cookie-policy'><p>terms</p></article></main>",
            "https://example.com/",
        );
        assert!(format!("{:?}", doc.blocks).contains("terms"));

        for html in [
            "<article class='cookie-banner'><p>cookies</p></article><p>body text</p>",
            "<div class='sidebar'><article><p>teaser</p></article></div><p>body text</p>",
        ] {
            let doc = parse_page_html(html, "https://example.com/");
            assert!(format!("{:?}", doc.blocks).contains("body text"), "{html}");
        }

        let doc = parse_page_html(
            "<main class='cookie-policy'><p>policy</p></main>",
            "https://example.com/",
        );
        assert!(format!("{:?}", doc.blocks).contains("policy"));

        let doc = parse_page_html(
            "<article><p>one</p></article><article><p>two</p></article>",
            "https://example.com/",
        );
        let text = format!("{:?}", doc.blocks);
        assert!(text.contains("one") && text.contains("two"));
    }

    #[test]
    fn image_urls_resolve_and_data_uris_are_skipped() {
        let doc = parse_page_html(
            "<img src='/a.png' alt='A'><img src='data:image/gif;base64,AA=='><img srcset='/first.png 1x, /second.png 2x'><img data-src='/lazy.png'>",
            "https://example.com/x",
        );
        assert!(matches!(
            &doc.blocks[0],
            Block::Image { src: Some(src), alt } if src == "https://example.com/a.png" && alt == "A"
        ));
        assert!(matches!(&doc.blocks[1], Block::Image { src: None, .. }));
        assert!(matches!(
            &doc.blocks[2],
            Block::Image { src: Some(src), .. } if src == "https://example.com/first.png"
        ));
        assert!(matches!(
            &doc.blocks[3],
            Block::Image { src: Some(src), .. } if src == "https://example.com/lazy.png"
        ));
    }

    #[test]
    fn linked_images_are_kept() {
        let doc = parse_page_html(
            "<figure><a href='/file'><img src='//upload.example.org/a.jpg' alt='Photo'></a></figure>",
            "https://example.com/",
        );
        assert!(matches!(
            doc.blocks.first(),
            Some(Block::Image { src: Some(src), .. }) if src == "https://upload.example.org/a.jpg"
        ), "{:?}", doc.blocks);
    }

    #[test]
    fn semantic_tables_keep_headers_and_bound_cells() {
        let doc = parse_page_html(
            "<table><thead><tr><th>Name</th><th>Type</th></tr></thead><tbody><tr><td>Rust</td><td>Systems</td></tr></tbody></table>",
            "https://example.com/",
        );
        let table = doc.blocks.iter().find_map(|block| match block {
            Block::Table { rows, header } => Some((rows, header)),
            _ => None,
        }).expect("semantic table");
        assert!(*table.1);
        assert_eq!(table.0.len(), 2);
        assert!(table.0.iter().all(|row| row.len() == 2));
    }

    #[test]
    fn nested_and_single_column_tables_are_layouts() {
        let nested = parse_page_html(
            "<table><tr><td>Outer<table><tr><td>Inner</td><td>text</td></tr></table></td></tr></table>",
            "https://example.com/",
        );
        assert!(!nested.blocks.iter().any(|block| matches!(block, Block::Table { .. })));
        assert!(format!("{:?}", nested.blocks).contains("Inner"));

        let single = parse_page_html(
            "<table><tr><td>One</td></tr><tr><td>Two</td></tr></table>",
            "https://example.com/",
        );
        assert!(!single.blocks.iter().any(|block| matches!(block, Block::Table { .. })));
    }
}
