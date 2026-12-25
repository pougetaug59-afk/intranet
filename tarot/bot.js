'use strict';
// Robot remplaçant. Il ne raisonne que sur deal.view(seat) : il ne voit pas plus qu'un joueur.
const { SUITS, suitOf, rankOf, isTrump, isBout, halfPoints, winningPlay, ledSuit } = require('./game');

function strength(hand) {
  const trumps = hand.filter(isTrump);
  let s = trumps.length * 2 + trumps.filter(c => rankOf(c) > 15).length * 2;
  if (hand.includes('T21')) s += 10;
  if (hand.includes('X')) s += 8;
  if (hand.includes('T1')) s += trumps.length > 6 ? 9 : trumps.length > 5 ? 7 : trumps.length > 4 ? 5 : 0;
  for (const q of SUITS) {
    const has = r => hand.includes(q + r);
    s += has(14) && has(13) ? 10 : has(14) ? 6 : has(13) ? 3 : 0;
    s += (has(12) ? 2 : 0) + (has(11) ? 1 : 0);
    const len = hand.filter(c => suitOf(c) === q).length;
    if (len >= 5) s += (len - 4) * 2;
  }
  return s;
}

const cost = c => (c === 'T1' ? 20 : halfPoints(c)) * 100 + (isTrump(c) ? 50 : 0) + rankOf(c);
const cheapest = cs => cs.slice().sort((a, b) => cost(a) - cost(b))[0];
const richest = cs => cs.slice().sort((a, b) => cost(b) - cost(a))[0];

function choosePlay(v, seat) {
  const cards = v.legal;
  if (cards.length === 1) return cards[0];
  if (cards.includes('X') && v.hand.length === 2) return 'X'; // sinon elle serait perdue à la dernière
  const opts = cards.filter(c => c !== 'X');
  const attack = seat === v.taker || v.iAmPartner;
  const ally = s => {
    if (attack) return s === v.taker || s === v.partner;
    return s !== v.taker && s !== v.partner;
  };

  if (!ledSuit(v.trick)) {
    const trumps = opts.filter(c => isTrump(c) && !isBout(c));
    if (attack && trumps.length >= 5) return richest(trumps);
    const plain = opts.filter(c => !isTrump(c));
    if (!plain.length) return trumps.length ? cheapest(trumps) : cheapest(opts);
    const len = s => plain.filter(c => suitOf(c) === s).length;
    const suits = SUITS.filter(len).sort((a, b) => len(b) - len(a));
    const best = plain.filter(c => suitOf(c) === suits[0]);
    return best.find(c => rankOf(c) === 14) || cheapest(best);
  }

  const wins = opts.filter(c => winningPlay(v.trick.concat({ seat, card: c })).seat === seat);
  const isLast = v.trick.length === v.n - 1;
  const partnerWins = ally(winningPlay(v.trick).seat);
  if (partnerWins && isLast) return richest(opts);
  if (wins.length) {
    const plain = wins.filter(c => !isTrump(c));
    if (isLast) return plain.length ? richest(plain) : wins.includes('T1') ? 'T1' : cheapest(wins);
    const king = plain.find(c => rankOf(c) === 14);
    if (king) return king;
    const trumps = wins.filter(c => isTrump(c) && c !== 'T1');
    if (trumps.length) return cheapest(trumps);
  }
  const low = cheapest(opts);
  return cards.includes('X') && halfPoints(low) >= 5 ? 'X' : low;
}

function decide(deal, seat) {
  const v = deal.view(seat);
  if (v.phase === 'bid') {
    const s = strength(v.hand) * 18 / v.hand.length;
    const want = s >= 81 ? 4 : s >= 71 ? 3 : s >= 56 ? 2 : s >= 40 ? 1 : 0;
    return { type: 'bid', bid: want > v.contract ? want : 0 };
  }
  if (v.phase === 'call') {
    const len = c => v.hand.filter(x => suitOf(x) === suitOf(c)).length;
    const free = v.callable.filter(c => !v.hand.includes(c)).sort((a, b) => len(b) - len(a));
    return { type: 'call', card: free[0] || v.callable[0] };
  }
  if (v.phase === 'dog') {
    const len = c => v.hand.filter(x => suitOf(x) === suitOf(c)).length;
    const cards = v.discardable.slice().sort((a, b) =>
      isTrump(a) - isTrump(b) || len(a) - len(b) || cost(b) - cost(a)).slice(0, v.dogSize);
    return { type: 'discard', cards };
  }
  if (v.phase === 'announce') return { type: 'announce' };
  if (v.poigneeOptions.length) return { type: 'poignee', level: v.poigneeOptions.at(-1) };
  return { type: 'play', card: choosePlay(v, seat) };
}

module.exports = { decide, strength };
