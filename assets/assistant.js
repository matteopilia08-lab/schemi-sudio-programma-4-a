// Small AI helper: the student connects their own API key (kept only on this device) and asks about the guide.
import { esc } from './lib.js?v=16';
const PROV = {
  anthropic: { name: 'Claude (Anthropic)', model: 'claude-haiku-5-5', hint: 'sk-ant-…' },
  openai: { name: 'OpenAI', model: 'gpt-4o-mini', hint: 'sk-…' },
};
const load = () => { try { return JSON.parse(localStorage.getItem('ai')) || {}; } catch { return {}; } };
async function ask(cfg, system, msgs) {
  if (cfg.provider === 'openai') {
    const r = await fetch('https://api.openai.com/v1/chat/completions', { method: 'POST', headers: { 'content-type': 'application/json', authorization: 'Bearer ' + cfg.key },
      body: JSON.stringify({ model: cfg.model, messages: [{ role: 'system', content: system }, ...msgs] }) });
    const j = await r.json(); if (!r.ok) throw new Error(j.error?.message || r.status); return j.choices[0].message.content;
  }
  const r = await fetch('https://api.anthropic.com/v1/messages', { method: 'POST',
    headers: { 'content-type': 'application/json', 'x-api-key': cfg.key, 'anthropic-version': '2023-06-01', 'anthropic-dangerous-direct-browser-access': 'true' },
    body: JSON.stringify({ model: cfg.model, max_tokens: 1500, system, messages: msgs }) });
  const j = await r.json(); if (!r.ok) throw new Error(j.error?.message || r.status);
  return j.content.filter(b => b.type === 'text').map(b => b.text).join('');
}
// getContext(question) -> { label, text } : what the assistant may read for this question.
export function mountAssistant(getContext) {
  const root = document.createElement('div'); root.id = 'ai';
  root.innerHTML = `<button id="ai-fab" title="Assistente AI" aria-label="Assistente AI">🤖</button>
  <div id="ai-box" hidden>
    <div class="ai-top"><b>Assistente</b><span class="muted" id="ai-ctx"></span><button class="ghost small" id="ai-set" title="Chiave API">⚙</button><button class="ghost small" id="ai-x" aria-label="Chiudi">✕</button></div>
    <form id="ai-cfg" hidden>
      <label>Servizio</label><select id="ai-prov">${Object.entries(PROV).map(([k, v]) => `<option value="${k}">${v.name}</option>`).join('')}</select>
      <label>La tua chiave API</label><input id="ai-key" type="password" autocomplete="off" spellcheck="false">
      <label>Modello</label><input id="ai-model">
      <p class="muted" style="font-size:.8rem;margin:10px 0">La chiave resta solo su questo dispositivo e va direttamente al servizio che scegli (paghi tu l’uso). Non entra mai nel sito né nelle guide.</p>
      <div class="row"><button>Salva</button><button type="button" class="ghost" id="ai-del">Scollega</button></div>
    </form>
    <div id="ai-log"></div>
    <form id="ai-form"><input id="ai-q" placeholder="Chiedi qualcosa sulla guida…" autocomplete="off"><button>➤</button></form>
  </div>`;
  document.body.append(root);
  const $ = id => root.querySelector('#' + id), hist = [];
  const say = (cls, html) => { const d = document.createElement('div'); d.className = 'ai-m ' + cls; d.innerHTML = html; $('ai-log').append(d); $('ai-log').scrollTop = 1e9; return d; };
  const fill = () => { const c = load(), p = c.provider || 'anthropic'; $('ai-prov').value = p; $('ai-key').value = c.key || ''; $('ai-model').value = c.model || PROV[p].model; };
  $('ai-prov').onchange = () => { $('ai-model').value = PROV[$('ai-prov').value].model; $('ai-key').placeholder = PROV[$('ai-prov').value].hint; };
  const cfgMode = on => { $('ai-cfg').hidden = !on; $('ai-form').hidden = on; $('ai-log').hidden = on; if (on) fill(); };
  $('ai-fab').onclick = () => { const o = $('ai-box').hidden; $('ai-box').hidden = !o; if (o) { cfgMode(!load().key); $('ai-q').focus(); } };
  $('ai-x').onclick = () => $('ai-box').hidden = true;
  $('ai-set').onclick = () => cfgMode($('ai-cfg').hidden);
  $('ai-cfg').onsubmit = e => { e.preventDefault(); localStorage.setItem('ai', JSON.stringify({ provider: $('ai-prov').value, key: $('ai-key').value.trim(), model: $('ai-model').value.trim() || PROV[$('ai-prov').value].model })); cfgMode(false); };
  $('ai-del').onclick = () => { localStorage.removeItem('ai'); fill(); };
  $('ai-form').onsubmit = async e => {
    e.preventDefault(); const q = $('ai-q').value.trim(), cfg = load(); if (!q) return;
    if (!cfg.key) return cfgMode(true);
    $('ai-q').value = ''; say('u', esc(q)); const wait = say('a', '…'); $('ai-form').querySelector('button').disabled = true;
    try {
      const ctx = await getContext(q); $('ai-ctx').textContent = ctx.label ? '· ' + ctx.label : '';
      const system = 'Sei un tutor per studenti di scuola superiore. Rispondi in italiano, in modo breve e chiaro (frasi corte, un’idea per paragrafo). ' +
        'Usa SOLO il materiale qui sotto; se la risposta non c’è, dillo e offri una spiegazione generale segnalandola come tale. Se ti chiedono un quiz, fai una domanda alla volta.\n\n<materiale titolo="' + (ctx.label || '') + '">\n' + ctx.text.slice(0, 120000) + '\n</materiale>';
      hist.push({ role: 'user', content: q });
      const out = await ask(cfg, system, hist.slice(-10)); hist.push({ role: 'assistant', content: out });
      wait.textContent = out; wait.style.whiteSpace = 'pre-wrap';
    } catch (err) { hist.pop(); wait.className = 'ai-m err'; wait.textContent = '⚠️ ' + (err.message || err) + ' — controlla la chiave in ⚙.'; }
    $('ai-form').querySelector('button').disabled = false;
  };
}
