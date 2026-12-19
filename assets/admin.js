import * as L from './lib.js?v=15';
const { toB64: b64, fromB64: unb64, te, td } = L;
const $ = id => document.getElementById(id);
const show = id => ['setup', 'login', 'dash'].forEach(s => $(s).hidden = s !== id);
const status = (msg = '') => $('status').textContent = msg;
let site, repo, token, master, mkey, akey; // master = raw key for the private Personal files, akey = admin-password key

// Wrap handlers: disable button, show errors.
let working = 0; // warn before closing the tab mid-upload
addEventListener('beforeunload', e => { if (working) { e.preventDefault(); e.returnValue = ''; } });
const busy = fn => async e => {
  e?.preventDefault(); working++;
  if (mkey && repo) try { site = await loadFresh(); } catch {} // never write back a stale copy
  const btn = e?.submitter || e?.target?.closest?.('button'); if (btn) btn.disabled = true;
  status('Working…');
  try { await fn(e); status(''); } catch (err) { console.error(err); status('⚠️ ' + (err.message || err)); }
  finally { working--; if (btn) btn.disabled = false; }
};

// ---------- GitHub contents API ----------
async function gh(path, opts = {}) {
  const r = await fetch(`https://api.github.com/repos/${repo}${path ? '/' + path : ''}`, {
    cache: 'no-store', ...opts,
    headers: { Authorization: `Bearer ${token}`, Accept: 'application/vnd.github+json', ...opts.headers },
  });
  if (!r.ok && !(r.status === 404 && opts.allow404)) throw new Error(`GitHub ${r.status}: ${(await r.text()).slice(0, 150)}`);
  return r;
}
const enc = p => p.split('/').map(encodeURIComponent).join('/');
async function getSha(path) { const r = await gh('contents/' + enc(path), { allow404: true }); return r.status === 404 ? null : (await r.json()).sha; }
async function getRaw(path) { return new Uint8Array(await (await gh('contents/' + enc(path), { headers: { Accept: 'application/vnd.github.raw' } })).arrayBuffer()); }
async function put(path, bytes, message) {
  const sha = await getSha(path);
  await gh('contents/' + enc(path), { method: 'PUT', body: JSON.stringify({ message, content: b64(bytes), ...(sha && { sha }) }) });
}
async function del(path, message) { const sha = await getSha(path); if (sha) await gh('contents/' + enc(path), { method: 'DELETE', body: JSON.stringify({ message, sha }) }); }
const saveSite = msg => put('data/site.json', te.encode(JSON.stringify(site, null, 2) + '\n'), msg);
const loadFresh = async () => JSON.parse(td.decode(await getRaw('data/site.json')));

// ---------- helpers ----------
const sealB = async (k, d) => b64(await L.seal(k, d));
const openB = (k, s) => L.open(k, unb64(s));
const safeName = n => String(n).toLowerCase().replace(/[^a-z0-9._-]+/g, '-').replace(/^-+/, '') || 'file';
// Public school files live in school/<materia>/<file>. Private Personal files are encrypted in personal/<id>.bin.
const freePath = (path, p) => site.projects.some(x => x !== p && x.path === path) ? path.replace(/([^/]+)$/, (L.randStr(4) + '-$1').toLowerCase()) : path;
const FIELDS = ['title', 'desc', 'icon', 'subject', 'use', 'min', 'variantOf', 'name', 'type'];
const pickMeta = o => Object.fromEntries(FIELDS.filter(k => o[k] !== undefined && o[k] !== '').map(k => [k, o[k]]));
const metaOf = async p => p.category === 'personal' ? JSON.parse(td.decode(await openB(mkey, p.meta))) : { ...p };
// Write a project's file + info into section `cat` (moving the file if needed). `m` = its info.
async function store(p, cat, m, bytes) {
  const old = { path: p.path, category: p.category };
  const path = !bytes ? p.path : cat === 'personal' ? `personal/${p.id}.bin` : freePath(`school/${L.slug(m.subject)}/${safeName(m.name || p.id + '.html')}`, p);
  if (bytes) await put(path, cat === 'personal' ? await L.seal(mkey, bytes) : bytes, `Save ${path}`);
  const keep = { id: p.id, hidden: p.hidden, v: (p.v || 1) + 1 };
  for (const k of Object.keys(p)) delete p[k];
  Object.assign(p, keep, { category: cat, path }, cat === 'personal' ? { meta: await sealB(mkey, te.encode(JSON.stringify(pickMeta(m)))) } : pickMeta(m));
  if (old.path && old.path !== path) await del(old.path, 'Remove old file');
}

// Older private "school" files were encrypted with passkeys. Decrypt them once and move them into the public school section.
async function migrateLegacy() {
  const old = site.projects.filter(p => p.category === 'school' && typeof p.meta === 'string');
  if (!old.length && site.school.locked === false) return;
  working++;
  try {
    for (const [i, p] of old.entries()) {
      status(`Migrazione ${i + 1}/${old.length}…`);
      const m = JSON.parse(td.decode(await openB(mkey, p.meta)));
      m.subject = L.subjectOf(m);
      const bytes = await L.open(mkey, await getRaw(p.path));
      await store(p, 'school', m, bytes);
      await saveSite(`Migrate ${m.title} to public`);
    }
    site.school.locked = false; site.openKey = null; site.passkeys = [];
    await saveSite('School section is now public');
  } finally { working--; status(''); }
}

// ---------- "Remember this PC" ----------
// The password-derived key is stored in this browser's IndexedDB as a non-exportable CryptoKey:
// it can be used here but can't be copied out, and the password itself is never stored.
const idb = (mode, fn) => new Promise((res, rej) => {
  const r = indexedDB.open('admin', 1); r.onupgradeneeded = () => r.result.createObjectStore('k');
  r.onerror = () => rej(r.error);
  r.onsuccess = () => { const tx = r.result.transaction('k', mode), q = fn(tx.objectStore('k')); tx.oncomplete = () => res(q.result); tx.onerror = () => rej(tx.error); };
});
const savedKey = () => idb('readonly', s => s.get('akey')).catch(() => null);
const saveKey = k => idb('readwrite', s => s.put(k, 'akey'));
const forgetPC = () => idb('readwrite', s => s.delete('akey')).catch(() => {});
let trusted = false;
const trustHome = () => { if (trusted) localStorage.setItem('mk', b64(master)); }; // homepage shows Personal on this PC

// ---------- boot ----------
const pub = await L.loadSite();
if (!pub.admin) {
  show('setup');
  const h = location.hostname, seg = location.pathname.split('/').filter(Boolean)[0];
  if (h.endsWith('.github.io')) $('repo').value = pub.repo || (seg && !seg.includes('.') ? `${h.split('.')[0]}/${seg}` : `${h.split('.')[0]}/${h}`);
} else {
  const k = await savedKey();
  if (k) { status('Remembered PC: logging in…'); try { trusted = true; await loginWith(k); status(''); } catch { trusted = false; await forgetPC(); show('login'); status(''); } }
  else show('login');
}

$('setup').onsubmit = busy(async () => {
  repo = $('repo').value.trim(); token = $('token').value.trim();
  const pw = $('pw1').value; if (pw !== $('pw2').value) throw new Error('Passwords do not match');
  const info = await (await gh('')).json();
  if (!info.permissions?.push) throw new Error('This token cannot write to ' + repo);
  site = await loadFresh();
  if (site.admin) throw new Error('Admin is already set up. Reload and log in.');
  const salt = L.rand(16); akey = await L.pwKey(pw, salt);
  master = L.rand(32); mkey = await L.rawKey(master);
  site.repo = repo;
  site.admin = { salt: b64(salt), token: await sealB(akey, te.encode(token)), master: await sealB(akey, master) };
  site.check ||= await sealB(mkey, te.encode('ok'));
  await saveSite('Admin setup');
  await ensureLogKey();
  enter();
});

$('login').onsubmit = busy(async () => {
  status('Checking password…');
  const k = await L.pwKey($('pw').value, unb64(pub.admin.salt));
  trusted = $('remember').checked;
  await loginWith(k);
  if (trusted) await saveKey(k);
});
async function loginWith(k) {
  try { token = td.decode(await openB(k, pub.admin.token)); } catch { throw new Error('Wrong password'); }
  akey = k; repo = pub.repo;
  site = await loadFresh();
  master = await openB(akey, site.admin.master); mkey = await L.rawKey(master);
  await migrateLegacy();
  await ensureLogKey();
  $('pw').value = '';
  enter();
}
$('logout').onclick = async () => { await forgetPC(); if (trusted) L.forget(); location.reload(); };

function enter() { show('dash'); trustHome(); $('logout').textContent = trusted ? 'Log out & forget this PC' : 'Log out'; render(); }
document.querySelectorAll('[data-tab]').forEach(b => b.onclick = () => {
  document.querySelectorAll('[data-tab]').forEach(x => { x.classList.toggle('on', x === b); $(x.dataset.tab).hidden = x !== b; });
});

// ---------- render ----------
const hideBtn = p => p.hidden ? `<button class="small" data-hide="${p.id}">👁 Show</button>` : `<button class="ghost small" data-hide="${p.id}">Hide</button>`;
const rows = list => list.length ? '<tr><th></th><th>Title</th><th>File</th><th></th></tr>' + list.map(p =>
  `<tr><td>${L.esc(p.icon || '📄')}</td><td>${L.esc(p.title)}<br><span class="muted">${p.category === 'personal' ? '' : '📁 ' + L.esc(L.subjectOf(p)) + ' · '}${L.esc(p.desc)} ${L.esc(L.lenTag(p))}</span></td><td><a href="view.html#${p.id}" target="_blank">${L.esc(p.path.split('/').pop())}</a></td><td class="row" style="flex-wrap:nowrap">${hideBtn(p)}<button class="ghost small" data-edit="${p.id}">✏️ Move / edit</button><button class="danger small" data-del="${p.id}">Delete</button></td></tr>`).join('') : '<tr><td class="muted">None yet.</td></tr>';
async function render() {
  const all = await Promise.all(site.projects.map(async p => ({ ...await metaOf(p).catch(() => ({ title: p.id, desc: '' })), id: p.id, category: p.category, path: p.path, hidden: p.hidden })));
  $('slist').innerHTML = rows(all.filter(p => p.category === 'school'));
  $('plist').innerHTML = rows(all.filter(p => p.category === 'personal'));
  $('subjects').innerHTML = [...new Set(all.filter(p => p.category === 'school').map(L.subjectOf))].map(x => `<option value="${L.esc(x)}">`).join('');
  $('stitle').value = site.title; $('stag').value = site.tagline || '';
  $('astate').textContent = site.access ? '✅ Login is ON.' : '⚪ Login is OFF: anyone can open the site.';
  $('aoff').hidden = !site.access;
  $('cstate').textContent = site.code ? '✅ A free code is set (stored hashed: set a new one to get a new link).' : '⚪ No free code.';
  $('coff').hidden = !site.code;
  $('blist').innerHTML = (site.blocked || []).map((n, i) => `<tr><td>🚫 ${L.esc(n)}</td><td><button type="button" class="ghost small" data-unb="${i}">Unblock</button></td></tr>`).join('') || '<tr><td class="muted">Nobody blocked.</td></tr>';
  $('tvis').textContent = site.school.visible ? '✅ Shown (click to hide)' : '🚫 Hidden (click to show)';
}

// ---------- projects ----------
const listAction = busy(async e => {
  const t = e.target.closest('button');
  if (t.dataset.hide) {
    const p = site.projects.find(x => x.id === t.dataset.hide); p.hidden = !p.hidden;
    await saveSite(`${p.hidden ? 'Hide' : 'Show'} project`); render();
  } else if (t.dataset.del) {
    const p = site.projects.find(x => x.id === t.dataset.del);
    if (!confirm('Delete this file?')) return;
    await del(p.path, 'Delete file'); site.projects = site.projects.filter(x => x !== p);
    await saveSite('Remove project'); render();
  } else if (t.dataset.edit) {
    const p = site.projects.find(x => x.id === t.dataset.edit), m = await metaOf(p);
    const sec = prompt('Sezione: scrivi "scuola" (pubblica) oppure "personal" (privata, solo tu):', p.category === 'personal' ? 'personal' : 'scuola'); if (sec === null) return;
    const cat = /^(pe|pr)/i.test(sec.trim()) ? 'personal' : 'school'; // personal / privata, not "pubblica"
    if (cat === 'school') {
      const sub = prompt('Materia / cartella (es. Storia):', L.subjectOf(m)); if (sub === null) return;
      const use = prompt('Uso: "studio" (per studiare) o "ripasso" (per ripassare):', m.use || 'studio'); if (use === null) return;
      const min = prompt('Quanti minuti per leggerla, circa?', m.min || ''); if (min === null) return;
      // Pair a simple guide with its interactive version: they show as one card, with a switch button.
      const others = site.projects.filter(x => x.category === 'school' && x !== p && !x.variantOf);
      const cur = m.variantOf && others.find(x => x.id === m.variantOf)?.title;
      const vo = prompt('Questa è la versione INTERATTIVA di quale guida? Scrivi il titolo della guida semplice (vuoto = nessuna, è una guida a sé).\n\nGuide: ' + others.map(x => x.title).join(' | '), cur || ''); if (vo === null) return;
      const base = vo.trim() && others.find(x => x.title.toLowerCase() === vo.trim().toLowerCase());
      if (vo.trim() && !base) throw new Error('Non trovo una guida con quel titolo.');
      Object.assign(m, { subject: sub.trim() || 'Altro', use: /^r/i.test(use) ? 'ripasso' : 'studio', min: Math.round(+min) || undefined, variantOf: base ? base.id : undefined });
    }
    const target = cat === 'personal' ? 'personal/' + p.id + '.bin' : `school/${L.slug(m.subject)}/${safeName(m.name || p.id + '.html')}`;
    const moving = p.category !== cat || (cat === 'school' && p.path !== target && !p.path.startsWith(`school/${L.slug(m.subject)}/`));
    let bytes;
    if (moving) { const raw = await getRaw(p.path); bytes = p.category === 'personal' ? await L.open(mkey, raw) : raw; }
    else if (cat === 'personal') bytes = null;
    await store(p, cat, m, bytes);
    await saveSite(`Edit ${m.title}`); render();
  }
});
document.addEventListener('click', e => { const t = e.target.closest('button'); if (t && (t.dataset.edit || t.dataset.hide || t.dataset.del)) listAction(e); });

// Reading time from the file's text (~180 words a minute); "auto" = studio if over 15 minutes.
function lengthOf(bytes, f, use) {
  let min;
  if (/html/.test(f.type) || /\.html?$/i.test(f.name)) {
    const d = new DOMParser().parseFromString(td.decode(bytes), 'text/html'); d.querySelectorAll('script,style,svg,noscript').forEach(e => e.remove());
    const w = (d.body?.textContent || '').split(/\s+/).filter(Boolean).length;
    if (w > 300) min = Math.max(5, Math.round(w / 180 / 5) * 5);
  }
  return { use: use !== 'auto' ? use : min > 15 ? 'studio' : 'ripasso', ...(min && { min }) };
}
$('t-upload').onsubmit = busy(async () => {
  const files = [...$('ufile').files], cat = $('ucat').value;
  for (const [i, f] of files.entries()) {
    status(`Uploading ${i + 1}/${files.length}: ${f.name}…`);
    const id = L.randStr(8).toLowerCase(), bytes = new Uint8Array(await f.arrayBuffer());
    const m = { title: (files.length === 1 && $('utitle').value.trim()) || f.name.replace(/\.[^.]+$/, ''), desc: $('udesc').value.trim(), icon: $('uicon').value.trim() || '📄', name: f.name, type: f.type || (/\.html?$/i.test(f.name) ? 'text/html' : 'application/octet-stream') };
    if (cat === 'school') Object.assign(m, { subject: $('usub').value.trim() || 'Altro' }, lengthOf(bytes, f, $('uuse').value));
    const p = { id, v: 0 }; site.projects.push(p);
    await store(p, cat, m, bytes); p.v = 1;
  }
  await saveSite(`Add ${files.length} file(s)`);
  $('t-upload').reset(); $('uicon').value = '📄'; render();
  status(`Uploaded ✓ Live in about a minute.`); await new Promise(r => setTimeout(r, 2500));
});

// ---------- settings ----------
$('sitef').onsubmit = busy(async () => { site.title = $('stitle').value.trim() || 'My Pages'; site.tagline = $('stag').value.trim(); await saveSite('Update site info'); render(); });
$('tvis').onclick = busy(async () => { site.school.visible = !site.school.visible; await saveSite('Toggle school section'); render(); });
$('pwf').onsubmit = busy(async () => {
  const pw = $('npw1').value; if (pw !== $('npw2').value) throw new Error('Passwords do not match');
  const salt = L.rand(16); akey = await L.pwKey(pw, salt);
  site.admin = { salt: b64(salt), token: await sealB(akey, te.encode(token)), master: await sealB(akey, master) };
  await saveSite('Change admin password'); $('pwf').reset();
  if (trusted) await saveKey(akey);
  status('Password changed ✓'); await new Promise(r => setTimeout(r, 2000));
});
$('tokf').onsubmit = busy(async () => {
  const old = token; token = $('ntok').value.trim();
  try { await gh(''); } catch (e) { token = old; throw e; } // a bad token must not replace the working one
  site.admin.token = await sealB(akey, te.encode(token)); await saveSite('Replace token'); $('tokf').reset();
});

const MINPW = 8; // the hash is public: a short password is found offline in seconds
const strong = (v, what) => { if (v.trim().length < MINPW || /^\d+$/.test(v.trim())) throw new Error(`${what}: almeno ${MINPW} caratteri e non solo numeri (es. 3 parole).`); };
$('af').onsubmit = busy(async () => { strong($('apw').value, 'Password della classe'); site.access = await L.makeAccess($('apw').value); await saveSite('Change class password'); $('af').reset(); render(); });
$('aoff').onclick = busy(async () => { if (!confirm('Turn off login? Anyone will be able to open the site.')) return; delete site.access; await saveSite('Turn class login off'); render(); });
$('cf').onsubmit = busy(async () => {
  const c = $('cc').value.trim(); strong(c, 'Codice'); site.code = await L.makeAccess(c); await saveSite('Set free code'); $('cf').reset(); render();
  const link = new URL('accesso.html?c=' + encodeURIComponent(c), location.href).href;
  $('clink').hidden = false; $('clink').innerHTML = `Link: <a href="${L.esc(link)}" target="_blank">${L.esc(link)}</a> <button type="button" class="small" id="ccopy">📋 Copy</button>`;
  $('ccopy').onclick = () => navigator.clipboard.writeText(link).then(() => $('ccopy').textContent = '✅ Copied');
});
$('coff').onclick = busy(async () => { if (!confirm('Remove the free code? People using it get logged out.')) return; delete site.code; await saveSite('Remove free code'); $('clink').hidden = true; render(); });
$('bf').onsubmit = busy(async () => {
  const n = L.normName($('bn').value); if (!n) return;
  if (!L.isBlocked(site, n)) (site.blocked ||= []).push(n);
  await saveSite('Block a name'); $('bf').reset(); render();
});
$('blist').onclick = busy(async e => { const b = e.target.closest('button[data-unb]'); if (!b) return; site.blocked.splice(+b.dataset.unb, 1); await saveSite('Unblock a name'); render(); });

// Admin password typed on accesso.html: log in automatically (handlers above are now attached).
{ const hand = sessionStorage.getItem('adminpw'); sessionStorage.removeItem('adminpw');
  if (hand && !$('login').hidden) { $('pw').value = hand; $('login').requestSubmit(); } }

// ---------- access log ----------
// New entries come from ntfy.sh (it keeps them 12 h); every time Admin opens they are merged into data/accessi.bin (encrypted).
let accLog = null, logErr = '', logPriv = null;
const noNet = e => e.message === 'Failed to fetch' || e.message === 'Load failed' || e.name === 'TypeError' ? 'non raggiungibile da questa rete o browser' : e.message;
// Key pair for the encrypted log: public half in site.json (classmates encrypt with it), private half sealed with the master key.
async function ensureLogKey() {
  if (site.logKey) return;
  const kp = await crypto.subtle.generateKey({ name: 'ECDH', namedCurve: 'P-256' }, true, ['deriveKey']);
  site.logKey = { pub: b64(new Uint8Array(await crypto.subtle.exportKey('raw', kp.publicKey))), priv: await sealB(mkey, new Uint8Array(await crypto.subtle.exportKey('pkcs8', kp.privateKey))), since: Math.floor(Date.now() / 1000) };
  await saveSite('Encrypt the access log');
}
const getLogPriv = async () => logPriv ||= crypto.subtle.importKey('pkcs8', await openB(mkey, site.logKey.priv), { name: 'ECDH', namedCurve: 'P-256' }, false, ['deriveKey']);
// Anyone can post to the topic, so every entry is reduced to known fields with sane types and lengths.
const str = (x, n) => typeof x === 'string' ? x.slice(0, n) : '';
const num = x => Number.isFinite(+x) && +x > 0 ? Math.round(+x * 10) / 10 : 0;
function cleanDev(d) {
  if (!d || typeof d !== 'object' || Array.isArray(d)) return null;
  return { t: str(d.t, 12) || '?', os: str(d.os, 40) || '?', b: str(d.b, 40) || '?', w: num(d.w), h: num(d.h), r: num(d.r), vw: num(d.vw), l: str(d.l, 20), app: d.app ? 1 : 0, dark: d.dark ? 1 : 0, net: str(d.net, 10) };
}
function cleanEntry(x) {
  if (!x || typeof x !== 'object' || !str(x.id, 40) || !num(x.t)) return null;
  const d = cleanDev(x.d);
  return { id: str(x.id, 40), t: num(x.t), n: str(x.n, 80) || '?', p: str(x.p, 120), ...(d ? { d } : {}) };
}
// v2: encrypted JSON {i, ts, n, p, d}. v1: "name · page" + optional device JSON on the next line.
// `time` = server time when the channel gives one (ntfy); otherwise the sender's own timestamp.
function parseMsg(id, time, text) {
  if (text.startsWith('{')) {
    let o; try { o = JSON.parse(text); } catch { return null; }
    if (!o || typeof o !== 'object') return null;
    return cleanEntry({ id: str(o.i, 24) ? 'k' + str(o.i, 24) : id, t: Math.floor(time || num(o.ts) / 1000), n: o.n, p: o.p, d: o.d });
  }
  const lines = text.split('\n'), head = lines[0], i = head.indexOf(' · ');
  let d; try { if (lines.length > 1) d = JSON.parse(lines.slice(1).join('\n')); } catch {}
  return cleanEntry({ id, t: time, n: i < 0 ? head : head.slice(0, i), p: i < 0 ? '' : head.slice(i + 3), d });
}
async function readTopic() {
  const r = await fetch(`https://ntfy.sh/${site.logTopic}/json?poll=1&since=all`, { cache: 'no-store' });
  if (!r.ok) throw new Error('HTTP ' + r.status + (r.status === 429 ? ' (troppe richieste, riprova tra un minuto)' : ''));
  const msgs = (await r.text()).split('\n').filter(Boolean).map(l => { try { return JSON.parse(l); } catch { return null; } }).filter(m => m?.event === 'message' && typeof m.message === 'string');
  const priv = site.logKey && await getLogPriv(), out = [];
  for (const m of msgs) {
    let text = priv && await L.openLog(priv, m.message);
    // Plain-text messages are only trusted if sent before the log was encrypted (ntfy sets the time, not the sender).
    if (text == null && !m.message.startsWith('e1:') && (!site.logKey || m.time < site.logKey.since)) text = m.message;
    const e = text != null && parseMsg(m.id, m.time, text); if (e) out.push(e);
  }
  return out;
}
// RFC 4180 CSV (quoted fields, "" escapes, newlines inside quotes).
function csvRows(t) {
  const rows = []; let row = [], f = '', q = false;
  for (let i = 0; i < t.length; i++) {
    const c = t[i];
    if (q) { if (c === '"') { if (t[i + 1] === '"') { f += '"'; i++; } else q = false; } else f += c; }
    else if (c === '"') q = true; else if (c === ',') { row.push(f); f = ''; }
    else if (c === '\n' || c === '\r') { if (c === '\r' && t[i + 1] === '\n') i++; row.push(f); rows.push(row); row = []; f = ''; }
    else f += c;
  }
  if (f || row.length) { row.push(f); rows.push(row); }
  return rows;
}
const csvOk = u => /^https:\/\/docs\.google\.com\/spreadsheets\/d\/e\/[\w-]+\/pub\?[^#]*output=csv/.test(u || '');
// The Form's answers, from the Sheet published as CSV (Google refreshes it about every 5 minutes).
async function readSheet() {
  const r = await fetch(site.logCsv, { cache: 'no-store' });
  if (!r.ok) throw new Error('HTTP ' + r.status);
  const priv = await getLogPriv(), out = [];
  for (const row of csvRows(await r.text())) for (const cell of row) if (cell.startsWith('e1:')) {
    const text = await L.openLog(priv, cell.trim()), e = text != null && parseMsg('g' + cell.slice(3, 27), 0, text); if (e) out.push(e);
  }
  return [...new Map(out.map(x => [x.id, x])).values()]; // the same answer can be sent twice
}
// Reads every channel that is set up; a channel that fails only adds a note.
async function readChannels() {
  if (!site.logKey) throw new Error('chiave del registro mancante: esci e rientra in Admin');
  const src = [csvOk(site.logCsv) && ['Google', readSheet], site.logTopic && ['ntfy', readTopic]].filter(Boolean);
  if (!src.length) throw new Error('nessun canale: collega il Modulo Google qui sotto');
  const res = await Promise.all(src.map(([n, f]) => f().then(v => ({ n, v }), e => ({ n, e: noNet(e) }))));
  const byId = new Map(); res.forEach(r => (r.v || []).forEach(x => byId.has(x.id) || byId.set(x.id, x)));
  return { list: [...byId.values()], res };
}
async function loadLog() {
  let old = []; // read through the API (Pages may still serve an old copy); if that fails, never overwrite
  if (await getSha('data/accessi.bin')) old = JSON.parse(td.decode(await L.open(mkey, await getRaw('data/accessi.bin'))));
  old = Array.isArray(old) ? old.map(cleanEntry).filter(Boolean) : [];
  let fresh = []; logErr = '';
  try {
    const { list, res } = await readChannels(); fresh = list;
    const bad = res.filter(r => r.e), good = res.filter(r => !r.e);
    // ntfy blocked but Google fine is normal on some networks: only mention it when nothing could be read.
    if (!good.length) logErr = bad.map(r => `${r.n}: ${r.e}`).join(' · ') + (csvOk(site.logCsv) ? '' : ' → collega il Modulo Google nel riquadro 📡 qui sotto');
  } catch (e) { console.warn('log', e); logErr = noNet(e); }
  // Anyone can post to the channels: drop future-dated entries and add at most 300 per load (newest first, the rest
  // follow next time), so a flood of fake entries can't push the saved history out in one go.
  const late = Date.now() / 1000 + 3600; old = old.filter(x => x.t <= late);
  const seen = new Set(old.map(x => x.id)), add = fresh.filter(x => !seen.has(x.id) && x.t <= late).sort((a, b) => b.t - a.t).slice(0, 300);
  accLog = [...old, ...add].sort((a, b) => b.t - a.t).slice(0, 3000);
  if (add.length) try { await put('data/accessi.bin', await L.seal(mkey, te.encode(JSON.stringify(accLog))), `Access log +${add.length}`); } catch (e) { console.warn(e); }
}
const devLabel = d => d ? `${{ Telefono: '📱', Tablet: '📲', PC: '💻' }[d.t] || ''} ${d.os} · ${d.b} · ${d.w}×${d.h}${d.app ? ' · app' : ''}` : '—';
// Device stats for optimizing the site: one vote per person+device (so whoever logs in 50 times doesn't skew it).
function devStats(log) {
  const uniq = new Map(); for (const x of log) if (x.d) { const k = [x.n.toLowerCase(), x.d.os, x.d.b, x.d.w].join('|'); if (!uniq.has(k)) uniq.set(k, x.d); }
  const ds = [...uniq.values()]; if (!ds.length) return '<p class="muted">Ancora nessun dato sui dispositivi: arriva con i prossimi accessi.</p>';
  const width = d => { const w = d.vw || Math.min(d.w, d.h); return w < 400 ? '< 400 px' : w < 768 ? '400–767 px' : w < 1200 ? '768–1199 px' : '≥ 1200 px'; };
  const group = (title, f) => { const c = new Map(); ds.forEach(d => { const k = f(d) || '?'; c.set(k, (c.get(k) || 0) + 1); });
    return `<tr><th colspan="2">${title}</th></tr>` + [...c].sort((a, b) => b[1] - a[1]).slice(0, 8).map(([k, n]) =>
      `<tr><td>${L.esc(k)}</td><td style="width:45%"><span style="display:inline-block;height:8px;border-radius:4px;background:var(--accent);width:${Math.max(3, n / ds.length * 65)}%;vertical-align:middle"></span> <span class="muted">${Math.round(n / ds.length * 100)}% (${n})</span></td></tr>`).join(''); };
  return `<p class="muted">${ds.length} dispositivi diversi.</p><table>` + group('Tipo', d => d.t) + group('Sistema', d => d.os.split(' ')[0]) + group('Browser', d => d.b.split(' ')[0])
    + group('Larghezza finestra', width) + group('Installato come app', d => d.app ? 'Sì' : 'No') + group('Tema scuro', d => d.dark ? 'Sì' : 'No')
    + group('Lingua', d => d.l) + group('Rete', d => d.net) + '</table>';
}
let logBusy = null;
async function renderLog() {
  if (logBusy) return logBusy; // a click while it's still loading waits for the same load
  logBusy = (async () => {
    $('lnote').textContent = 'Carico…';
    await loadLog();
    const fmt = t => new Date(t * 1000).toLocaleString('it-IT', { weekday: 'short', day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' });
    const today = new Set(accLog.filter(x => Date.now() / 1000 - x.t < 86400).map(x => x.n.toLowerCase())).size;
    $('lnote').textContent = site.logTopic ? `${accLog.length} accessi salvati · ${today} persone nelle ultime 24 h · aggiornato alle ${new Date().toLocaleTimeString('it-IT', { hour: '2-digit', minute: '2-digit' })}` : 'Registro non attivo.';
    $('llist').innerHTML = accLog.length ? '<tr><th>Quando</th><th>Chi</th><th>Dove</th><th>Dispositivo</th></tr>' + accLog.slice(0, 200).map(x => `<tr><td>${fmt(x.t)}</td><td><b>${L.esc(x.n)}</b></td><td class="muted">${L.esc(x.p)}</td><td class="muted" style="font-size:.85rem"${x.d ? ` title="${L.esc(`Schermo ${x.d.w}×${x.d.h} @${x.d.r}x · finestra ${x.d.vw}px · ${x.d.l}${x.d.dark ? ' · tema scuro' : ''}${x.d.net ? ' · rete ' + x.d.net : ''}`)}"` : ''}>${L.esc(devLabel(x.d))}</td></tr>`).join('') : '<tr><td class="muted">Ancora nessun accesso.</td></tr>';
    if (logErr) $('lnote').textContent += ' · ⚠️ Nuovi accessi non letti: ' + logErr;
    $('dstats').innerHTML = devStats(accLog);
  })().finally(() => { logBusy = null; });
  return logBusy;
}
// Checks the whole chain from this device: send a test access to ntfy, then read it back.
$('ltest').onclick = async () => {
  const out = $('ltres'); out.hidden = false; out.textContent = 'Provo…';
  if (!site.logKey) { out.textContent = '⚠️ Chiave del registro mancante: esci e rientra in Admin.'; return; }
  const mark = '🧪 Test ' + L.randStr(4), body = await L.sealLog(site, JSON.stringify({ v: 2, i: L.randStr(12), ts: Date.now(), n: mark, p: 'Prova registro', d: L.deviceInfo() }));
  const lines = [];
  if (L.formOk(site.logForm)) {
    try { await fetch(site.logForm.action, { method: 'POST', mode: 'no-cors', body: new URLSearchParams({ [site.logForm.field]: body }) }); lines.push('✅ Google: inviato'); }
    catch (e) { lines.push('❌ Google: invio ' + noNet(e)); }
  } else lines.push('👉 Google: non ancora collegato. Fai i 4 passi del riquadro 📡 qui sotto: è il canale che funziona sulla tua rete.');
  if (site.logTopic) {
    try { const r = await fetch('https://ntfy.sh/' + site.logTopic, { method: 'POST', body }); lines.push(r.ok ? '✅ ntfy: inviato' : `❌ ntfy: HTTP ${r.status}`); }
    catch (e) { lines.push('❌ ntfy: ' + noNet(e)); }
  }
  try {
    const { res } = await readChannels();
    for (const r of res) lines.push(r.e ? `❌ lettura ${r.n}: ${r.e}` : r.v.some(x => x.n === mark) ? `✅ lettura ${r.n}: ok, test trovato (${r.v.length} accessi)`
      : `⏳ lettura ${r.n}: ok (${r.v.length} accessi), il test ${r.n === 'Google' ? 'compare entro ~5 minuti: Google aggiorna il foglio pubblicato con un po\' di ritardo' : 'non è ancora arrivato'}`);
  } catch (e) { lines.push('❌ lettura: ' + noNet(e)); }
  // ntfy blocked is fine when Google works: say so in grey instead of red.
  const gOk = lines.some(l => l.startsWith('✅ lettura Google') || l.startsWith('⏳ lettura Google'));
  out.innerHTML = lines.map(l => gOk && l.startsWith('❌') && l.includes('ntfy') ? `<span class="muted">⚪ ${L.esc(l.slice(2))} (non serve: c'è Google)</span>` : L.esc(l)).join('<br>');
  renderLog().catch(() => {});
};
// Google Form channel: a pre-filled link gives the form id and the field; the Sheet published as CSV is read back.
function renderForm() {
  const on = L.formOk(site.logForm) && csvOk(site.logCsv);
  $('gstate').textContent = on ? '✅ Collegato: gli accessi arrivano su Google (e su ntfy, dove funziona).' : '⚪ Non collegato: segui i passi qui sotto.';
}
$('gf').onsubmit = busy(async () => {
  const pre = $('gpre').value.trim(), csv = $('gcsv').value.trim();
  if (/forms\.gle\//.test(pre)) throw new Error('Questo è il link breve: serve il link PRECOMPILATO (passo 2).');
  const m = pre.match(/docs\.google\.com\/forms\/d\/e\/([\w-]+)\/viewform\?[^#]*?(entry\.\d+)=/);
  if (!m) throw new Error('Link del modulo non valido: deve essere il link precompilato, con "entry." dentro (passo 2).');
  if (!/^https:\/\/docs\.google\.com\/spreadsheets\/d\/e\/[\w-]+\/pub\?/.test(csv)) throw new Error('Link del foglio non valido: usa "Pubblica sul web" (passo 4).');
  if (!/output=csv/.test(csv)) throw new Error('Nel passo 4 scegli il formato "Valori separati da virgola (.csv)".');
  site.logForm = { action: `https://docs.google.com/forms/d/e/${m[1]}/formResponse`, field: m[2] }; site.logCsv = csv;
  await ensureLogKey(); await saveSite('Access log: Google Form channel'); $('gf').reset(); renderForm();
  status('Collegato ✓ Premi 🧪 Prova registro.'); await new Promise(r => setTimeout(r, 2500));
});
$('lref').onclick = () => { renderForm(); return renderLog().catch(e => $('lnote').textContent = '⚠️ ' + e.message); };
// Always reload the log when the Classmates tab is opened, and when you come back to this browser tab while it's open.
document.querySelector('[data-tab="t-users"]').addEventListener('click', () => $('lref').click());
document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible' && mkey && !$('t-users').hidden) $('lref').click(); });
