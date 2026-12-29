import { test, beforeEach, afterEach } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, mkdir, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { readActivity } from '../lib/activity.js';

let root;
beforeEach(async () => { root = await mkdtemp(path.join(tmpdir(), 'akt-')); });
afterEach(() => rm(root, { recursive: true, force: true }));

const NOW = 10_000;
const call = (name, args) => JSON.stringify([{ function: { name, arguments: JSON.stringify(args) } }]);
async function db(profile, rows) {
  await mkdir(path.join(root, profile), { recursive: true });
  const d = new DatabaseSync(path.join(root, profile, 'state.db'));
  d.exec('CREATE TABLE messages (id INTEGER PRIMARY KEY, role TEXT, content TEXT, tool_calls TEXT, timestamp REAL)');
  const ins = d.prepare('INSERT INTO messages (role, content, tool_calls, timestamp) VALUES (?, ?, ?, ?)');
  for (const [role, calls, at, content = 'rahasia'] of rows) ins.run(role, content, calls, at);
  d.close();
}
const one = async (rows) => { await db('produksi', rows); return (await readActivity(root, NOW)).produksi; };

test('profile tanpa database dianggap diam', async () => {
  assert.deepEqual((await readActivity(root, NOW)).copywriter, { busy: false, doing: null, at: null, recent: [] });
});

test('perintah yang masih jalan: sibuk, diterjemahkan, tanpa isi perintah', async () => {
  const a = await one([
    ['assistant', call('read_file', { path: '/x/assets/script.md' }), NOW - 90],
    ['tool', null, NOW - 89],
    ['assistant', call('terminal', { command: 'python render.py video --token=abc' }), NOW - 30],
  ]);
  assert.deepEqual([a.busy, a.doing, a.at], [true, 'Merender video', NOW - 30]);
  assert.deepEqual(a.recent.map((r) => r.doing), ['Merender video', 'Membaca script.md']);
  assert.doesNotMatch(JSON.stringify(a), /abc|rahasia|\/x\//);
});

test('jawaban akhir berarti selesai; hasil alat berarti sedang berpikir', async () => {
  assert.equal((await one([['assistant', null, NOW - 5]])).busy, false);
  await rm(root, { recursive: true, force: true });
  const a = await one([['assistant', call('write_file', { path: 'brief.md' }), NOW - 9], ['tool', null, NOW - 5]]);
  assert.deepEqual([a.busy, a.doing], [true, 'Sedang berpikir']);
});

test('membuat gambar disebut begitu', async () => {
  assert.equal((await one([['assistant', call('image_generate', { prompt: 'rahasia' }), NOW - 5]])).doing, 'Membuat gambar');
});

test('sesi yang terputus lama tidak dianggap sibuk selamanya', async () => {
  assert.equal((await one([['assistant', call('web_search', {}), NOW - 3600]])).busy, false);
});
