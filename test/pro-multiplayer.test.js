'use strict';
const assert = require('assert');
const http = require('http');
const test = require('node:test');
const WebSocket = require('ws');
const { attach } = require('../lib/mp-server');

test('eight Pro clients share one room; ninth and unknown codes are rejected', async () => {
  const server = http.createServer();
  const wss = attach(server, { path: '/ws' });
  await new Promise(r => server.listen(0, '127.0.0.1', r));
  const url = 'ws://127.0.0.1:' + server.address().port + '/ws';
  const clients = [];

  async function connect(origin) {
    const ws = new WebSocket(url, { origin: origin || 'https://dembysoftwaresystems.com' });
    const c = { ws, messages: [], closed: null };
    ws.on('message', raw => c.messages.push(JSON.parse(String(raw))));
    ws.on('close', (code, reason) => { c.closed = { code, reason: String(reason) }; });
    ws.on('error', () => {});
    clients.push(c);
    await new Promise((resolve, reject) => { ws.once('open', resolve); ws.once('error', reject); });
    return c;
  }
  const sleep = ms => new Promise(r => setTimeout(r, ms));
  const send = (c, m) => c.ws.send(JSON.stringify(m));
  async function next(c, type, from = 0) {
    const end = Date.now() + 3000;
    while (Date.now() < end) {
      const i = c.messages.findIndex((m, n) => n >= from && m.type === type);
      if (i >= 0) return c.messages[i];
      await sleep(10);
    }
    throw new Error('Timed out waiting for ' + type + ': ' + JSON.stringify(c.messages));
  }

  try {
    const players = [];
    for (let i = 0; i < 8; i++) players.push(await connect(i === 7 ? 'https://ddemby424.github.io' : undefined));
    send(players[0], { type: 'create', pro: true, name: '[CO-OP] Eight', level: 'l0', max: 8, playerName: 'P1' });
    const host = await next(players[0], 'welcome');
    assert.equal(host.max, 8);
    assert.equal(host.hostId, host.id);
    const ids = [host.id];
    for (let i = 1; i < 8; i++) {
      send(players[i], { type: 'join', pro: true, room: host.room.toUpperCase(), playerName: 'P' + (i + 1) });
      const w = await next(players[i], 'welcome');
      assert.equal(w.room, host.room);
      assert.equal(w.hostId, host.id);
      assert.equal(w.peers.length, i);
      ids.push(w.id);
    }
    assert.equal(wss._rooms.get(host.room).players.size, 8);

    const ninth = await connect();
    send(ninth, { type: 'join', pro: true, room: host.room, playerName: 'P9' });
    assert.equal((await next(ninth, 'error')).code, 'room_full');
    let mark = ninth.messages.length;
    send(ninth, { type: 'join', pro: true, room: 'zzzzz', playerName: 'P9' });
    assert.equal((await next(ninth, 'error', mark)).code, 'room_not_found');
    assert.equal(wss._rooms.size, 1);

    for (let i = 0; i < 8; i++) {
      players.forEach(p => { p.messages = p.messages.filter(m => m.type !== 'state'); });
      send(players[i], { type: 'state', id: 'forged', x: i + 1, y: 2, z: 0, yaw: 0 });
      await Promise.all(players.filter((_, j) => j !== i).map(async p => {
        const m = await next(p, 'state');
        assert.equal(m.id, ids[i]); // the server assigns the sender identity
        assert.equal(m.x, i + 1);
      }));
    }

    send(players[1], { type: 'shot', weapon: 'match', yaw: 10 });
    await sleep(80);
    assert.equal(players[0].messages.some(m => m.weapon === 'match'), false);
    send(players[0], { type: 'shot', weapon: 'match', yaw: 10 });
    await next(players[7], 'shot');

    send(players[0], { type: 'hit', targetId: ids[7], dmg: 500 });
    const hit = await next(players[7], 'hit');
    assert.equal(hit.dmg, 200);

    send(players[0], { type: 'leave' });
    await next(players[0], 'parted');
    await next(players[1], 'leave');
    assert.equal(wss._rooms.get(host.room).hostId, ids[1]);

    send(ninth, { type: 'join', pro: true, room: host.room, playerName: 'P9' });
    const replacement = await next(ninth, 'welcome');
    assert.equal(replacement.room, host.room);
    assert.equal(replacement.hostId, ids[1]);
    assert.equal(replacement.peers.length, 7);

    send(players[7], { type: 'ping', t: 1 });
    players[7].ws.close();
    await sleep(100);
    assert.equal(wss._rooms.get(host.room).players.size, 7);

    mark = ninth.messages.length;
    send(ninth, { type: 'create', pro: true, name: 'Too many', max: 99 });
    const capped = await next(ninth, 'welcome', mark);
    assert.equal(capped.max, 8);

    const bad = await connect('https://evil.example');
    await sleep(100);
    assert.deepEqual(bad.closed, { code: 1008, reason: 'origin' });

    // Existing website multiplayer still creates legacy rooms automatically.
    send(players[0], { type: 'join', room: 'legacy', name: 'Legacy' });
    await sleep(100);
    assert.ok(wss._rooms.has('legacy'));
  } finally {
    clients.forEach(c => { try { c.ws.terminate(); } catch (e) {} });
    await new Promise(r => wss.flushClose(r));
    await new Promise(r => server.close(r));
  }
});
