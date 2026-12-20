{
const P = window.PASURAMS;
const START = new Date(2026, 11, 16);
const SHARE_URL = location.protocol.startsWith('http') ? location.origin + location.pathname : '';
const COLORS = ['#f6c445','#ff8fa3','#8fd3ff','#9be3a8','#c9a7ff','#ffb27a','#7ee0e0','#f7a8e0','#d7e37a','#a9b8ff'];
const MAX = 10;
const $ = id => document.getElementById(id);
const esc = s => String(s).replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const dayDate = n => new Date(START.getFullYear(), START.getMonth(), START.getDate() + n - 1);
const fmt = d => d.toLocaleDateString('en-GB', {day:'numeric', month:'short'});
const midnight = d => new Date(d.getFullYear(), d.getMonth(), d.getDate());
const todayN = () => Math.round((midnight(new Date()) - START) / 864e5) + 1;
const clampDay = n => Math.min(30, Math.max(1, n));
const ls = {get(k){try{return localStorage.getItem(k)}catch(e){return null}}, set(k,v){try{v==null?localStorage.removeItem(k):localStorage.setItem(k,v)}catch(e){}}};

let members = [];  // [{id, name, uid, order}]
let checks = {};   // "<mid>-<day>" -> {who, day, at}
let nudges = [];
let myUid = null, localMid = ls.get('tp-mid'), isOwner = false;
let view = ls.get('tp-view') || 'both';
let cur = clampDay(todayN());
let db = null, live = false, loaded = false;

const hashDay = () => { const m = /^#day-(\d+)$/.exec(location.hash); return m ? clampDay(+m[1]) : null; };
if (hashDay()) cur = hashDay();

const meM = () => members.find(m => myUid && m.uid === myUid) || members.find(m => m.id === localMid && (!m.uid || !myUid || m.uid === myUid)) || null;
const mem = id => members.find(m => m.id === id);
const color = m => COLORS[members.indexOf(m) % COLORS.length];
const initial = m => esc((m.name || '?').trim().charAt(0).toUpperCase());
const nm = m => esc(m ? m.name : 'Someone');
function toast(t){ const el = $('toast'); el.textContent = t; el.classList.add('show'); clearTimeout(toast.t); toast.t = setTimeout(() => el.classList.remove('show'), 2600); }
const done = (id, d) => !!checks[id + '-' + d];
const count = id => P.filter((_, i) => done(id, i + 1)).length;
function streak(id){ let n = 0, d = clampDay(todayN()); if (!done(id, d)) d--; while (d >= 1 && done(id, d)) { n++; d--; } return n; }

function renderPeople(){
  const me = meM();
  $('people').innerHTML = members.map(m => `<button class="pill ${m === me ? 'mine' : ''}" data-edit="${esc(m.id)}" ${m === me || isOwner ? '' : 'tabindex="-1"'}><span class="av" style="background:${color(m)}">${initial(m)}</span><span class="t">${nm(m)}${m === me ? ' · you' : ''}<small>${count(m.id)}/30 · ${streak(m.id)} day streak</small></span></button>`).join('')
    + (!me && members.length < MAX ? `<button class="pill add" data-join>+ Add your name</button>` : '');
}
let asked = false;
function renderJoin(){
  if (!loaded || meM() || asked || $('nameDlg').open) return;
  asked = true; openJoin();
}
function openJoin(){ const d = $('joinDlg'); if (d.open) return; $('joinName').value = ''; d.showModal(); $('joinName').focus(); }
$('joinLater').onclick = () => $('joinDlg').close();
function renderStrip(){
  const t = todayN();
  $('strip').innerHTML = P.map((_, i) => {
    const n = i + 1;
    return `<button class="chip ${n === t ? 'today' : ''} ${n > t ? 'future' : ''}" data-day="${n}" aria-current="${n === cur}" aria-label="Day ${n}"><span class="n">${n}</span><span class="d">${fmt(dayDate(n))}</span><span class="dots">${members.map(m => `<i style="${done(m.id, n) ? 'background:' + color(m) : ''}"></i>`).join('')}</span></button>`;
  }).join('');
}
function renderDay(){
  const p = P[cur - 1], t = todayN();
  const rel = cur === t ? 'Today' : cur < t ? (t - cur === 1 ? 'Yesterday' : `${t - cur} days ago`) : `Opens in ${cur - t} day${cur - t > 1 ? 's' : ''}`;
  const ta = `<div class="ta" lang="ta">${p.ta.map(l => `<p>${esc(l)}</p>`).join('')}</div>`;
  const en = `<div class="en">${p.en.map(l => `<p>${esc(l)}</p>`).join('')}</div>`;
  $('day').innerHTML = `
    <div class="dayhead"><div><h2>Pasuram ${cur}</h2><p>${rel} · ${dayDate(cur).toLocaleDateString('en-GB', {weekday:'short', day:'numeric', month:'short', year:'numeric'})}</p></div>
    <div class="nav"><button id="prev" aria-label="Previous day" ${cur === 1 ? 'disabled' : ''}>‹</button><button id="next" aria-label="Next day" ${cur === 30 ? 'disabled' : ''}>›</button></div></div>
    <div class="tabs" role="group" aria-label="Lyrics language">${[['both','Both'],['ta','தமிழ்'],['en','English']].map(([k,l]) => `<button data-view="${k}" aria-pressed="${view === k}">${l}</button>`).join('')}</div>
    <div class="verse">${view === 'both' ? p.ta.map((l, i) => `<div class="pair"><p class="ta" lang="ta">${esc(l)}</p><p class="en">${esc(p.en[i])}</p></div>`).join('') : view === 'ta' ? ta : en}</div>
    <p class="gist"><b>Meaning.</b> ${esc(p.g)}</p>`;
}
function renderSide(){
  const t = todayN(), future = cur > t, me = meM();
  const label = cur === t ? "today's pasuram" : `pasuram ${cur}`;
  for (const btn of [$('doneBtn'), $('doneBtn2')]) {
    if (!me) { btn.disabled = false; btn.className = 'done'; btn.textContent = 'Enter your name to mark it chanted'; btn.dataset.act = 'join'; }
    else if (future) { btn.disabled = true; btn.className = 'done'; btn.textContent = `Opens on ${fmt(dayDate(cur))}`; btn.dataset.act = ''; }
    else if (done(me.id, cur)) { btn.disabled = false; btn.className = 'done on'; btn.textContent = `✓ Chanted ${label} · undo`; btn.dataset.act = 'toggle'; }
    else { btn.disabled = false; btn.className = 'done'; btn.textContent = `Mark ${label} chanted`; btn.dataset.act = 'toggle'; }
  }
  $('circleTitle').textContent = `Pasuram ${cur} · who has chanted`;
  $('who').innerHTML = members.length ? members.map(m => {
    const c = checks[m.id + '-' + cur];
    let right = '';
    if (c) right = `<span class="tick">✓ Done</span>`;
    else if (me && m !== me && !future) {
      const sent = nudges.some(n => n.from === me.id && n.to === m.id && n.day === cur);
      right = `<button data-nudge="${esc(m.id)}" ${sent ? 'disabled' : ''}>${sent ? 'Nudged' : 'Nudge'}</button>`;
    }
    const when = c && c.at ? new Date(c.at).toLocaleString('en-GB', {day:'numeric', month:'short', hour:'numeric', minute:'2-digit'}) : '';
    return `<div class="row"><span class="av" style="background:${color(m)}">${initial(m)}</span><span class="t">${nm(m)}${m === me ? ' (you)' : ''}<small>${c ? 'Chanted ' + esc(when) : future ? 'Not open yet' : m.uid || m === me ? 'Not yet' : 'Hasn’t joined yet'}</small></span>${right}</div>`;
  }).join('') : '<p class="note">No one has joined yet.</p>';
  if (me && !future && SHARE_URL) {
    const pending = members.filter(m => m !== me && !done(m.id, cur));
    if (pending.length) {
      const msg = `🙏 ${pending.map(m => m.name).join(' & ')}: Thiruppavai pasuram ${cur} is waiting for you! — ${me.name} ${SHARE_URL}#day-${cur}`;
      $('who').insertAdjacentHTML('beforeend', `<a class="wa" href="https://wa.me/?text=${encodeURIComponent(msg)}" target="_blank" rel="noopener">Also nudge on WhatsApp ↗</a>`);
    }
  }
}
function renderGrid(){
  const g = $('grid30');
  g.style.gridTemplateColumns = `minmax(0,72px) repeat(30,minmax(0,1fr))`;
  g.innerHTML = members.map(m => `<b style="color:${color(m)}">${nm(m)}</b>` + P.map((_, i) => `<i title="${nm(m)} · day ${i+1}" style="${done(m.id, i+1) ? 'background:' + color(m) : ''}"></i>`).join('')).join('');
}
function renderBanner(){
  const me = meM();
  const mine = me ? nudges.filter(n => n.to === me.id && !n.seen && !done(me.id, n.day)) : [];
  if (!mine.length) { $('banner').style.display = 'none'; return; }
  const from = [...new Set(mine.map(n => mem(n.from)?.name || 'A friend'))].join(' & ');
  const days = [...new Set(mine.map(n => n.day))].sort((a,b) => a-b);
  $('bannerText').textContent = `${from} nudged you to chant pasuram ${days.join(', ')}.`;
  $('banner').style.display = 'block';
  $('bannerOk').onclick = async () => {
    go(days[0]); $('banner').style.display = 'none';
    for (const n of mine) await save('nudges/' + n.id, {...n, seen: true});
  };
}
function render(){
  renderPeople(); renderJoin(); renderStrip(); renderDay(); renderSide(); renderGrid(); renderBanner();
}
function go(n){
  cur = clampDay(n);
  if (location.hash !== '#day-' + cur) history.replaceState(null, '', '#day-' + cur);
  render();
  document.querySelector('.chip[aria-current=true]')?.scrollIntoView({inline:'center', block:'nearest', behavior:'smooth'});
}

// storage
const LOCAL = 'tp-local2';
function loadLocal(){ try { const o = JSON.parse(ls.get(LOCAL) || '{}'); members = o.members || []; checks = o.checks || {}; nudges = o.nudges || []; } catch(e) {} }
function saveLocal(){ ls.set(LOCAL, JSON.stringify({members, checks, nudges})); }
async function save(path, data){
  const [col, id] = path.split('/');
  if (col === 'checks') { if (data) checks[id] = data; else delete checks[id]; }
  else if (col === 'members') { const i = members.findIndex(m => m.id === id); if (!data) { if (i >= 0) members.splice(i, 1); } else if (i >= 0) members[i] = {...data, id}; else members.push({...data, id}); }
  else { const i = nudges.findIndex(n => n.id === id); if (i >= 0) nudges[i] = data; else nudges.push(data); }
  render();
  if (!live) { saveLocal(); return; }
  try { data ? await db.doc(path).set(data) : await db.doc(path).delete(); }
  catch (e) { toast(e && e.code === 'invalid_argument' ? "You can view but not save — check the Firestore rules." : "Couldn't save, try again."); }
}
function memberDoc(m, patch){ const {id, ...rest} = m; return {...rest, ...patch}; }

function claim(id){
  const m = mem(id); if (!m) return;
  localMid = id; ls.set('tp-mid', id);
  save('members/' + id, memberDoc(m, {uid: myUid}));
  toast(`Welcome, ${m.name}!`);
}
function join(name){
  name = name.trim().slice(0, 24); if (!name) return;
  const same = members.find(m => m.name.trim().toLowerCase() === name.toLowerCase() && (!m.uid || m.uid === myUid));
  if (same) return claim(same.id);
  if (members.length >= MAX) return toast('The circle is full.');
  const id = 'm' + Date.now().toString(36) + Math.random().toString(36).slice(2, 5);
  localMid = id; ls.set('tp-mid', id);
  save('members/' + id, {name, uid: myUid, order: Date.now()});
  toast(`Welcome, ${name}!`);
}
let editing = null;
function openEdit(id){
  const m = mem(id), me = meM(); if (!m || (m !== me && !isOwner)) return;
  editing = m;
  $('dlgTitle').textContent = m === me ? 'Your name' : `Rename ${m.name}`;
  $('dlgName').value = m.name;
  $('dlgLeave').textContent = m === me ? 'Not me' : 'Remove';
  $('nameDlg').showModal();
}
$('nameDlg').addEventListener('close', () => {
  const m = editing, v = $('nameDlg').returnValue; editing = null;
  if (!m) return;
  if (v === 'save') { const n = $('dlgName').value.trim().slice(0, 24); if (n && n !== m.name) save('members/' + m.id, memberDoc(m, {name: n})); }
  if (v === 'leave') {
    if (m === meM()) { localMid = null; ls.set('tp-mid', null); if (m.uid) save('members/' + m.id, memberDoc(m, {uid: null})); else render(); }
    else if (isOwner) save('members/' + m.id, null);
  }
});

document.addEventListener('submit', e => {
  if (e.target.id === 'joinForm') { e.preventDefault(); $('joinDlg').close(); join($('joinName').value); }
});
document.addEventListener('click', e => {
  const b = e.target.closest('button'); if (!b || b.closest('dialog')) return;
  if (b.dataset.join !== undefined) return openJoin();
  if (b.dataset.edit) return openEdit(b.dataset.edit);
  if (b.dataset.day) return go(+b.dataset.day);
  if (b.dataset.view) { view = b.dataset.view; ls.set('tp-view', view); renderDay(); return; }
  if (b.id === 'prev') return go(cur - 1);
  if (b.id === 'next') return go(cur + 1);
  if (b.classList.contains('done')) {
    const me = meM();
    if (b.dataset.act === 'join' || !me) return openJoin();
    const k = me.id + '-' + cur;
    if (checks[k]) save('checks/' + k, null);
    else { save('checks/' + k, {who: me.id, day: cur, at: Date.now()}); toast(`Pasuram ${cur} chanted. Andal is pleased 🌼`); }
    return;
  }
  if (b.dataset.nudge) {
    const me = meM(); if (!me) return;
    const to = b.dataset.nudge, id = `${me.id}-${to}-${cur}`;
    save('nudges/' + id, {id, from: me.id, to, day: cur, at: Date.now(), seen: false});
    toast(`Nudged ${mem(to)?.name || ''} — they'll see it when they open the page.`);
  }
});
addEventListener('keydown', e => {
  if (e.target.closest('input,textarea,dialog')) return;
  if (e.key === 'ArrowLeft') go(cur - 1);
  if (e.key === 'ArrowRight') go(cur + 1);
});
addEventListener('hashchange', () => { const h = hashDay(); if (h && h !== cur) go(h); });
addEventListener('claude:export', e => e.detail.setRows('#grid30', P.map((_, i) => Object.fromEntries([['Day', String(i+1)], ['Date', fmt(dayDate(i+1))], ...members.map(m => [m.name, done(m.id, i+1) ? 'Chanted' : ''])]))));

render();
setTimeout(() => document.querySelector('.chip[aria-current=true]')?.scrollIntoView({inline:'center', block:'nearest'}), 50);

(async () => {
  const note = $('syncNote');
  const cfg = window.FIREBASE_CONFIG || {};
  if (!window.firebase || !cfg.apiKey || cfg.apiKey.startsWith('PASTE')) {
    loadLocal();
    if (!members.length) members = [{id:'S', name:'Srinidy', uid:null, order:1}, {id:'C', name:'Chandhnee', uid:null, order:2}];
    loaded = true; render();
    note.textContent = 'Not connected to the shared database yet (firebase-config.js), so ticks are saved on this device only.';
    return;
  }
  try { firebase.initializeApp(cfg); db = firebase.firestore(); } catch (e) { note.textContent = 'Could not start Firebase — check firebase-config.js.'; loadLocal(); loaded = true; render(); return; }
  live = true;
  const timer = setTimeout(() => { note.textContent = "Can't reach the shared tracker yet — showing what we have."; }, 10000);
  const got = new Set();
  const ready = k => { got.add(k); if (got.size === 3) { clearTimeout(timer); note.textContent = 'Shared live with the circle. Nudges show up when your friend opens the page.'; } };
  const fail = e => { clearTimeout(timer); note.textContent = (e && e.code === 'permission-denied') ? 'The database refused access — check the Firestore rules (step 4).' : 'Lost connection to the shared tracker — reload to retry.'; };
  let seeded = false;
  db.collection('members').onSnapshot(s => {
    members = s.docs.map(d => { const v = d.data(); return {id: d.id, name: String(v.name || '').slice(0, 24) || 'Friend', uid: v.uid || null, order: +v.order || 0}; }).sort((a, b) => a.order - b.order);
    if (!s.metadata.fromCache) {
      if (s.empty && !seeded) { seeded = true; db.doc('members/S').set({name:'Srinidy', uid:null, order:1}); db.doc('members/C').set({name:'Chandhnee', uid:null, order:2}); }
      loaded = true; ready('m');
    }
    render();
  }, fail);
  db.collection('checks').onSnapshot(s => {
    const o = {};
    s.docs.forEach(d => { const v = d.data(); if (v && typeof v.who === 'string' && v.day >= 1 && v.day <= 30) o[d.id] = v; });
    checks = o; render();
    if (!s.metadata.fromCache) ready('c');
  }, fail);
  db.collection('nudges').onSnapshot(s => {
    nudges = s.docs.map(d => ({...d.data(), id: d.id})).filter(n => typeof n.from === 'string' && typeof n.to === 'string');
    render();
    if (!s.metadata.fromCache) ready('n');
  }, fail);
})();
}
