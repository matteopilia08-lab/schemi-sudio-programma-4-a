// Focus+ : upgrades the "🎯 Focus" mode of study guides that have one (#ft bar + main>section).
// Injected by view.js into the guide's sandboxed page. Does nothing on guides without focus mode.
(() => {
  const ft = document.getElementById('ft'), nx = document.getElementById('fnext'), pv = document.getElementById('fprev'), tog = document.getElementById('ftog');
  if (!ft || !nx || !pv) return;
  const H = document.documentElement, secs = [...document.querySelectorAll('main>section')], navs = [...document.querySelectorAll('nav a')];
  if (!secs.length) return;
  const K = 'focus-plus';
  let S = {}; try { S = JSON.parse(localStorage.getItem(K) || '{}') || {}; } catch (e) {}
  S.sub ||= {}; S.done ||= [];
  const save = () => { try { localStorage.setItem(K, JSON.stringify(S)); } catch (e) {} };

  // ---- style (everything scoped to html.focus so "Tutto" mode is untouched) ----
  const css = document.createElement('style');
  css.textContent = `
html.focus .fp-hide{display:none!important}
/* Focus = just the text: no header, index, quizzes, maps or buttons; full width, no card */
html.focus header,html.focus nav,html.focus .fp-int,html.focus main .ix,html.focus main .say{display:none!important}
html.focus .wrap{display:block;max-width:50rem;margin:0 auto;padding:.4rem 1rem 1rem}
html.focus main{max-width:none}
html.focus main>section{background:none;border:0;border-radius:0;padding:0;margin:0;box-shadow:none}
html.focus main>section.cur>details>summary{pointer-events:none}
html.focus main>section.cur>details>summary h2{font-size:1.2rem;margin:.5rem 0 .3rem}
html.focus main>section.cur>details>summary h2::after{content:none}
html.focus .fp-empty{display:block;text-align:center;padding:2rem 1rem;color:var(--mut)}
html:not(.focus) .fp-empty{display:none}
.fp-empty button{font:inherit;font-weight:700;min-height:46px;padding:.4rem 1.2rem;border-radius:999px;border:0;background:var(--acc,var(--key,#7c3aed));color:#fff;cursor:pointer;margin-top:.6rem}
html.focus details.quiz{margin:.8rem 0;padding:.7rem .9rem;border-left:4px solid var(--acc,var(--key,#7c3aed));background:var(--card,#fff);border-radius:0 10px 10px 0}
html.focus details.quiz>summary{pointer-events:none;list-style:none;font-weight:700}
html.focus details.quiz>summary::-webkit-details-marker{display:none}
html.focus details.quiz>summary::after{content:none}
html.focus details.quiz>p{margin:.4rem 0 0}
@media (min-width:900px){html.focus main{font-size:1.06em}}
html.focus .fp-in{animation:fpIn .28s ease-out}
@keyframes fpIn{from{opacity:0;transform:translateY(8px)}}
#fp-prog{position:absolute;left:0;top:-2px;height:4px;width:0;background:var(--acc,var(--key,#7c3aed));transition:width .3s;border-radius:0 4px 4px 0}
html:not(.focus) #fp-prog,html:not(.focus) #fp-part{display:none}
#fp-part{font-size:.75rem;color:var(--mut);margin-top:2px}
#ft .dots i{cursor:pointer;width:9px;height:9px}
#ft .dots{gap:5px}
.fp-done-wrap{position:fixed;inset:0;z-index:50;background:rgba(0,0,0,.45);display:grid;place-items:center;padding:1rem}
.fp-done{background:var(--card,#fff);color:var(--fg,#111);border-radius:18px;padding:1.4rem;max-width:22rem;width:100%;text-align:center;box-shadow:0 20px 60px rgba(0,0,0,.3)}
.fp-done .big{font-size:2.6rem}
.fp-done button{display:block;width:100%;margin-top:.6rem;font:inherit;font-weight:700;min-height:46px;border-radius:12px;border:1px solid var(--line,#ddd);background:var(--card,#fff);color:inherit;cursor:pointer}
.fp-done button.p{background:var(--acc,var(--key,#7c3aed));border-color:var(--acc,var(--key,#7c3aed));color:#fff}
@media (prefers-reduced-motion:reduce){html.focus .fp-in{animation:none}#fp-prog{transition:none}}`;
  document.head.appendChild(css);

  // ---- split each section into parts at its h3 subheadings ----
  const parts = sec => {
    if (sec._fp) return sec._fp;
    const root = sec.querySelector(':scope>details') || sec, ps = [[]];
    for (const k of root.children) {
      if (k.tagName === 'SUMMARY' || k.classList.contains('say')) continue;
      if (k.matches('.ix,.say,.fp-empty') || k.querySelector('button,input,select,textarea,svg,canvas') || (k.matches('.quiz') && !qa(k)) || [...k.querySelectorAll('.quiz')].some(q => !qa(q))) { k.classList.add('fp-int'); continue; }
      if (k.tagName === 'H3' && ps[ps.length - 1].length) ps.push([]);
      ps[ps.length - 1].push(k);
    }
    const keep = ps.filter(p => p.some(el => !/^H[1-6]$/.test(el.tagName)));
    if (!keep.length && root !== sec && !sec.querySelector('.fp-empty')) { // e.g. the final test: all quizzes
      const d = document.createElement('div'); d.className = 'fp-empty';
      d.innerHTML = '<div style="font-size:2rem">✍️</div><p>Qui ci sono solo quiz ed esercizi.<br>In Focus vedi solo il testo.</p><button type="button">📜 Apri in modalità Tutto</button>';
      d.querySelector('button').onclick = () => tog?.click(); root.appendChild(d);
    }
    return (sec._fp = keep.length ? keep : [[]]);
  };
  const lastCh = (() => { let i = -1; secs.forEach((s, j) => { if (/^s\d+$/.test(s.id)) i = j; }); return i >= 0 ? i : secs.length - 1; })();
  // A "quiz" that is just question + written answer (e.g. "Domande da interrogazione"): shown open in Focus.
  const qa = q => q.tagName === 'DETAILS' && !q.querySelector('button,input,select,textarea');
  const openQA = on => document.querySelectorAll('main details.quiz').forEach(q => {
    if (on && !q.open && qa(q)) { q.open = true; q.dataset.fpo = 1; } else if (!on && q.dataset.fpo) { q.open = false; delete q.dataset.fpo; }
  });
  const cur = () => secs.findIndex(s => s.classList.contains('cur'));
  const focusOn = () => H.classList.contains('focus');

  const prog = document.createElement('div'); prog.id = 'fp-prog'; ft.appendChild(prog);
  const label = document.createElement('div'); label.id = 'fp-part'; ft.querySelector('.pg')?.appendChild(label);

  let sub = 0, last = -1, back = false, first = true;
  function render(animate) {
    const c = cur(); if (c < 0) return;
    const ps = parts(secs[c]), n = ps.length;
    sub = Math.max(0, Math.min(n - 1, sub));
    openQA(focusOn());
    secs.forEach(s => parts(s).flat().forEach(el => el.classList.remove('fp-hide')));
    if (focusOn() && n > 1) ps.forEach((p, i) => p.forEach(el => { el.classList.toggle('fp-hide', i !== sub); if (animate && i === sub) { el.classList.remove('fp-in'); void el.offsetWidth; el.classList.add('fp-in'); } }));
    const lastPart = sub === n - 1;
    if (lastPart && !S.done.includes(secs[c].id)) S.done.push(secs[c].id);
    S.sub[secs[c].id] = sub; S.c = c; save();
    // labels
    label.textContent = n > 1 ? `parte ${sub + 1} di ${n}` : '';
    prog.style.width = `${((sub + 1) / n) * 100}%`;
    if (focusOn()) nx.textContent = !lastPart ? 'Avanti ▶' : c >= lastCh ? 'Fine ✓' : 'Capitolo ▶';
    if (tog) tog.textContent = focusOn() ? '📜 Tutto' : '🎯 Focus';
    if (tog) tog.title = focusOn() ? 'Mostra tutta la guida' : 'Una parte alla volta';
    ft.querySelectorAll('.dots i').forEach((d, j) => { if (j !== c && S.done.includes(secs[j]?.id)) d.className = 'done'; d.title = secs[j]?.querySelector('h2')?.textContent || ''; });
  }
  const top = () => scrollTo({ top: 0 });

  // When the guide changes chapter (Avanti/◀, dots, index, restore), pick the right part.
  new MutationObserver(() => {
    const c = cur();
    if (c === last) { // same chapter: if "Ascolta" is reading another part, show that part
      const r = secs[c]?.querySelector('.reading'); if (!r || !focusOn()) return;
      const i = parts(secs[c]).findIndex(p => p.some(el => el === r || el.contains(r)));
      if (i >= 0 && i !== sub) { sub = i; render(true); }
      return;
    }
    if (first) { sub = S.sub[secs[c]?.id] || 0; first = false; }
    else sub = (back && c === last - 1) ? parts(secs[c]).length - 1 : 0;
    back = false; last = c; render(true);
  }).observe(document.querySelector('main'), { subtree: true, attributes: true, attributeFilter: ['class'] });
  const q = document.getElementById('q');
  new MutationObserver(() => {
    if (focusOn() && q && q.value) { q.value = ''; q.dispatchEvent(new Event('input')); }
    render(false);
  }).observe(H, { attributes: true, attributeFilter: ['class'] });

  function step(dir, e) {
    if (!focusOn()) return false;
    const c = cur(), n = parts(secs[c]).length;
    if (dir > 0 && sub < n - 1) { sub++; render(true); top(); }
    else if (dir < 0 && sub > 0) { sub--; render(true); top(); }
    else if (dir > 0 && c >= lastCh) { done(); }
    else { if (dir < 0) back = true; return false; } // let the guide change chapter
    e?.preventDefault(); e?.stopImmediatePropagation(); return true;
  }
  // "Ascolta" collects the text it reads from what is visible: show the whole chapter while it does.
  document.addEventListener('click', e => {
    const b = e.target.closest?.('.say'); if (!b || !focusOn()) return;
    secs[cur()] && parts(secs[cur()]).flat().forEach(el => el.classList.remove('fp-hide'));
    setTimeout(() => render(false), 0);
  }, true);
  nx.addEventListener('click', e => step(1, e), true);
  pv.addEventListener('click', e => step(-1, e), true);
  addEventListener('keydown', e => {
    if (e.target.closest?.('input,textarea,select')) return;
    if (e.key === 'ArrowRight') step(1, e); else if (e.key === 'ArrowLeft') step(-1, e);
  }, true);

  // Tap a dot to jump to that chapter.
  ft.querySelector('.dots')?.addEventListener('click', e => {
    const i = [...ft.querySelectorAll('.dots i')].indexOf(e.target); if (i < 0) return;
    if (navs[i]) navs[i].click();
  });

  // Swipe left/right on phones (not on tables or sliders that scroll sideways).
  let sx = 0, sy = 0, st = 0;
  document.addEventListener('touchstart', e => { const t = e.touches[0]; sx = t.clientX; sy = t.clientY; st = (sx < 24 || sx > innerWidth - 24) ? 0 : Date.now(); }, { passive: true });
  document.addEventListener('touchend', e => {
    if (!focusOn() || Date.now() - st > 600) return;
    const t = e.changedTouches[0], dx = t.clientX - sx, dy = t.clientY - sy;
    if (Math.abs(dx) < 70 || Math.abs(dy) > 45) return;
    for (let el = e.target; el && el !== document.body; el = el.parentElement) if (el.scrollWidth > el.clientWidth + 4 && /auto|scroll/.test(getComputedStyle(el).overflowX)) return;
    (dx < 0 ? nx : pv).click();
  }, { passive: true });

  // Finished the last chapter.
  function done() {
    const w = document.createElement('div'); w.className = 'fp-done-wrap';
    const fi = secs.findIndex(s => s.id === 'final');
    const ch = secs.filter(s => /^s\d+$/.test(s.id)), read = ch.filter(s => S.done.includes(s.id)).length;
    const showFinal = fi >= 0 && !S.done.includes('final');
    w.innerHTML = `<div class="fp-done" role="dialog" aria-label="Guida finita"><div class="big">🎉</div><h2 style="margin:.4rem 0">Hai finito la guida!</h2><p style="color:var(--mut)">${ch.length ? `Capitoli letti: ${read} su ${ch.length}.` : ''}${showFinal ? '' : ' Hai fatto anche la verifica finale 💪'}</p>
      ${showFinal ? '<button class="p" data-a="final">✍️ Quiz e verifica finale (📜 Tutto)</button>' : ''}<button data-a="restart">↺ Ricomincia dall’inizio</button><button data-a="close">Chiudi</button></div>`;
    w.addEventListener('click', e => {
      const a = e.target.dataset?.a; if (!a && e.target !== w) return;
      w.remove();
      if (a === 'final' && navs[fi]) { if (focusOn()) tog?.click(); navs[fi].click(); }
      if (a === 'restart') { S.done = []; S.sub = {}; save(); navs[0]?.click(); }
    });
    document.body.appendChild(w); w.querySelector('button')?.focus();
  }

  last = cur(); sub = S.sub[secs[last]?.id] || 0; first = false; render(false);
})();
