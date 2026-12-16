import { loadGuides, rank, snippet } from './search.js?v=11';
import { requireUser, logout, pairs, loadSite, getMaster, meta, card, subjectOf, esc, isPlain } from './lib.js?v=11';
const $ = id => document.getElementById(id);
const site = await loadSite();
const who = requireUser(site);
if (who) { $('who').textContent = '👋 ' + who; $('out').hidden = false; $('out').onclick = logout; }
document.title = $('title').textContent = site.title;
$('tagline').textContent = site.tagline || '';
$('school').hidden = site.school?.visible === false;

// 🎓 Scuola superiore: public, one folder per subject.
const items = site.projects.filter(p => p.category === 'school' && !p.hidden && isPlain(p)).map(p => ({ ...p }));
const tw = pairs(items); // the interactive site is reached from the guide's own button
const shown = items.filter(x => !tw.has(x.id)), groups = {};
for (const p of shown) {
  const s = subjectOf(p); (groups[s] ||= []).push(p);
  if (!p.subject && p.desc?.startsWith(s + ' · ')) p.desc = p.desc.slice(s.length + 3);
}
const names = Object.keys(groups).sort((a, b) => (a === 'Altro') - (b === 'Altro') || a.localeCompare(b, 'it'));
$('list').innerHTML = names.map(s => `<details class="folder" open><summary>📁 ${esc(s)} <span class="muted">(${groups[s].length})</span></summary>
  <div class="grid">${groups[s].sort((a, b) => (a.use === 'ripasso') - (b.use === 'ripasso')).map(p => card(p, 'view.html#' + p.id)).join('')}</div></details>`).join('') || '<p class="muted">Ancora niente qui.</p>';
const standalone = matchMedia('(display-mode: standalone)').matches || navigator.standalone;
if (!standalone && matchMedia('(pointer:coarse)').matches) {
  $('a2hs').innerHTML = /iPhone|iPad|iPod/.test(navigator.userAgent)
    ? '📲 <b>Mettila sulla Home:</b> tocca <b>Condividi</b> ⬆️ e poi <b>“Aggiungi alla schermata Home”</b>. Così la apri come un’app.'
    : '📲 <b>Mettila sulla Home:</b> tocca il menu <b>⋮</b> e poi <b>“Aggiungi a schermata Home”</b>. Così la apri come un’app.';
  $('a2hs').hidden = false;
}
let st;
$('sq').oninput = () => { clearTimeout(st); st = setTimeout(async () => {
  const q = $('sq').value.trim(), on = q.length > 1; $('list').hidden = on; $('sres').hidden = !on; if (!on) return;
  $('sres').innerHTML = '<p class="muted"><span class="spin"></span> Cerco…</p>';
  const hits = rank(await loadGuides(site), q);
  if ($('sq').value.trim() !== q) return;
  $('sres').innerHTML = hits.map(g => `<a class="hit" href="view.html#${esc(g.id)}"><b>${esc(g.title)}</b><span>📁 ${esc(g.subject)}</span><p>${snippet(g, q)}</p></a>`).join('') || '<p class="muted">Nessun risultato.</p>';
}, 250); };

// 🔒 Personal: private (encrypted). Shown only on the PC where the admin ticked "Remember this PC".
try {
  const mk = site.check && await getMaster(site);
  if (mk) {
    const ps = await Promise.all(site.projects.filter(p => p.category === 'personal' && !p.hidden && !isPlain(p)).map(async p => ({ ...await meta(mk, p), id: p.id })));
    $('personal').innerHTML = ps.map(p => card(p, 'view.html#' + p.id)).join('');
    $('psec').hidden = !ps.length;
  }
} catch (e) { console.error(e); }
