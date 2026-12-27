import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, mkdir, writeFile, rm } from 'node:fs/promises';
import http from 'node:http';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { createServer } from '../server.js';

let root, server, port;
before(async () => {
  root = await mkdtemp(path.join(tmpdir(), 'dash-'));
  await mkdir(path.join(root, '1 Januari 2027/a/assets'), { recursive: true });
  await writeFile(path.join(root, '1 Januari 2027/a/assets/script.md'), 'halo');
  server = createServer({ root, catalog: async () => ({ models: { anthropic: ['z'] }, cadangan: false }), run: async (a) => (a[0] === 'kanban' ? '[]' : 'Model: m (p)\nGateway: running\n') });
  await new Promise((r) => server.listen(0, '127.0.0.1', r));
  port = server.address().port;
});
after(async () => { server.close(); await rm(root, { recursive: true, force: true }); });

// http.request, bukan fetch: fetch tidak mengizinkan header Host diubah
const get = (url, headers = {}, method = 'GET') => new Promise((resolve, reject) => {
  http.request({ host: '127.0.0.1', port, path: url, method, headers }, (res) => {
    let body = '';
    res.on('data', (d) => (body += d));
    res.on('end', () => resolve({ status: res.statusCode, body, headers: res.headers }));
  }).on('error', reject).end();
});

test('daftar konten', async () => {
  const r = await get('/api/content');
  assert.equal(r.status, 200);
  assert.equal(JSON.parse(r.body)[0].title, 'a');
});

test('isi file, dan 404 untuk path keluar', async () => {
  const q = (p) => '/api/file?path=' + encodeURIComponent(p);
  assert.equal((await get(q('1 Januari 2027/a/assets/script.md'))).body, 'halo');
  assert.equal((await get(q('../../etc/hosts'))).status, 404);
});

test('daftar model', async () => {
  assert.deepEqual(JSON.parse((await get('/api/models')).body).models.anthropic, ['z']);
});

test('tim', async () => {
  const r = await get('/api/team');
  assert.equal(r.status, 200);
  assert.equal(JSON.parse(r.body)[0].model, 'm');
});

test('tiga halaman dan aset bersama', async () => {
  const home = await get('/');
  assert.equal(home.status, 302);
  assert.equal(home.headers.location, '/pipeline');
  for (const p of ['/pipeline', '/kanban', '/kalender', '/kantor', '/tim', '/rekam']) assert.match((await get(p)).body, /<title>/, p);
  assert.match((await get('/app.css')).headers['content-type'], /text\/css/);
  assert.match((await get('/app.js')).headers['content-type'], /javascript/);
  for (const p of ['/kantor.js', '/vendor/three.min.js']) assert.match((await get(p)).headers['content-type'], /javascript/, p);
  assert.equal((await get('/server.js')).status, 404);
});

test('aliran peristiwa mengirim konten, dan menolak situs lain', { timeout: 5000 }, async () => {
  const chunk = await new Promise((resolve, reject) => {
    const req = http.get({ host: '127.0.0.1', port, path: '/api/events' }, (res) => {
      assert.match(res.headers['content-type'], /text\/event-stream/);
      let data = '';
      res.on('data', (d) => { data += d; if (data.includes('event: content') && data.includes('event: calendar')) { req.destroy(); resolve(data); } });
    });
    req.on('error', reject);
  });
  assert.match(chunk, /event: content\ndata: \[\{/);
  assert.equal((await get('/api/events', { 'sec-fetch-site': 'cross-site' })).status, 403);
});

test('Host atau Origin asing ditolak', async () => {
  assert.equal((await get('/api/content', { host: 'evil.example' })).status, 403);
  assert.equal((await get('/api/content', { origin: 'https://evil.example' })).status, 403);
  assert.equal((await get('/api/content', { origin: `http://localhost:${port}`, host: `localhost:${port}` })).status, 200);
});

test('rute baca menolak POST', async () => {
  assert.equal((await get('/api/content', {}, 'POST')).status, 405);
});

test('tidak bisa dibingkai, dan API menolak permintaan dari situs lain', async () => {
  assert.match((await get('/pipeline')).headers['content-security-policy'] ?? '', /frame-ancestors 'none'/);
  for (const site of ['cross-site', 'same-site']) assert.equal((await get('/api/team', { 'sec-fetch-site': site })).status, 403);
  for (const site of ['same-origin', 'none']) assert.equal((await get('/api/content', { 'sec-fetch-site': site })).status, 200);
});

test('URL rusak tidak mematikan server', async () => {
  assert.equal((await get('//')).status, 404);
  assert.equal((await get('/api/content')).status, 200);
});

const post = (url, body, headers) => new Promise((resolve, reject) => {
  const req = http.request({ host: '127.0.0.1', port, path: url, method: 'POST', headers: { 'content-length': Buffer.byteLength(body), ...headers } }, (res) => {
    let out = '';
    res.on('data', (d) => (out += d));
    res.on('end', () => resolve({ status: res.statusCode, body: out }));
  });
  req.on('error', reject);
  req.end(body);
});

test('unggah rekaman: hanya dari halaman sendiri, ke folder konten terdaftar, dan harus audio', async () => {
  const url = (folder, name = 'a.wav') => `/api/recording?folder=${encodeURIComponent(folder)}&name=${name}`;
  const ok = { origin: `http://127.0.0.1:${port}`, 'content-type': 'application/octet-stream' };
  assert.equal((await post(url('1 Januari 2027/a'), 'x', { 'content-type': 'application/octet-stream' })).status, 403);
  assert.equal((await post(url('1 Januari 2027/a'), 'x', { ...ok, origin: 'http://jahat.example' })).status, 403);
  assert.equal((await post(url('1 Januari 2027/a'), 'x', { ...ok, 'content-type': 'text/plain' })).status, 415);
  assert.equal((await post(url('../..'), 'x', ok)).status, 400);
  assert.equal((await post(url('1 Januari 2027/a'), 'bukan audio', ok)).status, 400);
});
