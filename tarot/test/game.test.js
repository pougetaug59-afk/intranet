'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { Round, fullDeck, roundSize, winningPlay } = require('../game');
const { decide } = require('../bot');

const deckWith = first => [...first, ...fullDeck().filter(c => !first.includes(c))];
const bids = (r, list) => list.forEach(b => r.act(r.turn, { type: 'bid', bid: b }));

test('22 atouts ; tours 5 4 3 2 1 puis on recommence, le 1 est en option', () => {
  assert.equal(new Set(fullDeck()).size, 22);
  assert.deepEqual([0, 1, 2, 3, 4, 5].map(i => roundSize(i, true)), [5, 4, 3, 2, 1, 5]);
  assert.deepEqual([0, 1, 2, 3, 4, 5].map(i => roundSize(i, false)), [5, 4, 3, 2, 5, 4]);
});

test('le total des annonces ne peut pas être égal au nombre de cartes', () => {
  const r = new Round(4, 0, 5);
  bids(r, [1, 1, 1]);
  assert.equal(r.turn, 0, 'le donneur parle en dernier');
  assert.equal(r.view(0).forbidden, 2);
  assert.throws(() => r.act(0, { type: 'bid', bid: 2 }), /total/);
  r.act(0, { type: 'bid', bid: 3 });
  assert.equal(r.phase, 'play');
  assert.equal(r.turn, 1);
});

test('total déjà dépassé : le dernier annonce ce qu\'il veut', () => {
  const r = new Round(3, 0, 2);
  bids(r, [2, 2]);
  assert.equal(r.forbiddenBid(), null);
  bids(r, [0]);
  assert.equal(r.phase, 'play');
});

test('joker : 22 bat le 21, 0 perd contre le 1, valeur obligatoire', () => {
  assert.equal(winningPlay([{ seat: 0, value: 21 }, { seat: 1, value: 22 }]).seat, 1);
  assert.equal(winningPlay([{ seat: 0, value: 0 }, { seat: 1, value: 1 }]).seat, 1);
  const r = new Round(3, 2, 2, deckWith(['X', 21, 1, 5, 3, 2]));
  bids(r, [1, 1, 1]);
  assert.throws(() => r.act(0, { type: 'play', card: 'X' }), /0 ou 22/);
  assert.throws(() => r.act(0, { type: 'play', card: 'X', value: 7 }), /0 ou 22/);
  r.act(0, { type: 'play', card: 'X', value: 22 });
  r.act(1, { type: 'play', card: 21 });
  r.act(2, { type: 'play', card: 1 });
  r.collect();
  assert.deepEqual(r.won, [1, 0, 0]);
  assert.equal(r.turn, 0, 'le gagnant du pli entame');
  r.act(0, { type: 'play', card: 5 });
  r.act(1, { type: 'play', card: 3 });
  r.act(2, { type: 'play', card: 2 });
  r.collect();
  assert.deepEqual(r.lost, [1, 1, 1]); // annonces 1 1 1, plis 2 0 0
});

test('tour à une carte : on voit les autres, jamais la sienne', () => {
  const r = new Round(3, 2, 1, deckWith([8, 'X', 12]));
  assert.deepEqual(r.view(0).others, [null, 'X', 12]);
  assert.deepEqual(r.view(0).hand, []);
  bids(r, [0, 0, 0]);
  assert.equal(r.phase, 'value');
  assert.throws(() => r.act(0, { type: 'value', value: 0 }));
  r.act(1, { type: 'value', value: 0 });
  r.collect();
  assert.deepEqual(r.won, [0, 0, 1]);
  assert.deepEqual(r.lost, [0, 0, 1]);
});

test('la vue ne contient pas les cartes des autres', () => {
  const r = new Round(3, 2, 2, deckWith([1, 17, 18, 2, 19, 20]));
  const v = JSON.stringify(r.view(0));
  for (const c of [17, 18, 19, 20]) assert.ok(!v.includes(c), String(c));
});

test('pas de mélange entre les tours : chacun garde ses plis, puis les tas passent sous le paquet', () => {
  const r = new Round(3, 2, 2, deckWith(['X', 21, 1, 5, 3, 2]));
  assert.throws(() => r.nextDeck());
  bids(r, [1, 1, 1]);
  r.act(0, { type: 'play', card: 'X', value: 0 });
  r.act(1, { type: 'play', card: 21 });
  r.act(2, { type: 'play', card: 1 });
  r.collect();
  r.act(1, { type: 'play', card: 3 });
  r.act(2, { type: 'play', card: 2 });
  r.act(0, { type: 'play', card: 5 });
  r.collect();
  const rest = fullDeck().filter(c => !['X', 21, 1, 5, 3, 2].includes(c));
  assert.deepEqual(r.nextDeck(), [...rest, 3, 2, 5, 'X', 21, 1], 'le tas du siège 0 (2e pli) avant celui du siège 1 (1er pli)');
  const next = new Round(3, 0, 1, r.nextDeck());
  assert.deepEqual([next.hands[1], next.hands[2], next.hands[0]], rest.slice(0, 3).map(c => [c]));
});

test('5000 tours entre robots sans coup illégal', () => {
  let exact = 0, total = 0, deck;
  for (let i = 0; i < 5000; i++) {
    const n = 3 + (i % 2), r = new Round(n, i % n, roundSize(i, true), deck);
    for (let k = 0; r.phase !== 'done'; k++) {
      assert.ok(k < 100);
      if (r.phase === 'trickEnd') r.collect();
      else r.act(r.turn, decide(r, r.turn));
    }
    deck = r.nextDeck();
    assert.equal(new Set(deck).size, 22);
    assert.equal(r.won.reduce((a, b) => a + b, 0), r.size);
    assert.notEqual(r.bids.reduce((a, b) => a + b, 0), r.size);
    assert.ok(r.lost.some(Boolean), 'quelqu\'un perd toujours au moins un point');
    exact += r.lost.filter(x => !x).length; total += n;
  }
  console.log(`annonces tenues par les robots : ${Math.round(100 * exact / total)} %`);
});
