'use strict';
/* Landing page personale. I dati vivono nel localStorage del browser (e, se vuoi, in un Gist segreto): nulla nel repo. */
const KEY = 'home.v1', TKEY = 'home.todoist.token', IMGKEY = 'home.bgimg', GHKEY = 'home.gh.token', GISTKEY = 'home.gist.id', GKEY = 'home.google.token';
const uid = () => Math.random().toString(36).slice(2, 10);
const $ = (s) => document.querySelector(s);

const PANELS = { links: 'Link', todos: 'Todoist', notes: 'Note', calendar: 'Calendario', lab: 'Studio Lab' };
const DEF_LAYOUT = { order: ['links', 'todos', 'notes', 'calendar', 'lab'], span: { links: 8, todos: 4, notes: 8, calendar: 4, lab: 12 }, hidden: [] };
const SPANS = [3, 4, 6, 8, 12];

const BG = {
  aurora:   { n: 'Aurora',    l: ['#8fb0ff', '#ffb3d1', '#a8f0d0', '#eef1fb'], d: ['#2c46a8', '#6a2a73', '#1d6a63', '#0e111a'] },
  sunset:   { n: 'Tramonto',  l: ['#ffb26b', '#ff7aa8', '#b69cff', '#fdf0ee'], d: ['#a8441f', '#8a2652', '#4b3a96', '#140d14'] },
  peach:    { n: 'Pesca',     l: ['#ffd1a6', '#ffb8c8', '#fff0a8', '#fff7f0'], d: ['#8a5a2b', '#7a3a4f', '#6b6428', '#15110e'] },
  lagoon:   { n: 'Laguna',    l: ['#7fe3d0', '#8fc2ff', '#d3ffb0', '#eefaf6'], d: ['#146a5c', '#1f4f8f', '#4a6e1d', '#0b1412'] },
  midnight: { n: 'Mezzanotte', l: ['#6d7cff', '#b07cff', '#6ad0ff', '#edeefb'], d: ['#25307a', '#4b2a8a', '#17497a', '#0a0b16'] },
  bubble:   { n: 'Bubblegum', l: ['#ff9ad5', '#9ad0ff', '#fff09a', '#fff2fa'], d: ['#8a2a6b', '#2a5f8a', '#7a7028', '#140d12'] },
  graphite: { n: 'Grafite',   l: ['#c5cad6', '#e3e6ee', '#b3b9c8', '#f2f3f6'], d: ['#2a2e3a', '#3a3f4d', '#1d2029', '#0d0e12'] },
};

const DEFAULTS = {
  settings: { name: '', engine: 'https://www.bing.com/search?q=', favicons: true, theme: 'auto', calendars: [], todoFilter: 'today | overdue', gClientId: '',
    bg: 'aurora', bgAuto: false, blur: 60, grain: 45, glass: 72 },
  groups: [{ id: 'g1', name: 'Quotidiani' }, { id: 'g2', name: 'Lavoro' }],
  links: [
    { id: uid(), group: 'g1', title: 'WhatsApp Web', url: 'https://web.whatsapp.com' },
    { id: uid(), group: 'g1', title: 'Gmail', url: 'https://mail.google.com' },
    { id: uid(), group: 'g2', title: 'GitHub', url: 'https://github.com' },
    { id: uid(), group: 'g2', title: 'Drive', url: 'https://drive.google.com' },
    { id: uid(), group: 'g2', title: 'Todoist', url: 'https://app.todoist.com' },
  ],
  notes: [],
  lab: { studies: [], papers: [], notes: [], resources: [] },
  layout: DEF_LAYOUT,
  meta: { updated: 0, synced: 0 },
};

/* normalizza anche i dati vecchi (senza layout/meta, tema, ecc.) */
function normalize(s) {
  const d = structuredClone(DEFAULTS);
  const o = { ...d, ...s };
  o.settings = { ...d.settings, ...(s.settings || {}) };
  o.groups = Array.isArray(s.groups) ? s.groups : d.groups;
  o.links = Array.isArray(s.links) ? s.links : d.links;
  o.notes = Array.isArray(s.notes) ? s.notes : [];
  o.meta = { ...d.meta, ...(s.meta || {}) };
  const lb = s.lab || {}, arr = (k) => (Array.isArray(lb[k]) ? lb[k] : []);
  o.lab = {
    studies: arr('studies').map((x) => ({ deadlines: [], sections: ['Idee', 'Metodo', 'Risultati', 'Da fare'], color: 'blu', status: 'active', ...x })),
    papers: arr('papers').map((x) => ({ studyIds: [], tags: [], status: 'toread', ...x })),
    notes: arr('notes').map((x) => ({ paperIds: [], ...x })),
    resources: arr('resources'),
  };
  const L = { ...structuredClone(DEF_LAYOUT), ...(s.layout || {}) };
  L.span = { ...DEF_LAYOUT.span, ...(L.span || {}) };
  L.hidden = (L.hidden || []).filter((id) => PANELS[id]);
  L.order = [...new Set([...(L.order || []).filter((id) => PANELS[id]), ...DEF_LAYOUT.order])];
  o.layout = L;
  return o;
}
let state = load();
function load() { try { const s = JSON.parse(localStorage.getItem(KEY)); if (s) return normalize(s); } catch {} return normalize({}); }
const saveLocal = () => localStorage.setItem(KEY, JSON.stringify(state));
function save() { state.meta.updated = Date.now(); saveLocal(); scheduleSync(); }

/* ---------- helpers ---------- */
function h(tag, attrs = {}, ...kids) {
  const e = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs)) {
    if (v == null || v === false) continue;
    if (k === 'class') e.className = v;
    else if (k.startsWith('on')) e.addEventListener(k.slice(2), v);
    else if (k === 'text') e.textContent = v;
    else if (k === 'draggable') e.draggable = true;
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
function toast(msg, ms = 3000) { const t = $('#toast'); t.textContent = msg; t.hidden = false; clearTimeout(toast.t); toast.t = setTimeout(() => t.hidden = true, ms); }
const openNew = (u) => window.open(u, '_blank', 'noopener');

/* ---------- Markdown minimale (solo DOM, niente innerHTML) ---------- */
function inline(text) {
  const out = []; const re = /(`[^`\n]+`)|(\*\*[^*\n]+\*\*)|(\*[^*\n]+\*)|(\[[^\]\n]+\]\([^)\s]+\))|(https?:\/\/[^\s<)]+)/g;
  let last = 0, m;
  while ((m = re.exec(text))) {
    out.push(text.slice(last, m.index)); const t = m[0];
    if (m[1]) out.push(h('code', { text: t.slice(1, -1) }));
    else if (m[2]) out.push(h('strong', { text: t.slice(2, -2) }));
    else if (m[3]) out.push(h('em', { text: t.slice(1, -1) }));
    else if (m[4]) { const mm = /^\[(.*)\]\((.*)\)$/.exec(t), u = safeUrl(mm[2]); out.push(u ? h('a', { href: u, target: '_blank', rel: 'noopener noreferrer', text: mm[1] }) : t); }
    else { const u = safeUrl(t); out.push(u ? h('a', { href: u, target: '_blank', rel: 'noopener noreferrer', text: t }) : t); }
    last = re.lastIndex;
  }
  out.push(text.slice(last)); return out;
}
function md(src, onToggle) {
  const root = h('div', { class: 'md' }); let list = null, code = null;
  const push = (type, li) => {
    const cls = type === 'task' ? 'ul' : type;
    if (!list || list.dataset.t !== type) { list = h(cls, { class: type === 'task' ? 'tasks' : null, 'data-t': type }); root.append(list); }
    list.append(li);
  };
  src.split('\n').forEach((ln, i) => {
    if (code) { if (/^```/.test(ln)) { root.append(h('pre', {}, h('code', { text: code.join('\n') }))); code = null; } else code.push(ln); return; }
    if (/^```/.test(ln)) { list = null; code = []; return; }
    let m;
    if ((m = /^\s*[-*]\s+\[( |x|X)\]\s?(.*)$/.exec(ln))) {
      const done = m[1] !== ' ';
      push('task', h('li', { class: 'task' + (done ? ' done' : '') },
        h('input', { type: 'checkbox', checked: done, onchange: () => onToggle(i) }), h('span', {}, inline(m[2]))));
    } else if ((m = /^\s*[-*]\s+(.*)$/.exec(ln))) push('ul', h('li', {}, inline(m[1])));
    else if ((m = /^\s*\d+[.)]\s+(.*)$/.exec(ln))) push('ol', h('li', {}, inline(m[1])));
    else {
      list = null;
      if ((m = /^(#{1,3})\s+(.*)$/.exec(ln))) root.append(h('div', { class: 'h' + m[1].length }, inline(m[2])));
      else if ((m = /^>\s?(.*)$/.exec(ln))) root.append(h('div', { class: 'quote' }, inline(m[1])));
      else if (ln.trim()) root.append(h('div', {}, inline(ln)));
    }
  });
  if (code) root.append(h('pre', {}, h('code', { text: code.join('\n') })));
  return root;
}

/* ---------- dialog a campi ---------- */
function openForm(title, fields, onOk, extraButtons = []) {
  const dlg = $('#dlg'), form = $('#dlgForm'); form.replaceChildren(h('h3', { text: title }));
  const refs = {};
  for (const f of fields) {
    if (f.type === 'heading') { form.append(h('h4', { text: f.label })); continue; }
    if (f.type === 'checks') {
      const box = h('div', { class: 'checks' }, f.options.length ? f.options.map(([v, t]) => h('label', { class: 'chk' }, h('input', { type: 'checkbox', value: v, checked: (f.value || []).includes(v) }), ' ' + t)) : h('span', { class: 'hint', text: 'Nessuna voce disponibile' }));
      box.type = 'checks'; refs[f.name] = box; form.append(h('label', { text: f.label }), box); if (f.hint) form.append(h('p', { class: 'hint', text: f.hint })); continue;
    }
    let el;
    if (f.type === 'textarea') el = h('textarea', { rows: 6 });
    else if (f.type === 'select') el = h('select', { class: 'f' }, f.options.map(([v, t]) => h('option', { value: v, text: t })));
    else if (f.type === 'checkbox') el = h('input', { type: 'checkbox' });
    else el = h('input', { type: f.type || 'text', autocomplete: 'off', list: f.list ? 'dl-' + f.name : null });
    if (f.type === 'checkbox') el.checked = !!f.value; else el.value = f.value ?? '';
    refs[f.name] = el;
    form.append(f.type === 'checkbox' ? h('label', {}, el, ' ' + f.label) : h('label', { text: f.label }), f.type === 'checkbox' ? null : el);
    if (f.list) form.append(h('datalist', { id: 'dl-' + f.name }, f.list.map((v) => h('option', { value: v }))));
    if (f.hint) form.append(h('p', { class: 'hint', text: f.hint }));
  }
  const vals = () => Object.fromEntries(Object.entries(refs).map(([k, el]) => [k, el.type === 'checks' ? [...el.querySelectorAll('input:checked')].map((i) => i.value) : el.type === 'checkbox' ? el.checked : el.value]));
  form.append(h('div', { class: 'actions' },
    ...extraButtons.map((b) => h('button', { type: 'button', class: 'btn ' + (b.cls || ''), text: b.label, onclick: () => { b.fn(vals()); dlg.close(); } })),
    h('span', { style: 'flex:1' }),
    h('button', { type: 'button', class: 'btn', text: 'Annulla', onclick: () => dlg.close() }),
    h('button', { type: 'submit', class: 'btn primary', text: 'Salva' })));
  form.onsubmit = (e) => { e.preventDefault(); if (onOk(vals()) !== false) dlg.close(); };
  dlg.showModal();
  Object.values(refs)[0]?.focus();
}

/* ---------- header, tema, sfondo ---------- */
const isDark = () => { const t = state.settings.theme; return t === 'dark' || (t === 'auto' && matchMedia('(prefers-color-scheme: dark)').matches); };
function autoPreset() { const hr = new Date().getHours(); return hr >= 22 || hr < 6 ? 'midnight' : hr < 12 ? 'peach' : hr < 18 ? 'aurora' : 'sunset'; }
function applyBg() {
  const s = state.settings, r = document.documentElement.style;
  const key = s.bgAuto ? autoPreset() : s.bg, p = BG[key] || BG.aurora, c = isDark() ? p.d : p.l;
  const img = localStorage.getItem(IMGKEY);
  const useImg = key === 'image' && img;
  r.setProperty('--base', useImg ? '#222' : c[3]);
  r.setProperty('--bgfill', useImg ? `url("${img}")`
    : `radial-gradient(45% 50% at 15% 20%,${c[0]},transparent 70%),radial-gradient(40% 45% at 85% 15%,${c[1]},transparent 70%),radial-gradient(50% 55% at 70% 90%,${c[2]},transparent 70%)`);
  r.setProperty('--bgblur', s.blur + 'px');
  r.setProperty('--grain', s.grain / 100);
  r.setProperty('--glassp', s.glass + '%');
}
function applyHeader() {
  const hr = new Date().getHours();
  const hello = hr < 6 ? 'Buonanotte' : hr < 13 ? 'Buongiorno' : hr < 18 ? 'Buon pomeriggio' : 'Buonasera';
  $('#greeting').textContent = hello + (state.settings.name ? ', ' + state.settings.name : '');
  $('#dateline').textContent = new Date().toLocaleDateString('it-IT', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' });
  const t = state.settings.theme;
  if (t === 'auto') delete document.documentElement.dataset.theme; else document.documentElement.dataset.theme = t;
  applyBg();
}
matchMedia('(prefers-color-scheme: dark)').addEventListener('change', applyBg);

function appearance() {
  const s = state.settings, dlg = $('#dlg'), form = $('#dlgForm');
  const sw = h('div', { class: 'swatches' });
  const draw = () => {
    sw.replaceChildren(); const dark = isDark();
    for (const [k, p] of Object.entries(BG)) {
      const c = dark ? p.d : p.l;
      sw.append(h('button', { type: 'button', class: 'sw' + (s.bg === k && !s.bgAuto ? ' on' : ''), title: p.n,
        style: `background:radial-gradient(circle at 20% 20%,${c[0]},transparent 65%),radial-gradient(circle at 85% 20%,${c[1]},transparent 65%),radial-gradient(circle at 60% 100%,${c[2]},transparent 65%),${c[3]}`,
        onclick: () => { s.bg = k; s.bgAuto = false; save(); applyBg(); draw(); } }, p.n));
    }
    const img = localStorage.getItem(IMGKEY);
    if (img) sw.append(h('button', { type: 'button', class: 'sw' + (s.bg === 'image' && !s.bgAuto ? ' on' : ''), style: `background:url("${img}") center/cover`, title: 'La tua immagine',
      onclick: () => { s.bg = 'image'; s.bgAuto = false; save(); applyBg(); draw(); } }, 'Immagine'));
  };
  draw();
  const slider = (label, key, min, max) => [h('label', { text: label }), h('input', { type: 'range', min, max, value: s[key], oninput: (e) => { s[key] = +e.target.value; applyBg(); save(); } })];
  form.replaceChildren(h('h3', { text: 'Aspetto' }),
    h('label', { text: 'Tema' }),
    h('select', { class: 'f', onchange: (e) => { s.theme = e.target.value; save(); applyHeader(); draw(); } },
      [['auto', 'Automatico'], ['light', 'Chiaro'], ['dark', 'Scuro']].map(([v, t]) => h('option', { value: v, text: t, selected: s.theme === v }))),
    h('h4', { text: 'Sfondo' }), sw,
    h('label', {}, h('input', { type: 'checkbox', checked: s.bgAuto, onchange: (e) => { s.bgAuto = e.target.checked; save(); applyBg(); draw(); } }), ' Cambia automaticamente: mattina → giorno → sera → notte'),
    h('label', { text: 'Immagine personale (resta solo su questo dispositivo)' }),
    h('div', { class: 'row' },
      h('input', { type: 'file', accept: 'image/*', onchange: (e) => setImage(e.target.files[0]).then(draw).catch((x) => toast(x.message)) }),
      h('button', { type: 'button', class: 'btn small', text: 'Rimuovi', onclick: () => { localStorage.removeItem(IMGKEY); if (s.bg === 'image') s.bg = 'aurora'; save(); applyBg(); draw(); } })),
    ...slider('Sfocatura', 'blur', 0, 120), ...slider('Grana', 'grain', 0, 100), ...slider('Trasparenza vetro (più alto = più opaco)', 'glass', 20, 95),
    h('div', { class: 'actions' }, h('button', { type: 'submit', class: 'btn primary', text: 'Chiudi' })));
  form.onsubmit = (e) => { e.preventDefault(); dlg.close(); };
  dlg.showModal();
}
function setImage(file) {
  return new Promise((res, rej) => {
    if (!file) return res();
    const fr = new FileReader();
    fr.onerror = () => rej(new Error('Lettura file fallita'));
    fr.onload = () => {
      const img = new Image();
      img.onerror = () => rej(new Error('Immagine non valida'));
      img.onload = () => {
        const k = Math.min(1, 1920 / img.width), c = h('canvas', { width: Math.round(img.width * k), height: Math.round(img.height * k) });
        c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
        try { localStorage.setItem(IMGKEY, c.toDataURL('image/jpeg', .82)); } catch { return rej(new Error('Immagine troppo grande per il browser')); }
        state.settings.bg = 'image'; state.settings.bgAuto = false; save(); applyBg(); res();
      };
      img.src = fr.result;
    };
    fr.readAsDataURL(file);
  });
}

/* ---------- layout pannelli ---------- */
const panelEl = (id) => document.querySelector(`.panel[data-id="${id}"]`);
let panelDrag = null;
function applyLayout() {
  const L = state.layout, board = $('#board');
  L.order.forEach((id) => { const el = panelEl(id); board.append(el); el.style.setProperty('--span', L.span[id] || 6); el.hidden = L.hidden.includes(id); });
  const tray = $('#hiddenTray'); tray.replaceChildren();
  L.hidden.forEach((id) => tray.append(h('button', { class: 'btn small', text: '+ ' + PANELS[id], onclick: () => { L.hidden = L.hidden.filter((x) => x !== id); save(); applyLayout(); } })));
}
function setupPanels() {
  document.querySelectorAll('#board > .panel').forEach((p) => {
    const id = p.dataset.id, head = p.querySelector('.panel-head');
    head.querySelector('h2').append(h('span', { class: 'lay-tools' },
      h('button', { class: 'btn small', text: '◀', title: 'Più stretto', onclick: () => resize(id, -1) }),
      h('button', { class: 'btn small', text: '▶', title: 'Più largo', onclick: () => resize(id, 1) }),
      h('button', { class: 'btn small', text: '✕', title: 'Nascondi', onclick: () => { state.layout.hidden.push(id); save(); applyLayout(); } })));
    head.addEventListener('dragstart', (e) => { if (!document.body.classList.contains('layouting')) return e.preventDefault(); panelDrag = id; e.dataTransfer.effectAllowed = 'move'; e.dataTransfer.setData('text/plain', id); });
    head.addEventListener('dragend', () => { panelDrag = null; document.querySelectorAll('.drag-over').forEach((x) => x.classList.remove('drag-over')); });
    p.addEventListener('dragover', (e) => { if (panelDrag && panelDrag !== id) { e.preventDefault(); p.classList.add('drag-over'); } });
    p.addEventListener('dragleave', () => p.classList.remove('drag-over'));
    p.addEventListener('drop', (e) => {
      if (!panelDrag || panelDrag === id) return; e.preventDefault(); p.classList.remove('drag-over');
      const o = state.layout.order.filter((x) => x !== panelDrag); o.splice(o.indexOf(id), 0, panelDrag); state.layout.order = o; panelDrag = null; save(); applyLayout();
    });
  });
}
function resize(id, d) {
  const L = state.layout, i = Math.max(0, Math.min(SPANS.length - 1, SPANS.indexOf(L.span[id] ?? 6) + d)); L.span[id] = SPANS[i]; save(); applyLayout();
}
function toggleLayout(on) {
  document.body.classList.toggle('layouting', on); $('#layoutBtn').classList.toggle('on', on);
  document.querySelectorAll('#board .panel-head').forEach((x) => x.draggable = on);
}

/* ---------- link ---------- */
let dragId = null;
const q = () => $('#search').value.trim().toLowerCase();
const editing = () => document.body.classList.contains('editing');

function faviconEl(l) {
  const box = h('span', { class: 'ico', text: (l.title[0] || '?').toUpperCase() });
  if (state.settings.favicons) {
    try { const img = h('img', { alt: '', src: 'https://icons.duckduckgo.com/ip3/' + new URL(l.url).hostname + '.ico', referrerpolicy: 'no-referrer' }); img.onload = () => box.replaceChildren(img); } catch {}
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
        class: 'tile', href: l.url, target: '_blank', rel: 'noopener noreferrer', draggable: editing(), title: l.url,
        ondragstart: () => dragId = l.id,
        ondragover: (e) => { if (dragId) { e.preventDefault(); e.currentTarget.classList.add('drag-over'); } },
        ondragleave: (e) => e.currentTarget.classList.remove('drag-over'),
        ondrop: (e) => { e.preventDefault(); moveLink(dragId, g.id, l.id); },
        onclick: (e) => { if (editing()) e.preventDefault(); },
      }, faviconEl(l), h('span', { class: 't', text: l.title }),
        h('span', { class: 'tile-tools' },
          h('button', { text: '✎', title: 'Modifica', onclick: (e) => { e.preventDefault(); e.stopPropagation(); editLink(l); } }),
          h('button', { text: '✕', title: 'Elimina', onclick: (e) => { e.preventDefault(); e.stopPropagation(); if (confirm(`Eliminare "${l.title}"?`)) { state.links = state.links.filter((x) => x.id !== l.id); save(); renderLinks(); } } })))));
    root.append(h('div', {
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
      tiles));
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
    if (l) Object.assign(l, { title, url, group: v.group }); else state.links.push({ id: uid(), title, url, group: v.group });
    save(); renderLinks();
  });
}
const editLink = (l) => linkForm(l, 'Modifica link');

/* ---------- note ---------- */
let noteGroup = null; // null = tutte, '' = senza gruppo
const noteGroups = () => [...new Set(state.notes.map((n) => n.group).filter(Boolean))].sort((a, b) => a.localeCompare(b));
function renderNotes() {
  const term = q(), chips = $('#noteFilters'); chips.replaceChildren();
  if (noteGroup && !noteGroups().includes(noteGroup)) noteGroup = null;
  const mk = (label, val) => chips.append(h('button', { class: 'chip' + (noteGroup === val ? ' on' : ''), text: label, onclick: () => { noteGroup = noteGroup === val && val !== null ? null : val; renderNotes(); } }));
  mk('Tutte', null); noteGroups().forEach((g) => mk(g, g)); if (state.notes.some((n) => !n.group)) mk('Senza gruppo', '');
  const list = state.notes.filter((n) => (noteGroup === null || n.group === noteGroup) && (!term || (n.title + ' ' + n.body + ' ' + n.group).toLowerCase().includes(term)));
  list.sort((a, b) => (b.pinned - a.pinned) || (b.ts - a.ts));
  const root = $('#notes'); root.replaceChildren();
  if (!list.length) root.append(h('p', { class: 'empty', text: state.notes.length ? 'Nessuna nota corrisponde ai filtri.' : 'Ancora nessuna nota.' }));
  for (const n of list) {
    const toggle = (i) => {
      const ls = n.body.split('\n'); ls[i] = ls[i].replace(/\[( |x|X)\]/, (_, c) => c === ' ' ? '[x]' : '[ ]'); n.body = ls.join('\n'); save(); renderNotes();
    };
    root.append(h('div', { class: 'note' + (n.pinned ? ' pinned' : '') },
      h('h3', {}, h('span', { text: n.title || '(senza titolo)' }), n.pinned ? '📌' : null),
      h('div', { class: 'body' }, md(n.body, toggle)),
      h('div', { class: 'meta' }, h('span', { text: n.group || '' }),
        h('span', { class: 'acts' },
          h('button', { text: n.pinned ? 'Sblocca' : 'Fissa', onclick: () => { n.pinned = !n.pinned; save(); renderNotes(); } }),
          h('button', { text: 'Modifica', onclick: () => noteForm(n) })))));
  }
}
function noteForm(n) {
  openForm(n ? 'Modifica nota' : 'Nuova nota', [
    { name: 'title', label: 'Titolo', value: n?.title },
    { name: 'body', label: 'Testo', type: 'textarea', value: n?.body, hint: 'Markdown: **grassetto**, *corsivo*, # titolo, - elenco, - [ ] task, `codice`, [testo](url)' },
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
async function quickAdd(text) {
  if (!token()) return toast('Aggiungi prima il token Todoist');
  try {
    const t = await td('/tasks/quick', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ text }) });
    toast('Aggiunta: ' + (t?.content || text)); loadTodos();
    return true;
  } catch (e) { toast(e.message); }
}

/* ---------- Calendario ---------- */
const GCAL = 'https://www.googleapis.com/calendar/v3';
const gToken = () => { try { const t = JSON.parse(localStorage.getItem(GKEY)); if (t && t.exp > Date.now() + 30000) return t.token; } catch {} return null; };
let gsiP;
const loadGsi = () => window.google?.accounts ? Promise.resolve() : gsiP || (gsiP = new Promise((res, rej) => {
  const s = h('script', { src: 'https://accounts.google.com/gsi/client', async: true }); s.onload = res; s.onerror = () => { gsiP = null; rej(new Error('Impossibile caricare Google')); }; document.head.append(s);
}));
function gConnect() {
  return loadGsi().then(() => new Promise((res, rej) => {
    const c = google.accounts.oauth2.initTokenClient({
      client_id: state.settings.gClientId, scope: 'https://www.googleapis.com/auth/calendar.readonly',
      callback: (r) => { if (r.error) return rej(new Error(r.error)); localStorage.setItem(GKEY, JSON.stringify({ token: r.access_token, exp: Date.now() + r.expires_in * 1000 })); res(); },
      error_callback: (e) => rej(new Error(e.type || 'Accesso annullato')),
    });
    c.requestAccessToken({ prompt: '' });
  }));
}
async function gapi(path) {
  const r = await fetch(GCAL + path, { headers: { Authorization: 'Bearer ' + gToken() } });
  if (r.status === 401) { localStorage.removeItem(GKEY); throw new Error('Sessione Google scaduta'); }
  if (!r.ok) throw new Error('Errore Google Calendar ' + r.status);
  return r.json();
}
const hm = (d) => d.toLocaleTimeString('it-IT', { hour: '2-digit', minute: '2-digit' });
async function renderCalendar() {
  const root = $('#calendar'), s = state.settings, cals = s.calendars;
  if (!s.gClientId) {
    if (!cals.length) return root.replaceChildren(h('p', { class: 'empty' }, 'Collega Google Calendar in ', h('a', { href: '#', onclick: (e) => { e.preventDefault(); settings(); }, text: 'Impostazioni' }), '.'));
    const p = new URLSearchParams({ mode: 'AGENDA', showTitle: '0', showNav: '0', showPrint: '0', showTabs: '0', showCalendars: '0', showTz: '0', ctz: Intl.DateTimeFormat().resolvedOptions().timeZone });
    cals.forEach((c) => p.append('src', c));
    return root.replaceChildren(h('iframe', { src: 'https://calendar.google.com/calendar/embed?' + p, title: 'Calendario', referrerpolicy: 'no-referrer' }));
  }
  loadGsi().catch(() => {}); // precarico, così il click apre il popup senza essere bloccato
  const connect = (msg) => root.replaceChildren(h('p', { class: 'empty', text: msg }),
    h('button', { class: 'btn primary', text: 'Collega Google Calendar', onclick: () => gConnect().then(renderCalendar).catch((e) => toast(e.message)) }));
  if (!gToken()) return connect('Collegati per vedere gli eventi di oggi e domani.');
  root.replaceChildren(h('p', { class: 'empty', text: 'Carico…' }));
  try {
    const list = (await gapi('/users/me/calendarList?minAccessRole=reader&maxResults=100')).items || [];
    const use = cals.length ? list.filter((c) => cals.includes(c.id)) : list.filter((c) => c.selected && !c.hidden).slice(0, 12);
    const days = [0, 1].map((d) => { const a = new Date(); a.setHours(0, 0, 0, 0); a.setDate(a.getDate() + d); const b = new Date(a); b.setDate(b.getDate() + 1); return { a, b, label: d ? 'Domani' : 'Oggi' }; });
    const qs = `timeMin=${encodeURIComponent(days[0].a.toISOString())}&timeMax=${encodeURIComponent(days[1].b.toISOString())}&singleEvents=true&orderBy=startTime&maxResults=50`;
    const res = await Promise.allSettled(use.map((c) => gapi(`/calendars/${encodeURIComponent(c.id)}/events?${qs}`).then((j) => (j.items || []).map((e) => ({ e, c })))));
    const evs = res.filter((r) => r.status === 'fulfilled').flatMap((r) => r.value).filter(({ e }) => e.status !== 'cancelled').map(({ e, c }) => {
      const allDay = !!e.start.date;
      return { title: e.summary || '(senza titolo)', allDay, color: c.backgroundColor, link: e.htmlLink, loc: e.location,
        start: new Date(allDay ? e.start.date + 'T00:00' : e.start.dateTime), end: new Date(allDay ? e.end.date + 'T00:00' : e.end.dateTime) };
    });
    root.replaceChildren(); const now = new Date();
    for (const d of days) {
      root.append(h('div', { class: 'day', text: d.label + ' · ' + d.a.toLocaleDateString('it-IT', { weekday: 'long', day: 'numeric', month: 'short' }) }));
      const dayEvs = evs.filter((x) => x.start < d.b && Math.max(+x.end, +x.start + 1) > +d.a).sort((x, y) => (y.allDay - x.allDay) || (x.start - y.start));
      if (!dayEvs.length) root.append(h('p', { class: 'empty', text: 'Nessun evento' }));
      for (const x of dayEvs) root.append(h('div', { class: 'ev' + (!x.allDay && x.end < now ? ' past' : ''), style: x.color ? `border-left-color:${x.color}` : null },
        h('div', { class: 'tm', text: x.allDay ? 'Tutto il giorno' : hm(x.start) + '–' + hm(x.end) }),
        h('div', { class: 'tt' }, h('a', { href: safeUrl(x.link) || '#', target: '_blank', rel: 'noopener noreferrer', text: x.title }), x.loc ? h('div', { class: 'hint', text: x.loc }) : null)));
    }
  } catch (e) { connect('⚠ ' + e.message); }
}

/* ---------- sync via Gist segreto ---------- */
const ghTok = () => localStorage.getItem(GHKEY);
let syncT, syncing = false;
function setSync(st, msg) {
  const el = $('#syncState'); el.hidden = !ghTok(); el.className = 'sync' + (st === 'err' ? ' err' : '');
  el.textContent = { ok: '☁ ✓', busy: '☁ …', err: '☁ !' }[st] || '☁'; el.title = msg || { ok: 'Sincronizzato', busy: 'Sincronizzo…' }[st] || '';
}
const scheduleSync = () => { if (!ghTok() || !localStorage.getItem(GISTKEY)) return; clearTimeout(syncT); syncT = setTimeout(() => syncNow(), 2500); };
const ghApi = (path, opts = {}) => fetch('https://api.github.com' + path, { ...opts, headers: { Authorization: 'Bearer ' + ghTok(), Accept: 'application/vnd.github+json', 'Content-Type': 'application/json' } });
const payload = () => JSON.stringify({ v: 1, updated: state.meta.updated, data: { settings: state.settings, groups: state.groups, links: state.links, notes: state.notes, lab: state.lab, layout: state.layout } });
/* force=true: dopo aver inserito un nuovo ID, adotta SEMPRE il remoto (mai sovrascriverlo con i dati locali) */
async function syncNow(force = false) {
  if (!ghTok()) return setSync();
  if (syncing) return; syncing = true; setSync('busy');
  try {
    const id = localStorage.getItem(GISTKEY);
    if (!id) {
      if (!state.meta.updated) { state.meta.updated = Date.now(); }
      const r = await ghApi('/gists', { method: 'POST', body: JSON.stringify({ description: 'home dashboard data', public: false, files: { 'home.json': { content: payload() } } }) });
      if (!r.ok) throw new Error(r.status === 401 ? 'Token GitHub non valido' : 'Errore GitHub ' + r.status);
      const j = await r.json(); localStorage.setItem(GISTKEY, j.id); state.meta.synced = state.meta.updated; saveLocal();
      toast('Gist creato. ID: ' + j.id + ' — incollalo nelle impostazioni degli altri dispositivi', 9000); return setSync('ok');
    }
    const r = await ghApi('/gists/' + id);
    if (r.status === 404) throw new Error('Gist non trovato'); if (r.status === 401) throw new Error('Token GitHub non valido'); if (!r.ok) throw new Error('Errore GitHub ' + r.status);
    const j = await r.json(), f = j.files?.['home.json']; if (!f) throw new Error('Il gist non contiene home.json');
    const remote = JSON.parse(f.truncated ? await (await fetch(f.raw_url)).text() : f.content);
    if (!remote?.data || !Array.isArray(remote.data.links)) throw new Error('Dati remoti non validi');
    const m = state.meta, dirty = m.updated > m.synced, remoteNew = remote.updated > m.synced;
    if (force || (remoteNew && (!dirty || remote.updated > m.updated))) {
      state = normalize({ ...remote.data, meta: { updated: remote.updated, synced: remote.updated } }); saveLocal(); boot(false);
    } else if (dirty) {
      const p = await ghApi('/gists/' + id, { method: 'PATCH', body: JSON.stringify({ files: { 'home.json': { content: payload() } } }) });
      if (!p.ok) throw new Error('Errore GitHub ' + p.status); m.synced = m.updated; saveLocal();
    }
    setSync('ok');
  } catch (e) { setSync('err', e.message); toast('Sync: ' + e.message); } finally { syncing = false; }
}

/* ---------- impostazioni / backup ---------- */
function settings() {
  const s = state.settings;
  openForm('Impostazioni', [
    { type: 'heading', label: 'Generale' },
    { name: 'name', label: 'Il tuo nome', value: s.name },
    { name: 'engine', label: 'Motore di ricerca', type: 'select', options: [['https://www.bing.com/search?q=', 'Bing'], ['https://www.google.com/search?q=', 'Google'], ['https://duckduckgo.com/?q=', 'DuckDuckGo']], value: s.engine },
    { name: 'favicons', label: 'Mostra icone dei siti (richiede domini a DuckDuckGo)', type: 'checkbox', value: s.favicons },
    { type: 'heading', label: 'Todoist' },
    { name: 'todoist', label: 'Token API', type: 'password', value: token() || '', hint: 'Todoist → Impostazioni → Integrazioni → Sviluppatore. Resta solo in questo browser.' },
    { type: 'heading', label: 'Google Calendar' },
    { name: 'gClientId', label: 'OAuth Client ID (opzionale)', value: s.gClientId, hint: 'Con il Client ID vedi la lista di oggi/domani; senza, resta l\'agenda incorporata. Vedi README per crearlo.' },
    { name: 'cals', label: 'Calendari (uno per riga)', type: 'textarea', value: s.calendars.join('\n'), hint: 'Con Client ID: ID calendario da mostrare (vuoto = tutti quelli selezionati). Senza: ID per l\'agenda incorporata.' },
    { type: 'heading', label: 'Sincronizzazione (Gist segreto)' },
    { name: 'gh', label: 'Token GitHub (classico, solo scope "gist")', type: 'password', value: ghTok() || '' },
    { name: 'gist', label: 'ID del Gist', value: localStorage.getItem(GISTKEY) || '', hint: 'Primo dispositivo: lascia vuoto, ne creo uno. Altri dispositivi: incolla l\'ID e verranno scaricati i dati esistenti. Un gist segreto è leggibile da chiunque abbia l\'ID: non è protetto da login.' },
  ], (v) => {
    const before = JSON.stringify(s);
    Object.assign(s, { name: v.name.trim(), engine: v.engine, favicons: v.favicons, gClientId: v.gClientId.trim(), calendars: v.cals.split('\n').map((x) => x.trim()).filter(Boolean) });
    v.todoist.trim() ? localStorage.setItem(TKEY, v.todoist.trim()) : localStorage.removeItem(TKEY);
    const oldTok = ghTok(), oldGist = localStorage.getItem(GISTKEY) || '', newTok = v.gh.trim(), newGist = v.gist.trim();
    newTok ? localStorage.setItem(GHKEY, newTok) : localStorage.removeItem(GHKEY);
    if (newGist) localStorage.setItem(GISTKEY, newGist); else localStorage.removeItem(GISTKEY);
    const gistChanged = newGist && newGist !== oldGist;
    if (JSON.stringify(s) !== before) { if (gistChanged) saveLocal(); else save(); } // le sole credenziali non contano come modifica ai dati
    if (gistChanged) { state.meta.synced = 0; saveLocal(); }
    boot(false);
    if (newTok && (gistChanged || newTok !== oldTok || !newGist)) syncNow(!!gistChanged);
  }, [{ label: 'Esporta', fn: exportData }, { label: 'Importa', fn: importData }]);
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
      state = normalize(d); save(); boot(false); toast('Importato');
    } catch { toast('File non valido'); }
  };
  inp.click();
}

/* ---------- ricerca / scorciatoie ---------- */
$('#search').addEventListener('input', () => { renderLinks(); renderNotes(); });
$('#search').addEventListener('keydown', (e) => {
  if (e.key === 'Escape') { e.target.value = ''; renderLinks(); renderNotes(); e.target.blur(); }
  if (e.key !== 'Enter' || !q()) return;
  const first = document.querySelector('#links .tile'), raw = e.target.value.trim(), direct = safeUrl(raw);
  if (e.shiftKey || (!first && !/^[\w-]+(\.[\w-]+)+(\/\S*)?$|^https?:\/\//.test(raw))) openNew(state.settings.engine + encodeURIComponent(raw));
  else if (first) openNew(first.href);
  else if (direct) openNew(direct);
});
document.addEventListener('keydown', (e) => {
  if (e.key === '/' && !/INPUT|TEXTAREA|SELECT/.test(document.activeElement.tagName) && !$('#dlg').open) { e.preventDefault(); $('#search').focus(); }
});
document.addEventListener('mousemove', (e) => { const t = e.target.closest?.('.tile,.btn'); if (t) { const r = t.getBoundingClientRect(); t.style.setProperty('--mx', e.clientX - r.left + 'px'); t.style.setProperty('--my', e.clientY - r.top + 'px'); } });
$('#qaInput').addEventListener('keydown', async (e) => {
  if (e.key !== 'Enter' || !e.target.value.trim()) return;
  e.target.disabled = true; const ok = await quickAdd(e.target.value.trim()); e.target.disabled = false; if (ok) e.target.value = ''; e.target.focus();
});

/* ---------- collegamenti ---------- */
$('#editToggle').onclick = (e) => { document.body.classList.toggle('editing'); e.currentTarget.classList.toggle('on'); renderLinks(); };
$('#layoutBtn').onclick = () => toggleLayout(!document.body.classList.contains('layouting'));
$('#layoutDone').onclick = () => toggleLayout(false);
$('#layoutReset').onclick = () => { if (confirm('Ripristinare il layout predefinito?')) { state.layout = structuredClone(DEF_LAYOUT); save(); applyLayout(); } };
$('#themeBtn').onclick = appearance;
$('#settingsBtn').onclick = settings;
$('#addLinkBtn').onclick = () => linkForm(null, 'Nuovo link');
$('#addGroupBtn').onclick = addGroup;
$('#addNoteBtn').onclick = () => noteForm(null);
$('#todoRefresh').onclick = loadTodos;
$('#calRefresh').onclick = renderCalendar;
$('#todoFilter').onchange = (e) => { state.settings.todoFilter = e.target.value; save(); loadTodos(); };

function boot() { applyHeader(); applyLayout(); renderLinks(); renderNotes(); renderCalendar(); loadTodos(); setSync(); globalThis.labRefresh?.(); }
setupPanels();
boot();
syncNow();
setInterval(applyHeader, 60000);
setInterval(() => { if (!document.hidden) { renderCalendar(); } }, 300000);
document.addEventListener('visibilitychange', () => { if (!document.hidden) { if (token()) loadTodos(); syncNow(); } });
