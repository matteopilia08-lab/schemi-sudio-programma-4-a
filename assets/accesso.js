import { loadSite, userLogin, userStillOk } from './lib.js?v=7';
const $ = id => document.getElementById(id);
const next = () => { const n = new URLSearchParams(location.search).get('next') || 'index.html'; return /^[\w.-]+\.html(#[\w-]*)?$/.test(n) ? n : 'index.html'; };
const site = await loadSite();
if (site.title) { $('title').textContent = site.title; document.title = 'Accedi · ' + site.title; }
const saved = (() => { try { return JSON.parse(localStorage.getItem('user')); } catch { return null; } })();
if (!site.users?.length || (saved && userStillOk(site, saved.name, saved.hash))) location.replace(next());
if (saved?.name) { $('n').value = saved.name; $('p').focus(); }
if (new URLSearchParams(location.search).has('blocked')) $('err').textContent = 'Accesso non più valido. Accedi di nuovo.';
$('eye').onclick = () => { const s = $('p').type === 'password'; $('p').type = s ? 'text' : 'password'; $('eye').textContent = s ? '🙈' : '👁'; };
$('f').onsubmit = async e => {
  e.preventDefault(); $('err').textContent = ''; $('go').disabled = true; $('go').textContent = 'Controllo…';
  try {
    const u = await userLogin(site, $('n').value, $('p').value);
    localStorage.setItem('user', JSON.stringify({ name: u.name, hash: u.hash }));
    location.replace(next());
  } catch (x) {
    $('err').textContent = x.message; $('f').classList.remove('shake'); void $('f').offsetWidth; $('f').classList.add('shake');
    $('go').disabled = false; $('go').textContent = 'Entra';
  }
};
