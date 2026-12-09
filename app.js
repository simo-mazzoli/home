'use strict';
/* Landing page personale. Tutti i dati vivono nel localStorage del browser: nulla nel repo. */
const KEY = 'home.v1', TKEY = 'home.todoist.token';
const uid = () => Math.random().toString(36).slice(2, 10);
const $ = (s) => document.querySelector(s);

const DEFAULTS = {
  settings: { name: '', engine: 'https://www.bing.com/search?q=', favicons: true, theme: 'auto', calendars: [], todoFilter: 'today | overdue' },
  groups: [{ id: 'g1', name: 'Quotidiani' }, { id: 'g2', name: 'Lavoro' }],
  links: [
    { id: uid(), group: 'g1', title: 'WhatsApp Web', url: 'https://web.whatsapp.com' },
    { id: uid(), group: 'g1', title: 'Gmail', url: 'https://mail.google.com' },
    { id: uid(), group: 'g2', title: 'GitHub', url: 'https://github.com' },
    { id: uid(), group: 'g2', title: 'Drive', url: 'https://drive.google.com' },
    { id: uid(), group: 'g2', title: 'Todoist', url: 'https://app.todoist.com' },
  ],
  notes: [],
};

let state = load();
function load() {
  try { const s = JSON.parse(localStorage.getItem(KEY)); if (s) return { ...structuredClone(DEFAULTS), ...s, settings: { ...DEFAULTS.settings, ...s.settings } }; } catch {}
  return structuredClone(DEFAULTS);
}
const save = () => localStorage.setItem(KEY, JSON.stringify(state));

/* ---------- helpers ---------- */
function h(tag, attrs = {}, ...kids) {
  const e = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs)) {
    if (v == null || v === false) continue;
    if (k === 'class') e.className = v;
    else if (k.startsWith('on')) e.addEventListener(k.slice(2), v);
    else if (k === 'text') e.textContent = v;
    else e.setAttribute(k, v === true ? '' : v);
  }
  for (const c of kids.flat()) if (c != null) e.append(c.nodeType ? c : document.createTextNode(c));
  return e;
}
function safeUrl(u) {
  u = (u || '').trim(); if (!u) return null;
  if (!/^[a-z][a-z0-9+.-]*:/i.test(u)) u = 'https://' + u;
  try { const p = new URL(u); return ['http:', 'https:'].includes(p.protocol) ? p.href : null; } catch { return null; }
}
function toast(msg) { const t = $('#toast'); t.textContent = msg; t.hidden = false; clearTimeout(toast.t); toast.t = setTimeout(() => t.hidden = true, 2500); }
function linkify(text) {
  const out = []; let last = 0;
  for (const m of text.matchAll(/https?:\/\/[^\s<]+/g)) {
    out.push(text.slice(last, m.index));
    const u = safeUrl(m[0]); out.push(u ? h('a', { href: u, target: '_blank', rel: 'noopener noreferrer', text: m[0] }) : m[0]);
    last = m.index + m[0].length;
  }
  out.push(text.slice(last)); return out;
}

/* ---------- form dialog ---------- */
function openForm(title, fields, onOk, extraButtons = []) {
  const dlg = $('#dlg'), form = $('#dlgForm'); form.replaceChildren(h('h3', { text: title }));
  const refs = {};
  for (const f of fields) {
    let el;
    if (f.type === 'textarea') el = h('textarea', { rows: 6 });
    else if (f.type === 'select') el = h('select', { class: 'f' }, f.options.map(([v, t]) => h('option', { value: v, text: t })));
    else if (f.type === 'checkbox') el = h('input', { type: 'checkbox' });
    else el = h('input', { type: f.type || 'text', autocomplete: 'off', list: f.list ? 'dl-' + f.name : null });
    if (f.type === 'checkbox') el.checked = !!f.value; else el.value = f.value ?? '';
    refs[f.name] = el;
    form.append(f.type === 'checkbox'
      ? h('label', {}, el, ' ' + f.label)
      : h('label', { text: f.label }), f.type === 'checkbox' ? null : el);
    if (f.list) form.append(h('datalist', { id: 'dl-' + f.name }, f.list.map((v) => h('option', { value: v }))));
    if (f.hint) form.append(h('p', { class: 'hint', text: f.hint }));
  }
  const vals = () => Object.fromEntries(Object.entries(refs).map(([k, el]) => [k, el.type === 'checkbox' ? el.checked : el.value]));
  form.append(h('div', { class: 'actions' },
    ...extraButtons.map((b) => h('button', { type: 'button', class: 'btn ' + (b.cls || ''), text: b.label, onclick: () => { b.fn(vals()); dlg.close(); } })),
    h('span', { style: 'flex:1' }),
    h('button', { type: 'button', class: 'btn', text: 'Annulla', onclick: () => dlg.close() }),
    h('button', { type: 'submit', class: 'btn primary', text: 'Salva' })));
  form.onsubmit = (e) => { e.preventDefault(); if (onOk(vals()) !== false) dlg.close(); };
  dlg.showModal();
  Object.values(refs)[0]?.focus();
}

/* ---------- header / theme ---------- */
function applyHeader() {
  const hr = new Date().getHours();
  const hello = hr < 6 ? 'Buonanotte' : hr < 13 ? 'Buongiorno' : hr < 18 ? 'Buon pomeriggio' : 'Buonasera';
  $('#greeting').textContent = hello + (state.settings.name ? ', ' + state.settings.name : '');
  $('#dateline').textContent = new Date().toLocaleDateString('it-IT', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' });
  const t = state.settings.theme;
  if (t === 'auto') delete document.documentElement.dataset.theme; else document.documentElement.dataset.theme = t;
}

/* ---------- links ---------- */
let dragId = null;
const q = () => $('#search').value.trim().toLowerCase();

function faviconEl(l) {
  const box = h('span', { class: 'ico', text: (l.title[0] || '?').toUpperCase() });
  if (state.settings.favicons) {
    try {
      const img = h('img', { alt: '', src: 'https://icons.duckduckgo.com/ip3/' + new URL(l.url).hostname + '.ico', referrerpolicy: 'no-referrer' });
      img.onload = () => box.replaceChildren(img); // se fallisce resta la lettera
    } catch {}
  }
  return box;
}

function renderLinks() {
  const root = $('#links'), term = q(); root.replaceChildren();
  let shown = 0;
  for (const g of state.groups) {
    const links = state.links.filter((l) => l.group === g.id && (!term || (l.title + ' ' + l.url).toLowerCase().includes(term)));
    if (term && !links.length) continue;
    shown++;
    const tiles = h('div', { class: 'tiles' },
      links.map((l) => h('a', {
        class: 'tile', href: l.url, target: '_blank', rel: 'noopener noreferrer', draggable: document.body.classList.contains('editing'), title: l.url,
        ondragstart: () => dragId = l.id,
        ondragover: (e) => { if (dragId) { e.preventDefault(); e.currentTarget.classList.add('drag-over'); } },
        ondragleave: (e) => e.currentTarget.classList.remove('drag-over'),
        ondrop: (e) => { e.preventDefault(); moveLink(dragId, g.id, l.id); },
        onclick: (e) => { if (document.body.classList.contains('editing')) e.preventDefault(); },
      }, faviconEl(l), h('span', { class: 't', text: l.title }),
        h('span', { class: 'tile-tools' },
          h('button', { text: '✎', title: 'Modifica', onclick: (e) => { e.preventDefault(); e.stopPropagation(); editLink(l); } }),
          h('button', { text: '✕', title: 'Elimina', onclick: (e) => { e.preventDefault(); e.stopPropagation(); if (confirm(`Eliminare "${l.title}"?`)) { state.links = state.links.filter((x) => x.id !== l.id); save(); renderLinks(); } } })))));
    const grp = h('div', {
      class: 'group' + (g.collapsed && !term ? ' collapsed' : ''),
      ondragover: (e) => { if (dragId) e.preventDefault(); },
      ondrop: (e) => { if (dragId && !e.defaultPrevented) { e.preventDefault(); moveLink(dragId, g.id, null); } },
    },
      h('div', { class: 'group-head', onclick: (e) => { if (e.target.closest('.group-tools')) return; g.collapsed = !g.collapsed; save(); renderLinks(); } },
        h('span', { class: 'caret', text: '▾' }), h('span', { class: 'name', text: g.name }),
        h('span', { class: 'hint', text: '(' + links.length + ')' }),
        h('span', { class: 'group-tools' },
          h('button', { class: 'btn small', text: '↑', title: 'Su', onclick: () => moveGroup(g.id, -1) }),
          h('button', { class: 'btn small', text: '↓', title: 'Giù', onclick: () => moveGroup(g.id, 1) }),
          h('button', { class: 'btn small', text: 'Rinomina', onclick: () => renameGroup(g) }),
          h('button', { class: 'btn small danger', text: 'Elimina', onclick: () => deleteGroup(g) }))),
      tiles);
    root.append(grp);
  }
  if (!shown) root.append(h('p', { class: 'empty', text: term ? 'Nessun link corrisponde.' : 'Nessun gruppo: aggiungine uno da "+ Gruppo".' }));
}
function moveLink(id, gid, beforeId) {
  const l = state.links.find((x) => x.id === id); dragId = null; if (!l || id === beforeId) return renderLinks();
  state.links = state.links.filter((x) => x.id !== id); l.group = gid;
  const i = beforeId ? state.links.findIndex((x) => x.id === beforeId) : -1;
  if (i < 0) state.links.push(l); else state.links.splice(i, 0, l);
  save(); renderLinks();
}
function moveGroup(id, d) {
  const i = state.groups.findIndex((g) => g.id === id), j = i + d;
  if (j < 0 || j >= state.groups.length) return;
  [state.groups[i], state.groups[j]] = [state.groups[j], state.groups[i]]; save(); renderLinks();
}
function renameGroup(g) { openForm('Rinomina gruppo', [{ name: 'name', label: 'Nome', value: g.name }], (v) => { if (!v.name.trim()) return false; g.name = v.name.trim(); save(); renderLinks(); }); }
function deleteGroup(g) {
  const n = state.links.filter((l) => l.group === g.id).length;
  if (!confirm(`Eliminare il gruppo "${g.name}"${n ? ` e i suoi ${n} link` : ''}?`)) return;
  state.groups = state.groups.filter((x) => x.id !== g.id); state.links = state.links.filter((l) => l.group !== g.id); save(); renderLinks();
}
function addGroup() { openForm('Nuovo gruppo', [{ name: 'name', label: 'Nome' }], (v) => { if (!v.name.trim()) return false; state.groups.push({ id: uid(), name: v.name.trim() }); save(); renderLinks(); }); }
function linkForm(l, title) {
  if (!state.groups.length) return toast('Crea prima un gruppo');
  openForm(title, [
    { name: 'title', label: 'Titolo', value: l?.title },
    { name: 'url', label: 'URL', value: l?.url, hint: 'Es. web.whatsapp.com' },
    { name: 'group', label: 'Gruppo', type: 'select', options: state.groups.map((g) => [g.id, g.name]), value: l?.group || state.groups[0].id },
  ], (v) => {
    const url = safeUrl(v.url); if (!url) { toast('URL non valido'); return false; }
    const title = v.title.trim() || new URL(url).hostname.replace(/^www\./, '');
    if (l) { Object.assign(l, { title, url, group: v.group }); } else state.links.push({ id: uid(), title, url, group: v.group });
    save(); renderLinks();
  });
}
const editLink = (l) => linkForm(l, 'Modifica link');

/* ---------- notes ---------- */
let noteGroup = null; // null = tutte, '' = senza gruppo
function noteGroups() { return [...new Set(state.notes.map((n) => n.group).filter(Boolean))].sort((a, b) => a.localeCompare(b)); }
function renderNotes() {
  const term = q();
  const chips = $('#noteFilters'); chips.replaceChildren();
  const mk = (label, val) => chips.append(h('button', { class: 'chip' + (noteGroup === val ? ' on' : ''), text: label, onclick: () => { noteGroup = noteGroup === val && val !== null ? null : val; renderNotes(); } }));
  mk('Tutte', null);
  noteGroups().forEach((g) => mk(g, g));
  if (state.notes.some((n) => !n.group)) mk('Senza gruppo', '');
  if (noteGroup && !noteGroups().includes(noteGroup) && noteGroup !== '') noteGroup = null;
  let list = state.notes.filter((n) => (noteGroup === null || n.group === noteGroup) && (!term || (n.title + ' ' + n.body + ' ' + n.group).toLowerCase().includes(term)));
  list.sort((a, b) => (b.pinned - a.pinned) || (b.ts - a.ts));
  const root = $('#notes'); root.replaceChildren();
  if (!list.length) root.append(h('p', { class: 'empty', text: state.notes.length ? 'Nessuna nota corrisponde ai filtri.' : 'Ancora nessuna nota.' }));
  for (const n of list) {
    root.append(h('div', { class: 'note' + (n.pinned ? ' pinned' : '') },
      h('h3', {}, h('span', { text: n.title || '(senza titolo)' }), n.pinned ? '📌' : null),
      h('div', { class: 'body' }, linkify(n.body)),
      h('div', { class: 'meta' }, h('span', { text: n.group || '' }),
        h('span', { class: 'acts' },
          h('button', { text: n.pinned ? 'Sblocca' : 'Fissa', onclick: () => { n.pinned = !n.pinned; save(); renderNotes(); } }),
          h('button', { text: 'Modifica', onclick: () => noteForm(n) })))));
  }
}
function noteForm(n) {
  openForm(n ? 'Modifica nota' : 'Nuova nota', [
    { name: 'title', label: 'Titolo', value: n?.title },
    { name: 'body', label: 'Testo', type: 'textarea', value: n?.body },
    { name: 'group', label: 'Gruppo', value: n?.group ?? (noteGroup || ''), list: noteGroups(), hint: 'Scegli uno esistente o scrivine uno nuovo' },
    { name: 'pinned', label: 'Fissata in alto', type: 'checkbox', value: n?.pinned },
  ], (v) => {
    if (!v.title.trim() && !v.body.trim()) return false;
    const data = { title: v.title.trim(), body: v.body, group: v.group.trim(), pinned: v.pinned };
    if (n) Object.assign(n, data, { ts: Date.now() }); else state.notes.push({ id: uid(), ts: Date.now(), ...data });
    save(); renderNotes();
  }, n ? [{ label: 'Elimina', cls: 'danger', fn: () => { if (confirm('Eliminare la nota?')) { state.notes = state.notes.filter((x) => x.id !== n.id); save(); renderNotes(); } } }] : []);
}

/* ---------- Todoist ---------- */
const API = 'https://api.todoist.com/api/v1';
const token = () => localStorage.getItem(TKEY);
async function td(path, opts = {}) {
  const r = await fetch(API + path, { ...opts, headers: { Authorization: 'Bearer ' + token(), ...(opts.headers || {}) } });
  if (r.status === 401 || r.status === 403) throw new Error('Token non valido');
  if (!r.ok) throw new Error('Errore Todoist ' + r.status);
  return r.status === 204 ? null : r.json().catch(() => null);
}
async function loadTodos() {
  const root = $('#todos'); $('#todoFilter').value = state.settings.todoFilter;
  if (!token()) { root.replaceChildren(h('p', { class: 'empty' }, 'Aggiungi il token Todoist in ', h('a', { href: '#', onclick: (e) => { e.preventDefault(); settings(); }, text: 'Impostazioni' }), '.')); return; }
  root.replaceChildren(h('p', { class: 'empty', text: 'Carico…' }));
  try {
    const f = state.settings.todoFilter;
    const [tasks, projs] = await Promise.all([
      td(f === 'all' ? '/tasks?limit=200' : '/tasks/filter?limit=100&query=' + encodeURIComponent(f)),
      td('/projects?limit=200').catch(() => ({ results: [] })),
    ]);
    const pname = Object.fromEntries((projs?.results || []).map((p) => [p.id, p.name]));
    const list = (tasks?.results || []).sort((a, b) => (a.due?.date || '9').localeCompare(b.due?.date || '9') || b.priority - a.priority);
    root.replaceChildren();
    if (!list.length) root.append(h('p', { class: 'empty', text: 'Niente da fare 🎉' }));
    const today = new Date().toISOString().slice(0, 10);
    for (const t of list) {
      const late = t.due?.date && t.due.date.slice(0, 10) < today;
      const row = h('div', { class: 'todo' },
        h('button', { class: 'check p' + t.priority, title: 'Completa', onclick: async () => { row.style.opacity = .4; try { await td(`/tasks/${t.id}/close`, { method: 'POST' }); row.remove(); } catch (e) { row.style.opacity = 1; toast(e.message); } } }),
        h('div', { class: 'c' },
          h('a', { href: 'https://app.todoist.com/app/task/' + t.id, target: '_blank', rel: 'noopener noreferrer', text: t.content }),
          h('div', { class: 'd' + (late ? ' late' : '') }, [t.due?.string || t.due?.date, pname[t.project_id]].filter(Boolean).join(' · '))));
      root.append(row);
    }
  } catch (e) { root.replaceChildren(h('p', { class: 'empty', text: '⚠ ' + e.message })); }
}

/* ---------- Calendar (embed Google, nessun token) ---------- */
function renderCalendar() {
  const root = $('#calendar'), cals = state.settings.calendars;
  if (!cals.length) { root.replaceChildren(h('p', { class: 'empty' }, 'Aggiungi i tuoi calendari in ', h('a', { href: '#', onclick: (e) => { e.preventDefault(); settings(); }, text: 'Impostazioni' }), '.')); return; }
  const p = new URLSearchParams({ mode: 'AGENDA', showTitle: '0', showNav: '0', showPrint: '0', showTabs: '0', showCalendars: '0', showTz: '0', ctz: Intl.DateTimeFormat().resolvedOptions().timeZone });
  if (document.documentElement.dataset.theme === 'dark') p.set('bgcolor', '#ffffff');
  cals.forEach((c) => p.append('src', c));
  root.replaceChildren(h('iframe', { src: 'https://calendar.google.com/calendar/embed?' + p, title: 'Calendario', referrerpolicy: 'no-referrer' }),
    h('p', { class: 'hint', text: 'Serve essere loggato a Google in questo browser.' }));
}

/* ---------- settings / backup ---------- */
function settings() {
  const s = state.settings;
  openForm('Impostazioni', [
    { name: 'name', label: 'Il tuo nome', value: s.name },
    { name: 'theme', label: 'Tema', type: 'select', options: [['auto', 'Automatico'], ['light', 'Chiaro'], ['dark', 'Scuro']], value: s.theme },
    { name: 'engine', label: 'Motore di ricerca', type: 'select', options: [['https://www.bing.com/search?q=', 'Bing'], ['https://www.google.com/search?q=', 'Google'], ['https://duckduckgo.com/?q=', 'DuckDuckGo']], value: s.engine },
    { name: 'favicons', label: 'Mostra icone dei siti (richiede domini a DuckDuckGo)', type: 'checkbox', value: s.favicons },
    { name: 'todoist', label: 'Token API Todoist', type: 'password', value: token() || '', hint: 'Todoist → Impostazioni → Integrazioni → Sviluppatore. Resta solo in questo browser.' },
    { name: 'cals', label: 'Calendari Google (uno per riga)', type: 'textarea', value: s.calendars.join('\n'), hint: 'ID calendario, di solito la tua email (o l\'ID da Impostazioni calendario → Integra).' },
  ], (v) => {
    Object.assign(s, { name: v.name.trim(), theme: v.theme, engine: v.engine, favicons: v.favicons, calendars: v.cals.split('\n').map((x) => x.trim()).filter(Boolean) });
    v.todoist.trim() ? localStorage.setItem(TKEY, v.todoist.trim()) : localStorage.removeItem(TKEY);
    save(); boot();
  }, [
    { label: 'Esporta', fn: exportData },
    { label: 'Importa', fn: importData },
  ]);
}
function exportData() {
  const url = URL.createObjectURL(new Blob([JSON.stringify(state, null, 2)], { type: 'application/json' }));
  const a = h('a', { href: url, download: `home-backup-${new Date().toISOString().slice(0, 10)}.json` }); document.body.append(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000); toast('Backup scaricato (senza token)');
}
function importData() {
  const inp = h('input', { type: 'file', accept: 'application/json' });
  inp.onchange = async () => {
    try {
      const d = JSON.parse(await inp.files[0].text());
      if (!Array.isArray(d.groups) || !Array.isArray(d.links) || !Array.isArray(d.notes)) throw 0;
      if (!confirm('Sostituire i dati attuali con il backup?')) return;
      state = { ...structuredClone(DEFAULTS), ...d, settings: { ...DEFAULTS.settings, ...d.settings } }; save(); boot(); toast('Importato');
    } catch { toast('File non valido'); }
  };
  inp.click();
}

/* ---------- search ---------- */
$('#search').addEventListener('input', () => { renderLinks(); renderNotes(); });
$('#search').addEventListener('keydown', (e) => {
  if (e.key === 'Escape') { e.target.value = ''; renderLinks(); renderNotes(); e.target.blur(); }
  if (e.key !== 'Enter' || !q()) return;
  const first = document.querySelector('#links .tile');
  const direct = safeUrl(e.target.value.trim());
  if (e.shiftKey || (!first && !/^[\w-]+(\.[\w-]+)+(\/\S*)?$|^https?:\/\//.test(e.target.value.trim()))) window.open(state.settings.engine + encodeURIComponent(e.target.value.trim()), '_blank', 'noopener');
  else if (first) window.open(first.href, '_blank', 'noopener');
  else if (direct) window.open(direct, '_blank', 'noopener');
});
document.addEventListener('keydown', (e) => {
  if (e.key === '/' && !/INPUT|TEXTAREA|SELECT/.test(document.activeElement.tagName) && !$('#dlg').open) { e.preventDefault(); $('#search').focus(); }
});

/* ---------- wiring ---------- */
$('#editToggle').onclick = (e) => { document.body.classList.toggle('editing'); e.currentTarget.classList.toggle('on'); renderLinks(); };
$('#settingsBtn').onclick = settings;
$('#addLinkBtn').onclick = () => linkForm(null, 'Nuovo link');
$('#addGroupBtn').onclick = addGroup;
$('#addNoteBtn').onclick = () => noteForm(null);
$('#todoRefresh').onclick = loadTodos;
$('#todoFilter').onchange = (e) => { state.settings.todoFilter = e.target.value; save(); loadTodos(); };

function boot() { applyHeader(); renderLinks(); renderNotes(); renderCalendar(); loadTodos(); }
boot();
setInterval(applyHeader, 60000);
document.addEventListener('visibilitychange', () => { if (!document.hidden && token()) loadTodos(); });
