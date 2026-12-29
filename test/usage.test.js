import { test, beforeEach, afterEach } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, mkdir, rm } from 'node:fs/promises';
import { DatabaseSync } from 'node:sqlite';
import http from 'node:http';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { limitReader, readTokens } from '../lib/usage.js';
import { createServer } from '../server.js';

let base, profiles;
const NOW = Date.parse('2026-12-29T15:00:00') / 1000; // waktu lokal
const HARI = 86_400;

async function db(dir, rows) {
  await mkdir(dir, { recursive: true });
  const d = new DatabaseSync(path.join(dir, 'state.db'));
  d.exec('CREATE TABLE session_model_usage (input_tokens INTEGER, output_tokens INTEGER, cache_read_tokens INTEGER, cache_write_tokens INTEGER, reasoning_tokens INTEGER, last_seen REAL)');
  for (const r of rows) d.prepare('INSERT INTO session_model_usage VALUES (?,?,?,?,?,?)').run(...r);
  d.close();
}

beforeEach(async () => {
  base = await mkdtemp(path.join(tmpdir(), 'dash-'));
  profiles = path.join(base, 'profiles');
});
afterEach(() => rm(base, { recursive: true, force: true }));

test('token per profile: hari ini, 7 hari, semua; reasoning tidak dijumlah dua kali', async () => {
  await db(path.join(profiles, 'produksi'), [
    [1, 2, 3, 4, 2, NOW - 3600],
    [10, 20, 30, 40, 0, NOW - 3 * HARI],
    [100, 200, 300, 400, 0, NOW - 30 * HARI],
  ]);
  const p = (await readTokens(profiles, NOW)).find((x) => x.profile === 'produksi');
  assert.deepEqual(p.today, { input: 1, output: 2, cacheRead: 3, cacheWrite: 4, total: 10 });
  assert.equal(p.week.total, 110);
  assert.equal(p.all.total, 1110);
});

test('profile utama dan profile lain ikut dihitung; tanpa state.db atau tabel = nol', async () => {
  await db(base, [[5, 0, 0, 0, 0, NOW]]); // ~/.hermes/state.db milik profile default
  await db(path.join(profiles, 'claude'), [[7, 0, 0, 0, 0, NOW]]);
  await mkdir(path.join(profiles, 'kosong'), { recursive: true });
  new DatabaseSync(path.join(profiles, 'kosong', 'state.db')).close();
  const list = await readTokens(profiles, NOW);
  const total = Object.fromEntries(list.map((x) => [x.profile, x.all.total]));
  assert.deepEqual(total, { produser: 0, penjadwal: 0, copywriter: 0, factchecker: 0, illustrator: 0, produksi: 0, default: 5, claude: 7, kosong: 0 });
});

const show = (provider) => `Model:   m (${provider})\nGateway: running\n`;
const jawab = JSON.stringify({ provider: 'x', plan: 'Plus', unavailable_reason: null, rahasia: 'jangan diteruskan', windows: [{ label: 'Session', used_percent: 4, resets_at: '2026-12-29T13:20:00+00:00', detail: null }] });
let calls, gagal;
const run = async (args) => {
  calls.push(args);
  if (args[0] === 'profile') return show(['factchecker', 'illustrator'].includes(args[2]) ? 'openai-codex' : 'anthropic');
  if (gagal === args[1]) throw Object.assign(new Error('rc=1'), { stdout: '', stderr: 'token kedaluwarsa abc123' });
  return jawab;
};
const usageCalls = () => calls.filter((c) => c.includes('usage'));

beforeEach(() => { calls = []; gagal = null; });

test('limit ditanyakan sekali per provider, hanya kolom yang perlu yang diteruskan', async () => {
  const limits = await limitReader(run)();
  assert.deepEqual(usageCalls(), [['-p', 'produser', 'usage', '--json'], ['-p', 'factchecker', 'usage', '--json']]);
  assert.deepEqual(limits[0], {
    provider: 'anthropic', plan: 'Plus', error: null,
    profiles: ['produser', 'penjadwal', 'copywriter', 'produksi'],
    windows: [{ label: 'Session', used: 4, resetsAt: '2026-12-29T13:20:00+00:00' }],
  });
});

test('satu provider gagal tidak menjatuhkan yang lain, dan pesan mentahnya tidak ikut keluar', async () => {
  gagal = 'factchecker';
  const limits = await limitReader(run)();
  assert.equal(limits[0].error, null);
  assert.ok(limits[1].error);
  assert.doesNotMatch(JSON.stringify(limits), /abc123/);
});

test('limit di-cache supaya provider tidak ditanya terus-menerus', async () => {
  let jam = 0;
  const read = limitReader(run, { maxAge: 100, clock: () => jam });
  await Promise.all([read(), read()]);
  await read();
  assert.equal(usageCalls().length, 2);
  jam = 101;
  await read();
  assert.equal(usageCalls().length, 4);
});

test('/api/usage mengembalikan limit dan token', async () => {
  await db(path.join(profiles, 'produksi'), [[1, 1, 1, 1, 0, Date.now() / 1000]]);
  const server = createServer({ root: path.join(base, 'Konten'), run, profiles });
  await new Promise((r) => server.listen(0, '127.0.0.1', r));
  try {
    const body = await new Promise((resolve, reject) => {
      http.get(`http://127.0.0.1:${server.address().port}/api/usage`, (res) => {
        let text = '';
        res.on('data', (c) => { text += c; });
        res.on('end', () => resolve(JSON.parse(text)));
      }).on('error', reject);
    });
    assert.equal(body.limits.length, 2);
    assert.equal(body.tokens.find((t) => t.profile === 'produksi').today.total, 4);
  } finally {
    server.closeAllConnections();
    server.close();
  }
});
