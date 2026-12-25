'use strict';
// Règles, sans réseau ni minuteur. Un Round = un tour : on distribue `size` atouts à chacun,
// on annonce, on joue. Cartes : 1 à 21, et 'X' pour le joker (0 ou 22, au choix de son propriétaire).
const { randomInt } = require('node:crypto');

const SUITS = ['H', 'S', 'D', 'C']; // les points de chaque siège : cœur, pique, carreau, trèfle
const LIVES = 14;                   // du roi à l'as

const fullDeck = () => ['X', ...Array.from({ length: 21 }, (_, i) => i + 1)];

function shuffled(deck) {
  const d = deck.slice();
  for (let i = d.length - 1; i > 0; i--) {
    const j = randomInt(i + 1);
    [d[i], d[j]] = [d[j], d[i]];
  }
  return d;
}

// 5, 4, 3, 2 (puis 1 si l'option est active), et on recommence.
const roundSize = (index, withOne) => (withOne ? [5, 4, 3, 2, 1] : [5, 4, 3, 2])[index % (withOne ? 5 : 4)];

const winningPlay = trick => trick.reduce((a, b) => (b.value > a.value ? b : a));

class RuleError extends Error {}
const must = (ok, msg) => { if (!ok) throw new RuleError(msg); };

class Round {
  constructor(n, dealer, size, deck = shuffled(fullDeck())) {
    this.n = n;
    this.dealer = dealer;
    this.size = size;
    this.blind = size === 1; // on voit la carte des autres, pas la sienne
    // On distribue une par une par le dessus du paquet, en commençant après le donneur.
    this.hands = Array.from({ length: n }, () => []);
    for (let i = 0; i < n * size; i++) this.hands[(dealer + 1 + i) % n].push(deck[i]);
    this.hands.forEach(h => h.sort((a, b) => (a === 'X' ? 1 : b === 'X' ? -1 : a - b)));
    this.rest = deck.slice(n * size); // non distribuées
    this.piles = Array.from({ length: n }, () => []); // plis gagnés par chacun
    this.phase = 'bid'; // bid → play ⇄ trickEnd → done ; 'value' : joker retourné au tour à une carte
    this.turn = (dealer + 1) % n;
    this.bids = Array(n).fill(null);
    this.won = Array(n).fill(0);
    this.trick = [];
    this.lastTrick = null;
    this.trickNo = 1;
    this.lost = null;
  }

  act(seat, a) {
    must(seat === this.turn, "Ce n'est pas à toi de jouer.");
    if (a?.type === 'bid' && this.phase === 'bid') this._bid(seat, a.bid);
    else if (a?.type === 'play' && this.phase === 'play') this._play(seat, a.card, a.value);
    else if (a?.type === 'value' && this.phase === 'value') this._value(seat, a.value);
    else throw new RuleError('Action impossible maintenant.');
  }

  // Le dernier à parler ne peut pas amener le total des annonces au nombre de cartes.
  forbiddenBid() {
    if (this.phase !== 'bid' || this.bids.filter(b => b === null).length !== 1) return null;
    const left = this.size - this.bids.reduce((a, b) => a + b, 0);
    return left >= 0 ? left : null;
  }

  _bid(seat, bid) {
    must(Number.isInteger(bid) && bid >= 0 && bid <= this.size, 'Annonce impossible.');
    must(bid !== this.forbiddenBid(), `Le total des annonces ne peut pas faire ${this.size}.`);
    this.bids[seat] = bid;
    this.turn = (seat + 1) % this.n;
    if (this.bids.includes(null)) return;
    if (!this.blind) { this.phase = 'play'; return; }
    // Une seule carte : tout le monde retourne la sienne en même temps.
    for (let i = 0; i < this.n; i++) {
      const s = (this.turn + i) % this.n, card = this.hands[s][0];
      this.trick.push({ seat: s, card, value: card === 'X' ? null : card });
      this.hands[s] = [];
    }
    const joker = this.trick.find(p => p.card === 'X');
    this.phase = joker ? 'value' : 'trickEnd';
    this.turn = joker ? joker.seat : null;
  }

  _value(seat, value) {
    must(value === 0 || value === 22, 'Le joker vaut 0 ou 22.');
    this.trick.find(p => p.card === 'X').value = value;
    this.phase = 'trickEnd';
    this.turn = null;
  }

  _play(seat, card, value) {
    must(this.hands[seat].includes(card), "Tu n'as pas cette carte.");
    if (card === 'X') must(value === 0 || value === 22, 'Le joker vaut 0 ou 22.');
    this.hands[seat] = this.hands[seat].filter(c => c !== card);
    this.trick.push({ seat, card, value: card === 'X' ? value : card });
    this.turn = (seat + 1) % this.n;
    if (this.trick.length === this.n) { this.phase = 'trickEnd'; this.turn = null; }
  }

  collect() {
    must(this.phase === 'trickEnd', 'Le pli est en cours.');
    const winner = winningPlay(this.trick).seat;
    this.won[winner]++;
    this.piles[winner].push(...this.trick.map(p => p.card));
    this.lastTrick = { plays: this.trick, winner };
    this.trick = [];
    if (this.trickNo === this.size) {
      this.phase = 'done';
      // Un point perdu par pli d'écart avec l'annonce.
      this.lost = this.bids.map((b, i) => Math.abs(b - this.won[i]));
    } else {
      this.trickNo++;
      this.phase = 'play';
      this.turn = winner;
    }
  }

  // Paquet du tour suivant : on ne mélange pas. Les tas de chacun passent sous
  // les cartes restantes, en les ramassant à partir du joueur après le donneur.
  nextDeck() {
    must(this.phase === 'done', "Le tour n'est pas fini.");
    return [...this.rest, ...this.piles.flatMap((_, i) => this.piles[(this.dealer + 1 + i) % this.n])];
  }

  // Ce que `seat` a le droit de voir, et rien d'autre.
  view(seat) {
    const hidden = this.blind && this.phase === 'bid';
    return {
      phase: this.phase, n: this.n, size: this.size, dealer: this.dealer, turn: this.turn, blind: this.blind,
      bids: this.bids, won: this.won, lost: this.lost, trickNo: this.trickNo,
      trick: this.trick, trickWinner: this.phase === 'trickEnd' ? winningPlay(this.trick).seat : null,
      lastTrick: this.lastTrick,
      hand: hidden ? [] : this.hands[seat],
      others: hidden ? this.hands.map((h, i) => (i === seat ? null : h[0])) : null,
      forbidden: this.turn === seat ? this.forbiddenBid() : null,
    };
  }
}

module.exports = { Round, RuleError, SUITS, LIVES, fullDeck, roundSize, winningPlay };
