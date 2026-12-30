import { test, before, after, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, mkdir, rm, readFile, writeFile } from 'node:fs/promises';
import http from 'node:http';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { createServer } from '../server.js';

const ID = '1 Januari 2027/a';
let root, server, port, tasks, calls;
const run = async (args) => {
  calls.push(args);
  const [, cmd] = args;
  if (cmd === 'list') return JSON.stringify(tasks);
  if (cmd === 'create') {
    await new Promise((r) => setTimeout(r, 20));
    const task = { id: 't_abc' + tasks.length, status: 'ready', assignee: args[args.indexOf('--assignee') + 1], workspace_path: args[args.indexOf('--workspace') + 1].slice(4) };
    tasks.push(task);
    return JSON.stringify(task);
  }
  if (cmd === 'show') return JSON.stringify({ task: { id: args[2], title: 'x' }, latest_summary: 'ringkas', events: [] });
  if (cmd === 'log') throw new Error('no log');
  if (cmd === 'runs') return JSON.stringify([{ id: 6, outcome: 'blocked' }]);
  if (cmd === 'archive') { tasks = tasks.filter((t) => t.id !== args[2]); return ''; }
  if (['block', 'unblock', 'complete', 'reopen-review'].includes(cmd)) return '';
  throw new Error('tak dikenal ' + args.join(' '));
};

before(async () => {
  root = await mkdtemp(path.join(tmpdir(), 'dash-'));
  await mkdir(path.join(root, ID, 'assets'), { recursive: true });
  server = createServer({ root, run });
  await new Promise((r) => server.listen(0, '127.0.0.1', r));
  port = server.address().port;
});
after(async () => { server.close(); await rm(root, { recursive: true, force: true }); });
beforeEach(() => { tasks = []; calls = []; });

const request = (method, url, body, headers) => new Promise((resolve, reject) => {
  const req = http.request({ host: '127.0.0.1', port, path: url, method, headers }, (res) => {
    let data = '';
    res.on('data', (d) => (data += d));
    res.on('end', () => resolve({ status: res.statusCode, body: data }));
  });
  req.on('error', reject);
  req.end(body);
});
const post = (url, data, headers = {}) => request('POST', url, JSON.stringify(data), {
  origin: `http://127.0.0.1:${port}`, 'content-type': 'application/json', ...headers,
});
const creates = () => calls.filter((c) => c[1] === 'create');
const card = { title: '--help', profile: 'copywriter', folder: ID, body: '--x\nbaris dua' };

test('buat kartu: argumen aman, folder jadi workspace', async () => {
  const r = await post('/api/tasks', card);
  assert.equal(r.status, 200, r.body);
  const args = creates()[0];
  assert.deepEqual(args.slice(-2), ['--', '--help']);
  assert.ok(args.includes('--body=--x\nbaris dua'));
  assert.ok(args.includes(`dir:${path.join(root, ID)}`));
});

test('buat kartu: input tidak sah ditolak tanpa memanggil create', async () => {
  for (const bad of [{ profile: 'default' }, { folder: '../..' }, { folder: 'tidak/ada' }, { title: '  ' }, { title: 'x'.repeat(201) }, { body: 7 }]) {
    assert.equal((await post('/api/tasks', { ...card, ...bad })).status, 400, JSON.stringify(bad));
  }
  assert.equal((await post('/api/tasks', null)).status, 400);
  assert.equal(creates().length, 0);
});

test('tulis wajib Origin sendiri dan JSON', async () => {
  assert.equal((await post('/api/tasks', card, { origin: 'https://evil.example' })).status, 403);
  assert.equal((await request('POST', '/api/tasks', '{}', { 'content-type': 'application/json' })).status, 403);
  assert.equal((await post('/api/tasks', card, { 'content-type': 'text/plain' })).status, 415);
  assert.equal(calls.length, 0);
});

test('jalankan produser: klik ganda hanya satu kartu', async () => {
  const [a, b] = await Promise.all([post('/api/run-producer', { folder: ID }), post('/api/run-producer', { folder: ID })]);
  assert.deepEqual([a.status, b.status].sort(), [200, 409]);
  assert.equal(creates().length, 1);
  assert.equal(creates()[0][creates()[0].indexOf('--assignee') + 1], 'produser');
});

test('jalankan produser: ditolak bila folder masih punya kartu aktif, boleh bila sudah done', async () => {
  tasks = [{ id: 't_1', status: 'running', assignee: 'copywriter', workspace_path: path.join(root, ID) }];
  assert.equal((await post('/api/run-producer', { folder: ID })).status, 409);
  tasks[0].status = 'done';
  assert.equal((await post('/api/run-producer', { folder: ID })).status, 200);
});

test('daftar dan detail kartu; log kosong bila belum ada', async () => {
  tasks = [{ id: 't_1', status: 'ready' }];
  assert.equal(JSON.parse((await request('GET', '/api/tasks')).body)[0].id, 't_1');
  const d = JSON.parse((await request('GET', '/api/tasks/t_abc1')).body);
  assert.equal(d.summary, 'ringkas');
  assert.equal(d.log, '');
  assert.equal(d.runs[0].outcome, 'blocked');
  assert.equal((await request('GET', '/api/tasks/--help')).status, 404);
});

test('karakter multibyte yang terpotong antar chunk tetap utuh', async () => {
  const data = Buffer.from(JSON.stringify({ ...card, title: 'a', body: 'x — y' }));
  const cut = data.indexOf(Buffer.from('—')) + 1;
  const status = await new Promise((resolve, reject) => {
    const req = http.request({ host: '127.0.0.1', port, path: '/api/tasks', method: 'POST', headers: { origin: `http://127.0.0.1:${port}`, 'content-type': 'application/json' } }, (res) => { res.resume(); res.on('end', () => resolve(res.statusCode)); });
    req.on('error', reject);
    req.write(data.subarray(0, cut));
    setTimeout(() => req.end(data.subarray(cut)), 50);
  });
  assert.equal(status, 200);
  assert.ok(creates()[0].includes('--body=x — y'));
});

test('jalankan produser: kartu produser terblokir diarsipkan lalu diganti, bukan dibuka blokirnya', async () => {
  tasks = [{ id: 't_1', status: 'blocked', assignee: 'produser', workspace_path: path.join(root, ID) }];
  assert.equal((await post('/api/run-producer', { folder: ID })).status, 200);
  assert.deepEqual(calls.filter((c) => c[1] !== 'list').map((c) => c[1]), ['archive', 'create']);
});

test('kartu terblokir milik divisi lain tidak diarsipkan diam-diam', async () => {
  tasks = [{ id: 't_1', status: 'blocked', assignee: 'copywriter', workspace_path: path.join(root, ID) }];
  assert.equal((await post('/api/run-producer', { folder: ID })).status, 409);
  assert.ok(!calls.some((c) => c[1] === 'archive'));
});

test('ganti model: input tidak sah ditolak tanpa memanggil hermes', async () => {
  const ok = { provider: 'anthropic', model: 'claude-a' };
  assert.equal((await post('/api/team/default/model', ok)).status, 404);
  for (const bad of [{ provider: 'openrouter' }, { model: '--help' }, { model: 'a b' }, { model: '' }]) {
    assert.equal((await post('/api/team/penjadwal/model', { ...ok, ...bad })).status, 400, JSON.stringify(bad));
  }
  assert.equal(calls.length, 0);
});

const ARAHAN = () => path.join(root, ID, 'assets/arahan.md');
const badan = () => creates()[0].find((a) => a.startsWith('--body='));

test('arahan tambahan masuk ke kartu produser dan disimpan di assets/arahan.md', async () => {
  assert.equal((await post('/api/run-producer', { folder: ID, note: '  Pakai Remotion  ' })).status, 200);
  assert.match(badan(), /Arahan tambahan dari pemilik[\s\S]*Pakai Remotion[\s\S]*setiap kartu divisi/);
  assert.equal(await readFile(ARAHAN(), 'utf8'), 'Pakai Remotion\n');
});

test('arahan dikosongkan: file dihapus dan kartu tanpa bagian arahan', async () => {
  await writeFile(ARAHAN(), 'lama\n');
  assert.equal((await post('/api/run-producer', { folder: ID, note: '' })).status, 200);
  assert.doesNotMatch(badan(), /Arahan tambahan/);
  await assert.rejects(readFile(ARAHAN()), { code: 'ENOENT' });
});

test('arahan tidak diubah bila ditolak karena masih ada kartu aktif', async () => {
  await writeFile(ARAHAN(), 'lama\n');
  tasks = [{ id: 't_1', status: 'running', assignee: 'produksi', workspace_path: path.join(root, ID) }];
  assert.equal((await post('/api/run-producer', { folder: ID, note: 'baru' })).status, 409);
  assert.equal(await readFile(ARAHAN(), 'utf8'), 'lama\n');
});

test('arahan yang bukan teks atau terlalu panjang ditolak', async () => {
  for (const note of [7, null, 'x'.repeat(2001)]) {
    assert.equal((await post('/api/run-producer', { folder: ID, note })).status, 400, String(note).slice(0, 10));
  }
  assert.equal(creates().length, 0);
});

/* ---------- geser kartu ---------- */
const move = (id, from, to, headers) => post(`/api/tasks/${id}/move`, { from, to }, headers);
const writes = () => calls.filter((c) => c[1] !== 'list').map((c) => c.slice(1));
const satu = (status) => { tasks = [{ id: 't_abc1', status, title: 'x' }]; };

test('geser kartu: tiap gerakan yang sah menjadi satu perintah hermes', async () => {
  const kasus = [
    ['ready', 'blocked', ['block', '--kind', 'needs_input', '--', 't_abc1', 'Ditahan pemilik dari dashboard']],
    ['blocked', 'antre', ['unblock', '--', 't_abc1']],
    ['review', 'antre', ['reopen-review', '--', 't_abc1']],
    ['blocked', 'done', ['complete', '--result=Ditandai selesai oleh pemilik dari dashboard', '--', 't_abc1']],
    ['running', 'archived', ['archive', '--', 't_abc1']],
  ];
  for (const [from, to, argumen] of kasus) {
    satu(from); calls = [];
    const r = await move('t_abc1', from, to);
    assert.equal(r.status, 200, `${from} -> ${to}: ${r.body}`);
    assert.deepEqual(writes(), [argumen]);
  }
});

test('geser kartu: gerakan yang tidak diizinkan Hermes ditolak tanpa perintah', async () => {
  for (const [from, to] of [['ready', 'running'], ['running', 'done'], ['running', 'blocked'], ['done', 'antre'], ['todo', 'done'], ['ready', 'ngawur']]) {
    satu(from); calls = [];
    assert.equal((await move('t_abc1', from, to)).status, 409, `${from} -> ${to}`);
    assert.deepEqual(writes(), []);
  }
});

test('geser kartu: status sudah berubah sejak dikonfirmasi, atau kartu tidak ada: ditolak', async () => {
  satu('running');
  assert.equal((await move('t_abc1', 'ready', 'archived')).status, 409);
  assert.equal((await move('t_fff', 'ready', 'archived')).status, 409);
  assert.deepEqual(writes(), []);
});

test('geser kartu: origin asing ditolak', async () => {
  satu('ready');
  assert.equal((await move('t_abc1', 'ready', 'done', { origin: 'http://jahat.test' })).status, 403);
  assert.deepEqual(calls, []);
});
