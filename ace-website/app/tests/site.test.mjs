import test from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

const routes = [
  '',
  'about',
  'download',
  'release-notes',
  'donate',
  'guide',
  'support',
  'roadmap',
  'cloud',
  'mods',
  'privacy-policy',
  'search',
  'news',
  'themes',
  'extensions',
  'developers',
  'brand',
  'compare',
  'status',
  'security',
  'account',
];
const read = (...parts) => readFileSync(join('dist', ...parts), 'utf8');

for (const lang of ['fr', 'en', 'es', 'de', 'pt', 'ar']) {
  const prefix = lang === 'fr' ? '' : lang;
  for (const route of routes) {
    test(lang + ' /' + route + ' has metadata and valid local links', () => {
      const html = read(prefix, route, 'index.html');
      assert.ok(html.includes('<html lang="' + lang + '"'));
      assert.ok(html.includes('dir="' + (lang === 'ar' ? 'rtl' : 'ltr') + '"'));
      assert.equal(html.match(/hreflang=/g)?.length, 7);
      assert.match(html, /<link rel="canonical" href="https:\/\//);
      assert.match(html, /<title>[^<]+<\/title>/);
      assert.match(html, /<meta name="description" content="[^"]+"/);
      assert.equal(html.match(/<h1\b/g)?.length, 1);
      const mobile = html.match(/<a class="mobile-download" href="([^"]+)"/)?.[1];
      assert.equal(mobile, lang === 'fr' ? '/download/' : '/' + lang + '/download/');
      assert.doesNotMatch(html, /\bZen Browser\b/i);
      const names = html.match(/<span class="ace-name"[^>]*>.*?<\/span>\s*<\/span>/gs) || [];
      assert.equal(names.length, route === '' || route === 'download' ? 3 : 2);
      for (const name of names) {
        assert.match(name, /aria-label="ACE"/);
        assert.match(name, /<img[^>]+src="\/ace.svg"/);
        assert.equal(name.replace(/<[^>]*>/g, '').trim(), 'CE');
      }
      assert.doesNotMatch(html, /CE<\/span>\s*<\/span>\s*ACE/);
      for (const [, link] of html.matchAll(/\s(?:href|src)="(\/[^"]*)"/g)) {
        const { pathname } = new URL(link, 'https://example.org');
        const target = join(
          'dist',
          decodeURIComponent(pathname),
          pathname.endsWith('/') ? 'index.html' : '',
        );
        assert.ok(existsSync(target), 'Missing ' + target);
      }
    });
  }

  test(lang + ' offers verified downloads', () => {
    const home = read(prefix, 'index.html');
    const download = read(prefix, 'download', 'index.html');
    const installer = home.match(/href="\/downloads\/(ACE-[\d.]+-x64\.msi)"/)?.[1];
    assert.ok(installer);
    const hashes = new Map(
      read('downloads', 'SHA256.txt')
        .trim()
        .split(/\r?\n/)
        .map((line) => {
          const [hash, name] = line.trim().split(/\s+/);
          return [name, hash.toLowerCase()];
        }),
    );
    assert.ok(download.includes('href="/downloads/SHA256.txt"'));
    for (const name of [installer, 'ACE.exe']) {
      assert.ok(download.includes('href="/downloads/' + name + '"'));
      const data = readFileSync(join('dist', 'downloads', name));
      assert.equal(createHash('sha256').update(data).digest('hex'), hashes.get(name));
    }
  });
}

test('Aurora and Infinity keep separate release notes and installers', () => {
  for (const prefix of ['', 'en']) {
    const notes = read(prefix, 'release-notes', 'index.html');
    assert.match(notes, /ACE 5\.0\.0 · Everywhere/);
    assert.match(notes, /ACE 4\.0\.0 · Aurora/);
    assert.match(notes, /ACE 3\.0\.0 · Infinity/);
    const downloads = read(prefix, 'download', 'index.html');
    assert.match(downloads, /ACE-5\.0\.0-x64\.msi/);
    for (const name of ['iPhone', 'iPad', 'Android', 'Apple Silicon', 'mobile.yml', 'aurora.yml'])
      assert.ok(downloads.includes(name));
    assert.match(downloads, /ACE-4\.0\.0-x64\.msi/);
    assert.match(downloads, /ACE-3\.0\.0-x64\.msi/);
  }
});
