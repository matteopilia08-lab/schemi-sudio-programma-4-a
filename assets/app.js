import { loadSite, getMaster, unlockWith, remember, forget, rawKey, meta, card, subjectOf, esc } from './lib.js?v=4';
const $ = id => document.getElementById(id);
const site = await loadSite();
document.title = $('title').textContent = site.title;
$('tagline').textContent = site.tagline || '';
const views = id => ['wait', 'gate', 'home'].forEach(v => $(v).hidden = v !== id);

// Personal projects (public), below the school section.
const personal = site.projects.filter(p => p.category === 'personal' && !p.hidden);
$('personal').innerHTML = personal.map(p => card(p, p.path)).join('');
$('psec').hidden = !personal.length;

async function showHome(mk) {
  const who = localStorage.getItem('who');
  $('hello').textContent = who ? `Ciao ${who.split(' ')[0]}! 👋` : 'Ciao! 👋';
  const items = await Promise.all(site.projects.filter(p => p.category === 'school' && !p.hidden).map(async p => ({ ...await meta(mk, p), id: p.id })));
  // One folder per subject (from the guide's "Materia"); studio guides first, then ripasso.
  const groups = {};
  for (const p of items) {
    const s = subjectOf(p); (groups[s] ||= []).push(p);
    if (!p.subject && p.desc?.startsWith(s + ' · ')) p.desc = p.desc.slice(s.length + 3);
  }
  const names = Object.keys(groups).sort((a, b) => (a === 'Altro') - (b === 'Altro') || a.localeCompare(b, 'it'));
  $('list').innerHTML = names.map(s => `<details class="folder" open><summary>📁 ${esc(s)} <span class="muted">(${groups[s].length})</span></summary>
    <div class="grid">${groups[s].sort((a, b) => (a.use === 'ripasso') - (b.use === 'ripasso')).map(p => card(p, 'view.html#' + p.id)).join('')}</div></details>`).join('') || '<p class="muted">Ancora niente qui.</p>';
  const open = site.school.locked === false; // passkeys switched off: nobody to log out
  $('out').hidden = $('remembered').hidden = open;
  const standalone = matchMedia('(display-mode: standalone)').matches || navigator.standalone;
  if (!standalone && !open && matchMedia('(pointer:coarse)').matches) {
    $('a2hs').innerHTML = /iPhone|iPad|iPod/.test(navigator.userAgent)
      ? '📲 <b>Mettila sulla Home:</b> tocca <b>Condividi</b> ⬆️ e poi <b>“Aggiungi alla schermata Home”</b>. Così la apri come un’app.'
      : '📲 <b>Mettila sulla Home:</b> tocca il menu <b>⋮</b> e poi <b>“Aggiungi a schermata Home”</b>. Così la apri come un’app.';
    $('a2hs').hidden = false;
  }
  views('home');
}
async function login(value) {
  $('err').textContent = ''; $('go').disabled = true; $('go').innerHTML = '<span class="spin"></span>';
  try { const r = await unlockWith(site, value); remember(r); await showHome(await rawKey(r.raw)); }
  catch (e) { $('err').textContent = e.message; views('gate'); $('pk').focus(); }
  finally { $('go').disabled = false; $('go').textContent = 'Entra'; }
}

// Auto-format as they type: uppercase, dashes every 4 characters; log in when complete.
$('pk').addEventListener('input', e => {
  const c = e.target.value.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 20);
  e.target.value = c.match(/.{1,4}/g)?.join('-') || '';
  if (c.length === 20) login(c);
});
$('gate').onsubmit = e => { e.preventDefault(); login($('pk').value); };
$('paste').onclick = async () => {
  try { const t = await navigator.clipboard.readText(); $('pk').value = t.match(/#k=([A-Za-z0-9-]+)/)?.[1] || t; $('pk').dispatchEvent(new Event('input')); }
  catch { $('err').textContent = 'Non riesco a leggere gli appunti: tieni premuto nella casella e scegli Incolla.'; }
};
$('out').onclick = () => { if (confirm('Vuoi uscire? Dovrai rimettere la passkey.')) { forget(); location.replace(location.pathname); } };

// Personal link: index.html#k=XXXX-XXXX-XXXX-XXXX-XXXX
const link = location.hash.match(/^#k=([A-Za-z0-9-]+)/)?.[1];
if (!site.school.visible || !site.check) $('school').hidden = true;
else if (link) { history.replaceState(null, '', location.pathname); await login(link); }
else try { const mk = await getMaster(site); mk ? await showHome(mk) : views('gate'); }
catch (e) { console.error(e); views('gate'); $('err').textContent = 'Il sito si sta aggiornando. Riprova tra un minuto.'; }
