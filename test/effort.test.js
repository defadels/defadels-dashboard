import { test, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import { setEffort, listTeam, Conflict } from '../lib/hermes.js';
import { createServer } from '../server.js';

let nilai, overrides, calls;
// Meniru CLI: `config get/unset` pada key yang belum diatur keluar dengan "not set"
const belumDiatur = () => Object.assign(new Error('rc=1'), { stderr: 'Config key not set: x' });
const run = async (args) => {
  calls.push(args);
  if (args[0] === 'profile') return 'Model:   claude-x (anthropic)\nGateway: running\n';
  if (args[0] === 'kanban') return '[]';
  const [, , , op, key, value] = args;
  if (key === 'agent.reasoning_overrides') {
    if (!overrides) throw belumDiatur();
    return JSON.stringify(overrides);
  }
  assert.equal(key, 'agent.reasoning_effort');
  if (op === 'set') { nilai = value; return ''; }
  if (nilai === undefined) throw belumDiatur();
  if (op === 'unset') { nilai = undefined; return ''; }
  return JSON.stringify(nilai);
};
const tulis = () => calls.filter((c) => ['set', 'unset'].includes(c[3]));
beforeEach(() => { nilai = undefined; overrides = null; calls = []; });

test('effort diatur di profile yang dipilih', async () => {
  assert.deepEqual(await setEffort('produksi', 'high', run), { profile: 'produksi', effort: 'high' });
  assert.deepEqual(tulis(), [['-p', 'produksi', 'config', 'set', 'agent.reasoning_effort', 'high']]);
});

test('kosong = kembali ke bawaan, juga bila memang belum diatur', async () => {
  nilai = 'max';
  assert.equal((await setEffort('produksi', '', run)).effort, null);
  assert.equal(nilai, undefined);
  assert.equal((await setEffort('produksi', '', run)).effort, null);
});

test('override per model mengalahkan effort, jadi ditolak tanpa menulis', async () => {
  overrides = { 'claude-x': 'low' };
  await assert.rejects(setEffort('produksi', 'high', run), (e) => e instanceof Conflict && /reasoning_overrides/.test(e.message));
  assert.equal(tulis().length, 0);
});

test('tim menampilkan effort; belum diatur = null, tidak terbaca = undefined', async () => {
  assert.equal((await listTeam(run))[0].effort, null);
  nilai = 'xhigh';
  assert.equal((await listTeam(run))[0].effort, 'xhigh');
  const rusak = async (args) => { if (args.includes('get')) throw new Error('rusak'); return run(args); };
  const [m] = await listTeam(rusak);
  assert.deepEqual([m.effort, m.model, m.error], [undefined, 'claude-x', null]);
});

test('endpoint: hanya level dan divisi yang dikenal, wajib Origin sendiri', async () => {
  const server = createServer({ root: '/tidak-dipakai', run });
  await new Promise((r) => server.listen(0, '127.0.0.1', r));
  const { port } = server.address();
  const post = (url, data, origin = `http://127.0.0.1:${port}`) => new Promise((resolve, reject) => {
    const req = http.request({ host: '127.0.0.1', port, path: url, method: 'POST', headers: { origin, 'content-type': 'application/json' } }, (res) => { res.resume(); res.on('end', () => resolve(res.statusCode)); });
    req.on('error', reject);
    req.end(JSON.stringify(data));
  });
  try {
    for (const effort of ['gila', '--help', 7, undefined]) assert.equal(await post('/api/team/produksi/effort', { effort }), 400, String(effort));
    assert.equal(await post('/api/team/default/effort', { effort: 'low' }), 404);
    assert.equal(await post('/api/team/produksi/effort', { effort: 'low' }, 'https://evil.example'), 403);
    assert.equal(tulis().length, 0);
    assert.equal(await post('/api/team/produksi/effort', { effort: 'low' }), 200);
    assert.equal(nilai, 'low');
  } finally {
    server.closeAllConnections();
    server.close();
  }
});
