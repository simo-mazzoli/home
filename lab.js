'use strict';
/* Studio Lab: studi con timeline, paper, note strutturate (collegabili ai paper), risorse, mappa. Dati in state.lab. */
const LCOL = { blu: '#3b6df0', viola: '#8b5cf6', rosa: '#ec4899', rosso: '#ef4444', arancio: '#f59e0b', verde: '#10b981', azzurro: '#06b6d4', grigio: '#64748b' };
const PSTAT = { toread: 'Da leggere', reading: 'In lettura', read: 'Letto' };
const SSTAT = { active: 'Attivo', paused: 'In pausa', done: 'Concluso' };
const TABS = [['overview', 'Panoramica'], ['papers', 'Paper'], ['notes', 'Note'], ['res', 'Risorse'], ['map', 'Mappa']];
const LS = { sel: null, tab: 'overview', q: '', ps: null, pt: null };

const lab = () => state.lab;
const today0 = () => { const d = new Date(); d.setHours(0, 0, 0, 0); return d; };
const dt = (s) => (s ? new Date(s + 'T00:00') : null);
const fmt = (s) => (s ? dt(s).toLocaleDateString('it-IT', { day: 'numeric', month: 'short', year: 'numeric' }) : '');
const rel = (s) => { const n = Math.round((dt(s) - today0()) / 864e5); return n === 0 ? 'oggi' : n === 1 ? 'domani' : n === -1 ? 'ieri' : n > 0 ? `tra ${n} giorni` : `${-n} giorni fa`; };
const study = (id) => lab().studies.find((s) => s.id === id);
const scol = (id) => LCOL[study(id)?.color] || LCOL.grigio;
const ptitle = (p) => (p.title.length > 42 ? p.title.slice(0, 40) + '…' : p.title);
const plabel = (p) => ptitle(p) + (p.year ? ` (${p.year})` : '');
const lsave = () => { save(); labRefresh(); };
const nextDl = (st) => st.deadlines.filter((d) => !d.done && d.date).sort((a, b) => a.date.localeCompare(b.date))[0];
const progressOf = (st) => {
  if (st.progress != null && st.progress !== '') return +st.progress;
  return st.deadlines.length ? Math.round(100 * st.deadlines.filter((d) => d.done).length / st.deadlines.length) : 0;
};
const papersIn = () => lab().papers.filter((p) => !LS.sel || p.studyIds.includes(LS.sel));
const notesIn = () => lab().notes.filter((n) => !LS.sel || n.studyId === LS.sel);
const resIn = () => lab().resources.filter((r) => !LS.sel || r.studyId === LS.sel);
const norm = (x) => (x || '').toLowerCase();

/* ---------- timeline a progress bar ---------- */
function range(st) {
  const ds = st.deadlines.map((d) => dt(d.date)).filter(Boolean);
  let a = dt(st.start), b = dt(st.end);
  if (!a && ds.length) a = new Date(Math.min(...ds)); if (!b && ds.length) b = new Date(Math.max(...ds));
  return a && b && b > a ? [a, b] : null;
}
function timeline(st, compact) {
  const wrap = h('div', { class: 'tl' + (compact ? ' compact' : '') }), r = range(st), col = LCOL[st.color] || LCOL.blu;
  if (!r) { wrap.append(h('p', { class: 'hint', text: 'Imposta data di inizio e fine (o almeno due scadenze) per vedere la timeline.' })); return wrap; }
  const [a, b] = r, pos = (d) => Math.max(0, Math.min(100, ((d - a) / (b - a)) * 100)), now = today0(), el = pos(now), pr = progressOf(st);
  wrap.append(h('div', { class: 'tl-track' },
    h('div', { class: 'tl-time', style: `width:${el}%` }),
    h('div', { class: 'tl-prog', style: `width:${pr}%;background:${col}` }),
    st.deadlines.filter((d) => d.date).map((d) => h('span', { class: 'tl-mark' + (d.done ? ' done' : dt(d.date) < now ? ' late' : ''), style: `left:${pos(dt(d.date))}%`, title: `${d.title} · ${fmt(d.date)}` })),
    now >= a && now <= b ? h('div', { class: 'tl-today', style: `left:${el}%`, title: 'Oggi' }) : null));
  if (!compact) wrap.append(h('div', { class: 'tl-lab' }, h('span', { text: fmt(st.start || a.toISOString().slice(0, 10)) }),
    h('span', { text: `${pr}% avanzamento · ${Math.round(el)}% del tempo` }), h('span', { text: fmt(st.end || b.toISOString().slice(0, 10)) })));
  return wrap;
}
function nextLine(st) {
  const d = nextDl(st); if (!d) return null;
  return h('span', { class: 'pill' + (dt(d.date) < today0() ? ' late' : ''), text: `⏱ ${d.title} · ${rel(d.date)}` });
}

/* ---------- vista ---------- */
function setView(on) {
  document.body.classList.toggle('inlab', on); $('#labView').hidden = !on; if (on) renderLab();
}
const openLab = (sel) => { if (sel !== undefined) LS.sel = sel; if (location.hash === '#lab') setView(true); else location.hash = 'lab'; };
const closeLab = () => { location.hash = ''; };
function jump(type, id) {
  const it = type === 'paper' ? lab().papers.find((p) => p.id === id) : lab().notes.find((n) => n.id === id); if (!it) return;
  const ok = type === 'paper' ? !LS.sel || it.studyIds.includes(LS.sel) : !LS.sel || it.studyId === LS.sel;
  if (!ok) LS.sel = null;
  LS.tab = type === 'paper' ? 'papers' : 'notes'; LS.q = ''; LS.ps = null; LS.pt = null; renderLab();
  const el = document.querySelector(`[data-lid="${id}"]`); if (el) { el.scrollIntoView({ block: 'center', behavior: 'smooth' }); el.classList.add('flash'); setTimeout(() => el.classList.remove('flash'), 1800); }
}
function renderLab() {
  if ($('#labView').hidden) return;
  if (LS.sel && !study(LS.sel)) LS.sel = null;
  renderSide(); renderMain();
}
const SIDEKEY = 'home.labside';
function renderSide() {
  const col = localStorage.getItem(SIDEKEY) === '1';
  $('.lab-grid').classList.toggle('collapsed', col);
  const mini = (st) => h('div', { class: 'mini' }, h('i', { style: `width:${progressOf(st)}%;background:${LCOL[st.color] || LCOL.blu}` }));
  $('#labSide').replaceChildren(
    h('button', { class: 'btn small side-toggle', text: col ? '»' : '« Comprimi', title: col ? 'Espandi la barra degli studi' : 'Comprimi la barra degli studi',
      onclick: () => { localStorage.setItem(SIDEKEY, col ? '0' : '1'); renderSide(); } }),
    h('div', { class: 'lab-item' + (LS.sel === null ? ' on' : ''), title: 'Tutti gli studi', onclick: () => { LS.sel = null; renderLab(); } }, h('span', { class: 'dot', style: 'background:var(--muted)' }), h('b', { class: 'nm', text: 'Tutti gli studi' }), h('span', { class: 'hint', text: lab().studies.length })),
    ...lab().studies.map((st) => h('div', { class: 'lab-item' + (LS.sel === st.id ? ' on' : ''), title: st.title, onclick: () => { LS.sel = st.id; renderLab(); } },
      h('span', { class: 'dot', style: `background:${LCOL[st.color] || LCOL.blu}` }), h('span', { class: 'nm', text: st.title }), h('span', { class: 'hint', text: SSTAT[st.status] }), mini(st))),
    h('button', { class: 'btn small', text: col ? '+' : '+ Studio', title: 'Nuovo studio', onclick: () => studyForm(null) }));
}
function renderMain() {
  const st = study(LS.sel), counts = { papers: papersIn().length, notes: notesIn().length, res: resIn().length };
  const root = $('#labMain'); root.replaceChildren(
    h('div', { class: 'lab-head' },
      h('h2', { text: st ? st.title : 'Tutti gli studi' }),
      st ? [h('span', { class: 'pill', text: SSTAT[st.status] }), h('button', { class: 'btn small', text: '✎ Modifica studio', onclick: () => studyForm(st) })] : null),
    h('div', { class: 'tabs' }, TABS.map(([k, t]) => h('button', { class: 'tab' + (LS.tab === k ? ' on' : ''), text: t + (counts[k] != null ? ` (${counts[k]})` : ''), onclick: () => { LS.tab = k; LS.q = ''; renderLab(); } }))),
    { overview: tabOverview, papers: tabPapers, notes: tabNotes, res: tabRes, map: tabMap }[LS.tab]());
}

/* ---------- panoramica ---------- */
function tabOverview() {
  const st = study(LS.sel);
  if (!lab().studies.length) return h('div', { class: 'lab-card glass' }, h('p', { class: 'empty', text: 'Nessuno studio. Crea il primo per iniziare a tenere paper, note e scadenze.' }), h('button', { class: 'btn primary', text: '+ Nuovo studio', onclick: () => studyForm(null) }));
  if (!st) {
    const order = { active: 0, paused: 1, done: 2 };
    const up = lab().studies.flatMap((s) => s.deadlines.filter((d) => !d.done && d.date).map((d) => ({ d, s }))).sort((a, b) => a.d.date.localeCompare(b.d.date)).slice(0, 8);
    return h('div', {},
      [...lab().studies].sort((a, b) => order[a.status] - order[b.status]).map((s) => h('div', { class: 'lab-card glass' },
        h('h3', {}, h('span', { class: 'dot', style: `background:${LCOL[s.color] || LCOL.blu}` }), h('a', { href: '#lab', text: s.title, onclick: (e) => { e.preventDefault(); LS.sel = s.id; renderLab(); } }), h('span', { class: 'pill', text: SSTAT[s.status] }), nextLine(s)),
        timeline(s))),
      h('div', { class: 'lab-card glass' }, h('h3', { text: 'Prossime scadenze' }),
        up.length ? up.map(({ d, s }) => h('div', { class: 'dl' }, h('span', { class: 'dot', style: `background:${LCOL[s.color] || LCOL.blu}` }), h('span', { class: 't', text: `${d.title} — ${s.title}` }), h('span', { class: 'pill' + (dt(d.date) < today0() ? ' late' : ''), text: `${fmt(d.date)} · ${rel(d.date)}` }))) : h('p', { class: 'empty', text: 'Nessuna scadenza aperta.' })));
  }
  const dls = [...st.deadlines].sort((a, b) => (a.date || '9').localeCompare(b.date || '9'));
  return h('div', {},
    h('div', { class: 'lab-card glass' }, st.desc ? md(st.desc, () => {}) : h('p', { class: 'hint', text: 'Nessuna descrizione.' }), timeline(st)),
    h('div', { class: 'lab-card glass' },
      h('div', { class: 'lab-head' }, h('h3', { text: 'Scadenze' }), h('button', { class: 'btn small', text: '+ Scadenza', onclick: () => deadlineForm(st, null) })),
      dls.length ? dls.map((d) => h('div', { class: 'dl' + (d.done ? ' done' : '') },
        h('input', { type: 'checkbox', checked: d.done, onchange: (e) => { d.done = e.target.checked; lsave(); } }),
        h('span', { class: 't', text: d.title }),
        d.date ? h('span', { class: 'pill' + (!d.done && dt(d.date) < today0() ? ' late' : ''), text: `${fmt(d.date)} · ${rel(d.date)}` }) : null,
        h('button', { class: 'btn small', text: '✎', onclick: () => deadlineForm(st, d) }))) : h('p', { class: 'empty', text: 'Nessuna scadenza.' })),
    h('div', { class: 'lab-card glass' }, h('div', { class: 'row' },
      h('span', { class: 'pill', text: `📄 ${papersIn().length} paper` }), h('span', { class: 'pill', text: `📝 ${notesIn().length} note` }), h('span', { class: 'pill', text: `🔗 ${resIn().length} risorse` }))));
}
function studyForm(st) {
  openForm(st ? 'Modifica studio' : 'Nuovo studio', [
    { name: 'title', label: 'Titolo', value: st?.title },
    { name: 'desc', label: 'Descrizione (Markdown)', type: 'textarea', value: st?.desc },
    { name: 'start', label: 'Inizio', type: 'date', value: st?.start },
    { name: 'end', label: 'Fine', type: 'date', value: st?.end },
    { name: 'progress', label: 'Avanzamento % (opzionale)', type: 'number', value: st?.progress ?? '', hint: 'Vuoto = calcolato dalle scadenze completate' },
    { name: 'status', label: 'Stato', type: 'select', options: Object.entries(SSTAT), value: st?.status || 'active' },
    { name: 'color', label: 'Colore', type: 'select', options: Object.keys(LCOL).map((k) => [k, k]), value: st?.color || 'blu' },
  ], (v) => {
    if (!v.title.trim()) return false;
    if (v.start && v.end && v.end < v.start) { toast('La fine deve essere dopo l\'inizio'); return false; }
    const data = { title: v.title.trim(), desc: v.desc, start: v.start, end: v.end, progress: v.progress.trim() === '' ? null : Math.max(0, Math.min(100, +v.progress)), status: v.status, color: v.color };
    if (st) Object.assign(st, data); else { const n = { id: uid(), deadlines: [], sections: ['Idee', 'Metodo', 'Risultati', 'Da fare'], ...data }; lab().studies.push(n); LS.sel = n.id; LS.tab = 'overview'; }
    lsave();
  }, st ? [{ label: 'Elimina', cls: 'danger', fn: () => {
    const nn = lab().notes.filter((n) => n.studyId === st.id).length, nr = lab().resources.filter((r) => r.studyId === st.id).length;
    if (!confirm(`Eliminare lo studio "${st.title}" con ${nn} note e ${nr} risorse? I paper restano (senza questo studio).`)) return;
    lab().studies = lab().studies.filter((s) => s.id !== st.id); lab().notes = lab().notes.filter((n) => n.studyId !== st.id); lab().resources = lab().resources.filter((r) => r.studyId !== st.id);
    lab().papers.forEach((p) => { p.studyIds = p.studyIds.filter((x) => x !== st.id); }); LS.sel = null; lsave();
  } }] : []);
}
function deadlineForm(st, d) {
  openForm(d ? 'Modifica scadenza' : 'Nuova scadenza', [
    { name: 'title', label: 'Titolo', value: d?.title }, { name: 'date', label: 'Data', type: 'date', value: d?.date }, { name: 'done', label: 'Completata', type: 'checkbox', value: d?.done },
  ], (v) => {
    if (!v.title.trim()) return false;
    if (d) Object.assign(d, { title: v.title.trim(), date: v.date, done: v.done }); else st.deadlines.push({ id: uid(), title: v.title.trim(), date: v.date, done: v.done });
    lsave();
  }, d ? [{ label: 'Elimina', cls: 'danger', fn: () => { st.deadlines = st.deadlines.filter((x) => x.id !== d.id); lsave(); } }] : []);
}

/* ---------- paper ---------- */
function tabPapers() {
  const all = papersIn(), tags = [...new Set(all.flatMap((p) => p.tags))].sort();
  const list = all.filter((p) => (!LS.ps || p.status === LS.ps) && (!LS.pt || p.tags.includes(LS.pt)) && (!LS.q || norm([p.title, p.authors, p.venue, p.tags.join(' '), p.takeaway].join(' ')).includes(norm(LS.q))));
  const chip = (label, on, fn) => h('button', { class: 'chip' + (on ? ' on' : ''), text: label, onclick: fn });
  return h('div', {},
    h('div', { class: 'lab-toolbar' },
      h('input', { type: 'search', placeholder: 'Cerca nei paper…', value: LS.q, oninput: (e) => { LS.q = e.target.value; const pos = e.target.selectionStart; renderMain(); const i = document.querySelector('.lab-toolbar input'); i.focus(); i.setSelectionRange(pos, pos); } }),
      h('button', { class: 'btn small', text: '📚 Dal repertorio', title: 'Importa dal repertorio Metaphor Theory', onclick: repertoireDialog }),
      h('button', { class: 'btn primary small', text: '+ Paper', onclick: () => paperForm(null) })),
    h('div', { class: 'chips' }, chip('Tutti', !LS.ps, () => { LS.ps = null; renderMain(); }), Object.entries(PSTAT).map(([k, t]) => chip(t, LS.ps === k, () => { LS.ps = LS.ps === k ? null : k; renderMain(); })),
      tags.map((t) => chip('#' + t, LS.pt === t, () => { LS.pt = LS.pt === t ? null : t; renderMain(); }))),
    list.length ? h('div', { class: 'lab-cards' }, list.map(paperCard)) : h('p', { class: 'empty', text: all.length ? 'Nessun paper corrisponde ai filtri.' : 'Ancora nessun paper.' }));
}
function paperCard(p) {
  const linked = lab().notes.filter((n) => n.paperIds.includes(p.id)), u = safeUrl(p.url);
  const order = ['toread', 'reading', 'read'];
  return h('div', { class: 'lcard', 'data-lid': p.id },
    h('div', { class: 'row', style: 'justify-content:space-between;align-items:flex-start' },
      h('h4', {}, u ? h('a', { href: u, target: '_blank', rel: 'noopener noreferrer', text: p.title }) : p.title),
      h('button', { class: 'pill btnlike', text: PSTAT[p.status], title: 'Cambia stato', onclick: () => { p.status = order[(order.indexOf(p.status) + 1) % 3]; lsave(); } })),
    h('div', { class: 'hint', text: [p.authors, p.year, p.venue].filter(Boolean).join(' · ') }),
    p.tags.length ? h('div', { class: 'row' }, p.tags.map((t) => h('span', { class: 'pill', text: '#' + t }))) : null,
    p.takeaway ? md(p.takeaway, () => {}) : null,
    !LS.sel && p.studyIds.length ? h('div', { class: 'row' }, p.studyIds.map((id) => study(id)).filter(Boolean).map((s) => h('span', { class: 'pill', style: `border-color:${LCOL[s.color]}`, text: s.title }))) : null,
    h('div', { class: 'row' }, linked.map((n) => h('button', { class: 'chipx', title: 'Vai alla nota', onclick: () => jump('note', n.id) }, '📝 ' + (n.title || '(nota)')))),
    h('div', { class: 'row' },
      h('button', { class: 'btn small', text: '✎ Modifica', onclick: () => paperForm(p) }),
      h('button', { class: 'btn small', text: '+ Nota collegata', onclick: () => noteForm(null, p.id) })));
}
function paperForm(p) {
  const doi = (u) => (/^10\.\d{4,9}\//.test(u.trim()) ? 'https://doi.org/' + u.trim() : u.trim());
  openForm(p ? 'Modifica paper' : 'Nuovo paper', [
    { name: 'title', label: 'Titolo', value: p?.title }, { name: 'authors', label: 'Autori', value: p?.authors },
    { name: 'year', label: 'Anno', value: p?.year }, { name: 'venue', label: 'Rivista / conferenza', value: p?.venue },
    { name: 'url', label: 'URL o DOI', value: p?.url }, { name: 'status', label: 'Stato', type: 'select', options: Object.entries(PSTAT), value: p?.status || 'toread' },
    { name: 'studyIds', label: 'Studi', type: 'checks', options: lab().studies.map((s) => [s.id, s.title]), value: p ? p.studyIds : LS.sel ? [LS.sel] : [] },
    { name: 'tags', label: 'Tag (separati da virgola)', value: p?.tags.join(', ') },
    { name: 'takeaway', label: 'Appunti / take-away (Markdown)', type: 'textarea', value: p?.takeaway },
  ], (v) => {
    if (!v.title.trim()) return false;
    const url = v.url.trim() ? safeUrl(doi(v.url)) : ''; if (v.url.trim() && !url) { toast('URL non valido'); return false; }
    const data = { title: v.title.trim(), authors: v.authors.trim(), year: v.year.trim(), venue: v.venue.trim(), url, status: v.status, studyIds: v.studyIds, tags: [...new Set(v.tags.split(',').map((t) => t.trim().replace(/^#/, '')).filter(Boolean))], takeaway: v.takeaway };
    if (p) Object.assign(p, data); else lab().papers.push({ id: uid(), ...data });
    lsave();
  }, p ? [{ label: 'Elimina', cls: 'danger', fn: () => { if (!confirm('Eliminare il paper? Le note restano, ma perdono il collegamento.')) return; lab().papers = lab().papers.filter((x) => x.id !== p.id); lab().notes.forEach((n) => { n.paperIds = n.paperIds.filter((x) => x !== p.id); }); lsave(); } }] : []);
}

/* ---------- import dal repertorio (metaphor-theory) ---------- */
const REP_URL = 'https://simo-mazzoli.github.io/metaphor-theory/data.js';
let repCache = null;
async function loadRep() {
  if (repCache) return repCache;
  const r = await fetch(REP_URL); if (!r.ok) throw new Error('Repertorio non raggiungibile (' + r.status + ')');
  const t = await r.text(), w = JSON.parse(t.slice(t.indexOf('['), t.lastIndexOf(']') + 1));
  if (!Array.isArray(w)) throw new Error('Formato del repertorio inatteso'); return (repCache = w);
}
const slug = (x) => x.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
const fromRep = (w, sids) => ({
  id: uid(), repId: w.id, title: w.title, authors: w.author, year: String(w.label || w.year), venue: w.bib?.cont || w.bib?.pub || w.source || '',
  url: safeUrl(w.link || (w.bib?.doi ? 'https://doi.org/' + w.bib.doi : '')) || '', status: 'toread', studyIds: sids,
  tags: [...new Set([...(w.tags || []).map(slug), w.kind].filter(Boolean))], takeaway: w.summary || '',
});
function repertoireDialog() {
  const dlg = $('#dlg'), form = $('#dlgForm'); dlg.style.width = 'min(780px,94vw)'; dlg.addEventListener('close', () => { dlg.style.width = ''; }, { once: true });
  const sel = new Set(); let q = '', tag = null, kind = null, works = [];
  const have = (w) => lab().papers.find((p) => p.repId === w.id || norm(p.title) === norm(w.title));
  const studyBoxes = lab().studies.map((s) => h('label', { class: 'chk' }, h('input', { type: 'checkbox', value: s.id, checked: LS.sel === s.id }), ' ' + s.title));
  const list = h('div', { class: 'checks rep-list' }, h('p', { class: 'empty', text: 'Carico il repertorio…' }));
  const chips = h('div', { class: 'chips' }), go = h('button', { type: 'submit', class: 'btn primary', text: 'Aggiungi', disabled: true });
  const visible = () => works.filter((w) => (!tag || w.tags.includes(tag)) && (!kind || w.kind === kind) && (!q || norm([w.author, w.title, w.year, w.theory, w.tags.join(' ')].join(' ')).includes(norm(q))));
  const upd = () => { go.textContent = `Aggiungi ${sel.size}`; go.disabled = !sel.size; };
  const draw = () => {
    const vis = visible(); list.replaceChildren();
    vis.forEach((w) => list.append(h('label', { class: 'chk rep-row' },
      h('input', { type: 'checkbox', checked: sel.has(w.id), onchange: (e) => { e.target.checked ? sel.add(w.id) : sel.delete(w.id); upd(); } }), ' ',
      h('b', { text: w.author }), ` (${w.label || w.year}) ${w.title} `, have(w) ? h('span', { class: 'pill', text: 'già nel Lab' }) : null, h('span', { class: 'hint', text: ' ' + w.kind }))));
    if (!vis.length) list.append(h('p', { class: 'empty', text: 'Nessun risultato.' }));
    chips.replaceChildren(h('button', { type: 'button', class: 'chip' + (!tag ? ' on' : ''), text: 'Tutti', onclick: () => { tag = null; draw(); } }),
      ...[...new Set(works.flatMap((w) => w.tags))].sort().map((t) => h('button', { type: 'button', class: 'chip' + (tag === t ? ' on' : ''), text: t, onclick: () => { tag = tag === t ? null : t; draw(); } })));
    upd();
  };
  form.replaceChildren(h('h3', { text: 'Importa dal repertorio Metaphor Theory' }),
    h('div', { class: 'lab-toolbar' },
      h('input', { type: 'search', placeholder: 'Cerca autore, titolo, anno, teoria…', oninput: (e) => { q = e.target.value; draw(); } }),
      h('select', { class: 'btn small', onchange: (e) => { kind = e.target.value || null; draw(); } }, h('option', { value: '', text: 'Ogni tipo' }), ...['theory', 'experiment', 'review', 'corpus', 'computational', 'method'].map((k) => h('option', { value: k, text: k }))),
      h('button', { type: 'button', class: 'btn small', text: 'Seleziona i visibili', onclick: () => { visible().forEach((w) => sel.add(w.id)); draw(); } }),
      h('button', { type: 'button', class: 'btn small', text: 'Deseleziona', onclick: () => { sel.clear(); draw(); } })),
    chips, list,
    h('label', { text: 'Aggiungi agli studi' }), h('div', { class: 'checks' }, studyBoxes.length ? studyBoxes : h('span', { class: 'hint', text: 'Nessuno studio: i paper saranno visibili solo in "Tutti gli studi".' })),
    h('div', { class: 'actions' }, h('button', { type: 'button', class: 'btn', text: 'Annulla', onclick: () => dlg.close() }), go));
  form.onsubmit = (e) => {
    e.preventDefault(); const sids = studyBoxes.map((l) => l.firstChild).filter((i) => i.checked).map((i) => i.value); let added = 0, merged = 0;
    works.filter((w) => sel.has(w.id)).forEach((w) => {
      const ex = have(w);
      if (ex) { const n = ex.studyIds.length; ex.studyIds = [...new Set([...ex.studyIds, ...sids])]; if (!ex.repId) ex.repId = w.id; if (ex.studyIds.length > n) merged++; }
      else { lab().papers.push(fromRep(w, sids)); added++; }
    });
    lsave(); dlg.close(); toast(`${added} paper aggiunti` + (merged ? `, ${merged} già presenti collegati allo studio` : ''));
  };
  dlg.showModal();
  loadRep().then((w) => { works = [...w].sort((a, b) => a.year - b.year); draw(); }).catch((e) => list.replaceChildren(h('p', { class: 'empty', text: '⚠ ' + e.message })));
}

/* ---------- note strutturate ---------- */
let dragNote = null;
function sectionsFor() {
  const st = study(LS.sel), base = st ? [...st.sections] : [...new Set(lab().studies.flatMap((s) => s.sections))];
  notesIn().forEach((n) => { const s = n.section || 'Altro'; if (!base.includes(s)) base.push(s); });
  return base;
}
function tabNotes() {
  if (!lab().studies.length) return h('p', { class: 'empty', text: 'Crea prima uno studio.' });
  const st = study(LS.sel), secs = sectionsFor(), list = notesIn().filter((n) => !LS.q || norm(n.title + ' ' + n.body).includes(norm(LS.q)));
  return h('div', {},
    h('div', { class: 'lab-toolbar' },
      h('input', { type: 'search', placeholder: 'Cerca nelle note…', value: LS.q, oninput: (e) => { LS.q = e.target.value; const pos = e.target.selectionStart; renderMain(); const i = document.querySelector('.lab-toolbar input'); i.focus(); i.setSelectionRange(pos, pos); } }),
      st ? h('button', { class: 'btn small', text: 'Sezioni…', onclick: () => sectionsForm(st) }) : null,
      h('button', { class: 'btn primary small', text: '+ Nota', onclick: () => noteForm(null) })),
    h('div', { class: 'cols' }, secs.map((name) => {
      const items = list.filter((n) => (n.section || 'Altro') === name);
      return h('div', { class: 'col',
        ondragover: (e) => { if (dragNote) { e.preventDefault(); e.currentTarget.classList.add('drag-over'); } },
        ondragleave: (e) => e.currentTarget.classList.remove('drag-over'),
        ondrop: (e) => { e.preventDefault(); const n = lab().notes.find((x) => x.id === dragNote); dragNote = null; if (n) { n.section = name; n.ts = Date.now(); lsave(); } } },
        h('div', { class: 'col-h' }, h('span', { text: name }), h('span', { class: 'hint', text: items.length })),
        items.sort((a, b) => b.ts - a.ts).map(noteCard));
    })));
}
function noteCard(n) {
  const toggle = (i) => { const ls = n.body.split('\n'); ls[i] = ls[i].replace(/\[( |x|X)\]/, (_, c) => (c === ' ' ? '[x]' : '[ ]')); n.body = ls.join('\n'); lsave(); };
  const papers = n.paperIds.map((id) => lab().papers.find((p) => p.id === id)).filter(Boolean);
  return h('div', { class: 'lcard', 'data-lid': n.id, draggable: true, ondragstart: () => { dragNote = n.id; }, ondragend: () => { dragNote = null; } },
    h('h4', {}, !LS.sel ? h('span', { class: 'dot', style: `background:${scol(n.studyId)};margin-right:6px`, title: study(n.studyId)?.title }) : null, n.title || '(senza titolo)'),
    n.body ? h('div', { style: 'max-height:200px;overflow:auto' }, md(n.body, toggle)) : null,
    papers.length ? h('div', { class: 'row' }, papers.map((p) => h('button', { class: 'chipx', title: 'Vai al paper', onclick: () => jump('paper', p.id) }, '📄 ' + plabel(p)))) : null,
    h('div', { class: 'row' }, h('button', { class: 'btn small', text: '✎ Modifica', onclick: () => noteForm(n) })));
}
function noteForm(n, paperId) {
  if (!lab().studies.length) return toast('Crea prima uno studio');
  const sid = n?.studyId || LS.sel || lab().studies[0].id, sorted = [...lab().papers].sort((a, b) => (b.studyIds.includes(sid) - a.studyIds.includes(sid)) || a.title.localeCompare(b.title));
  openForm(n ? 'Modifica nota' : 'Nuova nota', [
    { name: 'title', label: 'Titolo', value: n?.title },
    { name: 'body', label: 'Testo (Markdown, - [ ] per le checklist)', type: 'textarea', value: n?.body },
    { name: 'studyId', label: 'Studio', type: 'select', options: lab().studies.map((s) => [s.id, s.title]), value: sid },
    { name: 'section', label: 'Sezione', value: n?.section ?? study(sid).sections[0], list: [...new Set(lab().studies.flatMap((s) => s.sections))] },
    { name: 'paperIds', label: 'Paper collegati', type: 'checks', options: sorted.map((p) => [p.id, plabel(p)]), value: n ? n.paperIds : paperId ? [paperId] : [] },
  ], (v) => {
    if (!v.title.trim() && !v.body.trim()) return false;
    const data = { title: v.title.trim(), body: v.body, studyId: v.studyId, section: v.section.trim() || 'Altro', paperIds: v.paperIds };
    if (n) Object.assign(n, data, { ts: Date.now() }); else lab().notes.push({ id: uid(), ts: Date.now(), ...data });
    const st = study(v.studyId); if (st && !st.sections.includes(data.section) && data.section !== 'Altro') st.sections.push(data.section);
    if (LS.sel) LS.sel = v.studyId;
    lsave();
  }, n ? [{ label: 'Elimina', cls: 'danger', fn: () => { if (confirm('Eliminare la nota?')) { lab().notes = lab().notes.filter((x) => x.id !== n.id); lsave(); } } }] : []);
}
function sectionsForm(st) {
  openForm('Sezioni delle note', [{ name: 's', label: 'Una per riga, nell\'ordine in cui vuoi vederle', type: 'textarea', value: st.sections.join('\n') }],
    (v) => { const s = [...new Set(v.s.split('\n').map((x) => x.trim()).filter(Boolean))]; if (!s.length) return false; st.sections = s; lsave(); });
}

/* ---------- risorse ---------- */
function tabRes() {
  if (!lab().studies.length) return h('p', { class: 'empty', text: 'Crea prima uno studio.' });
  const list = resIn(), kinds = [...new Set(list.map((r) => r.kind || 'Altro'))].sort();
  return h('div', {},
    h('div', { class: 'lab-toolbar' }, h('span', { style: 'flex:1' }), h('button', { class: 'btn primary small', text: '+ Risorsa', onclick: () => resForm(null) })),
    list.length ? kinds.map((k) => h('div', { class: 'group' },
      h('div', { class: 'group-head' }, h('span', { class: 'name', text: k }), h('span', { class: 'hint', text: `(${list.filter((r) => (r.kind || 'Altro') === k).length})` })),
      h('div', { class: 'tiles' }, list.filter((r) => (r.kind || 'Altro') === k).map((r) => h('a', { class: 'tile', href: safeUrl(r.url) || '#', target: '_blank', rel: 'noopener noreferrer', title: r.url },
        h('span', { class: 'dot', style: `background:${scol(r.studyId)}` }), h('span', { class: 't', text: r.title }),
        h('span', { class: 'tile-tools', style: 'display:flex' }, h('button', { text: '✎', onclick: (e) => { e.preventDefault(); e.stopPropagation(); resForm(r); } }))))))) : h('p', { class: 'empty', text: 'Ancora nessuna risorsa (dataset, codice, documenti, strumenti…).' }));
}
function resForm(r) {
  openForm(r ? 'Modifica risorsa' : 'Nuova risorsa', [
    { name: 'title', label: 'Titolo', value: r?.title }, { name: 'url', label: 'URL', value: r?.url },
    { name: 'kind', label: 'Tipo', value: r?.kind ?? 'Documento', list: [...new Set(['Dataset', 'Codice', 'Documento', 'Strumento', 'Altro', ...lab().resources.map((x) => x.kind).filter(Boolean)])] },
    { name: 'studyId', label: 'Studio', type: 'select', options: lab().studies.map((s) => [s.id, s.title]), value: r?.studyId || LS.sel || lab().studies[0].id },
  ], (v) => {
    const url = safeUrl(v.url); if (!url) { toast('URL non valido'); return false; }
    const data = { title: v.title.trim() || new URL(url).hostname, url, kind: v.kind.trim() || 'Altro', studyId: v.studyId };
    if (r) Object.assign(r, data); else lab().resources.push({ id: uid(), ...data });
    lsave();
  }, r ? [{ label: 'Elimina', cls: 'danger', fn: () => { lab().resources = lab().resources.filter((x) => x.id !== r.id); lsave(); } }] : []);
}

/* ---------- mappa paper ↔ note ---------- */
function tabMap() {
  const papers = papersIn(), notes = notesIn(), NS = 'http://www.w3.org/2000/svg';
  if (!papers.length && !notes.length) return h('p', { class: 'empty', text: 'Aggiungi paper e note collegate per vedere la mappa.' });
  const sv = (tag, attrs = {}, ...kids) => { const e = document.createElementNS(NS, tag); for (const [k, v] of Object.entries(attrs)) e.setAttribute(k, v); kids.forEach((c) => e.append(c)); return e; };
  const RH = 38, H = Math.max(papers.length, notes.length) * RH + 20, py = new Map(papers.map((p, i) => [p.id, 22 + i * RH])), ny = new Map(notes.map((n, i) => [n.id, 22 + i * RH]));
  const svg = sv('svg', { class: 'map', viewBox: `0 0 800 ${H}` }), edges = [], nodes = [];
  const linkedP = new Set(), linkedN = new Set();
  notes.forEach((n) => n.paperIds.forEach((pid) => { if (!py.has(pid)) return; linkedP.add(pid); linkedN.add(n.id); const y1 = py.get(pid), y2 = ny.get(n.id);
    const e = sv('path', { class: 'edge', d: `M330,${y1} C410,${y1} 390,${y2} 470,${y2}`, stroke: scol(n.studyId), 'data-p': pid, 'data-n': n.id }); edges.push(e); svg.append(e); }));
  const node = (x, y, text, color, id, type, faint) => {
    const g = sv('g', { class: 'node' + (faint ? ' faint' : ''), 'data-id': id, 'data-t': type }, sv('rect', { x, y: y - 15, width: 310, height: 30, rx: 8, stroke: color }), sv('text', { x: x + 12, y: y + 4 }, document.createTextNode(text.length > 44 ? text.slice(0, 42) + '…' : text)));
    g.addEventListener('click', () => jump(type, id));
    g.addEventListener('mouseenter', () => {
      edges.forEach((e) => e.classList.toggle('dim', !(type === 'paper' ? e.dataset.p === id : e.dataset.n === id)));
      nodes.forEach((o) => { const rel2 = o === g || edges.some((e) => !e.classList.contains('dim') && (e.dataset.p === o.dataset.id || e.dataset.n === o.dataset.id)); o.classList.toggle('dim', !rel2); });
    });
    g.addEventListener('mouseleave', () => { edges.forEach((e) => e.classList.remove('dim')); nodes.forEach((o) => o.classList.remove('dim')); });
    nodes.push(g); svg.append(g);
  };
  papers.forEach((p) => node(20, py.get(p.id), '📄 ' + plabel(p), p.studyIds[0] ? scol(p.studyIds[0]) : LCOL.grigio, p.id, 'paper', !linkedP.has(p.id)));
  notes.forEach((n) => node(470, ny.get(n.id), '📝 ' + (n.title || '(nota)'), scol(n.studyId), n.id, 'note', !linkedN.has(n.id)));
  return h('div', { class: 'lab-card glass' }, h('p', { class: 'hint', text: 'Paper a sinistra, note a destra. Passa il mouse per evidenziare i collegamenti, clicca per aprire. Quelli opachi non hanno collegamenti.' }), svg);
}

/* ---------- pannello nella home ---------- */
function labPanel() {
  const r = $('#labPanel'); if (!r) return; r.replaceChildren();
  const act = lab().studies.filter((s) => s.status !== 'done');
  if (!lab().studies.length) return r.append(h('p', { class: 'empty', text: 'Nessuno studio ancora.' }), h('button', { class: 'btn', text: '+ Crea il primo studio', onclick: () => { openLab(null); studyForm(null); } }));
  r.append(h('div', { class: 'lab-mini-grid' }, act.map((s) => h('div', { class: 'lcard clk', onclick: () => openLab(s.id) },
    h('div', { class: 'row' }, h('span', { class: 'dot', style: `background:${LCOL[s.color] || LCOL.blu}` }), h('h4', { text: s.title })),
    timeline(s, true), h('div', { class: 'row' }, h('span', { class: 'hint', text: progressOf(s) + '%' }), nextLine(s))))));
  if (!act.length) r.append(h('p', { class: 'empty', text: 'Tutti gli studi sono conclusi.' }));
}
function labRefresh() { labPanel(); renderLab(); }
globalThis.labRefresh = labRefresh;

$('#labBtn').onclick = () => openLab();
$('#labOpen').onclick = () => openLab(null);
$('#labBack').onclick = closeLab;
addEventListener('hashchange', () => setView(location.hash === '#lab'));
setView(location.hash === '#lab');
labPanel();
