import { test, beforeEach, afterEach } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, mkdir, writeFile, utimes, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { readProgress } from '../lib/progress.js';

let root, dir;
beforeEach(async () => {
  root = await mkdtemp(path.join(tmpdir(), 'prog-'));
  dir = path.join(root, '1 Januari 2027', 'judul');
  await mkdir(path.join(dir, 'results', 'source'), { recursive: true });
});
afterEach(() => rm(root, { recursive: true, force: true }));

async function file(name, at) {
  const f = path.join(dir, 'results', name);
  await writeFile(f, '');
  await utimes(f, at, at);
}
const task = (over) => ({ id: 't_1', title: 'Produksi', assignee: 'produksi', status: 'running', started_at: 1000, completed_at: null, workspace_path: dir, ...over });
const done = (s, assignee = 'produksi') => task({ id: `d${s}`, assignee, status: 'done', started_at: 1, completed_at: s + 1 });

test('hanya kartu berjalan; perkiraan lama = median kartu selesai milik divisi yang sama', async () => {
  const [p, ...rest] = await readProgress(root, [task(), done(100), done(900), done(700), done(5, 'copywriter')]);
  assert.equal(rest.length, 0);
  assert.deepEqual([p.typical, p.samples, p.contentId], [700, 3, '1 Januari 2027/judul']);
});

test('tahap produksi dibaca dari file yang ditulis setelah kartu mulai', async () => {
  await file('source/video.html', 500); // sisa produksi lama
  await file('source/raw.json', 1030);
  await file('source/captions.js', 1250);
  const [p] = await readProgress(root, [task()]);
  assert.deepEqual([p.percent, p.stepAt, p.step], [33, 1250, 'Menyusun video']);
});

test('belum ada file: 0%; versi 720p tidak tertukar dengan video utama', async () => {
  let [p] = await readProgress(root, [task()]);
  assert.deepEqual([p.percent, p.stepAt, p.step], [0, 1000, 'Membuat transkrip']);
  await file('judul - defadels (720x1280).mp4', 1700);
  [p] = await readProgress(root, [task()]);
  assert.deepEqual([p.percent, p.step], [92, 'Merapikan dan melapor']);
});

test('divisi lain tidak punya tahap file; produser tidak diberi perkiraan', async () => {
  const list = await readProgress(root, [task({ assignee: 'copywriter' }), task({ id: 't_2', assignee: 'produser' }), done(800, 'produser')]);
  assert.deepEqual(list.map((p) => [p.percent, p.step, p.typical]), [[null, null, null], [null, null, null]]);
});

test('folder di luar Konten tidak dibaca', async () => {
  const [p] = await readProgress(path.join(root, 'lain'), [task()]);
  assert.deepEqual([p.percent, p.contentId], [null, null]);
});
