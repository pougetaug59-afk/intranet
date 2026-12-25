'use strict';
const http = require('node:http');
const fs = require('node:fs');
const path = require('node:path');
const { randomInt, randomUUID } = require('node:crypto');
const { WebSocketServer } = require('ws');
const { Deal, RuleError } = require('./game');
const { decide } = require('./bot');

const PORT = process.env.PORT || 3000;
const SPEED = Number(process.env.SPEED || 1); // < 1 accélère les pauses (tests)
const BOT_MS = 900 * SPEED, TRICK_MS = 2000 * SPEED, VOID_MS = 4500 * SPEED;
const IDLE_MS = 3 * 3600e3;
const MAX_ROOMS = 500;
const BOT_NAMES = ['Gaston', 'Lucette', 'Marcel', 'Ginette', 'Raymond'];
const CODE_CHARS = 'ABCDEFGHJKLMNPQRSTUVWXYZ';

const FILES = {
  '/': ['index.html', 'text/html; charset=utf-8'],
  '/style.css': ['style.css', 'text/css; charset=utf-8'],
  '/client.js': ['client.js', 'text/javascript; charset=utf-8'],
  '/icon.svg': ['icon.svg', 'image/svg+xml'],
};

const server = http.createServer((req, res) => {
  const f = Object.hasOwn(FILES, req.url.split('?')[0]) && FILES[req.url.split('?')[0]];
  if (!f || (req.method !== 'GET' && req.method !== 'HEAD')) { res.writeHead(404).end('Introuvable'); return; }
  fs.readFile(path.join(__dirname, 'public', f[0]), (err, data) => {
    if (err) { res.writeHead(500).end(); return; }
    res.writeHead(200, { 'Content-Type': f[1], 'Cache-Control': 'no-cache', 'X-Content-Type-Options': 'nosniff' });
    res.end(data);
  });
});

const rooms = new Map();
const cleanText = (s, max) => (typeof s === 'string' ? s.replace(/[\p{C}\s]+/gu, ' ').trim().slice(0, max) : '');
const need = (ok, msg) => { if (!ok) throw new RuleError(msg); };

class Room {
  constructor(code, size) {
    this.code = code;
    this.size = size;
    this.seats = [];      // { token, name, bot, auto, ws, ready, total }
    this.deal = null;
    this.dealer = 0;
    this.history = [];
    this.chat = [];
    this.timer = null;
    this.touched = Date.now();
  }

  host() { return this.seats.findIndex(s => !s.bot && s.ws); }

  join(ws, name, token) {
    let i = token ? this.seats.findIndex(s => s.token === token) : -1;
    if (i === -1) {
      need(name, 'Choisis un prénom.');
      need(!this.seats.some(s => s.name.toLowerCase() === name.toLowerCase()), 'Ce prénom est déjà pris à cette table.');
      const fresh = { token: randomUUID(), name, bot: false, auto: false, ws: null, ready: false, total: 0 };
      if (!this.deal) {
        need(this.seats.length < this.size, 'La table est complète.');
        i = this.seats.push(fresh) - 1;
      } else {
        // Partie en cours : on prend la place (et les points) d'un robot.
        i = this.seats.findIndex(s => s.bot);
        need(i !== -1, 'La table est complète.');
        fresh.total = this.seats[i].total;
        this.seats[i] = fresh;
      }
      this.say(null, `${name} s'installe à la table.`);
    }
    const seat = this.seats[i];
    if (seat.ws && seat.ws !== ws) { seat.ws.room = null; send(seat.ws, { t: 'replaced' }); seat.ws.close(); }
    seat.ws = ws;
    seat.auto = false;
    ws.room = this;
    ws.seat = seat;
    send(ws, { t: 'joined', room: this.code, token: seat.token });
    this.update();
  }

  drop(ws) {
    if (ws.seat.ws === ws) ws.seat.ws = null;
    ws.room = null;
    this.update();
  }

  leave(ws) {
    const seat = ws.seat, i = this.seats.indexOf(seat);
    ws.room = null;
    if (!this.deal) this.seats.splice(i, 1);
    else this.seats[i] = this.makeBot(seat.total);
    this.say(null, `${seat.name} quitte la table.`);
    this.update();
  }

  makeBot(total = 0) {
    const name = BOT_NAMES.find(n => !this.seats.some(s => s.name === n));
    return { token: null, name, bot: true, auto: false, ws: null, ready: false, total };
  }

  say(seat, text) {
    this.chat.push({ from: seat ? seat.name : null, text });
    if (this.chat.length > 60) this.chat.shift();
  }

  handle(ws, m) {
    const seat = ws.seat, i = this.seats.indexOf(seat);
    this.touched = Date.now();
    switch (m.t) {
      case 'act':
        need(this.deal, "La partie n'a pas commencé.");
        this.deal.act(i, m.a);
        break;
      case 'size':
        need(!this.deal && i === this.host(), "Seul l'hôte peut changer ça.");
        need([3, 4, 5].includes(m.size) && m.size >= this.seats.length, 'Il y a déjà trop de monde à table.');
        this.size = m.size;
        break;
      case 'start':
        need(!this.deal && i === this.host(), "Seul l'hôte peut lancer la partie.");
        while (this.seats.length < this.size) this.seats.push(this.makeBot());
        this.dealer = randomInt(this.size);
        this.deal = new Deal(this.size, this.dealer);
        break;
      case 'ready':
        need(this.deal?.phase === 'done', "La donne n'est pas finie.");
        seat.ready = true;
        break;
      case 'auto': {
        const s = this.seats[m.seat];
        need(this.deal && s && !s.bot && !s.ws, 'Ce joueur est présent.');
        s.auto = true;
        this.say(null, `Un robot joue pour ${s.name} en attendant son retour.`);
        break;
      }
      case 'chat': {
        const text = cleanText(m.text, 200);
        if (text) this.say(seat, text);
        break;
      }
      case 'leave': this.leave(ws); return;
      default: return;
    }
    this.update();
  }

  nextDeal() {
    this.dealer = (this.dealer + 1) % this.size;
    this.seats.forEach(s => { s.ready = false; });
    this.deal = new Deal(this.size, this.dealer);
  }

  // Fait avancer ce qui dépend du serveur, puis envoie à chacun sa propre vue.
  update() {
    const d = this.deal;
    if (d?.phase === 'done') {
      if (!d.recorded) {
        d.recorded = true;
        d.result.scores.forEach((x, i) => { this.seats[i].total += x; });
        this.history.push({ taker: d.taker, contract: d.contract, made: d.result.made, scores: d.result.scores });
      }
      const here = this.seats.filter(s => s.ws);
      if (here.length && here.every(s => s.ready)) this.nextDeal();
    }
    this.schedule();
    this.broadcast();
  }

  schedule() {
    clearTimeout(this.timer);
    const d = this.deal;
    // Personne n'est connecté : la partie se met en pause.
    if (!d || !this.seats.some(s => s.ws)) return;
    const later = (ms, fn) => { this.timer = setTimeout(() => { fn(); this.update(); }, ms); };
    if (d.phase === 'trickEnd') later(TRICK_MS, () => d.collect());
    else if (d.phase === 'void') later(VOID_MS, () => this.nextDeal());
    else if (d.turn !== null) {
      const s = this.seats[d.turn];
      if (s.bot || s.auto) later(BOT_MS, () => d.act(d.turn, decide(d, d.turn)));
    }
  }

  broadcast() {
    const host = this.host();
    const seats = this.seats.map(s => ({ name: s.name, bot: s.bot, auto: s.auto, online: s.bot || !!s.ws, ready: s.ready, total: s.total }));
    this.seats.forEach((s, me) => {
      if (s.ws) send(s.ws, { t: 'state', room: this.code, size: this.size, me, host, seats, history: this.history, chat: this.chat, deal: this.deal && this.deal.view(me) });
    });
  }
}

const send = (ws, m) => { if (ws.readyState === 1) ws.send(JSON.stringify(m)); };

function newRoom(size) {
  need(rooms.size < MAX_ROOMS, 'Trop de tables ouvertes, réessaie plus tard.');
  let code;
  do code = Array.from({ length: 5 }, () => CODE_CHARS[randomInt(CODE_CHARS.length)]).join(''); while (rooms.has(code));
  const r = new Room(code, size);
  rooms.set(code, r);
  return r;
}

function onMessage(ws, m) {
  if (m.t === 'ping') return;
  if (m.t === 'create' || m.t === 'join') {
    need(!ws.room, 'Tu es déjà à une table.');
    const name = cleanText(m.name, 14);
    if (m.t === 'create') {
      need(name, 'Choisis un prénom.');
      newRoom([3, 4, 5].includes(m.size) ? m.size : 4).join(ws, name);
      return;
    }
    const room = rooms.get(String(m.room).toUpperCase());
    if (!room) { send(ws, { t: 'gone', msg: "Cette table n'existe pas (ou plus)." }); return; }
    room.join(ws, name, typeof m.token === 'string' ? m.token : null);
    return;
  }
  if (ws.room) ws.room.handle(ws, m);
}

const wss = new WebSocketServer({ server, maxPayload: 4096 });
wss.on('connection', ws => {
  ws.alive = true;
  ws.room = null;
  ws.budget = 40; // messages permis par 5 s
  ws.on('pong', () => { ws.alive = true; });
  ws.on('error', () => {});
  ws.on('close', () => { if (ws.room) ws.room.drop(ws); });
  ws.on('message', raw => {
    ws.alive = true;
    if (--ws.budget < 0) return;
    let m;
    try { m = JSON.parse(raw); } catch { return; }
    if (!m || typeof m !== 'object') return;
    try { onMessage(ws, m); } catch (e) {
      if (!(e instanceof RuleError)) console.error(e);
      send(ws, { t: 'error', msg: e instanceof RuleError ? e.message : 'Erreur du serveur.' });
    }
  });
});

setInterval(() => wss.clients.forEach(ws => { ws.budget = 40; }), 5000).unref();
setInterval(() => wss.clients.forEach(ws => {
  if (!ws.alive) { ws.terminate(); return; }
  ws.alive = false;
  ws.ping();
}), 20000).unref();
setInterval(() => {
  for (const [code, r] of rooms) {
    if (!r.seats.some(s => s.ws) && Date.now() - r.touched > IDLE_MS) { clearTimeout(r.timer); rooms.delete(code); }
  }
}, 600e3).unref();

server.listen(PORT, () => console.log(`Tarot prêt : http://localhost:${PORT}`));
