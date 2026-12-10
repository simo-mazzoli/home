'use strict';
/* Sync via Gist: cifratura AES-GCM (passphrase) + merge a tre vie (base, locale, remoto).
   Caricato PRIMA di app.js: nessun uso di funzioni di app.js al caricamento, solo a runtime. */
const PASSKEY = 'home.sync.pass', BASEKEY = 'home.sync.base', PREVKEY = 'home.sync.prev';
const ghTok = () => localStorage.getItem('home.gh.token');
const getPass = () => localStorage.getItem(PASSKEY) || '';
const gistId = () => localStorage.getItem('home.gist.id');

/* ---------- confronto e merge ---------- */
const isObj = (x) => x && typeof x === 'object' && !Array.isArray(x);
function deq(a, b) {
  if (a === b) return true;
  if (!a || !b || typeof a !== 'object' || typeof b !== 'object' || Array.isArray(a) !== Array.isArray(b)) return false;
  if (Array.isArray(a)) return a.length === b.length && a.every((x, i) => deq(x, b[i]));
  const ka = Object.keys(a).filter((k) => a[k] !== undefined), kb = Object.keys(b).filter((k) => b[k] !== undefined);
  return ka.length === kb.length && ka.every((k) => deq(a[k], b[k]));
}
const D = (s) => { const n = normalize(s); return { settings: n.settings, groups: n.groups, links: n.links, notes: n.notes, lab: n.lab, layout: n.layout }; };
const clone = (x) => structuredClone(x);

function setMerge(B, L, R) {
  const inB = (x) => B.some((y) => y === x), inL = (x) => L.includes(x), inR = (x) => R.includes(x);
  return [...L, ...R.filter((x) => !inL(x))].filter((x) => !(inB(x) && (!inL(x) || !inR(x))));
}
function mergeById(B, L, R, win) {
  const m = (a) => new Map(a.map((x) => [x.id, x])), mb = m(B), ml = m(L), mr = m(R);
  const first = win === 'local' ? [L, R] : [R, L], ids = [...new Set([...first[0], ...first[1], ...B].map((x) => x.id))], out = [];
  for (const id of ids) {
    const b = mb.get(id), l = ml.get(id), r = mr.get(id);
    if (!l && !r) continue;
    if (l && r) { out.push(merge3(b, l, r, win, 'item')); continue; }
    const present = l || r;
    if (!b) { out.push(present); continue; }          // aggiunto da un solo lato
    if (deq(present, b)) continue;                    // cancellato da un lato, invariato nell'altro: vince la cancellazione
    if ((l ? 'local' : 'remote') === win) out.push(present); // modificato qui, cancellato là: decide il lato più recente
  }
  return out;
}
function merge3(b, l, r, win, key) {
  if (deq(l, r)) return l;
  if (deq(l, b)) return r;
  if (deq(r, b)) return l;
  if (isObj(l) && isObj(r)) {
    const bb = isObj(b) ? b : {}, out = {};
    for (const k of new Set([...Object.keys(l), ...Object.keys(r)])) { const v = merge3(bb[k], l[k], r[k], win, k); if (v !== undefined) out[k] = v; }
    return out;
  }
  const arr = (x) => (Array.isArray(x) ? x : x == null ? [] : null), L = arr(l), R = arr(r), B = arr(b);
  if (L && R && B) {
    const all = [L, R, B];
    if (all.some((a) => a.length) && all.every((a) => a.every((e) => isObj(e) && typeof e.id === 'string'))) return mergeById(B, L, R, win);
    if (all.every((a) => a.every((e) => e === null || typeof e !== 'object')) && key !== 'order' && key !== 'sections') return setMerge(B, L, R);
  }
  return win === 'local' ? l : r;
}
function cleanRefs(d) {
  const sid = new Set(d.lab.studies.map((x) => x.id)), pid = new Set(d.lab.papers.map((x) => x.id)), gid = new Set(d.groups.map((x) => x.id));
  d.lab.papers.forEach((p) => { p.studyIds = (p.studyIds || []).filter((x) => sid.has(x)); });
  d.lab.notes.forEach((n) => { n.paperIds = (n.paperIds || []).filter((x) => pid.has(x)); });
  const orphan = d.links.filter((l) => !gid.has(l.group));
  if (orphan.length) { let g = d.groups.find((x) => x.name === 'Recuperati'); if (!g) { g = { id: 'recuperati', name: 'Recuperati' }; d.groups.push(g); } orphan.forEach((l) => { l.group = g.id; }); }
  return d;
}
const mergeData = (base, local, remote, win) => D(cleanRefs(D(merge3(clone(base), clone(local), clone(remote), win))));

/* ---------- cifratura ---------- */
const E8 = new TextEncoder(), D8 = new TextDecoder(), keyCache = new Map(), ITER = 600000;
const b64 = (buf) => { const u = new Uint8Array(buf); let s = ''; for (let i = 0; i < u.length; i += 0x8000) s += String.fromCharCode.apply(null, u.subarray(i, i + 0x8000)); return btoa(s); };
const unb64 = (s) => Uint8Array.from(atob(s), (c) => c.charCodeAt(0));
async function deriveKey(pass, salt, iter) {
  const ck = iter + '|' + salt + '|' + pass; if (keyCache.has(ck)) return keyCache.get(ck);
  const km = await crypto.subtle.importKey('raw', E8.encode(pass), 'PBKDF2', false, ['deriveKey']);
  const k = await crypto.subtle.deriveKey({ name: 'PBKDF2', salt: unb64(salt), iterations: iter, hash: 'SHA-256' }, km, { name: 'AES-GCM', length: 256 }, false, ['encrypt', 'decrypt']);
  keyCache.set(ck, k); return k;
}
async function buildFile(data, pass, salt, updated) {
  if (!pass) return JSON.stringify({ v: 1, updated, data });
  salt = salt || b64(crypto.getRandomValues(new Uint8Array(16)));
  const key = await deriveKey(pass, salt, ITER), iv = crypto.getRandomValues(new Uint8Array(12));
  const ct = await crypto.subtle.encrypt({ name: 'AES-GCM', iv, additionalData: E8.encode('home-sync-v2|' + updated) }, key, E8.encode(JSON.stringify(data)));
  return JSON.stringify({ v: 2, updated, enc: { alg: 'AES-GCM', kdf: 'PBKDF2-SHA256', iter: ITER, salt, iv: b64(iv) }, ct: b64(ct) });
}
async function decryptFile(f, pass) {
  const e = f.enc; if (!e || e.alg !== 'AES-GCM' || e.kdf !== 'PBKDF2-SHA256' || !(e.iter >= 1e5 && e.iter <= 2e6)) throw new Error('Formato di cifratura non supportato');
  const key = await deriveKey(pass, e.salt, e.iter);
  try { return JSON.parse(D8.decode(await crypto.subtle.decrypt({ name: 'AES-GCM', iv: unb64(e.iv), additionalData: E8.encode('home-sync-v2|' + f.updated) }, key, unb64(f.ct)))); }
  catch { throw new Error('Passphrase errata o dati alterati'); }
}

/* ---------- GitHub ---------- */
const ghApi = (path, opts = {}) => fetch('https://api.github.com' + path, { ...opts, headers: { Authorization: 'Bearer ' + ghTok(), Accept: 'application/vnd.github+json', 'Content-Type': 'application/json' } });
const httpErr = (r) => new Error(r.status === 401 ? 'Token GitHub non valido' : r.status === 403 ? 'GitHub: accesso negato o limite di richieste' : 'Errore GitHub ' + r.status);
async function fetchGist(id, sha) {
  const r = await ghApi('/gists/' + id + (sha ? '/' + sha : ''));
  if (r.status === 404) throw new Error('Gist non trovato (se è stato migrato, inserisci il nuovo ID nelle impostazioni)');
  if (!r.ok) throw httpErr(r); return r.json();
}
async function readFile(j) {
  const f = j.files?.['home.json']; if (!f) throw new Error('Il gist non contiene home.json');
  return JSON.parse(f.truncated ? await (await fetch(f.raw_url)).text() : f.content);
}
async function openRemote(file, pass, skipDecrypt) {
  if (file.v === 3 && file.moved) return { moved: file.moved };
  if (file.v === 2) {
    const o = { encrypted: true, updated: file.updated || 0, salt: file.enc?.salt };
    if (skipDecrypt) return { ...o, data: null };
    if (!pass) throw new Error('Il Gist è cifrato: inserisci la passphrase nelle impostazioni');
    const plain = await decryptFile(file, pass); if (!Array.isArray(plain?.links)) throw new Error('Dati remoti non validi');
    return { ...o, data: D(plain) };
  }
  if (file.v === 1 && Array.isArray(file.data?.links)) return { encrypted: false, updated: file.updated || 0, data: D(file.data) };
  throw new Error('Dati remoti non validi');
}
const loadBase = (id) => { try { const b = JSON.parse(localStorage.getItem(BASEKEY)); return b && b.gist === id ? D(b.data) : null; } catch { return null; } };
const saveBase = (id, data) => { try { localStorage.setItem(BASEKEY, JSON.stringify({ gist: id, data })); } catch {} };

/* ---------- stato locale / altre schede ---------- */
let reloadPending = false;
function rerender() { applyHeader(); applyLayout(); renderLinks(); renderNotes(); globalThis.labRefresh?.(); }
function reloadFromStorage() {
  const fresh = load(); if (deq(D(fresh), D(state)) && fresh.meta.updated === state.meta.updated) return false;
  state = fresh; rerender(); return true;
}
addEventListener('storage', (e) => { if (e.key !== 'home.v1') return; if (document.getElementById('dlg').open) reloadPending = true; else reloadFromStorage(); });
document.getElementById('dlg').addEventListener('close', () => { if (reloadPending) { reloadPending = false; reloadFromStorage(); } });

function applyData(snap, merged, stamp) {
  const now = D(state), final = deq(now, snap) ? merged : merge3(clone(snap), clone(now), clone(merged), 'local'), changed = !deq(now, final);
  if (changed) { try { localStorage.setItem(PREVKEY, JSON.stringify(now)); } catch {} }
  const m = state.meta;
  state = normalize({ ...clone(final), meta: { updated: Math.max(m.updated, stamp || 0), synced: stamp ?? m.synced } }); saveLocal();
  if (changed) rerender(); return final;
}

/* ---------- sincronizzazione ---------- */
let syncT, syncing = false, pendingSync = false;
function setSync(st, msg) {
  const el = $('#syncState'); el.hidden = !ghTok(); el.className = 'sync' + (st === 'err' ? ' err' : '');
  el.textContent = { ok: `☁${getPass() ? '🔒' : ''} ✓`, busy: '☁ …', err: '☁ !' }[st] || '☁'; el.title = msg || { ok: getPass() ? 'Sincronizzato (cifrato)' : 'Sincronizzato', busy: 'Sincronizzo…' }[st] || '';
}
const scheduleSync = () => { if (!ghTok() || !gistId()) return; clearTimeout(syncT); syncT = setTimeout(() => syncNow(), 2500); };

/* opts: force = adotta SEMPRE il remoto (nuovo ID inserito); overwrite = sovrascrivi il remoto con i dati locali (cambio passphrase);
   allowPlain = consenti di scrivere in chiaro su un gist cifrato (solo se l'utente ha disattivato la cifratura) */
async function syncNow(opts = {}) {
  if (!ghTok()) return setSync();
  if (document.getElementById('dlg').open) { clearTimeout(syncT); syncT = setTimeout(() => syncNow(opts), 4000); return; }
  if (syncing) { pendingSync = true; return; }
  syncing = true; setSync('busy');
  try {
    for (let i = 0; ; i++) { if (i >= 4) throw new Error('Conflitto di sincronizzazione, riprova'); if ((await syncOnce(opts)) !== 'retry') break; }
    setSync('ok');
  } catch (e) { setSync('err', e.message); toast('Sync: ' + e.message); }
  finally { syncing = false; if (pendingSync) { pendingSync = false; scheduleSync(); } }
}

async function syncOnce(opts) {
  reloadFromStorage();
  const pass = getPass(), id = gistId(), snap = clone(D(state)), stamp = Date.now();
  if (!id) {
    const r = await ghApi('/gists', { method: 'POST', body: JSON.stringify({ description: 'home dashboard data', public: false, files: { 'home.json': { content: await buildFile(snap, pass, null, stamp) } } }) });
    if (!r.ok) throw httpErr(r);
    const j = await r.json(); localStorage.setItem('home.gist.id', j.id); saveBase(j.id, snap); applyData(snap, snap, stamp);
    toast(`Gist ${pass ? 'cifrato ' : ''}creato. ID: ${j.id} — incollalo negli altri dispositivi`, 10000); return 'done';
  }
  const j = await fetchGist(id), file = await readFile(j), rem = await openRemote(file, pass, !!opts.overwrite);
  if (rem.moved) { localStorage.setItem('home.gist.id', rem.moved); toast('Gist migrato: uso il nuovo ID (cifrato)'); return 'retry'; }
  if (!pass && rem.encrypted && !opts.allowPlain) throw new Error('Il Gist è cifrato: inserisci la passphrase nelle impostazioni'); // mai scrivere in chiaro per errore
  const version = j.history?.[0]?.version, base = loadBase(id), m = state.meta;
  const winner = m.updated >= rem.updated ? 'local' : 'remote';
  const cleanLegacy = (m.synced > 0 && m.updated <= m.synced) || (m.updated === 0 && m.synced === 0);
  let merged, push;
  if (opts.overwrite) { merged = snap; push = true; }
  else if (opts.force) { merged = rem.data; push = false; }
  else if (deq(snap, rem.data)) { merged = snap; push = false; }
  else if (base && deq(snap, base)) { merged = rem.data; push = false; }
  else if (base && deq(rem.data, base)) { merged = snap; push = true; }
  else if (!base && cleanLegacy) { merged = rem.data; push = false; }
  else { merged = mergeData(base || {}, snap, rem.data, winner); push = !deq(merged, rem.data); }

  if (pass && !rem.encrypted) { // il gist ha una cronologia in chiaro: non lo cifro "sul posto", ne creo uno nuovo
    const r = await ghApi('/gists', { method: 'POST', body: JSON.stringify({ description: 'home dashboard data', public: false, files: { 'home.json': { content: await buildFile(merged, pass, null, stamp) } } }) });
    if (!r.ok) throw httpErr(r);
    const nj = await r.json(); localStorage.setItem('home.gist.id', nj.id); saveBase(nj.id, merged); applyData(snap, merged, stamp);
    await retireOldGist(id, nj.id); return 'done';
  }
  if (push) {
    const j2 = await fetchGist(id); if (j2.history?.[0]?.version !== version) return 'retry'; // qualcun altro ha scritto nel frattempo
    try {
      const salt = rem.encrypted && rem.data ? rem.salt : null;
      const p = await ghApi('/gists/' + id, { method: 'PATCH', body: JSON.stringify({ files: { 'home.json': { content: await buildFile(merged, pass, salt, stamp) } } }) });
      if (!p.ok) throw httpErr(p);
    } catch (e) { applyData(snap, merged, null); throw e; } // tengo comunque il risultato del merge in locale (resta "da sincronizzare")
    saveBase(id, merged); const final = applyData(snap, merged, stamp);
    if (!deq(final, merged)) scheduleSync(); return 'done';
  }
  saveBase(id, merged); const final = applyData(snap, merged, rem.updated || stamp);
  if (!deq(final, merged)) scheduleSync(); return 'done';
}

async function retireOldGist(oldId, newId) {
  const del = confirm(`Ho creato un nuovo Gist CIFRATO (ID ${newId}) e il vecchio (${oldId}) conserva la cronologia in chiaro.\n\nEliminare ora il vecchio Gist? (irreversibile)\n\nOK = elimina · Annulla = lo lascio, ma andrà eliminato a mano da gist.github.com`);
  if (del) { const r = await ghApi('/gists/' + oldId, { method: 'DELETE' }); toast(r.ok || r.status === 204 ? 'Vecchio gist eliminato. Sugli altri dispositivi inserisci il nuovo ID.' : 'Eliminazione non riuscita: fallo da gist.github.com', 9000); }
  else { await ghApi('/gists/' + oldId, { method: 'PATCH', body: JSON.stringify({ files: { 'home.json': { content: JSON.stringify({ v: 3, moved: newId, updated: Date.now() }) } } }) }).catch(() => {}); toast('Gist migrato. Elimina a mano il vecchio da gist.github.com (la cronologia è in chiaro).', 10000); }
}

/* ---------- versioni ---------- */
async function versionsDialog() {
  const id = gistId(); if (!ghTok() || !id) return toast('Configura prima la sincronizzazione');
  const dlg = $('#dlg'), form = $('#dlgForm'), list = h('div', { class: 'checks rep-list' }, h('p', { class: 'empty', text: 'Carico…' }));
  form.replaceChildren(h('h3', { text: 'Versioni' }), h('p', { class: 'hint', text: 'Ripristinare una versione la rende lo stato corrente (e viene sincronizzata). Le versioni cifrate richiedono la passphrase.' }), list,
    h('div', { class: 'actions' }, h('button', { type: 'submit', class: 'btn primary', text: 'Chiudi' })));
  form.onsubmit = (e) => { e.preventDefault(); dlg.close(); }; dlg.showModal();
  const prev = localStorage.getItem(PREVKEY);
  try {
    const j = await fetchGist(id); list.replaceChildren();
    if (prev) list.append(h('div', { class: 'chk rep-row' }, h('b', { text: 'Stato locale prima dell\'ultima sincronizzazione ' }), h('button', { type: 'button', class: 'btn small', text: 'Ripristina', onclick: () => restoreData(JSON.parse(prev)) })));
    (j.history || []).slice(0, 30).forEach((v) => list.append(h('div', { class: 'chk rep-row' }, new Date(v.committed_at).toLocaleString('it-IT'), h('span', { class: 'hint', text: ' ' + v.version.slice(0, 7) + ' ' }),
      h('button', { type: 'button', class: 'btn small', text: 'Ripristina', onclick: () => restoreRevision(v.version) }))));
  } catch (e) { list.replaceChildren(h('p', { class: 'empty', text: '⚠ ' + e.message })); }
}
async function restoreRevision(sha) {
  try {
    const rem = await openRemote(await readFile(await fetchGist(gistId(), sha)), getPass(), false);
    if (rem.moved || !rem.data) throw new Error('Questa versione non contiene dati ripristinabili');
    restoreData(rem.data);
  } catch (e) { toast(e.message); }
}
function restoreData(data) {
  if (!confirm('Ripristinare questa versione? Lo stato attuale resta nella cronologia del Gist e come copia locale.')) return;
  try { localStorage.setItem(PREVKEY, JSON.stringify(D(state))); } catch {}
  state = normalize({ ...clone(data), meta: { updated: Date.now(), synced: state.meta.synced } }); saveLocal(); rerender(); $('#dlg').close();
  syncNow({ overwrite: true });
}
