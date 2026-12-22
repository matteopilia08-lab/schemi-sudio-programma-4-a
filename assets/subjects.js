// Look of each subject: cover colour (c), text on it (on), accent for text/buttons in light (acc) and dark (accD), cover drawing (art).
// A new subject gets a generic cover; to give it its own, add a line to SUBJECTS (key = slug of the subject name).
const BLU = '#1f3fd0', INK = '#16171a';
const ball = (x, y, r) => `<circle cx="${x}" cy="${y}" r="${r}" fill="#fff0e6"/><path d="M${x + r * .71} ${y - r * .71}A${r} ${r} 0 0 1 ${x - r * .71} ${y + r * .71}A${r * 1.3} ${r * 1.3} 0 0 0 ${x + r * .71} ${y - r * .71}" fill="#e9a27c"/><circle cx="${x - r * .35}" cy="${y - r * .4}" r="${r * .16}" fill="#fff"/>`;
const column = x => `<path d="M${x} 78h24v66h-24z" fill="#fbf3ea"/><path d="M${x + 15} 78h9v66h-9z" fill="#d9b9cf"/><path d="M${x + 5} 82v58M${x + 11} 82v58" stroke="#d9b9cf" stroke-width="1.6"/><path d="M${x - 4} 71h32v8h-32zM${x - 4} 143h32v7h-32z" fill="#fff"/>`;
const arch = (x, top, w, fill) => `<path d="M${x} 180V${top + w / 2}a${w / 2} ${w / 2} 0 0 1 ${w} 0V180z" fill="${fill}"/>`;

const ART = {
  // Newton's cradle
  fisica: `<path d="M0 156h240v24H0z" fill="#c94a0c"/><path d="M34 30h172v9H34z" fill="#5b1d02"/><path d="M34 30h9v128h-9zM197 30h9v128h-9z" fill="#7a2a06"/><path d="M26 154h188v8H26z" fill="#5b1d02"/>
    <path d="M104 39v72M132 39v72M160 39v72M188 39v72M76 39L46 112" stroke="#ffd9c2" stroke-width="1.8"/><path d="M90 154h112l8 6H82z" fill="#451501" opacity=".5"/>${[104, 132, 160, 188].map(x => ball(x, 124, 14)).join('')}${ball(44, 118, 14)}`,
  // Sailing ship
  inglese: `<circle cx="186" cy="50" r="24" fill="#ffd9a0"/><path d="M0 122q30-10 60 0t60 0 60 0 60 0v58H0z" fill="#0a6875"/>
    <path d="M86 26v100M132 18v108M170 44v80" stroke="#3a1f12" stroke-width="4"/><path d="M132 18l22 6-22 7z" fill="#e5322d"/>
    <path d="M62 38q26 6 50 0-6 20 2 38-28 6-56 0 10-18 4-38z" fill="#fff7e8"/><path d="M96 41q9-1 16-3-6 20 2 38l-14 2q3-20-4-37z" fill="#dcc9a8"/>
    <path d="M114 36q18 5 38 0-6 20 3 40-22 6-45 0 9-20 4-40z" fill="#fff7e8"/><path d="M139 38l13-2q-6 20 3 40l-12 2q3-20-4-40z" fill="#dcc9a8"/>
    <path d="M160 56q13 3 26 0-4 14 3 28-15 5-31 0 6-14 2-28z" fill="#fff7e8"/><path d="M86 82L44 104h42z" fill="#f3e4c6"/>
    <path d="M40 104h20l6 8h104l4-14h20q0 30-20 46H72Q48 136 40 104z" fill="#7b3f20"/><path d="M50 126q8 12 22 18h102q9-7 14-18z" fill="#552813"/><path d="M66 112h104v5H67z" fill="#ffcf4d"/>
    <path d="M0 140q30-10 60 0t60 0 60 0 60 0v40H0z" fill="#0f95a5"/><path d="M0 158q20-8 40 0t40 0 40 0 40 0 40 0 40 0v22H0z" fill="#075560"/>`,
  // Temple front
  latino: `<path d="M0 164h240v16H0z" fill="#5a1551"/><path d="M42 72h156v78H42z" fill="#4c1045"/><path d="M120 18l98 42H22z" fill="#fff"/><path d="M120 28l66 28H54z" fill="#d9b9cf"/><path d="M120 28l66 28H120z" fill="#c69ebb"/>
    <path d="M26 60h188v12H26z" fill="#fbf3ea"/><path d="M26 68h188v4H26z" fill="#d9b9cf"/>${[42, 85, 131, 174].map(column).join('')}<path d="M26 150h188v7H26z" fill="#fbf3ea"/><path d="M16 157h208v8H16z" fill="#e6cfdf"/>`,
  // Unit circle and sine wave
  matematica: `<path d="M0 30h240M0 60h240M0 90h240M0 120h240M0 150h240M30 0v180M60 0v180M90 0v180M120 0v180M150 0v180M180 0v180M210 0v180" stroke="#4c69e6" stroke-width="1.2"/>
    <path d="M0 90h240M62 14v152" stroke="#c9d3ff" stroke-width="2"/><path d="M62 90h48A48 48 0 0 0 96 56z" fill="#ffcf4d"/><circle cx="62" cy="90" r="48" fill="none" stroke="#fff" stroke-width="5"/>
    <path d="M62 90L96 56" stroke="#fff" stroke-width="4"/><path d="M96 56h32" stroke="#fff" stroke-width="2" stroke-dasharray="5 5"/><path d="M110 90C126 26 142 26 158 90s32 64 48 0 32-64 48 0" fill="none" stroke="#ff5a4d" stroke-width="7"/><circle cx="96" cy="56" r="7" fill="#ff5a4d" stroke="#fff" stroke-width="3"/>`,
  // Candle
  'scienze-umane': `<circle cx="120" cy="62" r="118" fill="#ffd564"/><circle cx="120" cy="62" r="80" fill="#ffe597"/><circle cx="120" cy="62" r="46" fill="#fff6d6"/>
    <path d="M0 160h240v20H0z" fill="#c98a00"/><path d="M98 98h44v56H98z" fill="#fffdf6"/><path d="M126 98h16v56h-16z" fill="#efd9a8"/><path d="M98 98q22 9 44 0v5q-8 5-9 13t-7 0-7-7-9 1-12-9z" fill="#fff"/><path d="M120 86v14" stroke="#4a2a00" stroke-width="3"/>
    <path d="M120 24c16 22 22 34 22 45a22 22 0 0 1-44 0c0-11 6-23 22-45z" fill="#f2641f"/><path d="M120 46c9 13 12 20 12 27a12 12 0 0 1-24 0c0-7 3-14 12-27z" fill="#fff0b8"/>
    <path d="M70 148h100q-4 16-22 18H92q-18-2-22-18z" fill="#7a4a00"/><path d="M130 148h40q-4 16-22 18h-24q8-6 6-18z" fill="#543200"/><path d="M168 150a14 14 0 1 1 6 15" fill="none" stroke="#7a4a00" stroke-width="6"/>`,
  // Crown
  storia: `<path d="M0 150h240v30H0z" fill="#7d0b20"/><path d="M52 150q68 22 136 0l8 10q-76 20-152 0z" fill="#520512"/><path d="M64 122q56-64 112 0z" fill="#e7455c"/><path d="M120 90q34 2 56 32h-56z" fill="#c92c44"/>
    <path d="M46 52l34 40 40-58 40 58 34-40-14 82H60z" fill="#ffcb3d"/><path d="M120 34l40 58 34-40-14 82h-60z" fill="#eaa61c"/><path d="M58 124q62 18 124 0l-4 28q-58 16-116 0z" fill="#ffdf7e"/><path d="M120 133q31 0 62-9l-4 28q-29 8-58 8z" fill="#d99312"/>
    <circle cx="46" cy="49" r="8" fill="#fff4cf"/><circle cx="120" cy="29" r="9" fill="#fff4cf"/><circle cx="194" cy="49" r="8" fill="#fff4cf"/><path d="M120 134l11 12-11 12-11-12z" fill="#1f3fd0"/><circle cx="82" cy="142" r="6.5" fill="#fff"/><circle cx="158" cy="142" r="6.5" fill="#fff"/>`,
  // Barrel vault in perspective (Masaccio's Trinity)
  'storia-dell-arte': `${arch(22, 10, 196, '#f6e7cf')}${arch(38, 26, 164, '#cf5b3c')}${arch(52, 41, 136, '#f6e7cf')}${arch(65, 55, 110, '#2d5fa8')}${arch(77, 68, 86, '#f6e7cf')}${arch(88, 80, 64, '#a8432a')}${arch(98, 91, 44, '#ffcf6b')}
    <path d="M120 113L46 40M120 113L84 18M120 113L156 18M120 113L194 40" stroke="#6d2a17" stroke-width="1.6" opacity=".55"/><path d="M98 152h44l66 28H32z" fill="#7c4a30"/><path d="M112 152h16l22 28H90z" fill="#e8cfa6"/><path d="M98 113v39h44v-39a22 22 0 0 0-44 0z" fill="#ffcf6b"/>
    <path d="M0 0h22v180H0zM218 0h22v180h-22z" fill="#124b33"/>`,
  // Open book
  altro: `<path d="M0 146h240v34H0z" fill="#000" opacity=".18"/><path d="M30 52q46-16 90 8 44-24 90-8v96q-46-14-90 8-44-22-90-8z" fill="#fff"/><path d="M120 60q44-24 90-8v96q-46-14-90 8z" fill="#dfe3ea"/><path d="M46 74q30-7 58 6M46 92q30-7 58 6M46 110q30-7 58 6M136 80q28-13 58-6M136 98q28-13 58-6M136 116q28-13 58-6" fill="none" stroke="#7d8494" stroke-width="3.4"/><path d="M176 40l16-3v44l-9-7-7 10z" fill="#e5322d"/>`,
};
export const SUBJECTS = {
  fisica: { c: '#f2641f', on: INK, acc: '#b33f06', accD: '#ffa468' },
  inglese: { c: '#0f8b9a', on: '#fff', acc: '#0b6b78', accD: '#66d3e0' },
  latino: { c: '#7b1e6f', on: '#fff', acc: '#7b1e6f', accD: '#eaa0de' },
  matematica: { c: BLU, on: '#fff', acc: BLU, accD: '#9db0ff' },
  'scienze-umane': { c: '#ffc62b', on: INK, acc: '#7d5600', accD: '#ffcf4d' },
  storia: { c: '#b3122f', on: '#fff', acc: '#b3122f', accD: '#ff97a3' },
  'storia-dell-arte': { c: '#1c6b4a', on: '#fff', acc: '#1c6b4a', accD: '#7cd8a9' },
};
const OTHER = ['#4a5568', '#0f6f8c', '#8a4b1d', '#5a3fa0', '#2f6b3a'];
export function look(key) {
  const s = SUBJECTS[key]; if (s) return { ...s, art: ART[key] };
  let h = 0; for (const ch of key || '') h = (h * 31 + ch.charCodeAt(0)) >>> 0;
  const c = OTHER[key ? h % OTHER.length : 0]; return { c, on: '#fff', acc: c, accD: '#c3cad6', art: ART.altro };
}
