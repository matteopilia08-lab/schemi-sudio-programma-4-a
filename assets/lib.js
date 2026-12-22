// Shared crypto + site helpers (browser WebCrypto, no dependencies).
import { look } from './subjects.js?v=16';
export const te = new TextEncoder(), td = new TextDecoder();
export const rand = n => crypto.getRandomValues(new Uint8Array(n));
export function toB64(u8) { let s = ''; for (let i = 0; i < u8.length; i += 0x8000) s += String.fromCharCode(...u8.subarray(i, i + 0x8000)); return btoa(s); }
export function fromB64(s) { const b = atob(s), u = new Uint8Array(b.length); for (let i = 0; i < b.length; i++) u[i] = b.charCodeAt(i); return u; }

// Unambiguous alphabet (no 0/O, 1/I/L). 31 chars, rejection-sampled.
const ALPH = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';
export function randStr(n) { let s = ''; while (s.length < n) for (const x of rand(n * 2)) if (x < 248 && s.length < n) s += ALPH[x % 31]; return s; }

export const rawKey = raw => crypto.subtle.importKey('raw', raw, 'AES-GCM', false, ['encrypt', 'decrypt']);
export async function seal(key, data) { const iv = rand(12), ct = new Uint8Array(await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, key, data)); const out = new Uint8Array(12 + ct.length); out.set(iv); out.set(ct, 12); return out; }
export async function open(key, data) { return new Uint8Array(await crypto.subtle.decrypt({ name: 'AES-GCM', iv: data.subarray(0, 12) }, key, data.subarray(12))); }
// Admin password (low entropy) -> slow PBKDF2. Passkey secrets (~79 bits random) -> HKDF.
export async function pwKey(pw, salt) { const b = await crypto.subtle.importKey('raw', te.encode(pw), 'PBKDF2', false, ['deriveKey']); return crypto.subtle.deriveKey({ name: 'PBKDF2', salt, iterations: 600000, hash: 'SHA-256' }, b, { name: 'AES-GCM', length: 256 }, false, ['encrypt', 'decrypt']); }
export async function secretKey(secret, salt) { const b = await crypto.subtle.importKey('raw', te.encode(secret), 'HKDF', false, ['deriveKey']); return crypto.subtle.deriveKey({ name: 'HKDF', hash: 'SHA-256', salt, info: te.encode('passkey') }, b, { name: 'AES-GCM', length: 256 }, false, ['encrypt', 'decrypt']); }

// Passkey = 4-char ID + 16-char secret, shown as XXXX-XXXX-XXXX-XXXX-XXXX.
export const fmtKey = (id, secret) => (id + secret).match(/.{4}/g).join('-');
export function parseKey(s) { const c = s.toUpperCase().replace(/[^A-Z0-9]/g, ''); return c.length === 20 ? { id: c.slice(0, 4), secret: c.slice(4) } : null; }

export async function loadSite() { const r = await fetch('data/site.json?t=' + Date.now(), { cache: 'no-store' }); return r.json(); }

export async function checkMaster(site, raw) { try { const k = await rawKey(raw); await open(k, fromB64(site.check)); return k; } catch { return null; } }
// The device remembers the passkey itself, so after a key rotation it logs back in silently.
export async function getMaster(site) {
  if (!site.check) return null;
  if (site.school.locked === false && site.openKey) return checkMaster(site, fromB64(site.openKey));
  const c = localStorage.getItem('mk');
  if (c) { const k = await checkMaster(site, fromB64(c)); if (k) return k; }
  const pk = localStorage.getItem('pk');
  if (pk) try { const r = await unlockWith(site, pk); remember(r); return rawKey(r.raw); } catch {}
  forget(); // never logged in, or access revoked
  return null;
}
export async function unlockWith(site, input) {
  const k = parseKey(input); if (!k) throw new Error('La passkey ha 20 caratteri, tipo XXXX-XXXX-XXXX-XXXX-XXXX');
  const e = site.passkeys.find(p => p.id === k.id && p.active && p.wrapped);
  if (!e) throw new Error('Passkey non valida o disattivata. Chiedi una nuova passkey.');
  const key = await secretKey(k.secret, fromB64(e.salt));
  let raw; try { raw = await open(key, fromB64(e.wrapped)); } catch { throw new Error('Passkey sbagliata. Controlla le lettere.'); }
  let name = ''; if (e.who) try { name = td.decode(await open(key, fromB64(e.who))); } catch {}
  return { raw, name, pk: fmtKey(k.id, k.secret) };
}
export function remember(r) {
  localStorage.setItem('mk', toB64(r.raw)); localStorage.setItem('pk', r.pk);
  if (r.name) localStorage.setItem('who', r.name);
  navigator.storage?.persist?.().catch(() => {}); // ask the browser not to clear it
}
export function forget() { ['mk', 'pk', 'who'].forEach(k => localStorage.removeItem(k)); }
export const meta = async (key, p) => JSON.parse(td.decode(await open(key, fromB64(p.meta))));
export const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
// Public school entries keep their info in the clear; older ones (and Personal) hold it sealed in `meta`.
export const isPlain = p => typeof p.meta !== 'string';
export const slug = s => String(s || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '') || 'altro';
export const subjectOf = p => p.subject || (p.desc?.includes(' · ') ? p.desc.split(' · ')[0] : 'Altro');
const mins = m => m >= 60 ? `~${Math.round(m / 30) / 2} h`.replace('.', ',') : `~${m} min`;
export const lenTag = p => p.use ? `(${p.use === 'ripasso' ? '⚡ per ripassare' : '📖 per studiare'}${p.min ? ' · ' + mins(p.min) : ''})` : '';
// A guide shown as an exercise book: subject cover + white label. The title drops suffixes like " · Guida studio" (the line below says it).
export const shortTitle = t => String(t || '').replace(/ · (guida|sito|laboratorio)( [\wà-ù]+)?$/i, '');
export const card = (p, href, twin) => {
  const priv = p.category === 'personal', s = priv ? 'Personal' : subjectOf(p), l = look(priv ? '' : slug(s));
  const info = [p.use === 'ripasso' ? 'Per ripassare' : p.use ? 'Per studiare' : '', p.use && p.min ? mins(p.min).replace('~', '').replace(' ', '\u00a0') : ''].filter(Boolean).join(', ');
  return `<a class="card" href="${esc(href)}" style="--c:${l.c};--a:${l.acc}"><div class="cover"><svg viewBox="0 0 240 180" preserveAspectRatio="xMidYMid slice" aria-hidden="true">${l.art}</svg><div class="label"><span>${esc(s)}</span><h3>${esc(shortTitle(p.title))}</h3></div></div>${info ? `<p class="len">${esc(info)}</p>` : ''}${p.desc ? `<p class="desc">${esc(p.desc[0].toUpperCase() + p.desc.slice(1))}</p>` : ''}${twin ? '<p class="desc">Con versione interattiva</p>' : ''}</a>`;
};

// Pairs a guide with its interactive site, so they show as ONE card. Returns Map(siteId -> guideId).
// Explicit: meta.variantOf. Automatic: a "sito"/"interattivo" entry next to a guide whose id starts the same (donatello-sito + donatello-guida).
export function pairs(list) {
  const out = new Map(), isSite = x => /sito|interattiv/i.test(x.id + ' ' + (x.title || '')), stem = x => x.id.split('-')[0];
  for (const x of list) {
    if (x.variantOf && list.some(y => y.id === x.variantOf)) { out.set(x.id, x.variantOf); continue; }
    if (!isSite(x)) continue;
    const base = list.find(y => y !== x && !isSite(y) && stem(y) === stem(x)); if (base) out.set(x.id, base.id);
  }
  return out;
}

// Classmate login: everyone types their own name + the shared class password (site.access).
// The admin password works on the same page and opens Admin.
export async function accessHash(pw, salt) { const b = await crypto.subtle.importKey('raw', te.encode(pw), 'PBKDF2', false, ['deriveBits']); return toB64(new Uint8Array(await crypto.subtle.deriveBits({ name: 'PBKDF2', salt, iterations: 100000, hash: 'SHA-256' }, b, 256))); }
export async function makeAccess(pw) { const salt = rand(16); return { salt: toB64(salt), hash: await accessHash(pw, salt) }; }
export const normName = n => String(n || '').trim().replace(/\s+/g, ' ');
export const isBlocked = (site, name) => (site.blocked || []).some(b => b.toLowerCase() === normName(name).toLowerCase());
export async function isAdminPw(site, pw) { if (!site.admin) return false; try { await open(await pwKey(pw, fromB64(site.admin.salt)), fromB64(site.admin.token)); return true; } catch { return false; } }
// Petty shadowban: a blocked person is never told. Their device remembers the blocked name, so a new name
// doesn't help either: the right password just keeps saying "Password sbagliata". Unblocking the name frees the device.
const BK = 'schemi_pref';
const markDevice = name => { localStorage.setItem(BK, name); document.cookie = `${BK}=${encodeURIComponent(name)}; max-age=31536000; path=/; SameSite=Lax`; };
const deviceMark = () => localStorage.getItem(BK) || decodeURIComponent(document.cookie.split('; ').find(x => x.startsWith(BK + '='))?.slice(BK.length + 1) || '');
const clearMark = () => { localStorage.removeItem(BK); document.cookie = `${BK}=; max-age=0; path=/`; };
export const deviceBanned = site => { const m = deviceMark(); return !!m && isBlocked(site, m); };
export async function userLogin(site, name, pw) {
  name = normName(name);
  if (await isCode(site, pw)) return { name: name || 'Ospite', hash: site.code.hash, admin: false };
  if (name.length < 2) throw new Error('Scrivi il tuo nome.');
  if (await isAdminPw(site, pw)) { clearMark(); return { name, hash: site.access.hash, admin: true }; }
  if (isBlocked(site, name)) markDevice(name);
  if (deviceBanned(site)) { await new Promise(r => setTimeout(r, 600 + Math.random() * 900)); throw new Error('Password sbagliata.'); }
  if (await accessHash(pw, fromB64(site.access.salt)) === site.access.hash) return { name, hash: site.access.hash, admin: false };
  throw new Error('Password sbagliata.');
}
// Free code (site.code, set in Admin): always lets you in, no name needed, ignores password changes and blocks.
// Valid until Admin changes or removes it. Share it as a link: accesso.html?c=CODE
export const isCode = async (site, c) => !!(site.code && c) && await accessHash(String(c).trim(), fromB64(site.code.salt)) === site.code.hash;
// Still valid while the class password is unchanged and the name is not blocked (or while the free code is unchanged).
export const userStillOk = (site, name, hash) => !!name && (!!site.code && hash === site.code.hash || hash === site.access?.hash && !isBlocked(site, name));
// Sends to accesso.html unless a valid, unblocked classmate is logged in.
// The login is kept in a 1-year cookie AND in localStorage: if the browser clears one, the other logs back in.
const CK = 'schemi_user';
export function getUser() {
  try { const l = localStorage.getItem('user'); if (l) return JSON.parse(l); } catch {}
  const c = document.cookie.split('; ').find(x => x.startsWith(CK + '='));
  try { if (c) { const u = JSON.parse(decodeURIComponent(c.slice(CK.length + 1))); localStorage.setItem('user', JSON.stringify(u)); return u; } } catch {}
  return null;
}
export function saveUser(u) {
  const v = JSON.stringify({ name: u.name, hash: u.hash, ...(u.admin ? { admin: true } : {}) });
  localStorage.setItem('user', v);
  document.cookie = `${CK}=${encodeURIComponent(v)}; max-age=31536000; path=/; SameSite=Lax${location.protocol === 'https:' ? '; Secure' : ''}`;
  navigator.storage?.persist?.().catch(() => {});
}
export function clearUser() { localStorage.removeItem('user'); document.cookie = `${CK}=; max-age=0; path=/`; }
export function requireUser(site) {
  if (!site.access) return null;
  const s = getUser();
  if (s && userStillOk(site, s.name, s.hash)) { saveUser(s); if (!s.admin && !sessionStorage.getItem('logged')) logAccess(site, s.name); return s.name; }
  const ban = s && s.hash !== site.code?.hash && isBlocked(site, s.name); if (ban) markDevice(normName(s.name));
  const was = !!s && !ban && !deviceBanned(site); clearUser();
  const here = location.pathname.split('/').pop() || 'index.html';
  location.replace('accesso.html?next=' + encodeURIComponent(here + location.hash) + (was ? '&blocked' : ''));
  throw new Error('login required');
}
export function logout() { clearUser(); location.replace('accesso.html'); }

// Access log: each visit (once per browser session) is sent to a private ntfy.sh topic.
// Admin reads it from there (kept 12 h by ntfy) and stores it encrypted in data/accessi.bin.
// Line 1: "name · page". Line 2: device info as JSON (no IP, no IDs), used to optimize the site for the devices people use.
const pageLabel = site => { const id = location.hash.slice(1), p = id && site.projects.find(x => x.id === id); return p?.title || (/view\.html/.test(location.pathname) ? 'Guida' : 'Home'); };
export function deviceInfo() {
  const ua = navigator.userAgent, v = re => (ua.match(re) || [])[1]?.replace(/_/g, '.') || '';
  const iPad = /iPad/.test(ua) || (/Macintosh/.test(ua) && navigator.maxTouchPoints > 1);
  const os = /Windows NT/.test(ua) ? 'Windows' : iPad ? 'iPadOS ' + v(/OS (\d+[_.]\d+)/) || 'iPadOS'
    : /iPhone/.test(ua) ? 'iOS ' + v(/OS (\d+[_.]\d+)/) : /Android/.test(ua) ? 'Android ' + v(/Android (\d+(?:\.\d+)?)/)
    : /CrOS/.test(ua) ? 'ChromeOS' : /Mac OS X/.test(ua) ? 'macOS' : /Linux/.test(ua) ? 'Linux' : 'Altro';
  const b = /Edg\//.test(ua) ? 'Edge ' + v(/Edg\/(\d+)/) : /OPR\//.test(ua) ? 'Opera ' + v(/OPR\/(\d+)/)
    : /SamsungBrowser/.test(ua) ? 'Samsung ' + v(/SamsungBrowser\/(\d+)/) : /Firefox|FxiOS/.test(ua) ? 'Firefox ' + v(/(?:Firefox|FxiOS)\/(\d+)/)
    : /CriOS|Chrome\//.test(ua) ? 'Chrome ' + v(/(?:CriOS|Chrome)\/(\d+)/) : /Safari/.test(ua) ? 'Safari ' + v(/Version\/(\d+(?:\.\d+)?)/) : 'Altro';
  const w = screen.width, h = screen.height, small = Math.min(w, h);
  const t = iPad || (/Android/.test(ua) && !/Mobile/.test(ua)) ? 'Tablet' : /Mobi|iPhone|Android/.test(ua) || small < 500 ? 'Telefono' : 'PC';
  const mm = q => matchMedia(q).matches;
  return { t, os: os.trim(), b: b.trim(), w, h, r: Math.round(devicePixelRatio * 10) / 10, vw: innerWidth, l: navigator.language || '',
    app: mm('(display-mode: standalone)') || navigator.standalone === true ? 1 : 0, dark: mm('(prefers-color-scheme: dark)') ? 1 : 0,
    net: navigator.connection?.effectiveType || '' };
}
// Messages are encrypted for Admin only (ECDH P-256 + AES-GCM to the public key site.logKey.pub): the topic name is
// public, so ntfy and anyone reading the topic see only "e1:<base64>". Admin holds the private key, sealed with its master key.
const EC = { name: 'ECDH', namedCurve: 'P-256' };
export async function sealLog(site, text) {
  const pub = await crypto.subtle.importKey('raw', fromB64(site.logKey.pub), EC, false, []);
  const eph = await crypto.subtle.generateKey(EC, false, ['deriveKey']);
  const k = await crypto.subtle.deriveKey({ name: 'ECDH', public: pub }, eph.privateKey, { name: 'AES-GCM', length: 256 }, false, ['encrypt']);
  const epub = new Uint8Array(await crypto.subtle.exportKey('raw', eph.publicKey)), ct = await seal(k, te.encode(text));
  const out = new Uint8Array(epub.length + ct.length); out.set(epub); out.set(ct, epub.length);
  return 'e1:' + toB64(out);
}
// Returns the text, or null if the message isn't one of ours (plain text, garbage, wrong key).
export async function openLog(priv, msg) {
  if (typeof msg !== 'string' || !msg.startsWith('e1:')) return null;
  try {
    const b = fromB64(msg.slice(3)), epub = await crypto.subtle.importKey('raw', b.subarray(0, 65), EC, false, []);
    const k = await crypto.subtle.deriveKey({ name: 'ECDH', public: epub }, priv, { name: 'AES-GCM', length: 256 }, false, ['decrypt']);
    return td.decode(await open(k, b.subarray(65)));
  } catch { return null; }
}
// Resolves once the request is on its way (never rejects): await it before navigating away, so the visit isn't lost.
// The payload is JSON {v:2, i: random id, ts, n: name, p: page, d: device}, encrypted, and sent to every channel set up.
export async function logAccess(site, name, where) {
  sessionStorage.setItem('logged', '1');
  if (!site.logKey?.pub || !(site.logTopic || site.logForm)) return; // no key yet: Admin creates it at its next login
  try {
    let d; try { d = deviceInfo(); } catch {}
    const msg = JSON.stringify({ v: 2, i: randStr(12), ts: Date.now(), n: normName(name), p: where || pageLabel(site), d });
    sendLog(site, await Promise.race([sealLog(site, msg), new Promise((_, no) => setTimeout(no, 1500))]));
  } catch {}
}
// Two channels, so one being blocked on some network doesn't lose the visit: a Google Form (its answers go to a
// Google Sheet that Admin reads) and ntfy.sh (kept 12 h). Admin merges both and drops duplicates by `i`.
export const formOk = f => !!f && /^https:\/\/docs\.google\.com\/forms\/d\/e\/[\w-]+\/formResponse$/.test(f.action) && /^entry\.\d+$/.test(f.field);
export function sendLog(site, body) {
  const o = { method: 'POST', keepalive: true, mode: 'no-cors' };
  if (formOk(site.logForm)) fetch(site.logForm.action, { ...o, body: new URLSearchParams({ [site.logForm.field]: body }) }).catch(() => {});
  if (site.logTopic) fetch('https://ntfy.sh/' + site.logTopic, { ...o, body }).catch(() => {});
}
