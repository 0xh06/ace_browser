// Fetching a page and turning its HTML into blocks of text the interface can draw.
use crate::mechanics as m;
use ego_tree::NodeRef;
use scraper::node::{Element, Node};
use scraper::{ElementRef, Html};

/// A pointer into the parsed document's tree.
type NRef<'a> = NodeRef<'a, Node>;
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
    Image { alt: String },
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

pub fn fetch(url: &str) -> Result<PageDoc, String> {
    let client = reqwest::blocking::Client::builder()
        .user_agent(concat!("ACE/", env!("CARGO_PKG_VERSION")))
        .timeout(Duration::from_secs(25))
        .redirect(reqwest::redirect::Policy::limited(5))
        .build()
        .map_err(|e| format!("Could not start the browser engine: {e}"))?;

    let response = client.get(url).send().map_err(|e| {
        if e.is_timeout() {
            "This page is taking too long to respond.".to_string()
        } else if e.is_builder() {
            format!("Invalid address: {url}")
        } else {
            format!("Unable to load this page: {e}")
        }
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
        return Err(format!(
            "The server answered with an error (HTTP {status})."
        ));
    }

    use std::io::Read;
    let mut bytes = Vec::new();
    response
        .take(MAX_BYTES as u64 + 1)
        .read_to_end(&mut bytes)
        .map_err(|e| {
            if e.kind() == std::io::ErrorKind::TimedOut {
                "This page is taking too long to respond.".to_string()
            } else {
                format!("Could not read the page: {e}")
            }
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

pub fn is_search_url(url: &str) -> bool {
    url.contains("duckduckgo.com")
        || url.contains("html.duckduckgo.com")
        || url.contains("lite.duckduckgo.com")
        || url.contains("google.com/search")
        || url.contains("bing.com/search")
}

pub fn parse_page_html(html: &str, base: &str) -> PageDoc {
    parse_html(html, base)
}

fn parse_html(html: &str, base: &str) -> PageDoc {
    let document = Html::parse_document(html);
    let base_url = Url::parse(base)
        .ok()
        .or_else(|| Url::parse("https://localhost/").ok());
    let Some(base_url) = base_url else {
        return PageDoc {
            url: base.to_string(),
            final_url: base.to_string(),
            title: short_url(base),
            ..Default::default()
        };
    };
    let title = scraper::Selector::parse("title")
        .ok()
        .and_then(|selector| document.select(&selector).next().map(|e| element_text(&e)))
        .unwrap_or_default();

    if is_search_url(base) {
        if let Some(results) = parse_search_results(&document, &base_url) {
            if !results.is_empty() {
                return PageDoc {
                    url: base.to_string(),
                    final_url: base.to_string(),
                    title: if title.is_empty() {
                        "Search".to_string()
                    } else {
                        title
                    },
                    search: Some(results),
                    ..Default::default()
                };
            }
        }
    }

    let root = document.tree.root();

    let mut blocks = Vec::new();
    walk_blocks(&root, &base_url, &mut blocks);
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

fn parse_search_results(document: &Html, base_url: &Url) -> Option<Vec<SearchResult>> {
    let result_sel = scraper::Selector::parse(".result, .MjjYud, li.b_algo").ok()?;
    let link_sel = scraper::Selector::parse(".result__a, .result-link, h3 a").ok()?;
    let snippet_sel = scraper::Selector::parse(
        ".result__snippet, .result__snippet .lang, .b_caption p, .description, .VwiC3b, .IsZvec",
    )
    .ok()?;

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

fn walk_blocks(node: &NRef<'_>, base: &Url, out: &mut Vec<Block>) {
    for child in node.children() {
        if out.len() >= MAX_BLOCKS {
            break;
        }
        let Some(el) = child.value().as_element() else {
            if let Some(text) = child.value().as_text() {
                let text = text.trim();
                if !text.is_empty() {
                    out.push(Block::Para(vec![Span {
                        text: text.into(),
                        href: None,
                    }]));
                }
            }
            continue;
        };
        let name = el.name();
        match name {
            "script" | "style" | "noscript" | "template" | "svg" | "head" | "link" | "meta"
            | "iframe" | "canvas" | "object" | "embed" => continue,
            "a" => {
                let href = resolve_element(el, base);
                let text = node_text(&child);
                if !text.is_empty() {
                    out.push(Block::Para(vec![Span { text, href }]));
                }
            }
            "h1" | "h2" | "h3" | "h4" | "h5" | "h6" => {
                let level = name
                    .get(1..)
                    .and_then(|s| s.parse::<u8>().ok())
                    .unwrap_or(2);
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
            "br" => out.push(Block::Line),
            "img" => {
                let alt = el.attr("alt").unwrap_or("").trim();
                out.push(Block::Image {
                    alt: if alt.is_empty() {
                        "image".to_string()
                    } else {
                        alt.to_string()
                    },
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
                _ => collect_inline(&child, base, out),
            },
            None => {
                if child.value().is_text() {
                    let text = node_text(&child);
                    if !text.is_empty() {
                        out.push(Span { text, href: None });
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
        for child in n.children() {
            walk(&child, out);
        }
    }
    let mut raw = String::new();
    walk(node, &mut raw);
    raw.split_whitespace().collect::<Vec<_>>().join(" ")
}

fn resolve_element(el: &Element, base: &Url) -> Option<String> {
    let href = el.attr("href")?;
    let href = href.trim();
    let blocked_scheme = href
        .split_once(':')
        .map(|(scheme, _)| {
            ["javascript", "mailto", "tel", "data"]
                .iter()
                .any(|blocked| scheme.eq_ignore_ascii_case(blocked))
        })
        .unwrap_or(false);
    if href.is_empty() || href.starts_with('#') || blocked_scheme {
        return None;
    }
    base.join(href).ok().map(|u| u.to_string())
}

fn element_text(el: &ElementRef) -> String {
    el.text()
        .flat_map(|t| t.split_whitespace())
        .collect::<Vec<_>>()
        .join(" ")
}

fn normalize_spans(spans: Vec<Span>) -> Vec<Span> {
    let mut out: Vec<Span> = Vec::new();
    for span in spans {
        let text = span
            .text
            .replace('\n', " ")
            .split_whitespace()
            .collect::<Vec<_>>()
            .join(" ");
        if text.is_empty() {
            continue;
        }
        if let Some(last) = out.last_mut() {
            if last.href == span.href {
                last.text.push(' ');
                last.text.push_str(&text);
                continue;
            }
        }
        out.push(Span {
            text,
            href: span.href,
        });
    }
    out
}

pub fn short_url(url: &str) -> String {
    url.trim_end_matches('/')
        .trim_start_matches("https://")
        .trim_start_matches("http://")
        .to_string()
}
