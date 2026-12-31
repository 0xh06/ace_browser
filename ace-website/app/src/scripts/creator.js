import { zipSync, strToU8 } from 'fflate';
async function start() {
  const $ = (id) => document.getElementById(id);
  const frame = document.querySelector('iframe');
  const sdk = await fetch('/creator/sdk.js').then((r) => r.text());
  const key = 'ace-creator-projects';
  let current = 'html',
    serial = 0,
    started = 0;
  let source = {
    html: '<main>\n  <small>01 / TEMPS POUR SOI</small>\n  <h1>Ma pause</h1>\n  <p>Une minute pour respirer.</p>\n  <strong id="time">01:00</strong>\n  <button id="go">Commencer</button>\n</main>',
    css: 'body{margin:0;padding:32px;background:#fff6e6;font:18px system-ui;color:#16283c}main{max-width:450px;margin:10vh auto}h1{font:italic 3em Georgia;margin:16px 0}strong{display:block;font-size:3.5em;letter-spacing:-.06em;margin:28px 0}small{letter-spacing:.14em;font-size:12px}button{background:var(--accent);color:white;border:0;padding:14px 22px;border-radius:28px;font-size:16px;cursor:pointer}',
    js: 'let timer;\nACE.on("go","click",()=>{\n clearInterval(timer);\n let n=60;\n ACE.text("time","01:00");\n timer=setInterval(()=>{\n  ACE.text("time","00:"+String(--n).padStart(2,"0"));\n  if(!n)clearInterval(timer);\n },1000);\n});',
  };
  function log(line) {
    $('log').textContent = (line + '\n' + $('log').textContent).slice(0, 3000);
  }
  function tab(id) {
    current = id;
    $('code').value = source[id];
    document
      .querySelectorAll('[data-tab]')
      .forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.tab === id)));
  }
  function valid(raw) {
    if (
      raw.schema !== 'ace.creator/1' ||
      !['app', 'extension', 'widget'].includes(raw.format) ||
      !/^#[a-f0-9]{6}$/i.test(raw.color) ||
      typeof raw.name !== 'string' ||
      !raw.name.trim() ||
      raw.name.length > 48
    )
      throw Error('Nom ou format invalide');
    if (
      raw.tip &&
      (!/^https:\/\//.test(raw.tip) || new URL(raw.tip).username || new URL(raw.tip).password)
    )
      throw Error('Lien HTTPS simple attendu.');
    for (const k of ['html', 'js', 'css'])
      if (typeof raw.source?.[k] !== 'string') throw Error('Source manquante');
    if (strToU8(JSON.stringify(raw)).length > 42000) throw Error('Limite de 42 Ko par projet.');
    return raw;
  }
  function project() {
    return valid({
      schema: 'ace.creator/1',
      name: $('name').value.trim(),
      format: $('format').value,
      color: $('color').value,
      tip: $('tip').value.trim(),
      source,
    });
  }
  function open(p) {
    valid(p);
    source = { html: p.source.html, css: p.source.css, js: p.source.js };
    for (const k of ['name', 'color', 'format', 'tip']) $(k).value = p[k] || '';
    $('support').hidden = !p.tip;
    $('support').href = p.tip || '';
    $('support').textContent = p.tip ? 'Soutenir sur ' + new URL(p.tip).hostname + ' ↗' : '';
    frame.srcdoc = '';
    tab('html');
    log('Vérifie le code avant de cliquer sur Exécuter.');
  }
  function projects() {
    return JSON.parse(localStorage.getItem(key) || '[]');
  }
  function menu() {
    $('projects').replaceChildren(
      new Option('Mes projets…', ''),
      ...projects().map((p, i) => new Option(p.name, String(i))),
    );
  }
  function save() {
    const p = project(),
      saved = projects().filter((x) => x.name !== p.name);
    if (saved.length >= 25) throw Error('Limite locale de 25 projets.');
    localStorage.setItem(key, JSON.stringify([p, ...saved]));
    menu();
    $('projects').value = '0';
    log('Copie locale enregistrée.');
  }
  const css = () => ':root{--accent:' + $('color').value + '}\n' + source.css;
  function run() {
    project();
    started = performance.now();
    const policy =
      "default-src 'none'; img-src data:; style-src 'unsafe-inline'; script-src 'unsafe-inline'; form-action 'none'; base-uri 'none';";
    const script = (code) => '<script>' + code.replace(/<\/script/gi, '<\\/script') + '</script>';
    const audit = () => {
      const count = (q) => document.querySelectorAll(q).length;
      ACE.log(
        'Audit indicatif • ' +
          count('*') +
          ' éléments • ' +
          count('img:not([alt])') +
          ' images sans alt • ' +
          count('button:empty:not([aria-label])') +
          ' boutons vides sans libellé • ' +
          count('h1') +
          ' titre(s) h1',
      );
    };
    frame.srcdoc =
      '<!doctype html><html lang="fr"><head><meta charset="utf-8"><meta http-equiv="Content-Security-Policy" content="' +
      policy +
      '"><style>' +
      css() +
      '</style></head><body>' +
      script(sdk + '\nwindow.onerror=m=>ACE.log(m);') +
      source.html +
      script(source.js) +
      script('(' + audit.toString() + ')()') +
      '</body></html>';
  }
  frame.onload = () => {
    if (started) {
      log('Aperçu chargé en ' + Math.round(performance.now() - started) + ' ms');
      started = 0;
    }
  };
  window.addEventListener('message', (e) => {
    if (e.source === frame.contentWindow && typeof e.data?.aceLog === 'string')
      log(e.data.aceLog.slice(0, 800));
  });
  function download(file, data) {
    const a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob([data]));
    a.download = file;
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 20000);
  }
  function pack() {
    const p = project();
    const files = {
      'index.html': strToU8(
        '<!doctype html><html lang="fr"><head><title>ACE Creator</title><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><link rel="stylesheet" href="style.css"></head><body>' +
          source.html +
          '<script src="sdk.js"></script><script src="main.js"></script></body></html>',
      ),
      'sdk.js': strToU8(sdk),
      'style.css': strToU8(css()),
      'main.js': strToU8(source.js),
      'project.json': strToU8(JSON.stringify(p)),
    };
    if (p.format === 'extension')
      files['manifest.json'] = strToU8(
        JSON.stringify({
          manifest_version: 3,
          name: p.name,
          version: '1.0.0',
          action: { default_popup: 'index.html' },
        }),
      );
    download('ACE-' + p.format + '.zip', zipSync(files));
  }
  const actions = {
    run,
    audit: run,
    save,
    pack,
    export: () => download('ACE-Store.json', JSON.stringify(project())),
    load: () => $('file').click(),
    remove: () => {
      if (!$('projects').value || !confirm('Supprimer la copie sélectionnée ?')) return;
      const saved = projects();
      saved.splice(Number($('projects').value), 1);
      localStorage.setItem(key, JSON.stringify(saved));
      menu();
    },
    help: () => log('run · audit · size · save · clear'),
    clear: () => {
      $('log').textContent = '';
    },
    size: () => log(strToU8(JSON.stringify(project())).length + ' octets'),
  };
  function attempt(fn) {
    return Promise.resolve()
      .then(fn)
      .catch((e) => log(e.message));
  }
  for (const [name, action] of Object.entries(actions))
    if ($(name) && $(name).tagName === 'BUTTON') $(name).onclick = () => attempt(action);
  $('projects').onchange = (e) => {
    if (e.target.value) attempt(() => open(projects()[Number(e.target.value)]));
  };
  $('file').onchange = (e) =>
    attempt(async () => {
      const file = e.target.files[0];
      e.target.value = '';
      if (file && file.size <= 42000) open(JSON.parse(await file.text()));
      else throw Error('42 Ko maximum.');
    });
  $('size').onchange = (e) => (frame.style.width = e.target.value);
  $('terminal').onsubmit = (e) => {
    e.preventDefault();
    const input = e.target.querySelector('input'),
      cmd = input.value.trim();
    input.value = '';
    if (['run', 'audit', 'size', 'save', 'clear', 'help'].includes(cmd)) attempt(actions[cmd]);
    else log('Commande inconnue. Tape help.');
  };
  $('code').oninput = (e) => (source[current] = e.target.value);
  document.querySelectorAll('[data-tab]').forEach((b) => (b.onclick = () => tab(b.dataset.tab)));
  document.querySelectorAll('[data-add]').forEach(
    (b) =>
      (b.onclick = () => {
        const id = 'ace' + Date.now() + ++serial;
        const [html, js] = {
          title: ['<h2>Nouveau titre</h2>'],
          body: ['<p>Mon contenu</p>'],
          task: ["<label><input type='checkbox'> À faire</label>"],
          clock: [
            '<time id="' + id + '"></time>',
            'setInterval(()=>ACE.text("' + id + '", new Date().toLocaleTimeString()),1000);',
          ],
          counter: [
            '<button id="' + id + '">0</button>',
            '{let n=0;ACE.on("' + id + '","click",()=>ACE.text("' + id + '",++n))}',
          ],
          button: [
            '<button id="' + id + '">Action</button>',
            'ACE.on("' + id + '","click",()=>ACE.log("Action !"));',
          ],
        }[b.dataset.add];
        source.html += '\n' + html;
        if (js) source.js += '\n' + js;
        tab('html');
        log('Bloc ajouté. Exécute pour actualiser l’aperçu.');
      }),
  );
  tab('html');
  run();
  attempt(menu);
  if ('serviceWorker' in navigator)
    navigator.serviceWorker
      .register('/creator/sw.js')
      .catch(() => log('Installation hors ligne indisponible.'));
}
start().catch((e) => (document.getElementById('log').textContent = e.message));
