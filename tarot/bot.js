'use strict';
// Robot remplaçant. Il ne raisonne que sur round.view(seat) : il ne voit pas plus qu'un joueur.
const { winningPlay } = require('./game');

function chooseBid(v) {
  let expected;
  if (v.blind) {
    const seen = v.others.filter(c => c !== null);
    const best = Math.max(...seen.map(c => (c === 'X' ? 22 : c)));
    const unseen = ['X', ...Array.from({ length: 21 }, (_, i) => i + 1)].filter(c => !seen.includes(c));
    expected = unseen.filter(c => (c === 'X' ? 22 : c) > best).length / unseen.length;
  } else {
    expected = v.hand.reduce((s, c) => s + (c === 'X' ? 0.9 : ((c - 1) / 21) ** (v.n - 1)), 0);
  }
  const options = Array.from({ length: v.size + 1 }, (_, i) => i).filter(b => b !== v.forbidden);
  return options.sort((a, b) => Math.abs(a - expected) - Math.abs(b - expected))[0];
}

function choosePlay(v, seat) {
  const options = v.hand.flatMap(c => (c === 'X' ? [{ card: 'X', value: 0 }, { card: 'X', value: 22 }] : [{ card: c, value: c }]))
    .sort((a, b) => a.value - b.value);
  const wins = options.filter(o => winningPlay([...v.trick, { seat, ...o }]).seat === seat);
  const loses = options.filter(o => !wins.includes(o));
  const isLast = v.trick.length === v.n - 1;
  if (v.won[seat] < v.bids[seat]) {
    if (wins.length) return isLast ? wins[0] : wins.at(-1);
    return loses.find(o => o.card !== 'X') || loses[0];
  }
  if (loses.length) return loses.at(-1); // on se défausse de sa plus grosse carte perdante
  return isLast ? wins.at(-1) : wins[0];
}

function decide(round, seat) {
  const v = round.view(seat);
  if (v.phase === 'bid') return { type: 'bid', bid: chooseBid(v) };
  if (v.phase === 'value') return { type: 'value', value: v.bids[seat] ? 22 : 0 };
  return { type: 'play', ...choosePlay(v, seat) };
}

module.exports = { decide };
