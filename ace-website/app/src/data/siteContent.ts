import { createHash, createPublicKey, verify } from 'node:crypto';
import { readFileSync, readdirSync } from 'node:fs';
import publicPoint from './update-public.txt?raw';

export const repo = 'https://github.com/0xh06/ace_browser';
import { locales, words, translate, type Language } from './words';
export { locales, type Language };
export const sections = [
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
] as const;
export const routes = [
  '',
  'download',
  'about',
  'release-notes',
  'privacy-policy',
  'guide',
  'support',
  'roadmap',
  'cloud',
  'mods',
  'donate',
  ...sections,
] as const;
export type Route = (typeof routes)[number];

export function locale(lang: Language) {
  const t = (fr: string, en: string) => (lang === 'fr' ? fr : en);
  const path = (slug = '', language = lang) =>
    (language === 'fr' ? '/' : '/' + language + '/') + (slug ? slug + '/' : '');
  return { t, path, w: words(lang), tr: (row: string) => translate(lang, row) };
}

// Only publish files listed in the distribution manifest and matching its checksums.
const directory = new URL('../../public/downloads/', import.meta.url);
const point = Buffer.from(publicPoint.trim(), 'base64');
const key = createPublicKey({
  format: 'jwk',
  key: {
    kty: 'EC',
    crv: 'P-256',
    x: point.subarray(1, 33).toString('base64url'),
    y: point.subarray(33).toString('base64url'),
  },
});
const envelope = JSON.parse(readFileSync(new URL('update.json', directory), 'utf8'));
const payload = Buffer.from(envelope.payload, 'base64');
if (
  !verify(
    'sha256',
    payload,
    { key, dsaEncoding: 'ieee-p1363' },
    Buffer.from(envelope.signature, 'base64'),
  )
) {
  throw new Error('Invalid ACE update signature');
}
const release = JSON.parse(payload.toString('utf8'));
const manifest = readFileSync(new URL('SHA256.txt', directory), 'utf8').trim().split(/\r?\n/);
const installers = readdirSync(directory)
  .map((name) => name.match(/^ACE-(\d+\.\d+\.\d+)-x64\.msi$/))
  .filter((m) => m && manifest.some((row) => row.endsWith(' ' + m[0])))
  .sort((a, b) => b![1].localeCompare(a![1], 'en', { numeric: true }));
if (!installers[0]) throw new Error('Missing ACE x64 installer in SHA256.txt');
export const archives = installers.slice(1).map((m) => m![1]);
export const version = installers[0][1];
if (release.product !== 'ace-windows-x64-v1' || release.version !== version) {
  throw new Error('Wrong signed ACE release');
}
function artifact(name: string) {
  const data = readFileSync(new URL(name, directory));
  const sha = createHash('sha256').update(data).digest('hex');
  const signed = name.endsWith('.msi') ? release.msi : release.exe;
  if (signed.sha256 !== sha || signed.size !== data.length) throw new Error('Unsigned artifact ' + name);
  if (
    !manifest.some((line) => {
      const [hash, file] = line.trim().split(/\s+/);
      return name === file && hash.toLowerCase() === sha;
    })
  )
    throw new Error('Checksum mismatch for ' + name);
  return { url: '/downloads/' + name, bytes: data.length };
}
export const installer = artifact(installers[0][0]);
export const portable = artifact('ACE.exe');
