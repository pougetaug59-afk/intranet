'use strict';
const $ = id => document.getElementById(id);
const BIDS = ['Passe', 'Petite', 'Garde', 'Garde sans', 'Garde contre'];
const SUIT = { H: 'cœur', S: 'pique', D: 'carreau', C: 'trèfle' };
const FACE = { 11: 'V', 12: 'C', 13: 'D', 14: 'R' };
const FACE_NAME = { 1: 'as', 11: 'valet', 12: 'cavalier', 13: 'dame', 14: 'roi' };
const POIGNEE = ['Simple poignée', 'Double poignée', 'Triple poignée'];

let ws, st = null, session = null, raised = null, picked = new Set(), chelem = false;
let chatSeen = 0, lastTrickKey = '', lastPhase = '', retry = 500, toastTimer;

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
  if (c === 'X') return 'Excuse';
  if (c[0] === 'T') return `${rank(c)} d'atout`;
  return `${FACE_NAME[rank(c)] || rank(c)} de ${SUIT[c[0]]}`;
}
function card(c, { tag = 'div', cls = '', ...attrs } = {}) {
  let kind, mid, idx;
  if (c === 'X') { kind = 'trump excuse bout'; mid = [icon('star')]; idx = () => [icon('star')]; }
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
const signed = n => (n > 0 ? '+' : n < 0 ? '−' : '') + Math.abs(n);
const fr = n => String(n).replace('.', ',');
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
  $('homeLead').textContent = code ? `On t'attend à la table ${code}.` : 'Crée une table, envoie le lien, jouez.';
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
  $('sizes').replaceChildren($('sizes').firstElementChild, ...[3, 4, 5].map(n =>
    h('button', { 'aria-pressed': String(n === st.size), disabled: !amHost || n < st.seats.length, onclick: () => send({ t: 'size', size: n }) }, `${n} joueurs`)));
  $('lobbySeats').replaceChildren(...Array.from({ length: st.size }, (_, i) => {
    const s = st.seats[i];
    if (!s) return h('li', { class: 'empty' }, 'Place libre');
    const note = [i === st.me && 'toi', i === st.host && 'hôte', !s.online && 'déconnecté'].filter(Boolean).join(', ');
    return h('li', {}, s.name, ' ', h('small', {}, note));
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
$('btnStart').onclick = () => send({ t: 'start' });

/* ---------- table ---------- */
// Le jeu tourne dans le sens inverse des aiguilles d'une montre : le joueur suivant est à droite.
const POS = {
  3: [[50, 93], [87, 15], [13, 15]],
  4: [[50, 93], [87, 46], [50, 11], [13, 46]],
  5: [[50, 93], [87, 52], [72, 12], [28, 12], [13, 52]],
};
const TRICK = {
  3: [[50, 66], [64, 40], [36, 40]],
  4: [[50, 69], [63, 50], [50, 32], [37, 50]],
  5: [[50, 72], [66, 57], [59, 36], [41, 36], [34, 57]],
};
// Téléphone en paysage : la table est très basse, on écarte les noms des cartes.
const POS_LOW = {
  3: [[25, 82], [87, 30], [13, 30]],
  4: [[25, 82], [87, 50], [69, 17], [13, 40]],
  5: [[25, 84], [87, 60], [73, 17], [27, 17], [13, 50]],
};
const TRICK_LOW = {
  3: [[50, 74], [58, 36], [42, 36]],
  4: [[50, 76], [57.5, 50], [50, 24], [42.5, 50]],
  5: [[50, 74], [60, 62], [56, 24], [44, 24], [40, 62]],
};
const low = () => innerHeight <= 480;
const rel = i => (i - st.me + st.size) % st.size;
const nameOf = i => (i === st.me ? 'toi' : st.seats[i].name);
const Name = i => (i === st.me ? 'Toi' : st.seats[i].name);

function renderContract(d) {
  const out = [];
  if (d.taker !== null && d.phase !== 'bid') {
    out.push(h('b', {}, BIDS[d.contract]), (/^[aeiouyhàâéèêëîïôù]/i.test(st.seats[d.taker].name) ? " d'" : ' de ') + st.seats[d.taker].name);
    if (d.called) out.push(`, ${cardName(d.called)} appelé${d.called.endsWith('13') ? 'e' : ''}`);
    if (d.partner !== null) out.push(` (${st.seats[d.partner].name})`);
    else if (d.iAmPartner) out.push(' (c\'est toi, chut !)');
    if (d.chelem) out.push(', chelem annoncé');
    if (['play', 'trickEnd'].includes(d.phase)) out.push(` · levée ${Math.min(d.trickNo, d.handSize)}/${d.handSize}`);
  } else out.push(`Table ${st.room} · donne ${st.history.length + (d.phase === 'done' ? 0 : 1)}`);
  $('contract').replaceChildren(...out);
}

function renderSeats(d) {
  $('seats').replaceChildren(...st.seats.map((s, i) => {
    const [x, y] = (low() ? POS_LOW : POS)[st.size][rel(i)];
    let info = null, role = null;
    if (d.phase === 'bid') info = d.bids[i] === null ? (d.turn === i ? 'réfléchit…' : ' ') : BIDS[d.bids[i]];
    else if (d.phase !== 'void') info = `${d.won[i]} levée${d.won[i] > 1 ? 's' : ''}`;
    if (d.phase !== 'bid' && d.taker === i) role = 'Preneur';
    else if (d.partner === i) role = 'Partenaire';
    const extra = [s.bot && 'robot', d.dealer === i && 'donneur', s.auto && 'robot', d.poignees.some(p => p.seat === i) && 'poignée'].filter(Boolean).join(', ');
    return h('div', { class: `seat ${d.turn === i ? 'turn' : ''} ${s.online ? '' : 'off'}`, style: `left:${x}%;top:${y}%` },
      h('b', {}, i === st.me ? 'Toi' : s.name),
      role && h('span', { class: 'role' }, role),
      h('span', {}, info || ''),
      extra && h('span', { class: 'extra' }, extra),
      !s.online && !s.auto && [h('span', {}, 'déconnecté'), h('button', { onclick: () => send({ t: 'auto', seat: i }) }, 'Mettre un robot')]);
  }));
}

function renderTrick(d) {
  const key = d.trickNo + ':' + d.trick.length;
  const fresh = key !== lastTrickKey;
  lastTrickKey = key;
  $('trick').replaceChildren(...d.trick.map((p, k) => {
    const [x, y] = (low() ? TRICK_LOW : TRICK)[st.size][rel(p.seat)];
    return h('div', { class: `slot ${d.trickWinner === p.seat ? 'win' : ''} ${fresh && k === d.trick.length - 1 ? 'new' : ''}`, style: `left:${x}%;top:${y}%` }, card(p.card));
  }));
}

function renderCenter(d) {
  const row = cs => h('div', { class: 'row' }, cs.map(c => card(c)));
  let out = [], small = false;
  if (d.phase === 'void') {
    out = [h('p', {}, d.voidReason.type === 'passe' ? 'Tout le monde passe. On redistribue.' : `${Name(d.voidReason.seat)} : petit sec ! Donne annulée, on redistribue.`)];
  } else if (d.phase === 'dog' && d.dog) small = true, out = [h('p', {}, 'Le chien'), row(d.dog)];
  else if (d.phase === 'done') out = [h('p', {}, d.result.made ? 'Contrat réussi' : 'Contrat chuté')];
  else if (d.phase === 'play' && !d.trick.length) {
    small = true;
    if (d.shownTrumps.length && d.trickNo === 1) out.push(h('p', {}, 'Atouts mis au chien'), row(d.shownTrumps));
  }
  if (d.phase === 'play' && d.trickNo === 1) {
    const p = d.poignees.at(-1);
    if (p?.cards && !d.trick.some(t => t.seat === p.seat)) { small = true; out = [h('p', {}, `${POIGNEE[p.level]} : ${nameOf(p.seat)}`), row(p.cards)]; }
  }
  $('center').className = small ? 'small' : '';
  $('center').replaceChildren(...out);
}

function renderActions(d) {
  const mine = d.turn === st.me, out = [];
  const say = (...t) => out.push(h('p', {}, ...t));
  const who = d.turn === null ? '' : st.seats[d.turn].name;
  const slam = () => h('label', {}, h('input', { type: 'checkbox', checked: chelem, onchange: e => { chelem = e.target.checked; } }), 'Annoncer le chelem');
  if (d.phase === 'bid') {
    if (mine) {
      say(h('strong', {}, 'À toi de parler'));
      BIDS.forEach((b, i) => { if (i === 0 || i > d.contract) out.push(h('button', { class: i ? '' : 'primary', onclick: () => act({ type: 'bid', bid: i }) }, b)); });
    } else say(`${who} réfléchit à son enchère…`);
  } else if (d.phase === 'call') {
    if (mine) {
      say(h('strong', {}, 'Appelle ton partenaire'));
      d.callable.forEach(c => out.push(h('button', { onclick: () => act({ type: 'call', card: c }) }, cardName(c).replace(/^./, x => x.toUpperCase()) + (d.hand.includes(c) ? ' (dans ta main)' : ''))));
    } else say(`${who} appelle un roi…`);
  } else if (d.phase === 'dog') {
    if (mine) {
      say(h('strong', {}, `Choisis ${d.dogSize} cartes à écarter`));
      out.push(slam(), h('button', { class: 'primary', disabled: picked.size !== d.dogSize, onclick: () => act({ type: 'discard', cards: [...picked], chelem }) }, `Mettre au chien (${picked.size}/${d.dogSize})`));
    } else say(`${who} fait son chien…`);
  } else if (d.phase === 'announce') {
    if (mine) { say(h('strong', {}, 'Le chien reste caché.')); out.push(slam(), h('button', { class: 'primary', onclick: () => act({ type: 'announce', chelem }) }, 'Commencer à jouer')); }
    else say(`${who} se prépare…`);
  } else if (d.phase === 'play') {
    if (mine) {
      say(h('strong', {}, 'À toi de jouer'), raised ? ` : touche encore ${cardName(raised)} pour confirmer` : '');
      d.poigneeOptions.forEach(l => out.push(h('button', { onclick: () => act({ type: 'poignee', level: l }) }, `Annoncer : ${POIGNEE[l].toLowerCase()}`)));
    } else say(`Au tour de ${who}`);
  } else if (d.phase === 'trickEnd') say(`Levée pour ${nameOf(d.trickWinner)}`);
  else if (d.phase === 'done') {
    out.push(h('button', { onclick: openScores }, 'Voir le détail'));
    if (st.seats[st.me].ready) say('On attend ', st.seats.filter(s => !s.bot && s.online && !s.ready).map(s => s.name).join(', '), '…');
    else out.push(h('button', { class: 'primary', onclick: () => send({ t: 'ready' }) }, 'Donne suivante'));
  }
  $('actions').replaceChildren(...out);
}

function onCard(c, touch) {
  const d = st.deal;
  if (d.turn !== st.me) return;
  if (d.phase === 'dog') {
    if (!d.discardable.includes(c)) return toast('Ni roi ni bout au chien, et pas d\'atout sauf obligation.');
    if (picked.has(c)) picked.delete(c);
    else if (picked.size < d.dogSize) picked.add(c);
    else return toast(`${d.dogSize} cartes, pas plus : retires-en une d'abord.`);
    render();
  } else if (d.phase === 'play') {
    if (!d.legal.includes(c)) return toast('Tu ne peux pas jouer cette carte : il faut fournir, couper ou monter.');
    // Au doigt, les cartes se chevauchent : le premier appui soulève, le second joue.
    if (touch && raised !== c) { raised = c; render(); return; }
    raised = null;
    act({ type: 'play', card: c });
  }
}

function renderHand(d) {
  const box = $('hand'), focus = document.activeElement?.dataset?.card;
  const cw = parseFloat(getComputedStyle($('probe')).width);
  const W = Math.min(box.clientWidth - 16, 1100);
  const n = d.hand.length;
  const step = k => Math.min(cw * .74, k > 1 ? (W - cw) / (k - 1) : 0);
  const rows = step(n) < 27 && n > 8 ? 2 : 1;
  const per = Math.ceil(n / rows), choosing = d.turn === st.me;
  const usable = d.phase === 'dog' ? d.discardable : d.phase === 'play' ? d.legal : null;
  const out = [];
  for (let r = 0; r < rows; r++) {
    const cs = d.hand.slice(r * per, (r + 1) * per), s = step(cs.length);
    out.push(h('div', { class: 'handrow', style: `width:${cw + s * (cs.length - 1)}px` }, cs.map((c, i) => {
      const e = card(c, {
        tag: 'button', 'data-card': c, style: `left:${i * s}px`,
        cls: `${choosing && usable && !usable.includes(c) ? 'dim' : ''} ${picked.has(c) || raised === c ? 'up' : ''}`,
        'aria-pressed': d.phase === 'dog' && choosing ? String(picked.has(c)) : null,
      });
      let touch = false;
      e.addEventListener('pointerup', ev => { touch = ev.pointerType === 'touch'; });
      e.addEventListener('click', () => { onCard(c, touch); touch = false; });
      return e;
    })));
  }
  box.replaceChildren(...(n ? out : [h('div', { class: 'handrow' })]));
  box.classList.toggle('live', choosing && !!usable);
  if (focus) box.querySelector(`[data-card="${focus}"]`)?.focus({ preventScroll: true });
}

/* ---------- scores, dernière levée, chat ---------- */
function renderScores() {
  const d = st.deal, r = d.result, out = [];
  if (r) {
    const gap = r.diff ? ` de ${r.diff}` : ' tout juste';
    out.push(h('h2', {}, `${BIDS[d.contract]} ${r.made ? 'réussie' : 'chutée'}${gap}`),
      h('p', {}, `L'attaque fait ${fr(r.points)} points avec ${r.bouts} bout${r.bouts > 1 ? 's' : ''}, il en fallait ${r.target}.`));
    const lines = [[`Contrat : (25 + ${r.diff}) × ${r.mult}`, r.contractPts], ['Petit au bout', r.petitPts], ['Poignée', r.poigneePts], ['Chelem', r.chelemPts]].filter((l, i) => !i || l[1]);
    out.push(h('table', {}, lines.map(([a, b]) => h('tr', {}, h('td', {}, a), h('td', {}, signed(b)))),
      h('tr', { class: 'total' }, h('td', {}, 'Valeur de la donne'), h('td', {}, signed(r.base)))));
  }
  out.push(h('h2', { style: r ? 'margin-top:1.4rem' : '' }, 'Feuille de marque'), h('div', { class: 'scroll' }, h('table', {},
    h('tr', {}, h('th', {}, 'Donne'), st.seats.map(s => h('th', {}, s.name))),
    st.history.map((x, k) => h('tr', {}, h('td', {}, `${k + 1}. ${BIDS[x.contract]}`), x.scores.map(v => h('td', {}, signed(v))))),
    h('tr', { class: 'total' }, h('td', {}, 'Total'), st.seats.map(s => h('td', {}, signed(s.total)))))));
  $('scoresBody').replaceChildren(...out);
}
function openScores() { renderScores(); if (!$('scores').open) $('scores').showModal(); $('scores').scrollTop = 0; }
$('btnScores').onclick = openScores;
$('btnLast').onclick = () => {
  const t = st.deal.lastTrick;
  if (!t) return toast('Aucune levée terminée pour le moment.');
  $('lastBody').replaceChildren(h('div', { class: 'row' }, t.plays.map(p => h('figure', { class: p.seat === t.winner ? 'won' : '' }, card(p.card), h('figcaption', {}, Name(p.seat))))));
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
    if (st?.deal && !confirm('Quitter la table ? Un robot prendra ta place et tes points.')) return;
    send({ t: 'leave' });
    store.set('seat:' + session.room, null);
    home(true);
  };
});

/* ---------- rendu général ---------- */
function render() {
  if (!st) return;
  const d = st.deal;
  if (!d) return renderLobby();
  show('game');
  if (d.phase !== 'dog') picked.clear();
  if (d.phase === 'bid') chelem = false;
  if (raised && !d.legal.includes(raised)) raised = null;
  renderContract(d); renderSeats(d); renderTrick(d); renderCenter(d); renderActions(d); renderHand(d); renderChat();
  if (d.phase === 'done' && lastPhase && lastPhase !== 'done') openScores();
  else if (d.phase !== 'done' && lastPhase === 'done') $('scores').close();
  else if ($('scores').open) renderScores();
  lastPhase = d.phase;
  document.title = d.turn === st.me ? 'À toi ! Tarot' : 'Tarot entre copains';
}
addEventListener('resize', render);

document.body.append(h('div', { id: 'probe', style: 'position:absolute;visibility:hidden;width:var(--cw)' }));
$('fan').append(...['H14', 'S13', 'T21', 'X', 'D12'].map((c, i) => card(c, { style: `transform:rotate(${(i - 2) * 11}deg)` })));
$('name').value = store.get('name') || '';
{
  const code = invited(), token = code && store.get('seat:' + code);
  if (token) session = { room: code, token };
  else home();
}
connect();
