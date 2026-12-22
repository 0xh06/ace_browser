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
  const engines = braveApi
    ? { ...engineNames, ace: "ACE Search" }
    : engineNames;
  const list = Object.entries(engines)
    .map(
      ([key, name]) =>
        '<button class="item" data-do="bar-engine" data-val="' +
        key +
        '" aria-pressed="' +
        (key === s.search_engine) +
        '">' +
        providerBadge(key) +
        "<span>" +
        esc(name) +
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
  const source = braveApi
    ? "Résultats fournis par Brave Search API"
    : "Entrée ouvre Brave Search. Tu peux aussi choisir un autre moteur.";
  return (
    '<div class="page results"><h1>' +
    mark() +
    "ACE Search</h1>" +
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
  return items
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
    .join("");
}

function runSearch(query, engine) {
  if (!query) return;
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
  Object.assign(modal.style, {
    top: bottom + 6 + "px",
    left: r.x + "px",
    width: r.width + "px",
    maxHeight: Math.max(0, window.innerHeight - bottom - 14) + "px",
  });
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
  const options = hints.local.map((h) => {
    const bookmark = s.bookmarks.some((b) => b.url === h.url);
    return btn(
      "suggestion",
      h.title || h.url,
      bookmark ? "star" : "history",
      new URL(h.url).host,
      h.url,
    );
  });
  if (hints.input === address) {
    const open = s.tabs.filter(
      (t) =>
        t !== active() &&
        !t.private &&
        t.space === s.space &&
        web(t.url) &&
        (t.title + " " + t.url)
          .toLocaleLowerCase()
          .includes(hints.query.toLocaleLowerCase()),
    );
    options.unshift(
      ...open
        .slice(0, 3)
        .map((t) =>
          btn("select", t.title || t.url, "top", "Onglet ouvert", t.id),
        ),
    );
  }
  for (const q of new Set(remote)) {
    if (
      typeof q === "string" &&
      q.trim() &&
      q.toLowerCase() !== hints.query.toLowerCase()
    )
      options.push(btn("completion", q, "search", "Startpage", q));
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
  displayHints(hints);
  if (s.suggestions === "online" && canSuggest(query)) {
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
