// Thiruppavai Circles
// Views (all on the URL hash):
//   (none)        home
//   #start        start a circle
//   #day-5        read a pasuram on your own
//   #c-<id>       a circle, today
//   #c-<id>-5     a circle, pasuram 5
// Data (Firestore): circles/<id> {name, owner, createdAt}
//   circles/<id>/members/<mid> {name, order}
//   circles/<id>/checks/<mid>-<day> {who, day, at}
//   circles/<id>/nudges/<from>-<to>-<day> {from, to, day, at, seen}
//   circles/<id>/lotus/<from>-<to>-<day> {from, to, day, at}
{
const P = window.PASURAMS;
const START = new Date(2026, 11, 16); // Margazhi 1 = 16 Dec 2026; day 30 = 14 Jan 2027 (Bhogi)
const SPECIAL = {27: 'Koodaravalli', 30: 'Bhogi'};
// Who a circle is for: sets the short-read button and which "For today" thought is shown
const AUD = {
  moms:    {label: 'New mothers',           short: "Baby's asleep", own: true},
  work:    {label: 'Working professionals', short: '2-minute read'},
  students:{label: 'Students',              short: 'Before class'},
  elders:  {label: 'Retirees & elders',     short: 'Short read', big: true},
  family:  {label: 'Family',                short: 'Short read'},
  friends: {label: 'Friends',               short: 'Short read'},
};
const kindOf = () => (C.id && C.info && AUD[C.info.kind]) ? C.info.kind : 'friends';
const AV = ['#e3f0dc', '#fbe3ea', '#f3e8d4', '#e8e4f3', '#fdeccc', '#dff0ef', '#f7e1f0', '#eef3d2'];
const $ = id => document.getElementById(id);
const app = $('app');
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const ls = {get(k){try{return localStorage.getItem(k)}catch(e){return null}}, set(k,v){try{v == null ? localStorage.removeItem(k) : localStorage.setItem(k, v)}catch(e){}}};
const dayDate = n => new Date(START.getFullYear(), START.getMonth(), START.getDate() + n - 1);
const fmt = d => d.toLocaleDateString('en-GB', {day:'numeric', month:'short'});
const todayN = () => Math.round((new Date(new Date().toDateString()) - START) / 864e5) + 1;
const clampDay = n => Math.min(30, Math.max(1, n));
const rid = n => Array.from(crypto.getRandomValues(new Uint8Array(n)), b => 'abcdefghjkmnpqrstuvwxyz23456789'[b % 31]).join('');
const base = () => location.href.split('#')[0];
const circleLink = id => base() + '#c-' + id;

// ---------- anonymous counters (no names, just numbers): circles, joins, chants, devices ----------
const dayKey = (d = new Date()) => 'd-' + d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
function bump(field){
  try {
    const inc = shared ? firebase.firestore.FieldValue.increment(1) : {__inc: 1};
    for (const id of ['total', dayKey()]) db.collection('stats').doc(id).set({[field]: inc}, {merge: true}).catch(() => {});
  } catch(e) {}
}
const appShare = () => 'https://wa.me/?text=' + encodeURIComponent(`🦜 Thiruppavai Circles: one pasuram a day this Margazhi, with your own little group of friends. Start your own private circle (free, no app, no sign-up): ${base()}`);
function toast(t){ const el = $('toast'); el.textContent = t; el.classList.add('show'); clearTimeout(toast.t); toast.t = setTimeout(() => el.classList.remove('show'), 2800); }
const kiliSvg = (w) => `<svg viewBox="0 0 160 205" style="width:${w}px" aria-hidden="true"><use href="#parrot"/></svg>`;
const lotusSvg = `<svg viewBox="0 0 40 30" aria-hidden="true"><use href="#lotus"/></svg>`;

// ---------- prefs ----------
const pref = {
  lang: ls.get('tpc-lang') || 'both',
  sleep: ls.get('tpc-sleep') === '1',
  big: ls.get('tpc-big') === '1',
  mlang: ls.get('tpc-mlang') || 'en',
};
function applyBig(){ document.documentElement.style.setProperty('--fs', pref.big ? 1.18 : 1); }
applyBig();
const myCircles = () => { try { return JSON.parse(ls.get('tpc-circles') || '{}'); } catch(e) { return {}; } };
function rememberCircle(id, name){ const m = myCircles(); m[id] = {name, at: Date.now()}; ls.set('tpc-circles', JSON.stringify(m)); }

// ---------- database: Firestore, or this phone only ----------
let db = null, shared = false;
{
  const cfg = window.FIREBASE_CONFIG || {};
  if (window.firebase && cfg.apiKey && !cfg.apiKey.startsWith('PASTE')) {
    try { firebase.initializeApp(cfg); db = firebase.firestore(); shared = true; } catch(e) { db = null; }
  }
  if (!db) db = localDB();
}
// A tiny stand-in with the same calls we use, saved in this browser only.
function localDB(){
  const KEY = 'tpc-localdb';
  const load = () => { try { return JSON.parse(ls.get(KEY) || '{}'); } catch(e) { return {}; } };
  let data = load(); const subs = new Set();
  const save = () => { ls.set(KEY, JSON.stringify(data)); subs.forEach(f => f()); };
  const snapDoc = (path) => ({id: path.split('/').pop(), exists: path in data, data: () => data[path]});
  const doc = path => ({
    collection: sub => collection(path + '/' + sub),
    get: async () => snapDoc(path),
    set: async (v, opt) => {
      const nv = JSON.parse(JSON.stringify(v));
      if (opt && opt.merge) { const cur = {...(data[path] || {})}; for (const [k, x] of Object.entries(nv)) cur[k] = x && x.__inc ? (cur[k] || 0) + x.__inc : x; data[path] = cur; }
      else data[path] = nv;
      save();
    },
    update: async v => { data[path] = {...data[path], ...v}; save(); },
    delete: async () => { delete data[path]; save(); },
    onSnapshot(cb){ const f = () => cb(snapDoc(path)); subs.add(f); setTimeout(f); return () => subs.delete(f); },
  });
  const listDocs = path => Object.keys(data).filter(k => k.startsWith(path + '/') && k.split('/').length === path.split('/').length + 1).map(snapDoc);
  const collection = path => ({
    doc: id => doc(path + '/' + id),
    get: async () => ({docs: listDocs(path)}),
    where: (f, op, v) => ({get: async () => ({docs: listDocs(path).filter(d => d.data()[f] === v)})}),
    onSnapshot(cb){
      const f = () => { const docs = Object.keys(data).filter(k => k.startsWith(path + '/') && k.split('/').length === path.split('/').length + 1).map(snapDoc);
        cb({docs, empty: !docs.length, metadata: {fromCache: false}}); };
      subs.add(f); setTimeout(f); return () => subs.delete(f);
    },
  });
  return {doc, collection};
}

// ---------- drawings ----------
// Top-corner decoration: a simple black sikku kolam (4 x 3 pulli, one unbroken line)
function lotusKolam(sm){ return sikkuSVG(4, 3, null, sm ? 'hk sk sm' : 'hk sk', '#3f3830'); }
// Personal sikku kolam: 5 x 6 pulli (30 dots, one per day) with a single unbroken line woven around them.
// The line is traced like light between mirrors; the strokes around each dot are inked on the days you chant.
const myKolam = doneDays => sikkuSVG(5, 6, doneDays, 'mykolam');
function sikkuSVG(m, n, doneDays, cls, ink){
  const W = 2 * m, H = 2 * n, K = 1.7, BU = 0.28, S = 15;
  const dotOf = (p, d) => { const a = [p[0] + d[0], p[1]]; return (a[0] % 2 && a[1] % 2) ? a : [p[0], p[1] + d[1]]; };
  const segs = []; let p = [1, 0], d = [1, 1], g = 0;
  do {
    const q = [p[0] + d[0], p[1] + d[1]]; segs.push({p, q, d: [...d], dot: dotOf(p, d)});
    const nd = [...d]; if (q[0] === 0 || q[0] === W) nd[0] *= -1; if (q[1] === 0 || q[1] === H) nd[1] *= -1;
    p = q; d = nd;
  } while (!(p[0] === 1 && p[1] === 0 && d[0] === 1 && d[1] === 1) && ++g < 500);
  const T = ([x, y]) => `${((x - W / 2) * S).toFixed(1)} ${((y - H / 2) * S).toFixed(1)}`;
  const day = q => ((q[1] - 1) / 2) * m + (q[0] - 1) / 2 + 1;   // row by row, left to right
  const pieces = {}; const add = (q, str) => { const k = day(q); (pieces[k] = pieces[k] || []).push(str); };
  segs.forEach((sg, k) => {
    const nx = segs[(k + 1) % segs.length], Q = sg.q, di = sg.d, dn = nx.d;
    const A = [Q[0] - di[0] / 2, Q[1] - di[1] / 2], B = [Q[0] + dn[0] / 2, Q[1] + dn[1] / 2];
    if (di[0] === dn[0] && di[1] === dn[1]) {
      const M1 = [(sg.p[0] + Q[0]) / 2, (sg.p[1] + Q[1]) / 2], M2 = [(Q[0] + nx.q[0]) / 2, (Q[1] + nx.q[1]) / 2];
      const c1 = [M1[0] + (M1[0] - sg.dot[0]) * BU + di[0] * .25, M1[1] + (M1[1] - sg.dot[1]) * BU + di[1] * .25];
      const c2 = [M2[0] + (M2[0] - nx.dot[0]) * BU - dn[0] * .25, M2[1] + (M2[1] - nx.dot[1]) * BU - dn[1] * .25];
      add(sg.dot, `M${T(A)} Q${T(c1)} ${T(Q)}`); add(nx.dot, `M${T(Q)} Q${T(c2)} ${T(B)}`);
    } else {
      add(sg.dot, `M${T(A)} C${T([A[0] + di[0] * K, A[1] + di[1] * K])} ${T([B[0] - dn[0] * K, B[1] - dn[1] * K])} ${T(B)}`);
    }
  });
  let s = '<g class="draw" fill="none" stroke-linecap="round" stroke-linejoin="round">';
  for (const [k, arr] of Object.entries(pieces)) {
    const on = ink || doneDays.has(+k), col = ink || (k % 3 === 0 ? '#5e9e55' : '#e2789b');
    s += `<path d="${arr.join(' ')}" stroke="${on ? col : '#cbbfae'}" stroke-width="${on ? 2 : 1.1}"${on ? '' : ' stroke-dasharray="2.5 3"'}/>`;
  }
  for (let i = 0; i < m; i++) for (let j = 0; j < n; j++) {
    const q = [2 * i + 1, 2 * j + 1], on = !ink && doneDays.has(day(q)), [x, y] = T(q).split(' ');
    s += `<circle cx="${x}" cy="${y}" r="${on ? 2.6 : 2.2}" fill="${ink || (on ? (day(q) % 3 === 0 ? '#467f3f' : '#c4527a') : '#5a5148')}"/>`;
  }
  const vw = W * S / 2 + 27, vh = H * S / 2 + 27;
  return ink ? `<svg class="${cls}" viewBox="${-vw} ${-vh} ${2 * vw} ${2 * vh}" aria-hidden="true">${s}</g></svg>`
    : `<svg class="${cls}" viewBox="${-vw} ${-vh} ${2 * vw} ${2 * vh}" role="img" aria-label="Your Margazhi thread with ${doneDays.size} of 30 dots woven">${s}</g></svg>`;
}
// The traditional 1-3-5-5-3-1 pulli kolam that decorates the notes page, drawn by hand on a grid.
// One unbroken line weaves down the middle (teardrops top and bottom, loops round the side dots);
// each side has a big petal, a round loop and an oval.
function pulliKolam(cls, ink){
  const S = 15, k = .55, T = ([x, y]) => `${(x * S).toFixed(1)} ${(y * S).toFixed(1)}`;
  const add = (p, q) => [p[0] + q[0], p[1] + q[1]], mul = (p, m) => [p[0] * m, p[1] * m];
  const unit = p => mul(p, 1 / Math.hypot(...p));
  // a loop leaving crossing X1 heading a, going round the side n, and coming back into X2 heading b
  const loop = (X1, a, X2, b, F, t, k2) => `C${T(add(X1, mul(a, k)))} ${T(add(F, mul(t, -k2)))} ${T(F)} C${T(add(F, mul(t, k2)))} ${T(add(X2, mul(b, -k)))} ${T(X2)} `;
  const tear = (X, a, b, r) => { const n = unit([a[0] - b[0], a[1] - b[1]]), F = add(X, mul(n, 1 + r)); return loop(X, a, X, b, F, unit([-a[0] - b[0], -a[1] - b[1]]), .75); };
  const lens = (X1, a, X2, b, r) => { const n = unit([a[0] - b[0], a[1] - b[1]]), F = add([(X1[0] + X2[0]) / 2, (X1[1] + X2[1]) / 2], mul(n, r)); return loop(X1, a, X2, b, F, unit([a[0] + b[0], a[1] + b[1]]), .6); };
  const L = p => `L${T(p)} `;
  const DL = [-1, 1], DR = [1, 1], UL = [-1, -1], UR = [1, -1];
  // the middle line, start at the crossing under the top dot and go down-left
  let d = `M${T([0, -4])} ${L([-1, -3])}${tear([-1, -3], DL, DR, .62)}${L([0, -2])}${lens([0, -2], DR, [0, 0], DL, .72)}`
    + `${L([-1, 1])}${tear([-1, 1], DL, DR, .62)}${L([0, 2])}${L([1, 3])}${tear([1, 3], DR, DL, .7)}${L([0, 4])}`
    + `${tear([0, 4], DL, UL, .7)}${L([-1, 3])}${tear([-1, 3], UL, UR, .7)}${L([0, 2])}${L([1, 1])}${tear([1, 1], UR, UL, .62)}`
    + `${L([0, 0])}${lens([0, 0], UL, [0, -2], UR, .72)}${L([1, -3])}${tear([1, -3], UR, UL, .62)}${L([0, -4])}${tear([0, -4], UR, DR, .7)}`;
  // the sides: a big petal pointing up and out, a round loop below it, and an oval beside the middle
  const petal = (X, n, len, w) => {
    const v = [-n[1], n[0]], F = add(X, mul(n, len)), e1 = add(X, mul(add(n, v), -.35)), e2 = add(X, mul(add(n, mul(v, -1)), -.35));
    return `M${T(e1)} L${T(X)} C${T(add(X, mul(add(n, v), .6 * len / 1.4)))} ${T(add(F, mul(v, w)))} ${T(F)} C${T(add(F, mul(v, -w)))} ${T(add(X, mul(add(n, mul(v, -1)), .6 * len / 1.4)))} ${T(X)} L${T(e2)} `;
  };
  const oval = ([x, y], rx, ry) => `M${T([x, y - ry])} C${T([x + rx * 1.33, y - ry])} ${T([x + rx * 1.33, y + ry])} ${T([x, y + ry])} C${T([x - rx * 1.33, y + ry])} ${T([x - rx * 1.33, y - ry])} ${T([x, y - ry])} `;
  for (const sx of [-1, 1]) {
    d += petal([3 * sx, 0], unit([sx, -1]), 2.2, 1.05) + petal([3 * sx, 0], unit([sx, 1]), 1.75, .8) + oval([2 * sx, -1], .55, .8);
  }
  const dots = [[0, -5], [-2, -3], [0, -3], [2, -3], [-4, -1], [-2, -1], [0, -1], [2, -1], [4, -1], [-4, 1], [-2, 1], [0, 1], [2, 1], [4, 1], [-2, 3], [0, 3], [2, 3], [0, 5]]
    .map(p => { const [x, y] = T(p).split(' '); return `<circle cx="${x}" cy="${y}" r="2.4"/>`; }).join('');
  const vw = 6 * S, vh = 7 * S;
  return `<svg class="${cls}" viewBox="${-vw} ${-vh} ${2 * vw} ${2 * vh}" aria-hidden="true"><g class="draw" fill="none" stroke="${ink}" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="${d}"/></g><g fill="${ink}">${dots}</g></svg>`;
}
// Circle kolam: lotus mandala. A small lotus at the centre, then 10 big petals (days 1-10) and 20 small petals (days 11-30).
// A petal opens fully when everyone in the circle has chanted that day; until then its outline is drawn in part.
function gridKolam(doneDays, cls, part){
  part = part || new Map();
  const P2 = (r, a) => [+(r * Math.cos(a)).toFixed(2), +(r * Math.sin(a)).toFixed(2)];
  const lens = (r1, r2, a, w) => { const [x1,y1] = P2(r1, a), [x2,y2] = P2(r2, a), m = (r1 + r2) / 2, [ax,ay] = P2(m, a + w), [bx,by] = P2(m, a - w);
    return `M${x1} ${y1} Q${ax} ${ay} ${x2} ${y2} Q${bx} ${by} ${x1} ${y1}`; };
  const off = 'stroke="#cbbfae" stroke-width="1" stroke-dasharray="2 2.6"';
  let s = '<g class="draw" fill="none" stroke-linecap="round" stroke-linejoin="round">', dots = '', day = 0;
  for (let i = 0; i < 8; i++) s += `<path d="${lens(3, 20, i * Math.PI / 4, .42)}" stroke="#9a8f82" stroke-width="1.1"/>`;
  s += '<circle r="26" stroke="#cbbfae" stroke-width="1" stroke-dasharray="1.5 3"/>';
  const petal = (r1, r2, a, w, inner, dotR) => {
    day++;
    const on = doneDays.has(day), f = on ? 1 : (part.get(day) || 0), g = day % 3 === 0, col = g ? '#5e9e55' : '#e2789b', d = lens(r1, r2, a, w);
    s += on ? `<path d="${d}" stroke="${col}" stroke-width="1.6" fill="${g ? '#e3f0dc' : '#fbe3ea'}"/>` + (inner ? `<path d="${lens(r1 + 6, r2 - 6, a, w * .45)}" stroke="${col}" stroke-width="1"/>` : '')
      : `<path d="${d}" ${off}/>` + (f ? `<path d="${d}" pathLength="100" stroke="${col}" stroke-width="1.6" stroke-dasharray="${(f * 100).toFixed(1)} 100"/>` : '');
    const [x, y] = P2(dotR, a);
    dots += `<circle cx="${x}" cy="${y}" r="${on ? 2.2 : 1.7}" fill="${on ? (g ? '#467f3f' : '#c4527a') : '#5a5148'}"/>`;
  };
  for (let i = 0; i < 10; i++) petal(30, 62, -Math.PI / 2 + i * Math.PI / 5, .3, true, 46);
  for (let i = 0; i < 20; i++) petal(58, 90, -Math.PI / 2 + (i + .5) * Math.PI / 10, .13, false, 96);
  for (let i = 0; i < 40; i++) { const [x, y] = P2(104, i * Math.PI / 20); s += `<circle cx="${x}" cy="${y}" r=".9" fill="#b9ad9c"/>`; }
  return `<svg class="${cls}" viewBox="-110 -110 220 220" role="img" aria-label="Circle lotus kolam with ${doneDays.size} of 30 petals open">${s}${dots}<circle r="2.4" fill="#4a433b"/></g></svg>`;
}

// ---------- greeting ----------
function greeting(){
  const t = todayN(), h = new Date().getHours();
  const part = h < 5 ? 'before dawn' : h < 12 ? 'early morning' : h < 17 ? 'afternoon' : 'evening';
  if (t < 1) return `Margazhi begins on ${fmt(START)}`;
  if (t > 30) return 'Margazhi is complete';
  return `Margazhi ${t} · ${part}`;
}

// ---------- verse block (shared by solo and circle views) ----------
function verseHTML(n, kind = 'friends'){
  const p = P[n - 1], lines = pref.sleep ? 2 : 8, A = AUD[kind] || AUD.friends;
  const T = (window.PASURAMS_TA || [])[n - 1], ta = pref.mlang === 'ta' && !!T;
  const ln = i => pref.lang === 'ta' ? `<p class="ln ta" lang="ta">${esc(p.ta[i])}</p>`
    : pref.lang === 'en' ? `<p class="ln en">${esc(p.en[i])}</p>`
    : `<p class="ln"><span class="ta" lang="ta">${esc(p.ta[i])}</span><br><span class="en">${esc(p.en[i])}</span></p>`;
  const t = todayN(), rel = n === t ? 'Today' : n < t ? (t - n === 1 ? 'Yesterday' : fmt(dayDate(n))) : 'Opens ' + fmt(dayDate(n));
  return `
  <div class="vh"><div><h2>Pasuram ${n}</h2><span class="date">${rel} · ${dayDate(n).toLocaleDateString('en-GB', {weekday:'long', day:'numeric', month:'long'})}${SPECIAL[n] ? `<span class="chip">${SPECIAL[n]}</span>` : ''}</span></div></div>
  <div class="tools">
    <div class="seg" role="group" aria-label="Lyrics">${[['both','Both'],['ta','தமிழ்'],['en','English']].map(([k,l]) => `<button data-lang="${k}" aria-pressed="${pref.lang === k}">${l}</button>`).join('')}</div>
    <button class="aa" data-big aria-pressed="${pref.big}" aria-label="Bigger text">Aa</button>
    <button class="tog" data-sleep aria-pressed="${pref.sleep}"><span class="sw"></span>${A.short}</button>
  </div>
  <div class="verse ${pref.lang === 'en' ? 'only-en' : ''}">${Array.from({length: lines}, (_, i) => ln(i)).join('')}
  ${pref.sleep ? `<button class="more" data-sleep>Show all 8 lines</button>` : ''}</div>
  <div class="deep${ta ? ' in-ta' : ''}" ${ta ? 'lang="ta"' : ''}>
    <div class="mlang"><span>${ta ? 'விளக்கம்' : 'Meaning in'}</span><div class="seg" role="group" aria-label="Meaning language">${[['en','English'],['ta','தமிழ்']].map(([k,l]) => `<button data-mlang="${k}" aria-pressed="${(ta ? 'ta' : 'en') === k}">${l}</button>`).join('')}</div></div>
    <div class="c m1"><h5>${ta ? 'பொருள்' : 'Meaning'}</h5>${esc(ta ? T.m : p.m)}</div>
    ${pref.sleep ? '' : `<div class="c m2"><h5>${ta ? 'மனதில் வைக்க ஒரு சொல்' : 'A word to hold'} · <i lang="ta">${esc(p.w.ta)}</i></h5>${ta ? '' : `<b>${esc(p.w.tr)}.</b> `}${esc(ta ? T.w : p.w.t)}</div>`}
    <div class="c m3"><h5>${ta ? 'இன்றைக்கு' : 'For today'}</h5><p>${esc(ta ? (A.own ? T.f : T.g) : (A.own ? p.f : p.g))}</p></div>
    ${listenHTML(n)}
  </div>`;
}
// ---------- listen along ----------
const V = window.VIDEOS || {};
const vidId = n => { const v = (V.days || {})[n]; return typeof v === 'string' && /^[\w-]{11}$/.test(v) ? v : null; };
const listId = () => typeof V.playlist === 'string' && /^[\w-]{10,64}$/.test(V.playlist) ? V.playlist : null;
function listenHTML(n){
  const has = vidId(n) || listId();
  const q = encodeURIComponent(`Thiruppavai pasuram ${n} ${P[n - 1].en[0].split(' ').slice(0, 3).join(' ')}`);
  return `<div class="c listen"><h5>Listen along</h5>
    ${has ? `<div class="vbox" id="vbox"><button class="play" data-play="${n}" aria-label="Play pasuram ${n}"><span class="tri"></span>Play pasuram ${n}</button></div>
      <p class="hint" style="margin:6px 0 0">Plays from YouTube.</p>`
    : `<p style="margin:0 0 10px">New to singing it? Listen first, then read along.</p>
      <a class="btn ghost" href="https://www.youtube.com/results?search_query=${q}" target="_blank" rel="noopener">Find pasuram ${n} on YouTube ↗</a>`}</div>`;
}
function playVideo(n){
  const box = $('vbox'); if (!box) return;
  const v = vidId(n), l = listId();
  const src = v ? `https://www.youtube-nocookie.com/embed/${v}?autoplay=1&rel=0`
    : `https://www.youtube-nocookie.com/embed/videoseries?list=${l}&index=${n - 1}&autoplay=1&rel=0`;
  box.innerHTML = `<iframe src="${src}" title="Pasuram ${n}" allow="autoplay; encrypted-media; picture-in-picture" allowfullscreen></iframe>`;
}
function daysHTML(cur, doneSet, hrefFor){
  const t = todayN();
  return `<nav class="days" aria-label="Days">${P.map((_, i) => { const n = i + 1;
    return `<a class="d ${doneSet.has(n) ? 'done' : ''} ${n === t ? 'today' : ''} ${n > t ? 'future' : ''}" href="${hrefFor(n)}" aria-current="${n === cur}" aria-label="Pasuram ${n}${doneSet.has(n) ? ', chanted' : ''}">${n}<small>${dayDate(n).getDate()}</small></a>`; }).join('')}</nav>`;
}
function centerDay(){ requestAnimationFrame(() => { const a = app.querySelector('.d[aria-current=true]'), nav = app.querySelector('.days'); if (a && nav) nav.scrollLeft = a.offsetLeft - nav.clientWidth / 2 + a.clientWidth / 2; }); }

// ---------- views ----------
function viewHome(){
  stopCircle();
  const t = clampDay(todayN()), p = P[t - 1], mine = Object.entries(myCircles()).sort((a, b) => b[1].at - a[1].at);
  app.className = 'page home';
  const back = mine.length > 0;
  const today = `<div class="perch"><svg class="bird" viewBox="0 0 160 205" aria-hidden="true"><use href="#parrot-perch"/></svg><a class="card" href="#day-${t}" style="display:block;text-decoration:none;color:inherit"><h3>${todayN() === t ? 'Today' : 'Pasuram'} · Pasuram ${t}</h3>
    <p class="ta" lang="ta">${esc(p.ta[0])}</p><p class="en">${esc(p.en[0])}</p><p class="ta" lang="ta">${esc(p.ta[1])}</p><p class="en">${esc(p.en[1])}</p>
    <span class="btn pink" style="margin-top:12px">Read today's pasuram</span></a></div>`;
  const yours = back ? `<div class="mine"><h4>Your circles</h4>${mine.map(([id, c]) => `<a class="ccard" href="#c-${esc(id)}">${esc(c.name)}<span>Open →</span></a>`).join('')}</div>` : '';
  const steps = `<p class="howsub">A small private group, like your family, friends or colleagues, reading one Thiruppavai pasuram a day together this Margazhi.</p>
    <ol>
      <li><b>Start a circle</b> and give it a name, like "Our Family Margazhi".</li>
      <li><b>Send its link</b> to your people on WhatsApp. They tap it and type their name. That's it, no app or sign-up.</li>
      <li><b>Each morning</b>, read the day's pasuram and tap <b>I chanted</b>. See who's done, send a lotus <svg class="ico" aria-hidden="true"><use href="#lotus"/></svg> or a gentle nudge from Kili <svg class="ico" viewBox="0 0 160 205" aria-hidden="true"><use href="#parrot"/></svg>.</li>
      <li><b>Two kolams grow:</b> your own <b>Margazhi thread</b> is woven in, dot by dot, each day you chant, and the circle's lotus kolam opens a petal each day <i>everyone</i> has. Finish together by Bhogi.</li>
    </ol>
    <p class="howsub">Only people with your circle's link can see it. Already invited? Just open the link your friend sent.</p>`;
  const how = `<details class="how howfold"><summary><h4>How circles work</h4></summary>${steps}</details>`;
  const actions = `<div class="together"><h4>Read together</h4><p>${back ? 'Start one for another group of family or friends.' : 'Make a small private circle with family or friends and chant each day together.'}</p></div>
  <div class="stack" style="margin-top:10px"><a class="btn ghost" href="#start">${back ? 'Start another circle' : 'Start a circle'}</a><button class="btn ghost" id="haveLink">I have a circle link</button></div>
  <form class="pastebox" id="pasteForm" hidden style="margin:10px 20px 0"><input class="t" id="pasteLink" placeholder="Paste your circle link" aria-label="Circle link"><button class="btn pink" style="width:auto">Open</button></form>`;
  app.innerHTML = `${lotusKolam()}
  <div class="top"><p class="dawn">${greeting()}</p><h1 class="brand">Thiruppavai Circles<small>Thirty Margazhi mornings with Andal, together with friends.</small></h1>
</div>
  ${yours}${today}${actions}${how}
  ${noteString()}
  <a class="wa" style="display:block;text-align:center;margin:14px 20px 0" target="_blank" rel="noopener" href="${appShare()}">Share the app with friends ↗</a>
  ${gridKolam(new Set(P.map((_, i) => i + 1)), 'kolam-full')}
  <p class="foot">Thiruppavai, the thirty songs of Andal (Kodhai) of Srivilliputhur, sung in the Tamil month of Margazhi.</p>`;
  fillNoteString();
}

function viewStart(){
  stopCircle();
  app.className = 'page';
  app.innerHTML = `${lotusKolam(1)}
  <a class="back" href="#">‹ Home</a>
  <div class="top" style="padding-top:6px"><h1 class="brand">Start a circle<small>Takes ten seconds. No sign-up.</small></h1></div>
  <form class="form" id="startForm">
    <label>Name your circle<input class="t" id="cName" maxlength="40" placeholder="Velachery Ammas" required><span class="hint">Only your friends will see this.</span></label>
    <label>Your name<input class="t" id="cMe" maxlength="24" placeholder="Your name" autocomplete="nickname" required></label>
    <fieldset class="aud"><legend>Who's in this circle?</legend><span class="hint">Shapes the daily thought and the short-read option.</span>
      <div class="chips">${Object.entries(AUD).map(([k, a]) => `<label><input type="radio" name="kind" value="${k}" ${k === 'friends' ? 'checked' : ''}><span>${a.label}</span></label>`).join('')}</div></fieldset>
    <button class="btn pink">Create our circle</button>
  </form>
  <p class="note">Kili will remind your friends gently. No streaks, no pressure: missed days wait for you.</p>
  <svg class="lamp" viewBox="0 0 60 90" aria-hidden="true"><use href="#lamp"/></svg>`;
  setTimeout(() => $('cName')?.focus(), 50);
}

function soloChantHTML(n){
  const k = myMemberships().length;
  if (!k) return `<div class="sec" style="text-align:center"><h4 style="justify-content:center">Chant with friends</h4>
  <p class="hint" style="margin:0 0 12px">Start a private circle to tick off each day together and nudge each other gently.</p>
  <a class="btn pink" href="#start">Start a circle</a></div>`;
  if (n > todayN()) return `<div class="chant"><button class="btn pink" disabled style="opacity:.5">Opens on ${fmt(dayDate(n))}</button></div>`;
  return `<div class="chant"><button class="btn pink" data-solochant="${n}">I chanted ${n === todayN() ? 'today' : 'pasuram ' + n}</button>
  <p class="hint" style="text-align:center;margin:8px 0 0">Counts in ${k === 1 ? 'your circle' : k === 2 ? 'both your circles' : `all ${k} of your circles`}.</p></div>`;
}
function setSoloBtn(b, isDone, n){
  b.dataset.done = isDone ? '1' : '';
  b.className = 'btn ' + (isDone ? 'green' : 'pink');
  b.innerHTML = isDone ? 'Chanted ✓ <span style="font-weight:600;opacity:.85">· tap to undo</span>' : `I chanted ${n === todayN() ? 'today' : 'pasuram ' + n}`;
}
// ---------- notes wall: what does Andal mean to you? ----------
const MAKER_NOTE = {name: 'Srinidy, who made Thiruppavai Circles', text: "What drew me to her, right off the bat, was that she was the only one. Everything about religion felt so male-driven and patriarchal, and among the twelve Alvars, there was just one woman. As a young teenager, that piqued my interest.\n\nOn the surface, hers is the story of a young girl who wants to marry the Almighty. The deeper meaning, for me, is about devotion. What would a person do to deepen it? What kind of discipline does it take to be that single-minded about a goal?\n\nAndal's goal was to marry Him. But I think it holds for any girl with a goal: if she is that single-minded, she will reach it.\n\nSo I've internalized these 30 days as a kind of manifestation. If I hold one single goal in my mind for all 30 days, I will reach it.\n\nIt's a very personal way of looking at who Andal is and what she means to me, but that's how all of this started."};
const NOTE_TINTS = ['pink', 'green', 'butter', 'pink', 'butter', 'green'];
const NOTE_INK = {pink: '#c4527a', green: '#5e9e55', butter: '#b8862f'};
// each note gets its own little sikku kolam in the corner (sizes vary; sides must share no common factor for one unbroken line)
const noteKolam = (tint, i) => sikkuSVG([4, 3, 2][i % 3], [3, 2, 3][i % 3], null, 'nsk', NOTE_INK[tint]);
// Long notes start folded (about six lines) so more notes fit on screen; "Read more" opens them.
const LONG_NOTE = 260;
const moreBtn = t => String(t).length > LONG_NOTE ? '<button type="button" class="more" onclick="const f=this.closest(\'.note\');f.classList.toggle(\'open\');this.textContent=f.classList.contains(\'open\')?\'Show less ↑\':\'Read more ↓\'">Read more ↓</button>' : '';
const noteHTML = (n, i) => `<figure class="note${String(n.text).length > LONG_NOTE ? ' long' : ''} ${NOTE_TINTS[i % NOTE_TINTS.length]}" style="--tilt:${[-1, .8, -.5, 1.1, -.8, .4][i % 6]}deg">${noteKolam(NOTE_TINTS[i % NOTE_TINTS.length], i)}
  <blockquote>${esc(n.text).replace(/\n\n+/g, '</p><p>').replace(/^/, '<p>').replace(/$/, '</p>')}</blockquote>${moreBtn(n.text)}
  <figcaption>${n.name ? '~ ' + esc(n.name) : '~ a friend of Andal'}</figcaption></figure>`;

// Home: Kili perched on a string of notes for Andal. Your note first, then approved notes, then an "add yours" peg.
const TAG_TINTS = ['pink', 'green', 'butter'];
const clip = (t, n) => { t = String(t).replace(/\s+/g, ' ').trim(); return t.length <= n ? t : t.slice(0, t.lastIndexOf(' ', n)).replace(/[,.;:!?]$/, '') + '…'; };
const tagHTML = (q, name, i) => `<a class="nt-tag t-${TAG_TINTS[i % 3]}" href="#notes" style="--r:${[-4, 3, -2, 4, -3, 2][i % 6]}deg;--y:${[2, 14, 16, 4, 12, 6][i % 6]}px"><i></i><q>${esc(q)}</q><b>~ ${esc(name)}</b></a>`;
function noteString(){
  return `<div class="nt-string">
    <div class="nt-head"><p class="nt-label">Kili is carrying notes to Andal.<span>What does she mean to you?</span></p>
      <svg class="nt-bird" viewBox="0 0 160 205" aria-hidden="true"><use href="#parrot"/></svg></div>
    <svg class="nt-thread" viewBox="0 0 400 40" preserveAspectRatio="none" aria-hidden="true"><path class="draw" d="M-5 6 Q200 46 405 6" fill="none" stroke="#b89a6a" stroke-width="1.6"/></svg>
    <div class="nt-row" id="noteRow">${tagHTML('She was the only woman among the twelve Alvars…', 'Srinidy', 0)}${addTag(1)}</div>
    <a class="nt-cta" href="#notes"><u>Read all the notes</u> →</a></div>`;
}
const addTag = i => `<a class="nt-tag nt-add" href="#notes" style="--r:${i % 2 ? 3 : -3}deg;--y:6px"><i></i><q>Your note here</q><b>＋ give Kili yours</b></a>`;
async function fillNoteString(){
  const row = $('noteRow'); if (!row) return;
  try {
    const s = await db.collection('notes').where('approved', '==', true).get();
    const list = s.docs.map(d => d.data()).sort((a, b) => b.at - a.at).slice(0, 8);
    if (!row.isConnected || !list.length) return;
    row.innerHTML = tagHTML('She was the only woman among the twelve Alvars…', 'Srinidy', 0)
      + list.map((n, i) => tagHTML(clip(n.text, 70), n.name || 'a friend of Andal', i + 1)).join('') + addTag(list.length + 1);
  } catch(e) {}
}
function viewNotes(){
  stopCircle();
  app.className = 'page notes';
  app.innerHTML = `${pulliKolam('nk nk-top', '#c4527a')}
  <a class="back" href="#">‹ Home</a>
  <div class="top" style="padding-top:4px;text-align:center"><p class="dawn">Notes for Andal</p><h1 class="brand" style="text-align:center">What does Andal<br>mean to you?<small>What drew you to her, and to the Thiruppavai? Leave a note on the wall.</small></h1></div>
  <a class="jump" href="#noteForm" onclick="event.preventDefault();document.getElementById('noteForm').scrollIntoView({behavior:'smooth'});document.getElementById('noteText').focus({preventScroll:true})">Leave your note ↓</a>
  <div class="wall">
    <figure class="note maker long" style="--tilt:-0.6deg"><span class="pin" aria-hidden="true"></span>
      <p class="from">From the maker</p>
      <blockquote>${MAKER_NOTE.text.split(/\n\n+/).map(p => `<p>${esc(p)}</p>`).join('')}</blockquote>${moreBtn(MAKER_NOTE.text)}
      <figcaption>~ ${esc(MAKER_NOTE.name)}</figcaption>${sikkuSVG(3, 2, null, 'nsk', '#c4527a')}</figure>
    <div class="notes-grid" id="notesGrid"><p class="hint" style="text-align:center">Gathering notes…</p></div>
  </div>
  <form class="notecard" id="noteForm">
    <h4>Add your note</h4>
    <p class="hint" style="margin:0 0 10px">Who is Andal to you? What drew you to her, or to the Thiruppavai?</p>
    <textarea class="t" id="noteText" rows="5" maxlength="600" required placeholder="She was the first poet I ever loved…"></textarea>
    <input class="t" id="noteName" maxlength="40" placeholder="Your name (optional)" style="margin-top:10px">
    <button class="btn pink" style="margin-top:12px">Pin my note</button>
    <p class="hint" style="margin:10px 0 0;text-align:center">Notes appear on the wall once they've been read, usually within a day.</p>
  </form>
  ${pulliKolam('nk nk-bot', '#5e9e55')}`;
  loadNotes();
}
async function loadNotes(){
  const grid = $('notesGrid'); if (!grid) return;
  try {
    const s = await db.collection('notes').where('approved', '==', true).get();
    const list = s.docs.map(d => d.data()).sort((a, b) => b.at - a.at);
    if (!grid.isConnected) return;
    grid.innerHTML = list.length ? list.map(noteHTML).join('') : '<p class="hint" style="text-align:center;grid-column:1/-1">Be the first to leave a note.</p>';
  } catch(e) { grid.innerHTML = '<p class="hint" style="text-align:center;grid-column:1/-1">Notes could not load right now.</p>'; }
}
document.addEventListener('submit', async e => {
  if (e.target.id !== 'noteForm') return;
  e.preventDefault();
  const text = $('noteText').value.trim(), name = $('noteName').value.trim();
  if (!text) return;
  const b = e.target.querySelector('button'); b.disabled = true;
  try {
    await db.collection('notes').doc(rid(16)).set({text: text.slice(0, 600), name: name.slice(0, 40), at: Date.now(), approved: false});
    e.target.innerHTML = '<h4>Thank you 🌸</h4><p class="hint" style="margin:0">Kili is carrying your note to the wall. It will appear once it has been read.</p>';
  } catch(err) { b.disabled = false; toast("Couldn't pin your note. Check your connection and try again."); }
});

function viewSolo(n){
  stopCircle();
  app.className = 'page';
  app.innerHTML = `${lotusKolam(1)}
  <a class="back" href="#">‹ Home</a>
  ${daysHTML(n, new Set(), d => '#day-' + d)}
  ${verseHTML(n)}
  ${soloChantHTML(n)}
  <svg class="lamp" viewBox="0 0 60 90" aria-hidden="true"><use href="#lamp"/></svg>`;
  centerDay();
  const sb = app.querySelector('[data-solochant]');
  if (sb) chantedAll(n).then(d => { if (sb.isConnected) setSoloBtn(sb, d, n); });
}

// ---------- circle state ----------
const C = {id: null, info: null, members: [], checks: {}, nudges: [], lotus: [], unsub: [], loaded: 0, missing: false, day: 1, asked: false};
const meKey = () => 'tpc-me-' + C.id;
const meId = () => { const id = ls.get(meKey()); return C.members.some(m => m.id === id) ? id : null; };
// One chant counts in every circle you've joined on this phone.
const myMemberships = () => Object.keys(myCircles()).map(cid => [cid, ls.get('tpc-me-' + cid)]).filter(([, mid]) => mid);
function chantAll(day, on, skip){
  const at = Date.now();
  return Promise.all(myMemberships().filter(([cid]) => cid !== skip).map(([cid, mid]) => {
    const r = db.collection('circles').doc(cid).collection('checks').doc(mid + '-' + day);
    return (on ? r.set({who: mid, day, at}) : r.delete()).catch(() => {});
  }));
}
async function chantedAll(day){
  const list = myMemberships(); if (!list.length) return false;
  try { const snaps = await Promise.all(list.map(([cid, mid]) => db.collection('circles').doc(cid).collection('checks').doc(mid + '-' + day).get()));
    return snaps.some(x => x.exists); } catch(e) { return false; }
}
const me = () => C.members.find(m => m.id === meId()) || null;
const mem = id => C.members.find(m => m.id === id);
const avBg = m => AV[Math.max(0, C.members.indexOf(m)) % AV.length];
const initial = m => esc((m?.name || '?').trim().charAt(0).toUpperCase());
const done = (mid, d) => !!C.checks[mid + '-' + d];
const isOwner = () => C.info && meId() && C.info.owner === meId();

function stopCircle(){ C.unsub.forEach(f => f()); Object.assign(C, {id: null, info: null, members: [], checks: {}, nudges: [], lotus: [], unsub: [], loaded: 0, missing: false, asked: false}); }
function openCircle(id, day){
  C.day = day;
  if (C.id === id) { renderCircle(); centerDay(); return; }
  stopCircle(); C.id = id;
  app.className = 'page';
  app.innerHTML = `${lotusKolam()}<p class="loading">Opening your circle…</p>`;
  const ref = db.collection('circles').doc(id);
  const fail = () => { app.innerHTML = `${lotusKolam(1)}<a class="back" href="#">‹ Home</a><p class="loading">Can't reach the circle right now. Check your connection and reload.</p>`; };
  const timer = setTimeout(() => { if (C.loaded < 2) toast('Still connecting…'); }, 8000);
  C.unsub.push(() => clearTimeout(timer));
  C.unsub.push(ref.onSnapshot(s => {
    if (s.metadata && s.metadata.fromCache && !s.exists) return;
    if (!s.exists) { C.missing = true; renderCircle(); return; }
    const v = s.data(); C.info = {name: String(v.name || 'Our circle').slice(0, 40), owner: v.owner || null, kind: AUD[v.kind] ? v.kind : 'friends', createdAt: +v.createdAt || Date.now()};
    if (AUD[C.info.kind].big && ls.get('tpc-big') == null) { pref.big = true; ls.set('tpc-big', '1'); applyBig(); }
    rememberCircle(id, C.info.name); C.loaded |= 1; renderCircle();
  }, fail));
  C.unsub.push(ref.collection('members').onSnapshot(s => {
    C.members = s.docs.map(d => { const v = d.data(); return {id: d.id, name: String(v.name || 'Friend').slice(0, 24), order: +v.order || 0}; }).sort((a, b) => a.order - b.order);
    if (!s.metadata || !s.metadata.fromCache) C.loaded |= 2;
    renderCircle();
  }, fail));
  C.unsub.push(ref.collection('checks').onSnapshot(s => { const o = {}; s.docs.forEach(d => { const v = d.data(); if (v && typeof v.who === 'string' && v.day >= 1 && v.day <= 30) o[d.id] = v; }); C.checks = o; renderCircle(); }, fail));
  C.unsub.push(ref.collection('nudges').onSnapshot(s => { C.nudges = s.docs.map(d => ({...d.data(), id: d.id})).filter(n => typeof n.to === 'string'); renderCircle(); }, fail));
  C.unsub.push(ref.collection('lotus').onSnapshot(s => { C.lotus = s.docs.map(d => ({...d.data(), id: d.id})).filter(n => typeof n.to === 'string'); renderCircle(); }, fail));
}
const cref = () => db.collection('circles').doc(C.id);
async function write(sub, id, data){
  try { const r = cref().collection(sub).doc(id); data ? await r.set(data) : await r.delete(); }
  catch (e) { toast("Couldn't save. Check your connection and try again."); }
}

function renderCircle(){
  if (!C.id) return;
  if (C.missing) { app.innerHTML = `${lotusKolam(1)}<a class="back" href="#">‹ Home</a><div class="top"><h1 class="brand">Circle not found<small>This link may be incomplete. Ask your friend to send it again, or start your own circle.</small></h1></div><div class="stack"><a class="btn pink" href="#start">Start a circle</a></div>`; return; }
  if (C.loaded < 3) return;
  const ae = document.activeElement; if (ae && ae.closest && ae.closest('dialog')) { /* keep dialogs untouched */ }
  const n = C.day, t = todayN(), future = n > t, my = me();
  const mineDone = new Set(my ? P.map((_, i) => i + 1).filter(d => done(my.id, d)) : []);
  const allDays = P.map((_, i) => i + 1);
  const allDone = new Set(C.members.length ? allDays.filter(d => C.members.every(m => done(m.id, d))) : []);
  const someDone = new Map(allDays.filter(d => !allDone.has(d)).map(d => [d, C.members.filter(m => done(m.id, d)).length / C.members.length]).filter(([, f]) => f > 0));
  const countToday = C.members.filter(m => done(m.id, n)).length;
  const myNudges = my ? C.nudges.filter(x => x.to === my.id && !x.seen && !done(my.id, x.day)) : [];
  let banner = '';
  if (myNudges.length) {
    const from = [...new Set(myNudges.map(x => mem(x.from)?.name || 'A friend'))].join(' & ');
    const days = [...new Set(myNudges.map(x => x.day))].sort((a, b) => a - b);
    banner = `<div class="banner">${kiliSvg(40)}<p><b>Kili brings word from ${esc(from)}:</b> pasuram ${days.join(', ')} ${days.length > 1 ? 'are' : 'is'} waiting for you.</p><button class="x" data-seen>Thanks</button></div>`;
  }
  const btn = !my ? `<button class="btn pink" data-join>Join to tick off your day</button>`
    : future ? `<button class="btn pink" disabled style="opacity:.5">Opens on ${fmt(dayDate(n))}</button>`
    : done(my.id, n) ? `<button class="btn green" data-chant>Chanted ✓ <span style="font-weight:600;opacity:.85">· tap to undo</span></button>`
    : `<button class="btn pink" data-chant>I chanted ${n === t ? 'today' : 'pasuram ' + n}</button>`;
  const rows = C.members.map(m => {
    const c = C.checks[m.id + '-' + n], isMe = my && m.id === my.id;
    const lot = C.lotus.filter(x => x.to === m.id && x.day === n), gave = my && lot.some(x => x.from === my.id);
    let right = '';
    if (c) right = isMe || !my ? (lot.length ? `<span class="lot">${lotusSvg}${lot.length}</span>` : '')
      : `<button class="lot" data-lotus="${esc(m.id)}" aria-pressed="${gave}" aria-label="Send ${esc(m.name)} a lotus">${lotusSvg}${lot.length || ''}</button>`;
    else if (my && !isMe && !future) {
      const sent = C.nudges.some(x => x.from === my.id && x.to === m.id && x.day === n);
      right = `<button class="kili" data-kili="${esc(m.id)}" ${sent ? 'disabled' : ''}>${kiliSvg(22)}${sent ? 'Kili sent' : 'Send Kili'}</button>`;
    }
    const when = c && c.at ? 'chanted at ' + new Date(c.at).toLocaleTimeString('en-GB', {hour:'numeric', minute:'2-digit'}) : future ? 'opens soon' : 'not yet';
    return `<div class="pr"><span class="av" style="background:${avBg(m)}">${initial(m)}</span><span class="n">${esc(m.name)}${isMe ? ' (you)' : ''}<small>${when}</small></span>${right}</div>`;
  }).join('');
  const pending = my && !future ? C.members.filter(m => m.id !== my.id && !done(m.id, n)) : [];
  const wa = pending.length ? `<a class="wa" target="_blank" rel="noopener" href="https://wa.me/?text=${encodeURIComponent(`Kili says: pasuram ${n} is waiting for you, ${pending.map(m => m.name).join(' & ')}! ${circleLink(C.id)}-${n}`)}">Also nudge on WhatsApp ↗</a>` : '';
  const kolDone = allDone.size, kolPart = someDone.size;
  app.className = 'page';
  app.innerHTML = `${lotusKolam(1)}
  <a class="back" href="#">‹ Home</a>
  <div class="circlebar" style="padding-top:4px"><h2>${esc(C.info.name)}</h2><small>Private circle · ${C.members.length} ${C.members.length === 1 ? 'friend' : 'friends'} · ${t < 1 ? 'starts ' + fmt(START) : t > 30 ? 'Margazhi complete' : 'Day ' + t + ' of 30'}</small></div>
  <div class="cacts"><button class="pill" data-invite>Invite friends</button>${my ? `<button class="pill" data-settings>Settings</button>` : `<button class="pill" data-join>Join</button>`}</div>
  ${banner}
  ${daysHTML(n, mineDone, d => `#c-${C.id}-${d}`)}
  ${verseHTML(n, kindOf())}
  <div class="chant">${btn}</div>
  <div class="sec"><h4>${n === t ? 'Today' : 'Pasuram ' + n} in the circle <span>${countToday} of ${C.members.length} chanted</span></h4><div class="people">${rows || '<p class="hint">No one has joined yet.</p>'}</div>${wa}</div>
  <details class="sec howc"><summary>How this circle works</summary><ul>
    <li><b>Everyone here</b> reads the same pasuram each day and taps <b>I chanted</b> when done.</li>
    <li><b>See who's done</b> in the list above. Send a lotus <svg class="ico" aria-hidden="true"><use href="#lotus"/></svg> to cheer them, or <b>Send Kili</b> <svg class="ico" viewBox="0 0 160 205" aria-hidden="true"><use href="#parrot"/></svg> to gently remind someone who hasn't yet.</li>
    <li><b>Missed a day?</b> Tap any earlier day at the top and catch up. Nothing is lost.</li>
    <li><b>My Margazhi thread</b> is just yours: one unbroken line, woven in dot by dot, each day you chant. <b>Our circle's kolam</b> is a lotus: a petal opens fully only when everyone has chanted that day.</li>
    <li><b>To add people</b>, tap Invite friends and send the green circle link. To use this on another phone, open Settings.</li>
  </ul></details>
  ${my ? `<div class="sec"><h4>My Margazhi thread</h4><div class="kgrow">${myKolam(mineDone)}<p><b>${mineDone.size} of 30</b>${mineDone.size === 30 ? 'All thirty dots woven! Your Margazhi thread is complete.' : 'One unbroken line around 30 dots, just yours. Each morning you chant, the loops around that day\'s dot are woven in.'}</p></div></div>` : ''}
  <div class="sec"><h4>Our circle's kolam</h4><div class="kgrow">${gridKolam(allDone, '', someDone)}<p><b>${kolDone} of 30</b>${kolDone === 30 ? 'Complete! Your circle finished the kolam together. Andal would be so pleased.' : 'A petal for each day: it starts to open as friends chant, and fully opens when everyone has.' + (kolPart ? ` ${kolPart} ${kolPart === 1 ? 'day is' : 'days are'} waiting on a friend. Send Kili!` : ' Finish it together by Bhogi.')}</p></div></div>
  <svg class="lamp" viewBox="0 0 60 90" aria-hidden="true"><use href="#lamp"/></svg>`;
  if (!my && !C.asked && !$('joinDlg').open) { C.asked = true; openJoin(); }
}

// ---------- dialogs ----------
function openJoin(){ $('joinTitle').textContent = 'Join ' + (C.info?.name || 'the circle'); $('joinName').value = '';
  const ms = C.members || [];
  $('joinMine').hidden = !ms.length; $('joinHint').hidden = !!ms.length;
  $('joinWho').innerHTML = ms.map(m => `<button type="button" class="pill" data-me="${esc(m.id)}"><span class="av" style="background:${avBg(m)}">${initial(m)}</span>${esc(m.name)}</button>`).join(''); $('joinDlg').showModal(); $('joinName').focus(); }
$('joinLater').onclick = () => $('joinDlg').close();
$('joinOwn').onclick = () => $('joinDlg').close();
$('joinWho').addEventListener('click', e => {
  const b = e.target.closest('[data-me]'); if (!b) return;
  const m = mem(b.dataset.me); if (!m) return;
  ls.set(meKey(), m.id); $('joinDlg').close(); toast(`Welcome back, ${m.name}!`); renderCircle();
});
$('joinForm').addEventListener('submit', async e => {
  e.preventDefault();
  const name = $('joinName').value.trim().slice(0, 24); if (!name) return;
  $('joinDlg').close();
  const same = C.members.find(m => m.name.trim().toLowerCase() === name.toLowerCase());
  if (same) { ls.set(meKey(), same.id); toast(`Welcome back, ${same.name}!`); renderCircle(); return; }
  const id = 'm' + rid(8); ls.set(meKey(), id);
  await write('members', id, {name, order: Date.now()}); bump('joins');
  toast(`Welcome, ${name}! Kili is happy you're here.`);
});
function openInvite(){
  const link = circleLink(C.id);
  $('inviteLink').textContent = link; $('inviteName').textContent = C.info.name; $('waApp').href = appShare();
  $('waInvite').href = 'https://wa.me/?text=' + encodeURIComponent(`🔒 Join our private Thiruppavai circle "${C.info.name}" this Margazhi. One pasuram a day, together. Tap to join us: ${link}`);
  $('inviteDlg').showModal();
}
$('copyInvite').onclick = async () => { try { await navigator.clipboard.writeText($('inviteLink').textContent); toast('Link copied'); } catch(e) { toast('Press and hold the link to copy it'); } };
$('closeInvite').onclick = () => $('inviteDlg').close();
function openSettings(){
  const my = me(); if (!my) return;
  $('setMe').value = my.name;
  $('otherPhone').href = 'https://wa.me/?text=' + encodeURIComponent(`My Thiruppavai circle "${C.info.name}". Open this on my other phone and tap my name (${my.name}): ${circleLink(C.id)}`);
  $('ownerBits').hidden = !isOwner();
  if (isOwner()) {
    $('setCircle').value = C.info.name;
    $('setKind').innerHTML = Object.entries(AUD).map(([k, a]) => `<option value="${k}" ${k === C.info.kind ? 'selected' : ''}>${a.label}</option>`).join('');
    $('memberList').innerHTML = C.members.filter(m => m.id !== my.id).map(m => `<div class="mrow"><span>${esc(m.name)}</span><button type="button" class="rm" data-remove="${esc(m.id)}">Remove</button></div>`).join('');
  }
  $('setDlg').showModal();
}
$('closeSet').onclick = () => $('setDlg').close();
$('setForm').addEventListener('submit', async e => {
  e.preventDefault(); $('setDlg').close();
  const my = me(); if (!my) return;
  const n = $('setMe').value.trim().slice(0, 24);
  if (n && n !== my.name) await write('members', my.id, {name: n, order: my.order});
  if (isOwner()) {
    const cn = $('setCircle').value.trim().slice(0, 40) || C.info.name, kind = AUD[$('setKind').value] ? $('setKind').value : C.info.kind;
    if (cn !== C.info.name || kind !== C.info.kind) { try { await cref().set({name: cn, owner: C.info.owner, createdAt: C.info.createdAt, kind}); } catch(err) { toast("Couldn't update the circle."); } }
  }
  toast('Saved');
});
$('memberList').addEventListener('click', async e => {
  const b = e.target.closest('[data-remove]'); if (!b) return;
  const m = mem(b.dataset.remove); if (!m) return;
  if (b.dataset.sure !== '1') { b.dataset.sure = '1'; b.textContent = 'Tap again to remove'; return; }
  b.closest('.mrow').remove(); await write('members', m.id, null); toast(`${m.name} removed`);
});
$('switchMe').onclick = () => { ls.set(meKey(), null); $('setDlg').close(); C.asked = false; renderCircle(); };

// ---------- actions ----------
document.addEventListener('click', async e => {
  const b = e.target.closest('button'); if (!b || b.closest('dialog')) return;
  if (b.dataset.play) return playVideo(+b.dataset.play);
  if (b.id === 'haveLink') { $('pasteForm').hidden = false; $('pasteLink').focus(); return; }
  if (b.dataset.mlang) { pref.mlang = b.dataset.mlang; ls.set('tpc-mlang', pref.mlang); route(); return; }
  if (b.dataset.lang) { pref.lang = b.dataset.lang; ls.set('tpc-lang', pref.lang); route(); return; }
  if (b.hasAttribute('data-big')) { pref.big = !pref.big; ls.set('tpc-big', pref.big ? '1' : '0'); applyBig(); route(); return; }
  if (b.hasAttribute('data-sleep')) { pref.sleep = !pref.sleep; ls.set('tpc-sleep', pref.sleep ? '1' : '0'); route(); return; }
  if (b.hasAttribute('data-join')) return openJoin();
  if (b.hasAttribute('data-invite')) return openInvite();
  if (b.hasAttribute('data-settings')) return openSettings();
  if (b.dataset.solochant) {
    const n = +b.dataset.solochant, on = !b.dataset.done;
    setSoloBtn(b, on, n); await chantAll(n, on);
    if (on) { bump('chants'); toast(myMemberships().length > 1 ? 'Marked in all your circles. Andal smiles!' : 'Marked in your circle. Andal smiles!'); }
    return;
  }
  const my = me();
  if (b.hasAttribute('data-chant') && my) {
    const id = my.id + '-' + C.day;
    if (C.checks[id]) { delete C.checks[id]; renderCircle(); await write('checks', id, null); chantAll(C.day, false, C.id); }
    else { const rec = {who: my.id, day: C.day, at: Date.now()}; C.checks[id] = rec; renderCircle(); bump('chants'); toast(C.members.every(m => C.checks[m.id + '-' + C.day]) ? 'Everyone has chanted! A new petal opens on your circle lotus.' : ['Andal smiles. Well done!', 'Kili is proud of you.', 'Now nudge the others so the petal can open.'][C.day % 3]); await write('checks', id, rec); chantAll(C.day, true, C.id); }
    return;
  }
  if (b.dataset.kili && my) {
    const to = b.dataset.kili, id = `${my.id}-${to}-${C.day}`;
    await write('nudges', id, {from: my.id, to, day: C.day, at: Date.now(), seen: false});
    toast(`Kili is flying to ${mem(to)?.name || 'your friend'}`);
    return;
  }
  if (b.dataset.lotus && my) {
    const to = b.dataset.lotus, id = `${my.id}-${to}-${C.day}`;
    const had = C.lotus.some(x => x.id === id);
    await write('lotus', id, had ? null : {from: my.id, to, day: C.day, at: Date.now()});
    if (!had) toast(`A lotus for ${mem(to)?.name || 'your friend'}`);
    return;
  }
  if (b.hasAttribute('data-seen') && my) {
    for (const x of C.nudges.filter(x => x.to === my.id && !x.seen)) await write('nudges', x.id, {from: x.from, to: x.to, day: x.day, at: x.at, seen: true});
  }
});
document.addEventListener('submit', async e => {
  if (e.target.id === 'pasteForm') {
    e.preventDefault();
    const m = /c-([a-z0-9]{6,16})/.exec($('pasteLink').value.trim().toLowerCase());
    if (m) location.hash = 'c-' + m[1]; else toast("That doesn't look like a circle link");
  }
  if (e.target.id === 'startForm') {
    e.preventDefault();
    const name = $('cName').value.trim().slice(0, 40), meName = $('cMe').value.trim().slice(0, 24);
    if (!name || !meName) return;
    const btn = e.target.querySelector('button'); btn.disabled = true; btn.textContent = 'Creating…';
    const id = rid(10), mid = 'm' + rid(8);
    try {
      const kind = (e.target.querySelector('input[name=kind]:checked') || {}).value || 'friends';
      await db.collection('circles').doc(id).set({name, owner: mid, createdAt: Date.now(), kind}); bump('circles');
      await db.collection('circles').doc(id).collection('members').doc(mid).set({name: meName, order: Date.now()}); bump('joins');
      ls.set('tpc-me-' + id, mid); rememberCircle(id, name);
      location.hash = 'c-' + id;
      setTimeout(() => { if (C.info) openInvite(); }, 900);
    } catch (err) { btn.disabled = false; btn.textContent = 'Create our circle'; toast("Couldn't create the circle. Check your connection."); }
  }
});

// ---------- router ----------
function route(){
  const h = location.hash.slice(1);
  let m;
  if (!h) return viewHome();
  if (h === 'start') return viewStart();
  if (h === 'notes') return viewNotes();
  if ((m = /^day-(\d+)$/.exec(h))) return viewSolo(clampDay(+m[1]));
  if ((m = /^c-([a-z0-9]{6,16})(?:-(\d+))?$/.exec(h))) return openCircle(m[1], m[2] ? clampDay(+m[2]) : clampDay(todayN()));
  viewHome();
}
addEventListener('hashchange', () => { document.querySelectorAll('dialog[open]').forEach(d => d.close()); route(); scrollTo(0, 0); centerDay(); });
{ // count this device once ever and once per day
  const today = dayKey();
  if (ls.get('tpc-seen-day') !== today) {
    ls.set('tpc-seen-day', today);
    const inc = shared ? firebase.firestore.FieldValue.increment(1) : {__inc: 1};
    try { db.collection('stats').doc(today).set({visitors: inc}, {merge: true}).catch(() => {}); } catch(e) {}
    if (!ls.get('tpc-seen')) { ls.set('tpc-seen', '1'); try { db.collection('stats').doc('total').set({visitors: inc}, {merge: true}).catch(() => {}); } catch(e) {} }
  }
}
route(); centerDay();
if (!shared) console.info('Thiruppavai Circles: no Firebase config, saving on this device only.');
// ---------- footer: feedback and coffee ----------
{
  const K = window.CREATOR || {};
  const coffee = K.coffee || (K.upi ? `upi://pay?pa=${encodeURIComponent(K.upi)}&pn=${encodeURIComponent(K.name || 'Thiruppavai Circles')}&tn=${encodeURIComponent('A coffee for Thiruppavai Circles')}&cu=INR` : '');
  if (coffee) { const a = $('coffee'); a.href = coffee; a.hidden = false; }
  if (K.name) { $('madeBy').textContent = 'Made with love by ' + K.name; }
  $('fbOpen').addEventListener('click', () => { $('fbText').value = ''; $('fbDlg').showModal(); });
  $('fbClose').addEventListener('click', () => $('fbDlg').close());
  $('fbForm').addEventListener('submit', async e => {
    e.preventDefault();
    const text = $('fbText').value.trim().slice(0, 1000), name = $('fbName').value.trim().slice(0, 40);
    if (!text) return;
    $('fbDlg').close();
    try { await db.collection('feedback').doc(rid(16)).set({text, name, at: Date.now()}); toast('Thank you! Kili carried your note to the creator.'); }
    catch(err) { toast("Couldn't send just now. Please try again later."); }
  });
}
}
