let braveApi = false,
  requestNumber = 0,
  pendingHints;
function engineLabel() {
  return engineNames[s.search_engine] || "ACE Search";
}
function addressHint() {
  if (innerWidth < 960 && s.vertical_tabs && !s.collapsed)
    return "Rechercher ou saisir une adresse";
  return "Rechercher avec " + engineLabel() + " ou saisir une adresse";
}
function providerBadge(key) {
  if (key === "origin") return mark();
  const name = engineNames[key] || "ACE Search";
  return (
    '<span class="provider-badge" data-provider="' +
    esc(key) +
    '" aria-hidden="true">' +
    name[0] +
    "</span>"
  );
}
function refreshAddress() {
  const t = active(),
    editing = document.activeElement === address;
  const value = address.value.trim(),
    typed = editing && !!value;
  const button = $("#engine-switch");
  button.title = engineLabel() + " · Changer de moteur";
  button.innerHTML = providerBadge(s.search_engine) + icon("down");
  const status = $("#protocol");
  status.innerHTML = t.private
    ? icon("private")
    : !editing && t.url.startsWith("https:")
      ? icon("lock")
      : "";
  status.title = t.private
    ? "Navigation privée"
    : status.innerHTML
      ? "Connexion HTTPS"
      : "";
  $("#address-key").hidden = editing || !!value;
  $("#clear-address").hidden = !typed;
  $("#go-address").hidden = !typed;
  $("#go-address").title = addressUrl(value)
    ? "Ouvrir cette adresse"
    : "Rechercher avec " + engineLabel();
  $('#bar [data-do="star"]').hidden = typed || !t.url || t.private;
}
function addressEngines() {
  const engines = braveApi ? { ...engineNames, ace: "Brave API" } : engineNames;
  const list = Object.entries(engines)
    .map(
      ([key, name]) =>
        '<button class="item" data-do="bar-engine" data-val="' +
        key +
        '" aria-pressed="' +
        (key === s.search_engine) +
        '">' +
        (key === "origin" ? wordmark() : providerBadge(key)) +
        "<span>" +
        (key === "origin" ? "Search" : esc(name)) +
        "</span>" +
        (key === s.search_engine ? "<small>Actuel</small>" : "") +
        "</button>",
    )
    .join("");
  popup("bar-engines", list);
  const r = $("#bar").getBoundingClientRect();
  Object.assign(modal.style, {
    left: Math.max(8, Math.min(r.left, innerWidth - 280)) + "px",
    top: r.bottom + 7 + "px",
  });
  modal.setAttribute("role", "dialog");
  modal.setAttribute("aria-label", "Choisir le moteur de recherche");
}

function aceSearchPage(t) {
  const query = t.search?.query || "";
  const source =
    !t.search?.local && searchMode() === "ace"
      ? "Résultats fournis par Brave Search API"
      : OriginSearch.count +
        " entrées locales · Les boutons externes transmettent la recherche au moteur choisi.";
  return (
    '<div class="page results"><h1 aria-label="ACE Search">' +
    wordmark() +
    "<span>Search</span></h1>" +
    '<form id="ace-search" class="search">' +
    icon("search") +
    '<input type="text" autocomplete="off" spellcheck="false" aria-label="Rechercher avec ACE" placeholder="Que cherches-tu ?" value="' +
    esc(query) +
    '">' +
    '<button title="Rechercher">' +
    icon("forward") +
    "</button></form>" +
    '<div class="providers">' +
    Object.entries(engineNames)
      .filter(([key]) => key !== "origin")
      .map(
        ([key, name]) =>
          '<button data-do="provider" data-val="' +
          key +
          '">' +
          name +
          "</button>",
      )
      .join("") +
    '</div><p class="muted">' +
    source +
    '</p><section id="hits" aria-live="polite">' +
    hits(t.search) +
    "</section></div>"
  );
}

function hits(search) {
  if (!search) return "";
  if (search.loading) return "<p>Recherche en cours…</p>";
  if (search.answer !== undefined)
    return "<h2>= " + esc(String(search.answer)) + "</h2>";
  const items = search.items?.filter((item) => web(item.url));
  if (!items?.length)
    return (
      "<p>" +
      (items ? "Aucun résultat." : "Brave Search API est indisponible.") +
      "</p>" +
      btn(
        "fallback",
        "Rechercher sur Brave Search",
        "forward",
        "",
        search.query,
      )
    );
  const actions =
    search.local && !active().private
      ? '<div class="providers"><button data-do="origin-brief">Synthèse sur le tableau</button><button data-do="origin-routine">Créer une routine</button></div>'
      : "";
  return (
    actions +
    items
      .map(
        (item) =>
          '<button class="hit" data-do="result" data-val="' +
          esc(item.url) +
          '">' +
          "<small>" +
          esc(new URL(item.url).hostname) +
          "</small><strong>" +
          esc(item.title) +
          "</strong><span>" +
          esc(item.description) +
          "</span></button>",
      )
      .join("")
  );
}

function runSearch(query, engine) {
  if (!query) return;
  if (engine === "origin") {
    if (active().view !== "search") show("search");
    address.blur();
    active().search = {
      query,
      local: true,
      answer: OriginSearch.calculate(query),
      items: OriginSearch.find(query, { language: s.language, limit: 20 }),
    };
    render(false);
    return;
  }
  if (engine !== "ace" || !braveApi) {
    navigate(searchUrl(query, engine));
    return;
  }
  if (active().view !== "search") show("search");
  const t = active();
  address.blur();
  t.search = { query, request: ++requestNumber, loading: true };
  render(false);
  cmd("search", t, { query, request: t.search.request });
}

function receiveResults(t, m) {
  if (t?.view !== "search" || !t.search || t.search.request !== m.request)
    return;
  t.search.loading = false;
  t.search.items = m.items;
  if (t === active()) $("#hits").innerHTML = hits(t.search);
}

function cancelHints() {
  if (!pendingHints) return;
  clearTimeout(pendingHints.timer);
  const input = pendingHints.input;
  input.setAttribute("aria-expanded", "false");
  input.removeAttribute("aria-activedescendant");
  pendingHints = undefined;
}

function positionHints() {
  const form = pendingHints.input.form;
  const r = form.getBoundingClientRect();
  const controls = form.nextElementSibling;
  const bottom = controls?.matches(".providers,.search-tools")
    ? controls.getBoundingClientRect().bottom
    : r.bottom;
  const width = Math.min(innerWidth - 16, Math.max(408, r.width));
  const below = innerHeight - bottom - 14;
  const above = below < 154 && r.top - 14 > below;
  Object.assign(modal.style, {
    top: above ? "auto" : bottom + 6 + "px",
    bottom: above ? innerHeight - r.top + 6 + "px" : "auto",
    left: Math.max(8, Math.min(r.left, innerWidth - width - 8)) + "px",
    width: width + "px",
    maxHeight: Math.max(0, above ? r.top - 14 : below) + "px",
  });
}

function localHint(h, index, rows) {
  const u = new URL(h.url);
  const [label, glyph] = [
    ["Onglet ouvert", "top"],
    ["Favori", "star"],
    ["Historique", "history"],
  ][h.kind];
  const detail = u.host + (u.pathname === "/" ? "" : u.pathname);
  const action = h.tabId ? "select" : "suggestion";
  const image = s.siteIcons[u.origin];
  const group = index && rows[index - 1].kind !== h.kind ? " hint-group" : "";
  return (
    '<button class="item local-hint' +
    group +
    '" data-do="' +
    action +
    '" data-val="' +
    esc(h.tabId || h.url) +
    '" title="' +
    esc(h.url) +
    '">' +
    siteImage(image, icon(glyph)) +
    '<span class="hint-copy"><strong dir="auto">' +
    esc(h.title) +
    '</strong><small dir="ltr">' +
    esc(detail) +
    "</small></span>" +
    '<span class="hint-type">' +
    label +
    "</span></button>"
  );
}

function displayHints(hints, remote = []) {
  if (
    pendingHints !== hints ||
    document.activeElement !== hints.input ||
    hints.input.value.trim() !== hints.query ||
    active().id !== hints.id ||
    active().private ||
    (dialog && dialog !== "suggest") ||
    selection >= 0
  )
    return;
  const options = hints.local.map(localHint);
  const seen = new Set([
    hints.query.toLocaleLowerCase(),
    ...hints.local.map((h) => h.url),
  ]);
  for (const item of remote) {
    if (typeof item !== "string" || !item.trim()) continue;
    const q = item.trim();
    const key = addressUrl(q) || q.toLocaleLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    options.push(
      btn(
        "completion",
        q,
        "search",
        hints.origin ? "ACE Search" : "Startpage",
        q,
      ),
    );
  }
  if (!options.length && hints.input === address) {
    const url = addressUrl(hints.query);
    if (!hints.query.startsWith("ace://"))
      options.push(
        url
          ? btn("suggestion", url, "globe", "Ouvrir", url)
          : btn(
              "completion",
              hints.query,
              "search",
              engineLabel(),
              hints.query,
            ),
      );
  }
  if (!options.length) return;
  popup("suggest", options.slice(0, 8).join(""));
  modal.setAttribute("role", "listbox");
  modal.setAttribute("aria-label", "Suggestions");
  modal.querySelectorAll("button").forEach((b, i) => {
    b.id = "hint-" + i;
    b.tabIndex = -1;
    b.setAttribute("role", "option");
    b.setAttribute("aria-selected", "false");
  });
  hints.input.setAttribute("aria-expanded", "true");
  // A single open match is actionable with Enter. Keep normal search as the
  // default for ambiguous text, unless the first tab matches exactly.
  const first = hints.local[0];
  if (first?.tabId && (first.rank === 0 || hints.local.length === 1))
    selectHint(0);
}

function selectHint(index) {
  selection = index;
  const rows = modal.querySelectorAll("button");
  rows.forEach((r, i) => {
    r.classList.toggle("selected", i === index);
    if (dialog === "suggest")
      r.setAttribute("aria-selected", String(i === index));
  });
  if (dialog === "suggest")
    pendingHints.input.setAttribute("aria-activedescendant", rows[index].id);
  rows[index].scrollIntoView({ block: "nearest" });
}

function suggestions(input) {
  if (dialog === "suggest") dismiss();
  else cancelHints();
  const query = input.value.trim(),
    t = active();
  if (!query || dialog || t.private || s.suggestions === "off") return;
  input.setAttribute("role", "combobox");
  input.setAttribute("aria-autocomplete", "list");
  input.setAttribute("aria-controls", "dialog");
  input.setAttribute("aria-expanded", "false");
  const hints = (pendingHints = {
    id: t.id,
    input,
    query,
    local: localMatches(s, query),
    request: ++requestNumber,
  });
  if (
    (input.form?.id === "ace-search" ? searchMode() : s.search_engine) ===
    "origin"
  ) {
    hints.origin = true;
    displayHints(
      hints,
      OriginSearch.find(query, { language: s.language, limit: 4 }).map(
        (r) => r.title,
      ),
    );
    return;
  }
  displayHints(hints);
  if (s.suggestions === "online" && selection < 0 && canSuggest(query)) {
    hints.timer = setTimeout(() => {
      if (
        pendingHints === hints &&
        document.activeElement === input &&
        active() === t &&
        !t.private &&
        s.suggestions === "online" &&
        input.value.trim() === query
      )
        cmd("suggest", t, { query, request: hints.request, private: false });
    }, 300);
  }
}

function searchMode() {
  return braveApi && s.search_engine === "ace" ? "ace" : "origin";
}

function collectResearch(t, action) {
  if (t.view !== "search" || !t.search?.local || !t.search.items.length) return;
  const sources = t.search.items.slice(0, 5);
  if (action === "origin-brief") {
    const text =
      "# " +
      t.search.query.slice(0, 120) +
      "\n\n" +
      sources
        .map(
          ({ title, url, description }, i) =>
            i + 1 + ". " + title + "\n" + description + "\n" + url,
        )
        .join("\n\n");
    boardAdd("note", text);
    return;
  }
  s.routines.unshift({
    id: newItemId(),
    name: t.search.query.slice(0, 50),
    next: "",
    pages: sources.map(({ url, title }, i) => ({
      url,
      title,
      selected: i === 0,
      zoom: 1,
      space: active().space,
      pin: false,
      group: "",
    })),
  });
  save();
  routines();
}

function oneBuilder() {
  const tools = s.originTools
    .map(
      (tool, i) =>
        '<div class="hub-row">' +
        btn("one-open", tool.name, "search", tool.query, String(i)) +
        btn("one-remove", "Retirer", "trash", "", String(i)) +
        "</div>",
    )
    .join("");
  popup(
    "builder",
    '<h2>ACE Builder</h2><p>Crée un raccourci de recherche locale avec un sujet ou un domaine.</p><form id="origin-tool"><input class="field" required maxlength="40" placeholder="Nom de l’outil" aria-label="Nom"><input class="field" required maxlength="120" placeholder="Ex. Python ou site:mozilla.org" aria-label="Requête"><button class="primary">Enregistrer</button></form>' +
      tools,
  );
}
