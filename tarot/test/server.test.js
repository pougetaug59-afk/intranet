'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { spawn } = require('node:child_process');
const WebSocket = require('ws');

const PORT = 20000 + (process.pid % 20000);
function client() {
  const ws = new WebSocket(`ws://localhost:${PORT}`);
  const c = { ws, msgs: [], send: m => ws.send(JSON.stringify(m)), open: new Promise(r => ws.on('open', r)) };
  ws.on('message', d => c.msgs.push(JSON.parse(d)));
  // Attend un message reçu depuis le dernier appel.
  c.wait = async ok => {
    for (let i = 0; i < 500; i++) {
      const k = c.msgs.findIndex(ok);
      if (k >= 0) return c.msgs.splice(0, k + 1).at(-1);
      await new Promise(r => setTimeout(r, 10));
    }
    throw new Error('message attendu non reçu');
  };
  return c;
}

test('salon, robots, retardataire, déconnexion, retour et départ', async t => {
  const srv = spawn(process.execPath, ['server.js'], { cwd: `${__dirname}/..`, env: { ...process.env, PORT, SPEED: '0.02' } });
  t.after(() => srv.kill());
  await new Promise(r => srv.stdout.once('data', r));
  const state = f => m => m.t === 'state' && f(m);

  const a = client(); await a.open;
  a.send({ t: 'create', name: 'Ana', size: 4 });
  const { room, token } = await a.wait(m => m.t === 'joined');
  const b = client(); await b.open;
  b.send({ t: 'join', room, name: 'ana' });
  assert.match((await b.wait(m => m.t === 'error')).msg, /déjà pris/);
  b.send({ t: 'join', room, name: 'Bob' });
  await b.wait(m => m.t === 'joined');
  b.send({ t: 'start' });
  assert.match((await b.wait(m => m.t === 'error')).msg, /hôte/);
  a.send({ t: 'withOne', on: false });
  await a.wait(state(m => m.withOne === false));
  a.send({ t: 'start' });
  const s = await a.wait(state(m => m.round));
  assert.equal(s.seats.filter(x => x.bot).length, 2);
  assert.ok(!JSON.stringify(s).includes(token), 'aucun jeton ne circule');

  const c = client(); await c.open;
  c.send({ t: 'join', room, name: 'Cléo' });
  const cs = await c.wait(state(m => m.round));
  assert.equal(cs.seats.filter(x => x.bot).length, 1);

  a.ws.close();
  await b.wait(state(m => !m.seats[0].online));
  b.send({ t: 'auto', seat: 0 });
  await b.wait(state(m => m.seats[0].auto));
  const a2 = client(); await a2.open;
  a2.send({ t: 'join', room, name: 'Ana', token });
  const back = await a2.wait(state(() => true));
  assert.equal(back.me, 0);
  assert.equal(back.seats[0].auto, false);

  c.send({ t: 'leave' });
  await b.wait(state(m => m.seats.filter(x => x.bot).length === 2));
  b.ws.send('pas du json');
  b.send({ t: 'act', a: null });
  await b.wait(m => m.t === 'error');
  for (const x of [a2, b, c]) x.ws.close();
});
