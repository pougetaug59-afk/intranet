'use strict';
// Moteur de règles : une instance de Deal = une donne. Aucun réseau, aucun minuteur ici.
// Cartes : 'S1'..'S14' (pique), 'H' cœur, 'D' carreau, 'C' trèfle (11 V, 12 C, 13 D, 14 R),
// 'T1'..'T21' atouts, 'X' Excuse. Les points sont comptés en demi-points entiers.
const { randomInt } = require('node:crypto');

const SUITS = ['H', 'S', 'D', 'C'];
const BIDS = ['passe', 'petite', 'garde', 'garde-sans', 'garde-contre'];
const MULT = [0, 1, 2, 4, 6];
const SETUP = {
  3: { hand: 24, dog: 6, poignees: [13, 15, 18] },
  4: { hand: 18, dog: 6, poignees: [10, 13, 15] },
  5: { hand: 15, dog: 3, poignees: [8, 10, 13] },
};
const POIGNEE_PTS = [20, 30, 40];
const TARGET = [56, 51, 41, 36];

const suitOf = c => c[0];
const rankOf = c => (c === 'X' ? 0 : Number(c.slice(1)));
const isBout = c => c === 'X' || c === 'T1' || c === 'T21';
const isTrump = c => suitOf(c) === 'T';

function halfPoints(c) {
  if (isBout(c)) return 9;
  if (isTrump(c)) return 1;
  return { 14: 9, 13: 7, 12: 5, 11: 3 }[rankOf(c)] || 1;
}

function fullDeck() {
  const d = ['X'];
  for (const s of SUITS) for (let r = 1; r <= 14; r++) d.push(s + r);
  for (let r = 1; r <= 21; r++) d.push('T' + r);
  return d;
}

function shuffled(deck) {
  const d = deck.slice();
  for (let i = d.length - 1; i > 0; i--) {
    const j = randomInt(i + 1);
    [d[i], d[j]] = [d[j], d[i]];
  }
  return d;
}

const ORDER = { H: 0, S: 1, D: 2, C: 3, T: 4, X: 5 };
const sortHand = h => h.sort((a, b) => ORDER[suitOf(a)] - ORDER[suitOf(b)] || rankOf(a) - rankOf(b));

// Couleur demandée : celle de la première carte autre que l'Excuse.
function ledSuit(trick) {
  const p = trick.find(p => p.card !== 'X');
  return p ? suitOf(p.card) : null;
}

function winningPlay(trick) {
  let best = null;
  for (const p of trick) {
    if (p.card === 'X') continue;
    const s = suitOf(p.card);
    if (!best) best = p;
    else if (s === suitOf(best.card) ? rankOf(p.card) > rankOf(best.card) : s === 'T') best = p;
  }
  return best;
}

function legalPlays(hand, trick) {
  const led = ledSuit(trick);
  if (!led) return hand.slice();
  const excuse = hand.filter(c => c === 'X');
  if (led !== 'T') {
    const same = hand.filter(c => suitOf(c) === led);
    if (same.length) return same.concat(excuse);
  }
  const trumps = hand.filter(isTrump);
  if (!trumps.length) return hand.slice();
  const top = Math.max(0, ...trick.filter(p => isTrump(p.card)).map(p => rankOf(p.card)));
  const over = trumps.filter(c => rankOf(c) > top);
  return (over.length ? over : trumps).concat(excuse);
}

// Cartes que le preneur peut écarter : ni roi, ni bout ; atouts seulement si on ne peut pas faire autrement.
function discardable(hand, n) {
  const plain = hand.filter(c => c !== 'X' && !isTrump(c) && rankOf(c) !== 14);
  if (plain.length >= n) return { cards: plain, forced: [] };
  const trumps = hand.filter(c => isTrump(c) && !isBout(c));
  return { cards: plain.concat(trumps), forced: plain };
}

class RuleError extends Error {}
const must = (ok, msg) => { if (!ok) throw new RuleError(msg); };

class Deal {
  constructor(n, dealer, deck = shuffled(fullDeck())) {
    this.n = n;
    this.dealer = dealer;
    this.setup = SETUP[n];
    const h = this.setup.hand;
    this.hands = Array.from({ length: n }, (_, i) => sortHand(deck.slice(i * h, (i + 1) * h)));
    this.dog = sortHand(deck.slice(n * h));
    this.phase = 'bid';
    this.turn = (dealer + 1) % n;
    this.bids = Array(n).fill(null);
    this.contract = 0;
    this.taker = null;
    this.called = null;
    this.partner = null;
    this.partnerKnown = false;
    this.dogVisible = false;
    this.discard = [];
    this.shownTrumps = [];
    this.chelem = false;
    this.poignees = [];
    this.trick = [];
    this.tricks = [];
    this.result = null;
    this.voidReason = null;
    const petitSec = this.hands.findIndex(x => x.includes('T1') && !x.includes('X') && x.filter(isTrump).length === 1);
    if (petitSec >= 0) {
      this.phase = 'void';
      this.turn = null;
      this.voidReason = { type: 'petit-sec', seat: petitSec };
    }
  }

  act(seat, a) {
    must(seat === this.turn, "Ce n'est pas à toi de jouer.");
    const allowed = { bid: 'bid', call: 'call', discard: 'dog', announce: 'announce', play: 'play', poignee: 'play' };
    must(a && Object.hasOwn(allowed, a.type) && allowed[a.type] === this.phase, 'Action impossible maintenant.');
    this['_' + a.type](seat, a);
  }

  _bid(seat, { bid }) {
    must(Number.isInteger(bid) && bid >= 0 && bid <= 4, 'Enchère inconnue.');
    must(bid === 0 || bid > this.contract, 'Il faut enchérir plus haut.');
    this.bids[seat] = bid;
    if (bid) { this.contract = bid; this.taker = seat; }
    this.turn = (seat + 1) % this.n;
    if (bid === 4 || this.bids.every(b => b !== null)) this._endBids();
  }

  _endBids() {
    if (this.taker === null) {
      this.phase = 'void';
      this.turn = null;
      this.voidReason = { type: 'passe' };
      return;
    }
    this.turn = this.taker;
    if (this.n === 5) this.phase = 'call';
    else this._openDog();
  }

  // On appelle un roi ; une dame si on a les quatre rois, etc.
  callable() {
    const h = this.hands[this.taker];
    let r = 14;
    while (r > 11 && SUITS.every(s => h.includes(s + r))) r--;
    return SUITS.map(s => s + r);
  }

  _call(seat, { card }) {
    must(this.callable().includes(card), 'Tu ne peux pas appeler cette carte.');
    this.called = card;
    const p = this.hands.findIndex(h => h.includes(card));
    this.partner = p === -1 || p === this.taker ? null : p;
    this._openDog();
  }

  _openDog() {
    if (this.contract <= 2) {
      this.dogVisible = true;
      this.hands[this.taker] = sortHand(this.hands[this.taker].concat(this.dog));
      this.phase = 'dog';
    } else this.phase = 'announce';
  }

  _discard(seat, { cards, chelem }) {
    const n = this.setup.dog;
    must(Array.isArray(cards) && cards.length === n && new Set(cards).size === n, `Il faut écarter ${n} cartes.`);
    const ok = discardable(this.hands[seat], n);
    must(cards.every(c => ok.cards.includes(c)), 'Ni roi, ni bout au chien (et un atout seulement si tu y es obligé).');
    must(ok.forced.every(c => cards.includes(c)), "Écarte d'abord toutes les cartes de couleur possibles.");
    this.discard = cards.slice();
    this.shownTrumps = cards.filter(isTrump);
    this.hands[seat] = this.hands[seat].filter(c => !cards.includes(c));
    this._startPlay(chelem);
  }

  _announce(seat, { chelem }) { this._startPlay(chelem); }

  _startPlay(chelem) {
    this.chelem = chelem === true;
    this.phase = 'play';
    this.turn = this.chelem ? this.taker : (this.dealer + 1) % this.n;
  }

  poigneeOptions(seat) {
    if (this.phase !== 'play' || this.tricks.length || this.turn !== seat) return [];
    if (this.poignees.some(p => p.seat === seat)) return [];
    const k = this.hands[seat].filter(c => isTrump(c) || c === 'X').length;
    return [0, 1, 2].filter(l => k >= this.setup.poignees[l]);
  }

  _poignee(seat, { level }) {
    must(this.poigneeOptions(seat).includes(level), 'Tu ne peux pas annoncer cette poignée.');
    // L'Excuse n'est montrée que si elle est nécessaire pour atteindre le compte.
    const pool = this.hands[seat].filter(isTrump).sort((a, b) => rankOf(b) - rankOf(a));
    if (this.hands[seat].includes('X')) pool.push('X');
    this.poignees.push({ seat, level, cards: sortHand(pool.slice(0, this.setup.poignees[level])) });
  }

  legal(seat) {
    if (this.phase !== 'play' || this.turn !== seat) return [];
    const hand = this.hands[seat];
    // À 5, on n'entame pas la première levée dans la couleur appelée, sauf avec la carte appelée.
    if (this.called && !this.tricks.length && !this.trick.length) {
      const s = suitOf(this.called);
      const ok = hand.filter(c => suitOf(c) !== s || c === this.called);
      if (ok.length) return ok;
    }
    return legalPlays(hand, this.trick);
  }

  _play(seat, { card }) {
    must(this.hands[seat].includes(card), "Tu n'as pas cette carte.");
    must(this.legal(seat).includes(card), 'Carte interdite : il faut fournir, couper ou monter.');
    this.hands[seat] = this.hands[seat].filter(c => c !== card);
    this.trick.push({ seat, card });
    if (card === this.called) this.partnerKnown = true;
    if (this.trick.length < this.n) { this.turn = (seat + 1) % this.n; return; }
    this.phase = 'trickEnd';
    this.turn = null;
  }

  isAttack(seat) { return seat === this.taker || seat === this.partner; }

  trickWinner() {
    const lead = this.trick[0];
    // Chelem : l'Excuse entamée à la dernière levée la remporte si son camp a fait toutes les autres.
    if (lead.card === 'X' && this.tricks.length === this.setup.hand - 1 &&
        this.tricks.every(t => this.isAttack(t.winner) === this.isAttack(lead.seat))) return lead.seat;
    return winningPlay(this.trick).seat;
  }

  collect() {
    must(this.phase === 'trickEnd', 'La levée est en cours.');
    const winner = this.trickWinner();
    this.tricks.push({ plays: this.trick, winner });
    this.trick = [];
    if (this.tricks.length === this.setup.hand) { this.phase = 'done'; this.result = this._score(); }
    else { this.phase = 'play'; this.turn = winner; }
  }

  _score() {
    const last = this.tricks.length - 1;
    let half = 0, bouts = 0;
    const add = (c, attack) => { if (attack) { half += halfPoints(c); if (isBout(c)) bouts++; } };
    this.tricks.forEach((t, i) => {
      const won = this.isAttack(t.winner);
      for (const { seat, card } of t.plays) {
        if (card === 'X' && i !== last && this.isAttack(seat) !== won) {
          // L'Excuse reste à son camp, qui rend une petite carte (un demi-point).
          add(card, this.isAttack(seat));
          half += won ? 1 : -1;
        } else add(card, won);
      }
    });
    if (this.contract <= 2) this.discard.forEach(c => add(c, true));
    if (this.contract === 3) this.dog.forEach(c => add(c, true));

    const target = TARGET[bouts];
    const delta = half - target * 2;
    const made = delta >= 0;
    const sign = made ? 1 : -1;
    const diff = Math.ceil(Math.abs(delta) / 2);
    const mult = MULT[this.contract];

    const attackTricks = this.tricks.filter(t => this.isAttack(t.winner)).length;
    const slam = attackTricks === this.tricks.length ? 1 : attackTricks === 0 ? -1 : 0;

    // Petit au bout ; avancé d'une levée quand l'Excuse conclut un chelem.
    const lastTrick = this.tricks[last];
    const excuseEnds = slam !== 0 && lastTrick.plays[0].card === 'X';
    const bout = t => t.plays.some(p => p.card === 'T1');
    const petitTrick = bout(lastTrick) ? lastTrick : excuseEnds && bout(this.tricks[last - 1]) ? this.tricks[last - 1] : null;
    const petit = petitTrick ? (this.isAttack(petitTrick.winner) ? 1 : -1) : 0;

    const contractPts = sign * (25 + diff) * mult;
    const petitPts = petit * 10 * mult;
    const poigneePts = sign * this.poignees.reduce((a, p) => a + POIGNEE_PTS[p.level], 0);
    let chelemPts = 0;
    if (slam === 1) chelemPts = this.chelem ? 400 : 200;
    else if (this.chelem) chelemPts = -200;
    if (slam === -1) chelemPts -= 200;
    const base = contractPts + petitPts + poigneePts + chelemPts;

    const defenders = this.n - 1 - (this.partner === null ? 0 : 1);
    const scores = Array.from({ length: this.n }, (_, i) => {
      if (i === this.taker) return base * (defenders - (this.partner === null ? 0 : 1));
      return i === this.partner ? base : -base;
    });
    return { points: half / 2, bouts, target, made, diff, mult, contractPts, petitPts, poigneePts, chelemPts, base, scores };
  }

  // Ce que `seat` a le droit de voir, et rien d'autre.
  view(seat) {
    const done = this.phase === 'done';
    const mine = this.turn === seat;
    const last = this.tricks[this.tricks.length - 1];
    const v = {
      phase: this.phase, n: this.n, dealer: this.dealer, turn: this.turn, bids: this.bids,
      contract: this.contract, taker: this.taker, called: this.called,
      partner: done || this.partnerKnown ? this.partner : null,
      iAmPartner: this.partner === seat,
      chelem: this.chelem, shownTrumps: this.shownTrumps, dogSize: this.setup.dog,
      dog: done || (this.dogVisible && !this.tricks.length) ? this.dog : null,
      trick: this.trick, trickWinner: this.phase === 'trickEnd' ? this.trickWinner() : null,
      lastTrick: last || null, trickNo: this.tricks.length + 1, handSize: this.setup.hand,
      counts: this.hands.map(h => h.length),
      won: this.hands.map((_, i) => this.tricks.filter(t => t.winner === i).length),
      // Les cartes d'une poignée ne sont montrées que pendant la première levée.
      poignees: this.poignees.map(p => ({ seat: p.seat, level: p.level, cards: this.tricks.length ? null : p.cards })),
      voidReason: this.voidReason, result: this.result,
      hand: this.hands[seat], legal: this.legal(seat), poigneeOptions: this.poigneeOptions(seat),
    };
    if (mine && this.phase === 'call') v.callable = this.callable();
    if (mine && this.phase === 'dog') v.discardable = discardable(this.hands[seat], this.setup.dog).cards;
    return v;
  }
}

module.exports = { Deal, RuleError, SUITS, BIDS, SETUP, suitOf, rankOf, isBout, isTrump, halfPoints, fullDeck, legalPlays, winningPlay, ledSuit, discardable };
