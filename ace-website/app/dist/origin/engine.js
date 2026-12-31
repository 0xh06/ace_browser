// Shared by ACE's native shell and the static site. No network or storage.
const OriginSearch = (() => {
  const fold = (value) =>
    String(value)
      .normalize('NFKD')
      .toLowerCase()
      .replace(/\p{M}/gu, '')
      .replace(/ـ/g, '')
      .replace(/[^\p{L}\p{N}+#]+/gu, ' ')
      .trim();
  const pages = originRecords.map(([kind, title, url, description, lang]) => ({
    kind,
    title,
    url,
    description,
    lang,
    host: new URL(url).hostname,
    heading: fold(title),
    domain: fold(new URL(url).hostname),
    text: fold(description),
  }));
  function find(input, { language = 'fr', category = 'all', limit = 30 } = {}) {
    let domain = '';
    const phrase = fold(
      input.slice(0, 500).replace(/(?:^|\s)site:([a-z0-9.-]+)/i, (_, host) => {
        domain = host.toLowerCase();
        return ' ';
      }),
    );
    if (!phrase && !domain && category === 'all') return [];
    const terms = [...new Set(phrase.split(' ').filter(Boolean))].slice(0, 12);
    const ranked = [];
    for (const p of pages) {
      if (category !== 'all' && p.kind !== category) continue;
      if (domain && p.host !== domain && !p.host.endsWith('.' + domain)) continue;
      let score = 0,
        matched = true;
      for (const t of terms) {
        const weight = p.heading.split(' ').includes(t)
          ? 15
          : p.heading.startsWith(t)
            ? 11
            : p.heading.includes(t)
              ? 8
              : p.domain.includes(t)
                ? 5
                : p.text.includes(t)
                  ? 3
                  : 0;
        if (!weight) {
          matched = false;
          break;
        }
        score += weight;
      }
      if (!matched) continue;
      if (p.heading === phrase) score += 50;
      if (p.lang === language) score += 8;
      ranked.push({ page: p, score });
    }
    const seen = new Set();
    return ranked
      .sort((a, b) => b.score - a.score || a.page.heading.localeCompare(b.page.heading, language))
      .filter(({ page: p }) => {
        const key =
          p.kind === 'ace' ? new URL(p.url).pathname.replace(/^\/(ar|es|de|en|pt)\//, '/') : p.url;
        if (seen.has(key)) return false;
        seen.add(key);
        return true;
      })
      .slice(0, limit)
      .map((r) => r.page);
  }
  // Arithmetic only. Expressions are parsed, never executed as code.
  function calculate(value) {
    if (value.length > 90 || !/^[-+*/().\d,\s×÷]+$/.test(value) || !/[+*/×÷-]/.test(value)) return;
    const text = value.replaceAll(',', '.').replaceAll('×', '*').replaceAll('÷', '/').trim();
    let i = 0;
    function take(c) {
      while (text[i] === ' ') i++;
      if (text[i] !== c) return false;
      i++;
      return true;
    }
    function factor() {
      if (take('-')) return -factor();
      if (take('(')) {
        const n = sum();
        return take(')') ? n : NaN;
      }
      const m = text.slice(i).match(/^(?:\d+\.?\d*|\.\d+)/);
      if (!m) return NaN;
      i += m[0].length;
      return Number(m[0]);
    }
    function product() {
      let n = factor();
      while (true) {
        if (take('*')) n *= factor();
        else if (take('/')) n /= factor();
        else return n;
      }
    }
    function sum() {
      let n = product();
      while (true) {
        if (take('+')) n += product();
        else if (take('-')) n -= product();
        else return n;
      }
    }
    const n = sum();
    if (i === text.length && Number.isFinite(n)) return Number(n.toPrecision(14));
  }
  return { find, calculate, count: pages.length };
})();
