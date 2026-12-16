import * as L from './lib.js?v=6';
const REQ = location.hash.match(/^#req=(.+)/)?.[1]; // access request link from a classmate's email
const { toB64: b64, fromB64: unb64, te, td } = L;
const $ = id => document.getElementById(id);
const show = id => ['setup', 'login', 'dash'].forEach(s => $(s).hidden = s !== id);
const status = (msg = '') => $('status').textContent = msg;
let site, repo, token, master, mkey, akey; // master = raw school key, mkey = its CryptoKey, akey = admin-password key

// Wrap handlers: disable button, show errors.
let working = 0; // warn before closing the tab mid-upload or mid-re-encryption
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

// ---------- crypto helpers ----------
const sealB = async (k, d) => b64(await L.seal(k, d));
const openB = (k, s) => L.open(k, unb64(s));
const secretOf = async e => td.decode(await openB(akey, e.secret));
const nameOf = async e => e.n ? td.decode(await openB(akey, e.n)) : (e.name || '');
async function wrapFor(e) { // lets this passkey open the current school key, and greets them by name
  const salt = L.rand(16), k = await L.secretKey(await secretOf(e), salt);
  e.salt = b64(salt); e.wrapped = await sealB(k, master); e.who = await sealB(k, te.encode(await nameOf(e)));
}
// Older passkeys stored the classmate's name in plain text in the public repo: encrypt it.
async function migrateNames() {
  const old = site.passkeys.filter(e => 'name' in e); if (!old.length) return;
  for (const e of old) { e.n = await sealB(akey, te.encode(e.name)); if (e.active) await wrapFor(e); delete e.name; }
  await saveSite('Encrypt classmate names');
}
const linkFor = key => new URL('./#k=' + key, location.href).href;

// Re-encrypt every school file with a fresh key (resumable if interrupted).
async function rotate() {
  let nm;
  if (site.admin.next) nm = await openB(akey, site.admin.next);
  else { nm = L.rand(32); site.admin.next = await sealB(akey, nm); await saveSite('Prepare key rotation'); }
  const nk = await L.rawKey(nm);
  const school = site.projects.filter(p => p.category === 'school');
  for (const [i, p] of school.entries()) {
    status(`Re-encrypting ${i + 1}/${school.length}…`);
    const data = await getRaw(p.path);
    try { await put(p.path, await L.seal(nk, await L.open(mkey, data)), 'Update school file'); p.v = (p.v || 1) + 1; }
    catch (err) { if (!(err instanceof DOMException)) throw err; await L.open(nk, data); } // already rotated in an earlier run
    try { p.meta = await sealB(nk, await openB(mkey, p.meta)); } catch (err) { if (!(err instanceof DOMException)) throw err; }
  }
  master = nm; mkey = nk;
  for (const e of site.passkeys) if (e.active) await wrapFor(e);
  site.admin.master = await sealB(akey, master);
  site.check = await sealB(mkey, te.encode('ok'));
  site.openKey = site.school.locked === false ? b64(master) : null;
  delete site.admin.next;
  trustHome();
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
const trustHome = () => { if (trusted) localStorage.setItem('mk', b64(master)); }; // homepage opens without passkey too

// ---------- boot ----------
const pub = await L.loadSite();
if (!pub.admin) {
  show('setup');
  if (pub.pending) { $('codewrap').hidden = false; $('scode').required = true; }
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
  if (site.pending) { // files were pre-encrypted: unlock their key with the one-time setup code
    const k = L.parseKey($('scode').value) || { id: '', secret: '' };
    try { master = await L.open(await L.secretKey(k.id + k.secret, unb64(site.pending.salt)), unb64(site.pending.master)); }
    catch { throw new Error('Wrong setup code'); }
    delete site.pending;
  } else master = L.rand(32);
  mkey = await L.rawKey(master);
  site.repo = repo;
  site.admin = { salt: b64(salt), token: await sealB(akey, te.encode(token)), master: await sealB(akey, master) };
  site.check ||= await sealB(mkey, te.encode('ok'));
  await saveSite('Admin setup');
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
  if (site.admin.next) { await rotate(); await saveSite('Finish key rotation'); }
  await migrateNames();
  $('pw').value = '';
  enter();
}
$('logout').onclick = async () => { await forgetPC(); if (trusted && !localStorage.getItem('pk')) L.forget(); location.reload(); };

function enter() { showReq(); show('dash'); trustHome(); $('logout').textContent = trusted ? 'Log out & forget this PC' : 'Log out'; render(); }
document.querySelectorAll('[data-tab]').forEach(b => b.onclick = () => {
  document.querySelectorAll('[data-tab]').forEach(x => { x.classList.toggle('on', x === b); $(x.dataset.tab).hidden = x !== b; });
});

// ---------- render ----------
const hideBtn = id => site.projects.find(p => p.id === id).hidden ? `<button class="small" data-hide="${id}">👁 Show</button>` : `<button class="ghost small" data-hide="${id}">Hide</button>`;
async function render() {
  const P = site.projects.filter(p => p.category === 'personal');
  $('plist').innerHTML = P.length ? '<tr><th></th><th>Title</th><th>File</th><th></th></tr>' + P.map(p =>
    `<tr><td>${L.esc(p.icon)}</td><td>${L.esc(p.title)}<br><span class="muted">${L.esc(p.desc)}</span></td><td><a href="${L.esc(p.path)}" target="_blank">${L.esc(p.path)}</a></td><td class="row" style="flex-wrap:nowrap">${hideBtn(p.id)}<button class="danger small" data-del="${p.id}">Delete</button></td></tr>`).join('') : '<tr><td class="muted">None yet.</td></tr>';
  const S = await Promise.all(site.projects.filter(p => p.category === 'school').map(async p => ({ ...await L.meta(mkey, p), id: p.id })));
  $('slist').innerHTML = S.length ? '<tr><th></th><th>Title</th><th>File</th><th></th></tr>' + S.map(p =>
    `<tr><td>${L.esc(p.icon)}</td><td>${L.esc(p.title)}<br><span class="muted">📁 ${L.esc(L.subjectOf(p))} · ${L.esc(p.desc)} ${L.esc(L.lenTag(p))}</span></td><td><a href="view.html#${p.id}" target="_blank">${L.esc(p.name)}</a></td><td class="row" style="flex-wrap:nowrap">${hideBtn(p.id)}<button class="ghost small" data-edit="${p.id}">✏️ Folder</button><button class="danger small" data-del="${p.id}">Delete</button></td></tr>`).join('') : '<tr><td class="muted">None yet.</td></tr>';

  $('subjects').innerHTML = [...new Set(S.map(L.subjectOf))].map(x => `<option value="${L.esc(x)}">`).join('');
  const K = await Promise.all(site.passkeys.map(async e => { const key = L.fmtKey(e.id, await secretOf(e)); return { ...e, name: await nameOf(e), key, link: linkFor(key) }; }));
  $('klist').innerHTML = K.length ? '<tr><th>Name</th><th>ID</th><th>Passkey</th><th>Status</th><th></th></tr>' + K.map(e =>
    `<tr><td>${L.esc(e.name)}</td><td class="key">${e.id}</td><td class="key">${e.key}</td><td><span class="pill ${e.active ? '' : 'off'}">${e.active ? 'active' : 'deactivated'}</span></td>
     <td class="row" style="flex-wrap:nowrap"><button class="small" data-copy="${L.esc(e.link)}">🔗 Copy link</button><button class="ghost small" data-copy="${e.key}">Copy key</button><button class="ghost small" data-toggle="${e.id}">${e.active ? 'Deactivate' : 'Activate'}</button><button class="danger small" data-rm="${e.id}">Delete</button></td></tr>`).join('') : '<tr><td class="muted">No passkeys yet.</td></tr>';
  $('copyall').onclick = () => { navigator.clipboard.writeText(K.filter(e => e.active).map(e => `${e.name}: ${e.link}`).join('\n')); status('Copied ✓'); setTimeout(status, 1500); };

  $('stitle').value = site.title; $('stag').value = site.tagline || ''; $('smail').value = site.requestEmail || '';
  $('tvis').textContent = site.school.visible ? '✅ Shown (click to hide)' : '🚫 Hidden (click to show)';
  $('tlock').textContent = site.school.locked !== false ? '🔒 On (click to turn off)' : '🔓 Off (click to turn on)';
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
    const p = site.projects.find(x => x.id === t.dataset.edit), m = await L.meta(mkey, p);
    const sub = prompt('Subject / folder (e.g. Storia):', L.subjectOf(m)); if (sub === null) return;
    const use = prompt('Use: type "studio" (to study) or "ripasso" (to review):', m.use || 'studio'); if (use === null) return;
    const min = prompt('About how many minutes to read it?', m.min || ''); if (min === null) return;
    // Pair a simple guide with its interactive version: they show as one card, with a switch button.
    const others = (await Promise.all(site.projects.filter(x => x.category === 'school' && x !== p).map(async x => ({ id: x.id, ...await L.meta(mkey, x) })))).filter(x => !x.variantOf);
    const cur = m.variantOf && others.find(x => x.id === m.variantOf)?.title;
    const vo = prompt('Questa è la versione INTERATTIVA di quale guida? Scrivi il titolo della guida semplice (vuoto = nessuna, è una guida a sé).\n\nGuide: ' + others.map(x => x.title).join(' | '), cur || ''); if (vo === null) return;
    const base = vo.trim() && others.find(x => x.title.toLowerCase() === vo.trim().toLowerCase());
    if (vo.trim() && !base) throw new Error('Non trovo una guida con quel titolo.');
    Object.assign(m, { subject: sub.trim() || 'Altro', use: /^r/i.test(use) ? 'ripasso' : 'studio', min: Math.round(+min) || undefined, variantOf: base ? base.id : undefined });
    p.meta = await sealB(mkey, te.encode(JSON.stringify(m)));
    await saveSite('Edit project folder'); render();
  } else if (t.dataset.copy) { await navigator.clipboard.writeText(t.dataset.copy); status('Copied ✓'); await new Promise(r => setTimeout(r, 1200)); }
  else if (t.dataset.toggle) {
    const k = site.passkeys.find(x => x.id === t.dataset.toggle);
    const kn = await nameOf(k);
    if (k.active) { if (!confirm(`Deactivate ${kn}? School files will be re-encrypted.`)) return; k.active = false; delete k.wrapped; delete k.salt; await rotate(); }
    else { k.active = true; await wrapFor(k); }
    await saveSite(`${k.active ? 'Activate' : 'Deactivate'} passkey ${k.id}`); render();
  } else if (t.dataset.rm) {
    const k = site.passkeys.find(x => x.id === t.dataset.rm);
    if (!confirm(`Delete ${await nameOf(k)}'s passkey permanently?`)) return;
    site.passkeys = site.passkeys.filter(x => x !== k); if (k.active) await rotate();
    await saveSite(`Delete passkey ${k.id}`); render();
  }
});
document.addEventListener('click', e => { const t = e.target.closest('button'); if (t && (t.dataset.edit || t.dataset.hide || t.dataset.del || t.dataset.copy || t.dataset.toggle || t.dataset.rm)) listAction(e); });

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
    const info = { title: (files.length === 1 && $('utitle').value.trim()) || f.name.replace(/\.[^.]+$/, ''), desc: $('udesc').value.trim(), icon: $('uicon').value.trim() || '📄' };
    if (cat === 'school') Object.assign(info, { subject: $('usub').value.trim() || 'Altro' }, lengthOf(bytes, f, $('uuse').value));
    if (cat === 'personal') {
      let name = f.name.toLowerCase().replace(/[^a-z0-9._-]+/g, '-');
      if (site.projects.some(p => p.path === 'personal/' + name)) name = id + '-' + name;
      await put('personal/' + name, bytes, 'Upload ' + name);
      site.projects.push({ id, category: 'personal', ...info, path: 'personal/' + name });
    } else {
      const path = `school/${id}.bin`;
      await put(path, await L.seal(mkey, bytes), 'Upload school file');
      site.projects.push({ id, category: 'school', path, v: 1, meta: await sealB(mkey, te.encode(JSON.stringify({ ...info, name: f.name, type: f.type || 'application/octet-stream' }))) });
    }
  }
  await saveSite(`Add ${files.length} file(s)`);
  $('t-upload').reset(); $('uicon').value = '📄'; render();
  status(`Uploaded ✓ Live in about a minute.`); await new Promise(r => setTimeout(r, 2500));
});

// ---------- passkeys ----------
$('genform').onsubmit = busy(async () => {
  const names = $('names').value.split('\n').map(s => s.trim()).filter(Boolean);
  const out = [];
  for (const name of names) {
    let id; do id = L.randStr(4); while (site.passkeys.some(p => p.id === id));
    const secret = L.randStr(16), e = { id, active: true, created: new Date().toISOString().slice(0, 10), secret: await sealB(akey, te.encode(secret)), n: await sealB(akey, te.encode(name)) };
    await wrapFor(e); site.passkeys.push(e);
    const key = L.fmtKey(id, secret); out.push(`<tr><td>${L.esc(name)}</td><td class="key">${key}</td><td><button type="button" class="small" data-copy="${L.esc(linkFor(key))}">🔗 Copy link</button></td></tr>`);
  }
  await saveSite(`Add ${names.length} passkey(s)`);
  $('names').value = ''; $('newkeys').innerHTML = '<p class="ok">Created ✓ Send each classmate their link (WhatsApp, email…): tapping it logs them in for good.</p><table>' + out.join('') + '</table>'; render();
});

// ---------- access requests ----------
function showReq() {
  if (!REQ) return;
  const [pk, ...rest] = decodeURIComponent(REQ).split('~'), name = rest.join('~').trim().slice(0, 60) || 'Senza nome', k = L.parseKey(pk);
  const box = $('reqbox'); box.hidden = false;
  if (!k) { box.innerHTML = '<p>⚠️ This request link is broken (copied only in part?). Ask them to send it again.</p>'; return; }
  const ex = site.passkeys.find(p => p.id === k.id);
  if (ex) { box.innerHTML = `<p>✅ This request (ID <span class="key">${k.id}</span>) was already handled.</p>`; return; }
  box.innerHTML = `<h3>🙋 Access request</h3><p><b>${L.esc(name)}</b> asks to see the school guides. Accept only if you know who this is.</p>
    <div class="row" style="justify-content:flex-start"><button id="reqok">✅ Accept</button><button id="reqno" class="ghost">Ignore</button></div>`;
  $('reqno').onclick = () => { box.hidden = true; history.replaceState(null, '', location.pathname); };
  $('reqok').onclick = busy(async () => {
    if (site.passkeys.some(p => p.id === k.id)) throw new Error('That ID is already taken: ask them to cancel and request again.');
    const e = { id: k.id, active: true, created: new Date().toISOString().slice(0, 10), secret: await sealB(akey, te.encode(k.secret)), n: await sealB(akey, te.encode(name)) };
    await wrapFor(e); site.passkeys.push(e);
    await saveSite(`Accept access request ${k.id}`);
    history.replaceState(null, '', location.pathname);
    box.innerHTML = `<p class="ok">Accepted ✓ <b>${L.esc(name)}</b> gets in by opening the site on the device they asked from (in about a minute). They're now in 🔑 Passkeys, where you can deactivate them.</p>`;
    render();
  });
}

// ---------- settings ----------
$('sitef').onsubmit = busy(async () => { site.title = $('stitle').value.trim() || 'My Pages'; site.tagline = $('stag').value.trim(); site.requestEmail = $('smail').value.trim() || undefined; await saveSite('Update site info'); render(); });
$('tvis').onclick = busy(async () => { site.school.visible = !site.school.visible; await saveSite('Toggle school section'); render(); });
$('tlock').onclick = busy(async () => {
  if (site.school.locked !== false) {
    if (!confirm('Turn OFF passkey protection? Anyone will be able to open school files.')) return;
    site.school.locked = false; site.openKey = b64(master);
  } else { site.school.locked = true; site.openKey = null; await rotate(); } // old key was public: replace it
  await saveSite('Toggle passkey protection'); render();
});
$('pwf').onsubmit = busy(async () => {
  const pw = $('npw1').value; if (pw !== $('npw2').value) throw new Error('Passwords do not match');
  const secrets = await Promise.all(site.passkeys.map(secretOf)), names = await Promise.all(site.passkeys.map(nameOf));
  const salt = L.rand(16); akey = await L.pwKey(pw, salt);
  site.admin = { salt: b64(salt), token: await sealB(akey, te.encode(token)), master: await sealB(akey, master) };
  for (const [i, e] of site.passkeys.entries()) { e.secret = await sealB(akey, te.encode(secrets[i])); e.n = await sealB(akey, te.encode(names[i])); delete e.name; }
  await saveSite('Change admin password'); $('pwf').reset();
  if (trusted) await saveKey(akey);
  status('Password changed ✓'); await new Promise(r => setTimeout(r, 2000));
});
$('tokf').onsubmit = busy(async () => {
  token = $('ntok').value.trim(); await gh('');
  site.admin.token = await sealB(akey, te.encode(token)); await saveSite('Replace token'); $('tokf').reset();
});
