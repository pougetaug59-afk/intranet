'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { Deal, SETUP, fullDeck, halfPoints, legalPlays, winningPlay, discardable } = require('../game');
const { decide } = require('../bot');

const T = (...cards) => cards.map((card, seat) => ({ seat, card }));
const same = (a, b) => assert.deepEqual([...a].sort(), [...b].sort());

test('78 cartes, 91 points', () => {
  const d = fullDeck();
  assert.equal(new Set(d).size, 78);
  assert.equal(d.reduce((a, c) => a + halfPoints(c), 0), 182);
});

test('fournir, couper, monter, pisser', () => {
  same(legalPlays(['H3', 'S2', 'T5', 'X'], T('H9')), ['H3', 'X']);
  same(legalPlays(['S2', 'T5', 'T9'], T('H9')), ['T5', 'T9']);
  same(legalPlays(['S2', 'T5', 'T9'], T('H9', 'T7')), ['T9']);
  same(legalPlays(['S2', 'T5', 'T3'], T('H9', 'T7')), ['T5', 'T3']);
  same(legalPlays(['S2', 'D4'], T('H9', 'T7')), ['S2', 'D4']);
  same(legalPlays(['T2', 'T12', 'S1'], T('T7')), ['T12']);
  same(legalPlays(['H3', 'S2'], T('X')), ['H3', 'S2']);
  same(legalPlays(['H3', 'S2'], T('X', 'S9')), ['S2']);
});

test('qui remporte la levée', () => {
  assert.equal(winningPlay(T('H9', 'S14', 'H10', 'X')).seat, 2);
  assert.equal(winningPlay(T('H14', 'T1', 'H2', 'T4')).seat, 3);
  assert.equal(winningPlay(T('X', 'D3', 'C14', 'D2')).seat, 1);
});

test('écart : ni roi ni bout, atouts en dernier recours', () => {
  same(discardable(['H14', 'H2', 'S3', 'T1', 'T5', 'X'], 2).cards, ['H2', 'S3']);
  const d = discardable(['H14', 'H2', 'T1', 'T5', 'T21', 'X'], 2);
  same(d.cards, ['H2', 'T5']);
  same(d.forced, ['H2']);
});

// Donne terminée fabriquée à la main, pour vérifier la marque seule.
function scored({ n = 4, contract = 2, tricks, discard = [], dog = [], poignees = [], partner = null, chelem = false }) {
  const d = new Deal(n, 0);
  Object.assign(d, { contract, taker: 0, partner, tricks, discard, dog, poignees, chelem });
  return d._score();
}
// L'attaque (siège 0) gagne `won`, la défense gagne `lost`.
const heap = (won, lost, extra = []) => [
  { winner: 0, plays: won.map(card => ({ seat: 0, card })) },
  { winner: 1, plays: lost.map(card => ({ seat: 1, card })) },
  ...extra,
];
const filler = { winner: 1, plays: [{ seat: 1, card: 'H1' }] };

test('marque : garde réussie de 8 avec petit au bout pour le preneur', () => {
  // 49 points avec 2 bouts : 41 à faire, +8 → (25 + 8 + 10) × 2 = 86
  const won = ['T21', 'H14', 'S14', 'D14', 'C14', 'H13', 'S13', 'D13', 'C13']; // 45 + 28 = 73 demi-points
  won.push('H12', 'S12'); // 83
  won.push(...['T2', 'T3', 'T4', 'T5', 'T6', 'T7']); // 89
  const r = scored({ tricks: [...heap(won, ['X', 'H1']), { winner: 0, plays: [{ seat: 0, card: 'T1' }] }] }); // 98
  assert.equal(r.points, 49);
  assert.equal(r.bouts, 2);
  assert.equal(r.base, 86);
  assert.deepEqual(r.scores, [258, -86, -86, -86]);
});

test('marque : chute, poignée au camp gagnant', () => {
  const r = scored({ contract: 1, tricks: [...heap(['H14'], ['T21']), filler], poignees: [{ seat: 0, level: 0 }] });
  assert.equal(r.made, false);
  assert.equal(r.base, -(25 + 52) - 20); // 4,5 pts pour 56 → chute de 51,5 arrondie à 52
});

test("Excuse gardée contre un demi-point, perdue à la dernière levée", () => {
  const won = { winner: 0, plays: [{ seat: 0, card: 'H2' }] };
  const mid = scored({ tricks: [won, { winner: 1, plays: [{ seat: 0, card: 'X' }, { seat: 1, card: 'H3' }] }, filler] });
  assert.equal(mid.bouts, 1);
  assert.equal(mid.points, 4.5); // 0,5 + 4,5 − 0,5
  const end = scored({ tricks: [won, filler, { winner: 1, plays: [{ seat: 0, card: 'X' }, { seat: 1, card: 'H3' }] }] });
  assert.equal(end.bouts, 0);
  assert.equal(end.points, 0.5);
});

test('chien : au preneur en garde sans, à la défense en garde contre', () => {
  const tricks = [...heap(['H2'], ['H3']), filler];
  assert.equal(scored({ contract: 3, tricks, dog: ['T21'] }).bouts, 1);
  assert.equal(scored({ contract: 4, tricks, dog: ['T21'] }).bouts, 0);
});

test('répartition à 5 : preneur ×2, appelé ×1 ; seul ×4', () => {
  const tricks = [...heap(['H14'], ['T21']), filler];
  const duo = scored({ n: 5, tricks, partner: 3 });
  assert.deepEqual(duo.scores, [2, -1, -1, 1, -1].map(k => k * duo.base));
  const solo = scored({ n: 5, tricks });
  assert.deepEqual(solo.scores, [4, -1, -1, -1, -1].map(k => k * solo.base));
});

test('chelem annoncé réussi / raté', () => {
  const all = [{ winner: 0, plays: [{ seat: 0, card: 'H14' }] }, { winner: 0, plays: [{ seat: 0, card: 'S14' }] }];
  assert.equal(scored({ tricks: all, chelem: true }).chelemPts, 400);
  assert.equal(scored({ tricks: all }).chelemPts, 200);
  assert.equal(scored({ tricks: [...all, filler], chelem: true }).chelemPts, -200);
});

test('petit sec : donne annulée', () => {
  const rest = fullDeck().filter(c => c !== 'X' && c[0] !== 'T');
  const first = ['T1', ...rest.slice(0, 17)];
  const deck = [...first, ...fullDeck().filter(c => !first.includes(c))];
  assert.equal(new Deal(4, 0, deck).voidReason.type, 'petit-sec');
});

test('coups refusés : hors tour, type piégé, surenchère trop basse', () => {
  let d;
  do d = new Deal(4, 0); while (d.phase === 'void');
  assert.throws(() => d.act(0, { type: 'bid', bid: 1 }));
  assert.throws(() => d.act(1, { type: 'constructor' }));
  assert.throws(() => d.act(1, { type: 'play', card: d.hands[1][0] }));
  d.act(1, { type: 'bid', bid: 2 });
  assert.throws(() => d.act(2, { type: 'bid', bid: 1 }));
});

test('la vue ne révèle ni les mains, ni le chien, ni le partenaire caché', () => {
  let d;
  do d = new Deal(5, 0); while (d.phase === 'void');
  d.act(1, { type: 'bid', bid: 4 });
  const king = d.callable().find(k => !d.hands[1].includes(k) && !d.dog.includes(k));
  if (!king) return;
  d.act(1, { type: 'call', card: king });
  const other = [0, 2, 3, 4].find(s => s !== d.partner);
  const v = d.view(other);
  assert.equal(v.partner, null);
  assert.equal(v.dog, null);
  const seen = JSON.stringify({ ...v, hand: null, called: null, legal: null });
  for (const s of [0, 1, 2, 3, 4]) for (const c of d.hands[s]) assert.ok(!seen.includes(`"${c}"`), c);
});

test('3000 donnes complètes entre robots : aucun coup illégal, total nul', () => {
  const stats = { made: 0, played: 0 };
  for (let i = 0; i < 3000; i++) {
    const n = 3 + (i % 3);
    const d = new Deal(n, i % n);
    let guard = 0;
    while (d.phase !== 'done' && d.phase !== 'void') {
      assert.ok(++guard < 500);
      if (d.phase === 'trickEnd') d.collect();
      else d.act(d.turn, decide(d, d.turn));
    }
    if (d.phase === 'void') continue;
    stats.played++;
    stats.made += d.result.made;
    assert.equal(d.result.scores.reduce((a, b) => a + b, 0), 0);
    const cards = d.tricks.flatMap(t => t.plays.map(p => p.card)).concat(d.contract <= 2 ? d.discard : d.dog);
    assert.equal(new Set(cards).size, 78);
    assert.equal(d.tricks.length, SETUP[n].hand);
  }
  console.log(`donnes jouées ${stats.played}, contrats réussis ${stats.made}`);
  assert.ok(stats.played > 500);
});
