// Full-text search over the public school guides (text kept in memory only).
import { pairs, isPlain, esc, subjectOf } from './lib.js?v=14';
export const norm = s => s.toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '');
export function textOf(html) {
  const d = new DOMParser().parseFromString(html, 'text/html');
  d.querySelectorAll('script,style,svg,noscript,nav,button,input,.skip,a[href="#main"]').forEach(e => e.remove());
  // A space after each block, so text from separate boxes doesn't run together ("umaneTrasmissione").
  d.querySelectorAll('p,li,h1,h2,h3,h4,h5,h6,td,th,dt,dd,div,section,article,header,footer,summary,figcaption,blockquote,br,tr').forEach(e => e.after(' '));
  return (d.body?.textContent || '').replace(/\s+/g, ' ').trim();
}
let cache;
export function loadGuides(site) {
  return cache ||= Promise.all(site.projects.filter(p => p.category === 'school' && !p.hidden && isPlain(p)).map(async p => {
    let text = '';
    if (p.type === 'text/html') try {
      const res = await fetch(p.path + '?v=' + (p.v || 1), { cache: 'no-store' });
      text = textOf(await res.text());
    } catch (e) { console.error(e); }
    return { id: p.id, title: p.title, variantOf: p.variantOf, subject: subjectOf(p), desc: p.desc || '', text, n: norm(p.title + ' ' + p.desc + ' ' + subjectOf(p) + ' ' + text), nt: norm(p.title) };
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
  // One pass over the raw text (accents ignored), escaping as we go: a later term can't match inside an earlier <mark> or an &entity;.
  const np = norm(part); if (np.length !== part.length) return (a ? '…' : '') + esc(part) + '…';
  const re = new RegExp([...ts].sort((x, y) => y.length - x.length).map(t => t.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')).join('|'), 'g');
  let out = '', last = 0;
  for (const m of np.matchAll(re)) { out += esc(part.slice(last, m.index)) + '<mark>' + esc(part.slice(m.index, m.index + m[0].length)) + '</mark>'; last = m.index + m[0].length; }
  return (a ? '…' : '') + out + esc(part.slice(last)) + '…';
}
