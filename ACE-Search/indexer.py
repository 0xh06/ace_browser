"""Build a private SQLite FTS5 index and an optional portable ACE catalog."""
import argparse
import ipaddress
import json
from collections import deque
from html.parser import HTMLParser
from pathlib import Path
import socket
import sqlite3
import time
from urllib.error import HTTPError
from urllib.parse import urljoin, urlsplit, urldefrag
from urllib.request import build_opener, HTTPRedirectHandler, Request

HERE = Path(__file__).resolve().parent
SITE = "https://ace-browser-rho.vercel.app/"
AGENT = "ACEOrigin"
LIMIT = 1024 * 1024


class Metadata(HTMLParser):
    def __init__(self):
        super().__init__()
        self.title = self.description = self.lang = ""
        self.in_title = self.block = self.nofollow = False
        self.links = []

    def handle_starttag(self, tag, attrs):
        a = {k: v or "" for k, v in attrs}
        if tag == "html":
            self.lang = a.get("lang", "")[:10]
        if tag == "title":
            self.in_title = True
        if tag == "meta":
            name = a.get("name", "").lower()
            value = a.get("content", "")
            if name == "description":
                self.description = value
            if name in ("robots", AGENT.lower()):
                self.directives(value)
        if tag == "a" and a.get("href") and "nofollow" not in a.get("rel", "").lower():
            self.links.append(a["href"])

    def directives(self, value):
        s = value.lower().replace(",", " ").split()
        self.block |= any(x in s for x in ("none", "noindex", "nosnippet"))
        self.nofollow |= "none" in s or "nofollow" in s

    def handle_endtag(self, tag):
        if tag == "title":
            self.in_title = False

    def handle_data(self, data):
        if self.in_title:
            self.title += data


class StopRedirect(HTTPRedirectHandler):
    def redirect_request(self, *args):
        return None


def fetch(url):
    # CLI only. Never accept targets from the public search input.
    host = urlsplit(url).hostname
    for info in socket.getaddrinfo(host, 443):
        if not ipaddress.ip_address(info[4][0]).is_global:
            raise ValueError("non-public address")
    req = Request(url, headers={"User-Agent": AGENT + "/1.0 (+" + SITE + ")"})
    with build_opener(StopRedirect()).open(req, timeout=8) as r:
        data = r.read(LIMIT + 1)
        if len(data) > LIMIT or r.status != 200:
            raise ValueError("incomplete or oversized response")
        return data.decode(r.headers.get_content_charset() or "utf-8", "replace"), r.headers


def crawl(seed, limit, get=fetch, sleep=time.sleep):
    from protego import Protego
    parts = urlsplit(seed)
    if (parts.scheme != "https" or not parts.hostname or parts.netloc != parts.hostname
            or parts.query or parts.fragment or "\\" in seed):
        raise ValueError("expected a plain HTTPS URL on port 443")
    origin = "https://" + parts.hostname
    try:
        rules, _ = get(origin + "/robots.txt")
    except HTTPError as e:
        if e.code != 404:
            raise
        rules = ""
    robots = Protego.parse(rules)
    delay = max(1.0, robots.crawl_delay(AGENT) or 0)
    rate = robots.request_rate(AGENT)
    if rate:
        delay = max(delay, rate.seconds / rate.requests)
    todo, seen = deque([seed]), {seed}
    for _ in range(limit):
        if not todo:
            break
        url = todo.popleft()
        if not robots.can_fetch(url, AGENT):
            continue
        sleep(delay)
        try:
            text, headers = get(url)
        except (OSError, ValueError, LookupError):
            continue
        if headers.get_content_type() != "text/html":
            continue
        page = Metadata()
        page.feed(text)
        for value in headers.get_all("X-Robots-Tag", []):
            page.directives(value)
        if not page.block and page.title.strip():
            yield ("web", page.title, url, page.description, page.lang)
        if page.nofollow:
            continue
        for href in page.links:
            if len(seen) >= 5 * limit:
                break
            link = urldefrag(urljoin(url, href))[0]
            if (link.startswith(origin + "/") and link not in seen and len(link) <= 1024
                    and link.isascii() and "?" not in link and "\\" not in link):
                todo.append(link)
                seen.add(link)


def bundled(dist):
    for line in (HERE / "directory.tsv").read_text(encoding="utf8").splitlines():
        if line:
            kind, title, url, description = line.split("|")
            yield (kind, title, url, description, "")
    for path in sorted(dist.rglob("index.html")):
        rel = path.relative_to(dist).as_posix()[:-10]
        if rel.endswith("search/"):
            continue
        page = Metadata()
        page.feed(path.read_text(encoding="utf8"))
        if page.title and not page.block:
            yield ("ace", page.title, SITE + rel, page.description, page.lang)


def index(db, rows):
    db.execute("""CREATE VIRTUAL TABLE IF NOT EXISTS pages USING fts5(
        kind UNINDEXED,title,url,description,lang UNINDEXED,
        tokenize='unicode61 remove_diacritics 2')""")
    db.execute("DELETE FROM pages")
    seen = set()
    for kind, title, url, description, lang in rows:
        if url in seen or not url.startswith("https://"):
            continue
        seen.add(url)
        db.execute("INSERT INTO pages VALUES(?,?,?,?,?)",
                   (kind, " ".join(title.split())[:130], url,
                    " ".join(description.split())[:280], lang))


def search(db, query):
    terms = ['"' + x.replace('"', '""') + '"*' for x in query.split()[:12]]
    if not terms:
        return []
    return db.execute("""SELECT title,url,description FROM pages
        WHERE pages MATCH ? ORDER BY bm25(pages,0,8,2,1,0) LIMIT 20""",
                      (" AND ".join(terms),)).fetchall()


def export(db, dest):
    records = db.execute("SELECT * FROM pages ORDER BY url").fetchall()
    data = json.dumps(records, ensure_ascii=True, separators=(",", ":"))
    # Also embedded in the Windows UI. Keep imported metadata inert.
    data = data.replace("<", r"\u003c").replace("/", r"\/")
    dest.write_text("const originRecords=" + data + ";\n", encoding="utf8")
    print(len(records), "documents")


def main():
    cli = argparse.ArgumentParser()
    cli.add_argument("--db", type=Path, default=HERE / "origin.sqlite")
    cli.add_argument("--build", type=Path, metavar="ASTRO_DIST")
    cli.add_argument("--allow", action="append", default=[], metavar="AUTHORIZED_SEED")
    cli.add_argument("--limit", type=int, default=10, choices=range(1, 101), metavar="1..100")
    cli.add_argument("--export", type=Path)
    cli.add_argument("--query")
    args = cli.parse_args()
    with sqlite3.connect(args.db) as db:
        if args.build:
            if not (args.build / "index.html").is_file():
                cli.error("build the site first")
            rows = list(bundled(args.build))
            for url in args.allow:
                rows.extend(crawl(url, args.limit))
            index(db, rows)
        if args.export:
            export(db, args.export)
        if args.query:
            for title, url, desc in search(db, args.query):
                print(title, url, desc, sep="\n")


if __name__ == "__main__":
    main()
