import sqlite3
from email.message import Message
from pathlib import Path
from tempfile import TemporaryDirectory
import unittest
from indexer import crawl, export, index, search


class IndexTest(unittest.TestCase):
    def test_crawl(self):
        seen = []
        delays = []

        def get(url):
            seen.append(url)
            headers = Message()
            headers["Content-Type"] = "text/html"
            if url.endswith("robots.txt"):
                return "User-agent: *\nDisallow: /private*\nCrawl-delay: 2", headers
            if url.endswith("other"):
                headers["X-Robots-Tag"] = "noindex, nofollow"
                return '<title>Private</title><a href="/blocked">hidden</a>', headers
            return """<title>Example</title><a href="/private/test">No</a>
                <a href="https://elsewhere.invalid/">No</a>
                <a href="/other">Yes</a><a href="/other#top">Duplicate</a>
                <a rel="nofollow" href="/excluded">No</a>""", headers

        pages = list(crawl("https://example.org/", 10, get, delays.append))
        self.assertEqual(len(pages), 1)
        self.assertEqual(seen, ["https://example.org/robots.txt", "https://example.org/",
                                "https://example.org/other"])
        self.assertEqual(delays, [2, 2])

    def test_fail_closed(self):
        def broken(url):
            raise TimeoutError()
        with self.assertRaises(TimeoutError):
            list(crawl("https://example.org/", 3, broken))
        with self.assertRaises(ValueError):
            list(crawl("http://localhost/", 3, broken))

    def test_export(self):
        with sqlite3.connect(":memory:") as db, TemporaryDirectory() as tmp:
            entry = ("web", "Météo", "https://example.org/", "</script>", "fr")
            index(db, [entry, entry])
            self.assertEqual(len(search(db, "meteo")), 1)
            self.assertEqual(search(db, '" OR *'), [])
            target = Path(tmp) / "catalog.js"
            export(db, target)
            self.assertNotIn("<", target.read_text())


if __name__ == "__main__":
    unittest.main()
