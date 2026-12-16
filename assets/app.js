import { loadSite, getMaster, forget, meta, card } from './lib.js';
const $ = id => document.getElementById(id);
const site = await loadSite();
document.title = $('title').textContent = site.title;
$('tagline').textContent = site.tagline || '';
const personal = site.projects.filter(p => p.category === 'personal' && !p.hidden);
$('personal').innerHTML = personal.map(p => card(p, p.path)).join('');
$('personal').closest('section').hidden = !personal.length;

async function renderSchool() {
  if (!site.school.visible || !site.check) { $('school').hidden = true; return; }
  $('school').hidden = false;
  const mk = await getMaster(site);
  $('unlock').hidden = !!mk; $('schoolgrid').hidden = !mk;
  $('lockbtn').hidden = !mk || site.school.locked === false;
  if (!mk) return;
  const items = await Promise.all(site.projects.filter(p => p.category === 'school' && !p.hidden).map(async p => ({ ...await meta(mk, p), id: p.id })));
  $('schoolgrid').innerHTML = items.map(p => card(p, 'view.html#' + p.id)).join('') || '<p class="muted">Nothing here yet.</p>';
}
$('lockbtn').onclick = () => { forget(); renderSchool(); };
renderSchool();
