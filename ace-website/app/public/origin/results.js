(() => {
  const $ = (selector) => document.querySelector('.origin ' + selector);
  const input = $('input'),
    more = $('#more'),
    list = $('#matches'),
    answer = $('#answer');
  const filters = [...document.querySelectorAll('.origin [data-category]')];
  const language = document.documentElement.lang;
  let category = 'all',
    limit = 10;
  $('#total').textContent = OriginSearch.count.toLocaleString(language);
  function render() {
    const query = input.value.trim();
    const rows = OriginSearch.find(query, { language, category, limit: OriginSearch.count });
    const n = category === 'all' ? OriginSearch.calculate(query) : undefined;
    for (const button of filters)
      button.setAttribute('aria-pressed', String(category === button.dataset.category));
    const initial = !query && category === 'all';
    $('#examples').hidden = !initial;
    $('#terms').replaceChildren();
    if (query)
      for (const row of rows.slice(0, 5)) {
        const option = document.createElement('option');
        option.value = row.title;
        $('#terms').append(option);
      }
    more.hidden = rows.length <= limit;
    answer.textContent = initial
      ? ''
      : n !== undefined
        ? '= ' + n.toLocaleString(language, { maximumSignificantDigits: 14 })
        : rows.length
          ? ''
          : document.querySelector('.origin').dataset.empty;
    list.replaceChildren();
    for (const row of rows.slice(0, limit)) {
      const link = document.createElement('a');
      link.href = row.kind === 'ace' ? new URL(row.url).pathname : row.url;
      link.referrerPolicy = 'no-referrer';
      for (const [tag, value] of [
        ['small', row.host],
        ['strong', row.title],
        ['span', row.description],
      ]) {
        const el = document.createElement(tag);
        el.dir = 'auto';
        el.textContent = value;
        link.append(el);
      }
      list.append(link);
    }
  }
  function reset() {
    limit = 10;
    render();
  }
  function load() {
    const state = new URLSearchParams(location.hash.slice(1));
    input.value = (state.get('q') || '').slice(0, 200);
    category = filters.some((b) => b.dataset.category === state.get('type')) ? state.get('type') : 'all';
    reset();
  }
  input.oninput = reset;
  $('form').onsubmit = (e) => {
    e.preventDefault();
    reset();
    input.blur();
  };
  for (const button of filters)
    button.onclick = () => {
      category = button.dataset.category;
      reset();
    };
  for (const button of document.querySelectorAll('#examples button'))
    button.onclick = () => {
      input.value = button.textContent;
      reset();
      input.focus();
    };
  more.onclick = () => {
    limit += 10;
    render();
  };
  window.addEventListener('hashchange', load);
  load();
})();
