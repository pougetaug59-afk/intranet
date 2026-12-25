'use strict';
const $ = id => document.getElementById(id);
const SUIT = { H: 'cœur', S: 'pique', D: 'carreau', C: 'trèfle' };
const FACE = { 11: 'V', 12: 'C', 13: 'D', 14: 'R' };
const FACE_NAME = { 1: 'as', 11: 'valet', 12: 'cavalier', 13: 'dame', 14: 'roi' };

let ws, st = null, session = null, jokerUp = false;
let chatSeen = 0, lastTrickKey = '', wasOver = false, retry = 500, toastTimer;

/* ---------- petits outils ---------- */
function h(tag, attrs = {}, ...kids) {
  const e = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs)) {
    if (k.startsWith('on')) e.addEventListener(k.slice(2), v);
    else if (v === true) e.setAttribute(k, '');
    else if (v !== false && v != null) e.setAttribute(k, v);
  }
  e.append(...kids.flat().filter(k => k != null && k !== false));
  return e;
}
function icon(id) {
  const s = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  const u = document.createElementNS('http://www.w3.org/2000/svg', 'use');
  u.setAttribute('href', '#' + id);
  s.setAttribute('viewBox', '0 0 24 24');
  s.append(u);
  return s;
}
const rank = c => Number(c.slice(1));
function cardName(c) {
  if (c === 'X') return 'Joker (0 ou 22)';
  if (c[0] === 'T') return `${rank(c)} d'atout`;
  return `${FACE_NAME[rank(c)] || rank(c)} de ${SUIT[c[0]]}`;
}
const toId = c => (c === 'X' ? 'X' : 'T' + c);
// `value` : la valeur choisie, affichée sur le joker une fois posé.
function card(c, { tag = 'div', cls = '', value = null, ...attrs } = {}) {
  let kind, mid, idx;
  if (c === 'X') { kind = 'trump excuse bout'; mid = [value === null ? icon('star') : String(value)]; idx = () => [icon('star')]; }
  else if (c[0] === 'T') { kind = 'trump' + (['T1', 'T21'].includes(c) ? ' bout' : ''); mid = [c.slice(1)]; idx = () => [c.slice(1)]; }
  else {
    const f = FACE[rank(c)];
    kind = ('HD'.includes(c[0]) ? 'red' : '') + (f ? ' face' : '');
    mid = f ? [h('span', { class: 'fig' }, f)] : [icon(c[0])];
    idx = () => [f || c.slice(1), icon(c[0])];
  }
  return h(tag, { class: `card ${kind} ${cls}`, 'aria-label': cardName(c), title: cardName(c), ...(tag === 'div' ? { role: 'img' } : { type: 'button' }), ...attrs },
    h('span', { class: 'idx' }, idx()), h('span', { class: 'mid' }, mid), h('span', { class: 'idx b' }, idx()));
}
function toast(msg) {
  $('toast').textContent = msg;
  $('toast').hidden = false;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => { $('toast').hidden = true; }, 3200);
}
const show = id => { for (const s of ['home', 'lobby', 'game']) $(s).hidden = s !== id; };
const store = {
  get(k) { try { return localStorage.getItem('tarot:' + k); } catch { return null; } },
  set(k, v) { try { v == null ? localStorage.removeItem('tarot:' + k) : localStorage.setItem('tarot:' + k, v); } catch { /* navigation privée */ } },
};

/* ---------- réseau ---------- */
const send = m => { if (ws?.readyState === 1) ws.send(JSON.stringify(m)); else toast('Pas de connexion, patiente un instant.'); };
const act = a => send({ t: 'act', a });

function connect() {
  ws = new WebSocket((location.protocol === 'https:' ? 'wss://' : 'ws://') + location.host);
  const mine = ws;
  ws.onopen = () => {
    retry = 500;
    $('offline').hidden = true;
    if (session) send({ t: 'join', room: session.room, name: store.get('name'), token: session.token });
  };
  ws.onclose = () => {
    if (mine !== ws) return;
    $('offline').hidden = false;
    setTimeout(connect, retry);
    retry = Math.min(retry * 2, 8000);
  };
  ws.onmessage = e => {
    const m = JSON.parse(e.data);
    if (m.t === 'state') { st = m; render(); }
    else if (m.t === 'joined') {
      session = { room: m.room, token: m.token };
      store.set('seat:' + m.room, m.token);
      history.replaceState(null, '', '?t=' + m.room);
    } else if (m.t === 'error') {
      toast(m.msg);
      if (!st) { session = null; home(); }
    } else if (m.t === 'gone') {
      if (session) store.set('seat:' + session.room, null);
      toast(m.msg);
      home(true);
    } else if (m.t === 'replaced') {
      ws = null; // un autre onglet a pris la place : ne pas se reconnecter en boucle
      $('offline').textContent = 'Cette partie est ouverte dans un autre onglet. Recharge la page pour la reprendre ici.';
      $('offline').hidden = false;
    }
  };
}
setInterval(() => { if (ws?.readyState === 1) ws.send('{"t":"ping"}'); }, 25000);

/* ---------- accueil ---------- */
function home(forget) {
  st = null; session = null;
  if (forget) history.replaceState(null, '', location.pathname);
  document.title = 'Tarot entre copains';
  document.querySelectorAll('dialog[open]').forEach(d => d.close());
  $('chat').hidden = true;
  const code = invited();
  $('btnCreate').textContent = code ? 'Rejoindre la table' : 'Créer une table';
  $('homeLead').textContent = code ? `On t'attend à la table ${code}.` : 'Annonce tes plis, garde tes points.';
  $('joinBlock').hidden = !!code;
  show('home');
}
const invited = () => (new URLSearchParams(location.search).get('t') || '').toUpperCase().slice(0, 5);
const readName = () => {
  const n = $('name').value.trim();
  if (!n) { $('name').reportValidity(); return null; }
  store.set('name', n);
  return n;
};
function join(code) {
  const name = readName();
  if (name) send({ t: 'join', room: code, name, token: store.get('seat:' + code) });
}
$('homeForm').onsubmit = e => {
  e.preventDefault();
  if (invited()) return join(invited());
  if ($('code').value.trim()) return join($('code').value.trim().toUpperCase());
  const name = readName();
  if (name) send({ t: 'create', name, size: 4 });
};
$('btnJoin').onclick = () => { const c = $('code').value.trim().toUpperCase(); c ? join(c) : $('code').focus(); };

/* ---------- salon ---------- */
function renderLobby() {
  show('lobby');
  const amHost = st.me === st.host;
  $('lobbyCode').textContent = st.room;
  $('link').value = `${location.origin}${location.pathname}?t=${st.room}`;
  $('sizes').replaceChildren($('sizes').firstElementChild, ...[3, 4].map(n =>
    h('button', { 'aria-pressed': String(n === st.size), disabled: !amHost || n < st.seats.length, onclick: () => send({ t: 'size', size: n }) }, `${n} joueurs`)));
  $('withOne').checked = st.withOne;
  $('withOne').disabled = !amHost;
  $('lobbySeats').replaceChildren(...Array.from({ length: st.size }, (_, i) => {
    const s = st.seats[i];
    if (!s) return h('li', { class: 'empty' }, 'Place libre');
    const note = [i === st.me && 'toi', i === st.host && 'hôte', !s.online && 'déconnecté'].filter(Boolean).join(', ');
    return h('li', {}, h('span', {}, s.name, ' ', chip(s.suit, 14)), ' ', h('small', {}, note));
  }));
  const free = st.size - st.seats.length;
  $('btnStart').disabled = !amHost;
  $('btnStart').textContent = free ? `Commencer avec ${free} robot${free > 1 ? 's' : ''}` : 'Commencer la partie';
  $('lobbyHint').textContent = !amHost ? `${st.seats[st.host]?.name || "L'hôte"} lancera la partie.`
    : free ? 'Un copain en retard pourra prendre la place d\'un robot en ouvrant le lien.' : '';
}
$('btnCopy').onclick = async () => {
  try { await navigator.clipboard.writeText($('link').value); toast('Lien copié'); }
  catch { $('link').select(); toast('Sélectionné : copie-le à la main'); }
};
$('withOne').onchange = e => send({ t: 'withOne', on: e.target.checked });
$('btnStart').onclick = () => send({ t: 'start' });

/* ---------- table ---------- */
// Le joueur suivant est à droite, comme à une vraie table de tarot.
const POS = {
  3: [[50, 90], [84, 15], [16, 15]],
  4: [[50, 90], [84, 48], [50, 10], [16, 48]],
};
const TRICK = {
  3: [[50, 63], [64, 38], [36, 38]],
  4: [[50, 67], [62, 48], [50, 32], [38, 48]],
};
// Téléphone en paysage : la table est très basse, on écarte les noms des cartes.
const POS_LOW = {
  3: [[25, 80], [87, 30], [13, 30]],
  4: [[25, 82], [87, 50], [69, 17], [13, 36]],
};
const TRICK_LOW = {
  3: [[50, 72], [58, 36], [42, 36]],
  4: [[50, 76], [57.5, 50], [50, 24], [42.5, 50]],
};
const low = () => innerHeight <= 480;
const rel = i => (i - st.me + st.size) % st.size;
const nameOf = i => (i === st.me ? 'toi' : st.seats[i].name);
const Name = i => (i === st.me ? 'Toi' : st.seats[i].name);

const plural = (n, w) => `${n} ${w}${n > 1 ? 's' : ''}`;

// Les points d'un joueur : la carte du dessus de son paquet, du roi (14) à l'as (1).
function chip(suit, r, cls = '') {
  return h('span', { class: `chip ${'HD'.includes(suit) ? 'red' : ''} ${cls}`, title: r ? cardName(suit + r) : 'plus de points' }, r ? [FACE[r] || (r === 1 ? 'As' : String(r)), icon(suit)] : '0');
}

function renderHead(d) {
  const sum = d.bids.reduce((a, b) => a + (b || 0), 0);
  const out = [h('b', {}, `Tour à ${plural(d.size, 'carte')}`)];
  if (d.bids.some(b => b !== null)) out.push(` · ${plural(sum, 'pli')} annoncé${sum > 1 ? 's' : ''} pour ${d.size}`);
  $('contract').replaceChildren(...out);
}

function renderSeats(d) {
  $('seats').replaceChildren(...st.seats.map((s, i) => {
    const [x, y] = (low() ? POS_LOW : POS)[st.size][rel(i)];
    let info, cls = '';
    if (d.phase === 'bid') info = d.bids[i] === null ? (d.turn === i ? 'réfléchit…' : 'attend') : `annonce ${d.bids[i]}`;
    else if (d.phase === 'done') {
      info = `${d.won[i]} pour ${d.bids[i]}${d.lost[i] ? ` : −${d.lost[i]}` : ' ✓'}`;
      cls = d.lost[i] ? 'bad' : 'role';
    } else info = `${d.won[i]} sur ${plural(d.bids[i], 'pli')}`;
    const extra = [(s.bot || s.auto) && 'robot', d.dealer === i && 'donneur'].filter(Boolean).join(', ');
    return h('div', { class: `seat ${d.turn === i ? 'turn' : ''} ${s.online ? '' : 'off'}`, style: `left:${x}%;top:${y}%` },
      h('div', { class: 'who' }, h('b', {}, i === st.me ? 'Toi' : s.name), chip(s.suit, s.lives)),
      h('span', { class: cls }, info),
      extra && h('span', { class: 'extra' }, extra),
      !s.online && !s.auto && [h('span', {}, 'déconnecté'), h('button', { onclick: () => send({ t: 'auto', seat: i }) }, 'Mettre un robot')]);
  }));
}

function renderTrick(d) {
  // Au tour à une carte, on montre d'abord la carte de chacun des autres.
  const plays = d.others ? d.others.map((c, i) => ({ seat: i, card: c, value: null })).filter(p => p.card !== null) : d.trick;
  const key = `${st.history.length}:${d.phase === 'bid'}:${d.trickNo}:${plays.length}`;
  const fresh = key !== lastTrickKey;
  lastTrickKey = key;
  $('trick').replaceChildren(...plays.map((p, k) => {
    const [x, y] = (low() ? TRICK_LOW : TRICK)[st.size][rel(p.seat)];
    return h('div', { class: `slot ${d.trickWinner === p.seat ? 'win' : ''} ${fresh && k === plays.length - 1 ? 'new' : ''}`, style: `left:${x}%;top:${y}%` }, card(toId(p.card), { value: p.value }));
  }));
}

const names = list => list.map(s => (s === st.seats[st.me] ? 'toi' : s.name)).join(' et ');
function renderCenter(d) {
  $('center').replaceChildren(...(d.phase === 'done' && !st.over ? [h('p', {}, 'Fin du tour')] : []));
}

function renderActions(d) {
  const mine = d.turn === st.me, out = [];
  const say = (...t) => out.push(h('p', {}, ...t));
  const who = d.turn === null ? '' : st.seats[d.turn].name;
  const joker = go => [0, 22].forEach(v => out.push(h('button', { class: 'primary', onclick: () => go(v) }, `Le joker vaut ${v}`)));
  const label = b => (d.blind ? ['Non', 'Oui'][b] : String(b));
  if (d.phase === 'bid') {
    if (!mine) say(`${who} fait son annonce…`);
    else {
      say(h('strong', {}, d.blind ? 'Ta carte est-elle la plus forte ?' : 'Combien de plis vas-tu faire ?'));
      out.push(h('div', { class: 'bids' }, Array.from({ length: d.size + 1 }, (_, b) =>
        h('button', { disabled: b === d.forbidden, onclick: () => act({ type: 'bid', bid: b }) }, label(b)))));
      if (d.forbidden !== null) say(h('small', {}, `« ${label(d.forbidden)} » interdit : le total ferait ${d.size}`));
    }
  } else if (d.phase === 'play') {
    if (!mine) say(`Au tour de ${who}`);
    else if (jokerUp) {
      joker(v => act({ type: 'play', card: 'X', value: v }));
      out.push(h('button', { onclick: () => { jokerUp = false; render(); } }, 'Annuler'));
    } else say(h('strong', {}, 'À toi de jouer'));
  } else if (d.phase === 'value') {
    if (mine) { say(h('strong', {}, 'Tu avais le joker !')); joker(v => act({ type: 'value', value: v })); }
    else say(`${who} avait le joker et choisit sa valeur…`);
  } else if (d.phase === 'trickEnd') say(`Pli pour ${nameOf(d.trickWinner)}`);
  else if (st.over) {
    const top = Math.max(...st.seats.map(s => s.lives));
    out.push(h('p', { class: 'end' }, h('b', {}, `Partie finie. Perdu pour ${names(st.seats.filter(s => !s.lives))} !`),
      top ? ` Le plus de points : ${names(st.seats.filter(s => s.lives === top))} (${top}).` : ''));
    out.push(h('button', { onclick: openScores }, 'Voir les points'));
    if (st.me === st.host) out.push(h('button', { class: 'primary', onclick: () => send({ t: 'lobby' }) }, 'Nouvelle partie'));
    else say(`${st.seats[st.host].name} peut relancer une partie.`);
  } else if (st.seats[st.me].ready) say('On attend les autres…');
  else out.push(h('button', { class: 'primary', onclick: () => send({ t: 'ready' }) }, 'Tour suivant'));
  $('actions').replaceChildren(...out);
}

function onCard(c) {
  const d = st.round;
  if (d.phase !== 'play' || d.turn !== st.me) return;
  if (c === 'X') { jokerUp = !jokerUp; render(); } else act({ type: 'play', card: c });
}

function renderHand(d) {
  const box = $('hand'), focus = document.activeElement?.dataset?.card;
  box.classList.toggle('live', d.phase === 'play' && d.turn === st.me);
  box.replaceChildren(...(d.others ? [h('div', { class: 'card back', role: 'img', 'aria-label': 'Ta carte, cachée' }, '?')]
    : d.hand.map(c => card(toId(c), { tag: 'button', 'data-card': c, cls: c === 'X' && jokerUp ? 'up' : '', onclick: () => onCard(c) }))));
  if (focus) box.querySelector(`[data-card="${focus}"]`)?.focus({ preventScroll: true });
}

/* ---------- points, dernier pli, chat ---------- */
function renderScores() {
  $('scoresBody').replaceChildren(h('h2', {}, 'Points'),
    ...st.seats.map(s => h('div', { class: 'pile' }, h('p', {}, h('b', {}, s.name), s.lives ? ` ${plural(s.lives, 'point')}` : ' a perdu'),
      h('div', {}, Array.from({ length: 14 }, (_, k) => chip(s.suit, 14 - k, 14 - k > s.lives ? 'gone' : ''))))),
    st.history.length ? h('div', { class: 'scroll' }, h('table', {},
      h('tr', {}, h('th', {}, 'Cartes'), st.seats.map(s => h('th', {}, s.name))),
      st.history.map(x => h('tr', {}, h('td', {}, String(x.size)), x.lost.map((l, i) =>
        h('td', { title: `annoncé ${x.bids[i]}, fait ${x.won[i]}` }, `${x.won[i]}/${x.bids[i]} `, h('b', { class: l ? 'bad' : '' }, l ? `−${l}` : '✓'))))))) : '');
}
function openScores() { renderScores(); if (!$('scores').open) $('scores').showModal(); $('scores').scrollTop = 0; }
$('btnScores').onclick = openScores;
$('btnLast').onclick = () => {
  const t = st.round.lastTrick;
  if (!t) return toast('Aucun pli terminé pour le moment.');
  $('lastBody').replaceChildren(h('div', { class: 'row' }, t.plays.map(p => h('figure', { class: p.seat === t.winner ? 'won' : '' }, card(toId(p.card), { value: p.value }), h('figcaption', {}, Name(p.seat))))));
  $('last').showModal();
};
function renderChat() {
  const log = $('chatLog');
  log.replaceChildren(...st.chat.map(m => (m.from ? h('p', {}, h('b', {}, m.from), ' ', m.text) : h('p', { class: 'sys' }, m.text))));
  const last = JSON.stringify(st.chat.slice(-3)) + st.chat.length;
  if (!$('chat').hidden) { chatSeen = last; log.scrollTop = log.scrollHeight; }
  $('unread').hidden = last === chatSeen || !st.chat.at(-1)?.from;
}
$('btnChat').onclick = () => { $('chat').hidden = !$('chat').hidden; renderChat(); if (!$('chat').hidden) $('chatInput').focus(); };
$('chatClose').onclick = () => { $('chat').hidden = true; };
$('chatForm').onsubmit = e => {
  e.preventDefault();
  if ($('chatInput').value.trim()) send({ t: 'chat', text: $('chatInput').value });
  $('chatInput').value = '';
};
document.querySelectorAll('[data-close]').forEach(b => { b.onclick = () => b.closest('dialog').close(); });
document.querySelectorAll('[data-leave]').forEach(b => {
  b.onclick = () => {
    if (st?.round && !st.over && !confirm('Quitter la table ? Un robot prendra ta place et tes points.')) return;
    send({ t: 'leave' });
    store.set('seat:' + session.room, null);
    home(true);
  };
});

/* ---------- rendu général ---------- */
function render() {
  if (!st) return;
  const d = st.round;
  if (!d) {
    wasOver = false;
    if ($('scores').open) $('scores').close();
    return renderLobby();
  }
  show('game');
  if (d.phase !== 'play' || d.turn !== st.me) jokerUp = false;
  renderHead(d); renderSeats(d); renderTrick(d); renderCenter(d); renderActions(d); renderHand(d); renderChat();
  if ($('scores').open) renderScores();
  if (st.over && !wasOver) openScores();
  wasOver = st.over;
  document.title = d.turn === st.me ? 'À toi ! Tarot' : 'Tarot entre copains';
}
addEventListener('resize', render);

$('fan').append(...['T1', 'T9', 'X', 'T14', 'T21'].map((c, i) => card(c, { style: `transform:rotate(${(i - 2) * 11}deg)` })));
$('name').value = store.get('name') || '';
{
  const code = invited(), token = code && store.get('seat:' + code);
  if (token) session = { room: code, token };
  else home();
}
connect();
