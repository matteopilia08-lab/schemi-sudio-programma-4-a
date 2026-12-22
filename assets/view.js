import { textOf } from './search.js?v=16';
import { requireUser, pairs, loadSite, getMaster, meta, open, td, esc, isPlain, subjectOf, slug } from './lib.js?v=16';
import { look } from './subjects.js?v=16';
const $ = id => document.getElementById(id);
const site = await loadSite();
requireUser(site);
addEventListener('hashchange', () => location.reload());
const p = site.projects.find(x => x.id === location.hash.slice(1) && !x.hidden);
const priv = p?.category === 'personal', plain = x => isPlain(x);
// The bar takes the colour of the guide's subject.
const lk = look(p && !priv ? slug(subjectOf(p)) : ''), ds = document.documentElement.style;
ds.setProperty('--c', lk.c); ds.setProperty('--on', lk.on);
if (p) document.querySelector('meta[name=theme-color]').content = lk.c;
const mk = priv ? await getMaster(site) : null;
if (!p || (!priv && !plain(p))) $('t').textContent = 'Pagina non trovata';
else if (priv && !mk) { $('t').textContent = 'Privato'; $('out').innerHTML = '<p class="muted">Questo file è privato: si apre solo dal PC dell\u2019admin. <a href="index.html">Vai alla pagina iniziale</a>.</p>'; }
else try {
  const m = priv ? await meta(mk, p) : p;
  let vsLabel = '';
  // Simple + interactive versions of one guide are two stored files shown as one: a button switches between them.
  // The interactive one has variantOf = id of the main (simple) one.
  const all = site.projects.filter(x => x.category === p.category && !x.hidden && (priv || plain(x)));
  const metas = Object.fromEntries(await Promise.all(all.map(async x => [x.id, x.id === p.id ? m : priv ? await meta(mk, x).catch(() => ({})) : x])));
  const tw = pairs(all.map(x => ({ id: x.id, ...metas[x.id] })));
  const mainId = tw.get(p.id) || p.id, other = all.find(x => x.id !== p.id && (x.id === mainId || tw.get(x.id) === mainId));
  if (other) {
    const onMain = p.id === mainId;
    // The choice is remembered per guide; replace() keeps it out of history, so Back still leaves the guide.
    const vk = 'vmode:' + mainId; localStorage.removeItem('vmode');
    if (onMain && localStorage.getItem(vk) === 'i') { location.replace('#' + other.id); await new Promise(() => {}); } // remembered choice: open the interactive one
    const lb = onMain ? 'Versione interattiva' : 'Guida studio';
    const b = $('vs'); b.hidden = false; b.innerHTML = onMain ? '<span class="lb">Versione </span>interattiva' : 'Guida<span class="lb"> studio</span>'; b.title = lb; b.setAttribute('aria-label', lb);
    b.onclick = () => { localStorage.setItem(vk, onMain ? 'i' : 's'); location.replace('#' + other.id); };
    vsLabel = lb;
  }
  document.title = $('t').textContent = m.title;
  const res = await fetch(p.path + '?v=' + (p.v || 1), { cache: 'no-store' });
  let bytes = new Uint8Array(await res.arrayBuffer()); if (priv) bytes = await open(mk, bytes);
  const gtext = m.type === 'text/html' ? textOf(td.decode(bytes)) : '';
  const url = URL.createObjectURL(new Blob([bytes], { type: m.type }));
  Object.assign($('dl'), { href: url, download: m.name, hidden: false, title: 'Scarica' });
  if (m.type === 'text/html') {
    // The page runs sandboxed (it can't touch this site's storage). Give it its own saved storage
    // through the parent, and let "#open:<id>" links jump to another school file.
    const sk = 'g:' + p.id, saved = localStorage.getItem(sk) || '{}';
    const shim = `<script>(()=>{const d=${saved.replace(/</g, '\\u003c')},sync=()=>parent.postMessage({gs:JSON.stringify(d)},'*');
const s={getItem:k=>k in d?d[k]:null,setItem:(k,v)=>{d[k]=String(v);sync()},removeItem:k=>{delete d[k];sync()},clear:()=>{for(const k in d)delete d[k];sync()},key:i=>Object.keys(d)[i]??null,get length(){return Object.keys(d).length}};
try{Object.defineProperty(window,'localStorage',{value:s,configurable:true})}catch(e){}
document.addEventListener('click',e=>{const x=e.target.closest&&e.target.closest('a[href]');if(x&&!x.getAttribute('href').startsWith('#')&&!x.target){x.target='_blank';x.rel='noopener'}
const a=e.target.closest&&e.target.closest('a[href^="#"]');if(!a)return;const h=a.getAttribute('href');e.preventDefault();
if(h.startsWith('#open:'))return parent.postMessage({open:h.slice(6)},'*');
setTimeout(()=>{const t=document.getElementById(decodeURIComponent(h.slice(1)));if(t&&t.getClientRects().length&&!document.documentElement.classList.contains('focus'))t.scrollIntoView()},0)},true)})()<\/script>`;
    let html = td.decode(bytes);
    html = /<head[^>]*>/i.test(html) ? html.replace(/<head[^>]*>/i, h => h + shim) : shim + html;
    // The guides name the site's fonts; the sandboxed page gets the files from here.
    const font = (n, f, w, st = 'normal') => `@font-face{font-family:"${n}";src:url(${new URL('assets/fonts/' + f, location.href)}) format("woff2");font-weight:${w};font-style:${st};font-display:swap}`;
    const fonts = `<style>${font('Gabarito', 'gabarito.woff2', '400 900')}${font('Figtree', 'figtree.woff2', '300 900')}${font('Figtree', 'figtree-italic.woff2', '300 900', 'italic')}</style>`;
    html = /<head[^>]*>/i.test(html) ? html.replace(/<head[^>]*>/i, h => h + fonts) : fonts + html;
    // Focus+ upgrade for guides that have a 🎯 Focus mode (it does nothing on the others).
    if (html.includes('id="ft"') || html.includes("bar.id='ft'")) {
      const plus = await fetch('assets/focus-plus.js', { cache: 'no-cache' }).then(r => r.ok ? r.text() : '').catch(() => '');
      const tag = `<script>${plus.replace(/<\/script/gi, '<\\/script')}<\/script>`, i = html.lastIndexOf('</body>');
      html = i >= 0 ? html.slice(0, i) + tag + html.slice(i) : html + tag;
    }
    // Switch button next to the guide's own search box (falls back to the top bar if the page has none).
    if (vsLabel) {
      const vs = `<script>addEventListener('DOMContentLoaded',()=>{const a=document.getElementById('alt');const q=document.getElementById('q')||document.querySelector('input[type=search]');if(!q)return;if(a)a.style.display='none';
const b=document.createElement('button');b.type='button';b.id='vswitch';b.textContent=${JSON.stringify(vsLabel)};
b.style.cssText='margin-left:8px;padding:6px 12px;min-height:40px;border-radius:8px;border:0;background:${lk.c};color:${lk.on};font:650 .92rem "Figtree",system-ui,sans-serif;cursor:pointer;white-space:nowrap;flex:0 0 auto';
b.onclick=()=>parent.postMessage({vs:1},'*');q.insertAdjacentElement('afterend',b);parent.postMessage({vsok:1},'*')})<\/script>`;
      html = /<head[^>]*>/i.test(html) ? html.replace(/<head[^>]*>/i, h => h + vs) : vs + html;
    }
    const f = document.createElement('iframe'); f.className = 'full';
    f.sandbox = 'allow-scripts allow-forms allow-popups allow-popups-to-escape-sandbox allow-modals';
    f.srcdoc = html; $('out').append(f);
    f.getBoundingClientRect(); // lay it out now, so the guide's own width checks (index open or closed) see the real size
    addEventListener('message', e => {
      if (e.source !== f.contentWindow) return;
      if (typeof e.data?.gs === 'string') try { if (JSON.parse(e.data.gs) && typeof JSON.parse(e.data.gs) === 'object') localStorage.setItem(sk, e.data.gs); } catch {}
      if (e.data?.vs) $('vs').click();
      if (e.data?.vsok) $('vs').hidden = true;
      if (typeof e.data?.open === 'string' && site.projects.some(x => x.id === e.data.open && x.category === p.category)) location.hash = e.data.open;
    });
  } else if (m.type.startsWith('image/')) $('out').innerHTML = `<img src="${url}" style="max-width:100%;border-radius:8px">`;
  else if (m.type === 'application/pdf' || m.type.startsWith('text/')) { const f = document.createElement('iframe'); f.className = 'full'; f.src = url; $('out').append(f); }
  else $('out').innerHTML = `<p class="muted">Nessuna anteprima per ${esc(m.name)}. Usa Scarica.</p>`;
} catch (e) { // e.g. GitHub Pages is mid-update after a re-encryption
  console.error(e); $('t').textContent = 'Un attimo…';
  $('out').innerHTML = '<p class="muted">Il sito si sta aggiornando. Riprova tra un minuto. <button onclick="location.reload()" class="small">Riprova</button></p>';
}
