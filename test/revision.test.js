import { test, beforeEach, afterEach } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, mkdir, writeFile, readFile, utimes, rm } from 'node:fs/promises';
import http from 'node:http';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { createServer } from '../server.js';
import { listContent } from '../lib/content.js';
import { buildTodo } from '../lib/todo.js';

const ID = '1 Januari 2027/a';
let base, root, server, port, tasks, calls;

const run = async (args) => {
  calls.push(args);
  if (args[1] === 'list') return JSON.stringify(tasks);
  if (args[1] === 'create') return JSON.stringify({ id: 't_abc1' });
  return '';
};
const file = (name) => path.join(root, ID, name);
// Umur file diatur sendiri supaya urutan "lebih baru" tidak bergantung pada kecepatan tes
async function put(name, body = '', minutesAgo = 60) {
  await mkdir(path.dirname(file(name)), { recursive: true });
  await writeFile(file(name), body);
  const at = new Date(Date.now() - minutesAgo * 60_000);
  await utimes(file(name), at, at);
}
const verdict = '# Cek fakta: x\nVerdict: LOLOS\n';
const produced = async () => {
  await put('assets/script.md', 'naskah');
  await put('assets/factcheck.md', verdict);
  await put('assets/Rekaman.m4a');
  await put('assets/cover.png');
  await put('assets/logo.png');
  await put('references/r.mp4');
  await put('results/A - defadels.mp4');
  await put('results/Cover - A.png');
  await put('results/caption-instagram.md');
};
const one = async () => (await listContent(root))[0];
const post = (url, data) => new Promise((resolve, reject) => {
  const req = http.request({ host: '127.0.0.1', port, path: url, method: 'POST', headers: { origin: `http://127.0.0.1:${port}`, 'content-type': 'application/json' } }, (res) => {
    let body = '';
    res.on('data', (c) => { body += c; });
    res.on('end', () => resolve({ status: res.statusCode, body }));
  });
  req.on('error', reject);
  req.end(JSON.stringify(data));
});
const revise = (data) => post('/api/revision', { folder: ID, scope: 'video', note: 'Teks terlalu kecil', ...data });
const creates = () => calls.filter((c) => c[1] === 'create');
const badan = () => creates().at(-1).find((a) => a.startsWith('--body='));

beforeEach(async () => {
  base = await mkdtemp(path.join(tmpdir(), 'dash-'));
  root = path.join(base, 'Konten');
  await mkdir(file('assets'), { recursive: true });
  tasks = [];
  calls = [];
  server = createServer({ root, run });
  await new Promise((r) => server.listen(0, '127.0.0.1', r));
  port = server.address().port;
});
afterEach(async () => {
  server.closeAllConnections();
  await new Promise((r) => server.close(r));
  await rm(base, { recursive: true, force: true });
});

test('revisi video: ditulis ke assets/revisi.md, kartu produser hanya minta produksi ulang tanpa menghapus hasil lama', async () => {
  await produced();
  assert.equal((await revise()).status, 200);
  assert.match(await readFile(file('assets/revisi.md'), 'utf8'), /Bagian: video[\s\S]*Teks terlalu kecil/);
  assert.match(badan(), /REVISI dari pemilik \(bagian: video\)[\s\S]*Teks terlalu kecil/);
  assert.match(badan(), /gambar baru[\s\S]*kartu Illustrator dulu/);
  assert.match(badan(), /results\/versi-lama\/rev-\d+\//); // folder per revisi: cadangan lama tidak tertimpa
  assert.match(badan(), /idempotency-key/);
  const c = await one();
  assert.equal(c.revision.pending, true);
  assert.equal(c.stages.production, false);
  assert.match(c.waiting, /Revisi video/);
});

test('revisi selesai begitu hasil bagian itu lebih baru dari permintaan', async () => {
  await produced();
  await revise({ scope: 'cover' });
  await put('results/A - defadels.mp4', '', -1); // video baru tidak menyelesaikan revisi cover
  assert.equal((await one()).revision.pending, true);
  await put('results/Cover - A.png', '', -1);
  const c = await one();
  assert.equal(c.revision.pending, false);
  assert.equal(c.stages.production, true);
});

test('revisi naskah: verdict dan rekaman lama tidak berlaku sampai ada yang baru', async () => {
  await produced();
  await revise({ scope: 'naskah' });
  assert.match(badan(), /script\.md[\s\S]*factcheck\.md[\s\S]*BERHENTI/);
  let c = await one();
  assert.deepEqual([c.stages.fact, c.stages.recording, c.waiting], [null, false, null]);

  await put('assets/script.md', 'naskah baru', -1);
  await put('assets/factcheck.md', verdict, -2);
  c = await one();
  assert.deepEqual([c.stages.fact, c.stages.recording], ['lolos', false]);
  assert.match(c.waiting, /rekaman \.m4a/);
  const [tugas] = buildTodo([c], { entries: [{ contentId: ID, iso: '2027-01-01', status: 'tayang' }] }, [], '2026-12-30');
  assert.equal(tugas.kind, 'rekam'); // sudah tayang pun tetap ditagih selama revisinya terbuka

  await put('assets/Rekaman (2).m4a', '', -3);
  c = await one();
  assert.equal(c.stages.recording, true);
  assert.deepEqual(c.missing, []);
});

test('jalankan produser saat revisi belum selesai ikut membawa isi revisi', async () => {
  await produced();
  await revise();
  assert.equal((await post('/api/run-producer', { folder: ID })).status, 200);
  assert.match(badan(), /REVISI dari pemilik[\s\S]*Teks terlalu kecil/);
});

test('batalkan revisi: status kembali selesai, riwayat tetap ada', async () => {
  await produced();
  await revise();
  assert.equal((await post('/api/revision', { folder: ID, cancel: true })).status, 200);
  assert.equal((await one()).stages.production, true);
  assert.match(await readFile(file('assets/revisi.md'), 'utf8'), /Teks terlalu kecil/);
  assert.equal(creates().length, 1);
});

test('revisi ditolak: kartu masih aktif, isian tidak sah, atau belum ada yang bisa direvisi', async () => {
  await put('assets/script.md', 'naskah');
  assert.equal((await revise()).status, 400); // belum ada video
  for (const bad of [{ scope: 'semua' }, { scope: 'naskah', note: '  ' }, { scope: 'naskah', note: 7 }, { scope: 'naskah', note: 'x'.repeat(2001) }]) {
    assert.equal((await revise(bad)).status, 400, JSON.stringify(bad));
  }
  tasks = [{ id: 't_1', status: 'running', assignee: 'produksi', workspace_path: path.join(root, ID) }];
  assert.equal((await revise({ scope: 'naskah' })).status, 409);
  await assert.rejects(readFile(file('assets/revisi.md')), { code: 'ENOENT' });
  assert.equal(creates().length, 0);
});
