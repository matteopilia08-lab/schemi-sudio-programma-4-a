// Full-text search over the school guides. Files are decrypted in the browser, only when first needed,
// and the text is kept in memory (never stored).
import { pairs, meta, open, td, esc, subjectOf } from './lib.js?v=6';
export const norm = s => s.toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '');
export function textOf(html) {
  const d = new DOMParser().parseFromString(html, 'text/html');
  d.querySelectorAll('script,style,svg,noscript,nav,button,input').forEach(e => e.remove());
  return (d.body?.textContent || '').replace(/\s+/g, ' ').trim();
}
let cache;
export function loadGuides(site, mk) {
  return cache ||= Promise.all(site.projects.filter(p => p.category === 'school' && !p.hidden).map(async p => {
    const m = await meta(mk, p); let text = '';
    if (m.type === 'text/html') try {
      const res = await fetch(p.path + '?v=' + (p.v || 1), { cache: 'no-store' });
      text = textOf(td.decode(await open(mk, new Uint8Array(await res.arrayBuffer()))));
    } catch (e) { console.error(e); }
    return { id: p.id, title: m.title, variantOf: m.variantOf, subject: subjectOf(m), desc: m.desc || '', text, n: norm(m.title + ' ' + m.desc + ' ' + subjectOf(m) + ' ' + text), nt: norm(m.title) };
  })).then(a => { const tw = pairs(a); return a.filter(g => !tw.has(g.id)); }); // the interactive twin repeats the same content
}
const terms = q => norm(q).split(/[^a-z0-9]+/).filter(t => t.length > 1);
const count = (h, t) => { let c = 0, i = -1; while ((i = h.indexOf(t, i + 1)) >= 0) c++; return c; };
// all=true: every word must appear (search box). all=false: best overlap wins (assistant).
export function rank(guides, q, all = true) {
  const ts = terms(q); if (!ts.length) return [];
  return guides.map(g => {
    const hit = ts.filter(t => g.n.includes(t)); if (all ? hit.length < ts.length : !hit.length) return null;
    return { g, score: ts.reduce((s, t) => s + count(g.n, t) + 8 * count(g.nt, t), 0) * hit.length };
  }).filter(Boolean).sort((a, b) => b.score - a.score).map(x => x.g);
}
export function snippet(g, q) {
  const ts = terms(q), n = norm(g.text); let at = -1;
  for (const t of ts) { const i = n.indexOf(t); if (i >= 0 && (at < 0 || i < at)) at = i; }
  if (at < 0) return esc(g.text.slice(0, 120)) + '…';
  const a = Math.max(0, at - 60), part = g.text.slice(a, at + 100);
  let out = esc(part);
  for (const t of ts) out = out.replace(new RegExp(esc(t).replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'gi'), m => `<mark>${m}</mark>`);
  return (a ? '…' : '') + out + '…';
}
