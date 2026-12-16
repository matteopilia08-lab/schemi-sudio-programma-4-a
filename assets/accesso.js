import { loadSite, userLogin, userStillOk, getUser, saveUser, logAccess, isCode } from './lib.js?v=8';
const $ = id => document.getElementById(id);
const next = () => { const n = new URLSearchParams(location.search).get('next') || 'index.html'; return /^[\w.-]+\.html(#[\w-]*)?$/.test(n) ? n : 'index.html'; };
const site = await loadSite();
if (site.title) { $('title').textContent = site.title; document.title = 'Accedi · ' + site.title; }
const qc = new URLSearchParams(location.search).get('c');
if (site.access && qc && await isCode(site, qc)) { const u = getUser(); saveUser({ name: u?.name || 'Ospite', hash: site.code.hash }); logAccess(site, u?.name || 'Ospite', 'Codice'); location.replace(next()); throw 0; }
const saved = getUser();
if (!site.access || (saved && userStillOk(site, saved.name, saved.hash))) location.replace(next());
if (saved?.name) { $('n').value = saved.name; $('p').focus(); }
if (new URLSearchParams(location.search).has('blocked')) $('err').textContent = 'Accesso non più valido. Accedi di nuovo.';
$('eye').onclick = () => { const s = $('p').type === 'password'; $('p').type = s ? 'text' : 'password'; $('eye').textContent = s ? '🙈' : '👁'; };
$('f').onsubmit = async e => {
  e.preventDefault(); $('err').textContent = ''; $('go').disabled = true; $('go').textContent = 'Controllo…';
  try {
    const u = await userLogin(site, $('n').value, $('p').value);
    saveUser(u); if (!u.admin) logAccess(site, u.name, 'Login');
    if (u.admin) { sessionStorage.setItem('adminpw', $('p').value); location.replace('admin.html'); } else location.replace(next());
  } catch (x) {
    $('err').textContent = x.message; $('f').classList.remove('shake'); void $('f').offsetWidth; $('f').classList.add('shake');
    $('go').disabled = false; $('go').textContent = 'Entra';
  }
};
