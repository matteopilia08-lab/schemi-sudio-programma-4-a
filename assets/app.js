import { loadGuides, rank, snippet } from './search.js?v=6';
import { mountAssistant } from './assistant.js?v=6';
import { loadSite, getMaster, unlockWith, remember, forget, rawKey, meta, card, subjectOf, esc, randStr, fmtKey } from './lib.js?v=6';
const $ = id => document.getElementById(id);
const site = await loadSite();
document.title = $('title').textContent = site.title;
$('tagline').textContent = site.tagline || '';
const views = id => ['wait', 'gate', 'home', 'ask', 'pending'].forEach(v => $(v).hidden = v !== id);

// Personal projects (public), below the school section.
const personal = site.projects.filter(p => p.category === 'personal' && !p.hidden);
$('personal').innerHTML = personal.map(p => card(p, p.path)).join('');
$('psec').hidden = !personal.length;

let MK, AI;
async function showHome(mk) {
  MK = mk;
  const who = localStorage.getItem('who');
  $('hello').textContent = who ? `Ciao ${who.split(' ')[0]}! 👋` : 'Ciao! 👋';
  const items = await Promise.all(site.projects.filter(p => p.category === 'school' && !p.hidden).map(async p => ({ ...await meta(mk, p), id: p.id })));
  const mains = new Set(items.map(x => x.id)); // the interactive twin of a guide is reached from the guide's own button
  items.splice(0, items.length, ...items.filter(x => !(x.variantOf && mains.has(x.variantOf))));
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
  if (!AI) { AI = 1; mountAssistant(async q => { // the assistant reads the 2 guides that best match the question
    const gs = await loadGuides(site, MK), top = rank(gs, q, false).slice(0, 2);
    return { label: top.map(g => g.title).join(' + ') || 'tutte le guide', text: (top.length ? top : gs.slice(0, 2)).map(g => `# ${g.title}\n${g.text}`).join('\n\n') };
  }); }
}
let st;
$('sq').oninput = () => { clearTimeout(st); st = setTimeout(async () => {
  const q = $('sq').value.trim(), on = q.length > 1; $('list').hidden = on; $('sres').hidden = !on; if (!on) return;
  $('sres').innerHTML = '<p class="muted"><span class="spin"></span> Cerco…</p>';
  const hits = rank(await loadGuides(site, MK), q);
  if ($('sq').value.trim() !== q) return;
  $('sres').innerHTML = hits.map(g => `<a class="hit" href="view.html#${esc(g.id)}"><b>${esc(g.title)}</b><span>📁 ${esc(g.subject)}</span><p>${snippet(g, q)}</p></a>`).join('') || '<p class="muted">Nessun risultato.</p>';
}, 250); };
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

// ---- Access request: this device makes its own passkey and mails it to the admin to approve ----
const getReq = () => { try { return JSON.parse(localStorage.getItem('req')); } catch { return null; } };
const reqLink = r => new URL('admin.html#req=' + encodeURIComponent(r.pk + '~' + r.name), location.href).href;
const reqText = r => `Ciao! Sono ${r.name} e chiedo l’accesso agli schemi di studio.\n\nPer accettare apri questo link:\n${reqLink(r)}`;
function mailReq(r) {
  const to = site.requestEmail || '';
  location.href = `mailto:${encodeURIComponent(to).replace('%40', '@')}?subject=${encodeURIComponent('Richiesta accesso schemi: ' + r.name)}&body=${encodeURIComponent(reqText(r))}`;
}
$('askbtn').hidden = !site.requestEmail; // shown once the admin sets an email in ⚙ Settings
$('askbtn').onclick = () => { views('ask'); $('askname').focus(); };
document.querySelector('[data-back]').onclick = () => views('gate');
$('ask').onsubmit = e => {
  e.preventDefault();
  const name = $('askname').value.trim().replace(/~/g, '-'); if (!name) return;
  let id; do id = randStr(4); while (site.passkeys?.some(p => p.id === id));
  const r = { pk: fmtKey(id, randStr(16)), name };
  localStorage.setItem('req', JSON.stringify(r));
  views('pending'); mailReq(r);
};
$('resend').onclick = () => mailReq(getReq());
$('copyreq').onclick = async () => {
  const t = reqText(getReq());
  try { if (navigator.share) await navigator.share({ text: t }); else { await navigator.clipboard.writeText(t); $('perr').textContent = 'Copiata ✓ Incollala in chat a chi gestisce il sito.'; } } catch {}
};
$('cancelreq').onclick = () => { localStorage.removeItem('req'); views('gate'); };
async function tryReq(quiet) {
  const r = getReq(); if (!r) return false;
  try { const s = await loadSite(); const u = await unlockWith(s, r.pk); u.name ||= r.name; remember(u); localStorage.removeItem('req'); await showHome(await rawKey(u.raw)); return true; }
  catch { if (!quiet) $('perr').textContent = 'Non ancora accettata. Riprova più tardi.'; views('pending'); return false; }
}
$('recheck').onclick = () => { $('perr').textContent = ''; tryReq(false); };

// Personal link: index.html#k=XXXX-XXXX-XXXX-XXXX-XXXX
const link = location.hash.match(/^#k=([A-Za-z0-9-]+)/)?.[1];
if (!site.school.visible || !site.check) $('school').hidden = true;
else if (link) { history.replaceState(null, '', location.pathname); await login(link); }
else try { const mk = await getMaster(site); mk ? await showHome(mk) : (await tryReq(true)) || views(getReq() ? 'pending' : 'gate'); }
catch (e) { console.error(e); views('gate'); $('err').textContent = 'Il sito si sta aggiornando. Riprova tra un minuto.'; }
