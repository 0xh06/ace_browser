import { createHash } from 'node:crypto';
import { readFileSync, readdirSync } from 'node:fs';

export const repo = 'https://github.com/0xh06/ace_browser';
export const routes = ['', 'download', 'about', 'release-notes', 'privacy-policy', 'mods', 'donate'] as const;
export type Route = (typeof routes)[number];
export type Language = 'fr' | 'en';
export function locale(lang: Language) {
  const t = (fr: string, en: string) => (lang === 'fr' ? fr : en);
  const path = (slug = '', language = lang) => (language === 'fr' ? '/' : '/en/') + (slug ? slug + '/' : '');
  return { t, path };
}

// Only publish files listed in the distribution manifest and matching its checksums.
const directory = new URL('../../public/downloads/', import.meta.url);
const manifest = readFileSync(new URL('SHA256.txt', directory), 'utf8').trim().split(/\r?\n/);
const installers = readdirSync(directory)
  .map((name) => name.match(/^ACE-(\d+\.\d+\.\d+)-x64\.msi$/))
  .filter((m) => m && manifest.some((row) => row.endsWith(' ' + m[0])))
  .sort((a, b) => b![1].localeCompare(a![1], 'en', { numeric: true }));
if (!installers[0]) throw new Error('Missing ACE x64 installer in SHA256.txt');
export const version = installers[0][1];
function artifact(name: string) {
  const data = readFileSync(new URL(name, directory));
  const sha = createHash('sha256').update(data).digest('hex');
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
