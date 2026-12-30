type Session = { origin: string; auth: string; key: string };
type Device = { id: string; name: string };
type Copy = { slot: string; stamp: number; rev: number };
type Group = { id: string; owner: boolean; devices: Device[]; entries: Copy[]; versions: Copy[] };
const decode = (s: string) =>
  Uint8Array.from(atob(s.replaceAll('-', '+').replaceAll('_', '/')), (x) => x.charCodeAt(0));
export function dashboard(root: HTMLElement) {
  const w = JSON.parse(root.dataset.account!);
  const get = (id: string) => root.querySelector<HTMLElement>('#' + id)!;
  const form = get('signin') as HTMLFormElement;
  const secret = get('secret') as HTMLInputElement;
  const ask = get('invite'),
    events = get('events'),
    message = get('feedback');
  get('origin').textContent = 'ACE_SITE_ORIGIN=' + location.origin;
  let session: Session | null = null,
    last: Group | undefined,
    busy = false;
  const epoch = () => new Date().toLocaleTimeString(document.documentElement.lang);
  function login(value: Session | null) {
    session = value;
    last = undefined;
    secret.value = '';
    get('invitation-label').hidden = true;
    try {
      if (value) sessionStorage.setItem('ace-profile', JSON.stringify(value));
      else sessionStorage.removeItem('ace-profile');
    } catch {}
    form.hidden = !!value;
    get('session').hidden = !value;
    ask.hidden = true;
    get('server').textContent = value?.origin || '';
    for (const id of ['feedback', 'events', 'device-list', 'backup-list']) get(id).replaceChildren();
  }
  async function api<T>(account: Session, payload: object): Promise<T> {
    const response = await fetch(account.origin + '/api', {
      method: 'POST',
      redirect: 'error',
      credentials: 'omit',
      referrerPolicy: 'no-referrer',
      cache: 'no-store',
      signal: AbortSignal.timeout(12000),
      headers: { Authorization: 'Bearer ' + account.auth, 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });
    if (response.status === 403 && account === session) login(null);
    if (!response.ok) throw Error();
    return response.json();
  }
  async function run(work: () => Promise<void>, error = w.error) {
    if (busy) return;
    busy = true;
    root.setAttribute('aria-busy', 'true');
    message.textContent = '…';
    try {
      await work();
      if (session) message.textContent = w.ready + ' · ' + epoch();
    } catch {
      message.textContent = error;
    } finally {
      busy = false;
      root.removeAttribute('aria-busy');
    }
  }
  form.onsubmit = (e) => {
    e.preventDefault();
    run(async () => {
      const input = new FormData(form),
        name = String(input.get('device')).trim();
      const u = new URL(String(input.get('invitation')).trim());
      const local = location.hostname === 'localhost' || location.hostname === '127.0.0.1';
      if (
        !name ||
        u.username ||
        u.password ||
        u.search ||
        u.pathname !== '/' ||
        !/^#[\w-]{43}\.[\w-]{43}$/.test(u.hash) ||
        !(
          u.protocol === 'https:' ||
          (local && u.protocol === 'http:' && ['127.0.0.1', 'localhost'].includes(u.hostname))
        )
      )
        throw Error();
      const [auth, key] = u.hash.slice(1).split('.');
      const res = await api<{ auth: string }>({ origin: u.origin, auth, key }, { op: 'claim', name });
      if (!/^[\w-]{43}$/.test(res.auth)) throw Error();
      form.reset();
      login({ origin: u.origin, auth: res.auth, key });
      await refresh();
    });
  };
  form.querySelector('button')!.disabled = false;
  function row(id: string, text: string, label?: string, action?: () => void) {
    const el = document.createElement('div');
    el.className = 'checkline';
    const title = document.createElement('span');
    title.textContent = text;
    el.append(title);
    if (action) {
      const btn = document.createElement('button');
      btn.className = 'chip';
      btn.textContent = label || '';
      btn.onclick = action;
      el.append(btn);
    }
    get(id).append(el);
  }
  async function download(a: Session, copy: Copy, historical: boolean) {
    // The browser authenticates each revision using the same associated data as the companion.
    const record = await api<{ body: string; rev: number }>(a, {
      op: 'read',
      slot: copy.slot,
      version: historical ? copy.rev : undefined,
    });
    if (record.rev !== copy.rev) throw Error();
    const key = await crypto.subtle.importKey('raw', decode(a.key), 'AES-GCM', false, ['decrypt']);
    const buf = decode(record.body);
    const clear = await crypto.subtle.decrypt(
      {
        name: 'AES-GCM',
        iv: buf.slice(0, 12),
        additionalData: new TextEncoder().encode('ACE3/' + copy.slot + '/' + copy.rev),
      },
      key,
      buf.slice(12),
    );
    if (a !== session) return;
    const link = document.createElement('a');
    link.href = URL.createObjectURL(new Blob([clear], { type: 'application/json' }));
    link.download = 'ACE-' + copy.slot + '-v' + copy.rev + '.json';
    link.click();
    setTimeout(() => URL.revokeObjectURL(link.href), 30000);
  }
  function notify(label: string) {
    const item = document.createElement('p');
    item.textContent = epoch() + ' · ' + label;
    events.prepend(item);
    if (events.childElementCount > 20) events.lastChild?.remove();
  }
  async function refresh() {
    const a = session;
    if (!a) return;
    const list = await api<Group>(a, { op: 'list' });
    if (a !== session) return;
    if (last) {
      if (JSON.stringify(last.devices) !== JSON.stringify(list.devices))
        notify(w.changes + ' · ' + w.devices);
      for (const e of list.entries)
        if (!last.entries.some((o) => o.slot === e.slot && o.rev === e.rev))
          notify(w.changes + ' · ' + (e.slot.startsWith('copy-') ? w.copies : e.slot));
      if (JSON.stringify(last) === JSON.stringify(list)) return;
    } else notify(w.connect + ' · ' + a.origin);
    last = list;
    ask.hidden = !list.owner;
    get('device-list').replaceChildren();
    get('backup-list').replaceChildren();
    for (const d of list.devices) {
      row(
        'device-list',
        d.name + (list.id === d.id ? ' · ✓' : ''),
        w.revoke,
        list.owner && d.id !== list.id
          ? () =>
              run(async () => {
                if (!confirm(d.name + '\n' + w.revokeQ)) return;
                await api(a, { op: 'revoke', id: d.id });
                await refresh();
              })
          : undefined,
      );
    }
    for (const c of [...list.entries, ...list.versions].filter((c) =>
      /^copy-[a-f0-9]{24}$/.test(c.slot),
    )) {
      const source = list.devices.find((d) => 'copy-' + d.id === c.slot)?.name || 'ACE';
      row(
        'backup-list',
        source +
          ' · v' +
          c.rev +
          ' · ' +
          new Date(c.stamp).toLocaleString(document.documentElement.lang),
        w.download,
        () => run(() => download(a, c, list.versions.includes(c)), w.failed),
      );
    }
    if (!get('backup-list').childElementCount) get('backup-list').textContent = w.empty;
  }
  function issue(op: 'invite' | 'backup') {
    return run(async () => {
      if (op === 'backup' && !confirm(w.recovery)) return;
      const a = session!;
      const data = await api<{ invite: string }>(a, { op });
      if (a !== session) return;
      get('purpose').textContent = op === 'invite' ? w.secret : get('backup').textContent;
      secret.value = a.origin + '/#' + data.invite + '.' + a.key;
      get('invitation-label').hidden = false;
      secret.select();
      const value = secret.value;
      setTimeout(() => {
        if (value === secret.value) {
          secret.value = '';
          get('invitation-label').hidden = true;
        }
      }, 600000);
    });
  }
  ask.onclick = () => issue('invite');
  get('backup').onclick = () => issue('backup');
  get('logout').onclick = () => {
    if (!last?.owner || confirm(w.logoutWarning)) login(null);
  };
  get('refresh').onclick = () => run(refresh);
  get('dismiss').onclick = () => events.replaceChildren();
  try {
    const saved = sessionStorage.getItem('ace-profile');
    if (saved) {
      login(JSON.parse(saved));
      run(refresh);
    }
  } catch {
    login(null);
  }
  setInterval(() => {
    if (session && !document.hidden && !busy) run(refresh);
  }, 30000);
}
