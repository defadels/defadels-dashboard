import { test, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import { setModel, modelCatalog, Conflict, MODELS } from '../lib/hermes.js';

let cfg, calls, gagal, fallback;
// Meniru perilaku Hermes: ganti provider menghapus base_url dan api_mode
const run = async (args) => {
  calls.push(args);
  if (args.includes('get')) {
    if (args.includes('model')) return JSON.stringify(cfg);
    if (args.includes('fallback_providers')) return JSON.stringify(fallback);
    throw Object.assign(new Error('rc=1'), { stderr: 'Config key not set: fallback_model' });
  }
  if (args.includes('set')) {
    const [key, value] = args.slice(-2);
    const k = key.replace('model.', '');
    if (gagal === `set ${k}`) { gagal = null; throw new Error('gagal tulis'); }
    if (k === 'provider' && value !== cfg.provider) { delete cfg.base_url; delete cfg.api_mode; }
    cfg[k] = value;
    return '';
  }
  if (args.includes('-z')) {
    if (cfg.default === 'claude-salah') throw Object.assign(new Error('rc=2'), { stdout: 'x\nProvider said: HTTP 404: model: claude-salah\n' });
    return 'OK\n';
  }
  throw new Error('tak dikenal');
};
const awal = { default: 'claude-a', provider: 'anthropic', base_url: 'https://api.anthropic.com', api_mode: 'anthropic_messages' };
beforeEach(() => { cfg = { ...awal }; calls = []; gagal = null; fallback = []; });

test('profile dengan model cadangan ditolak: verifikasi bisa lolos palsu', async () => {
  fallback = [{ provider: 'openai-codex', model: 'x' }];
  await assert.rejects(setModel('penjadwal', 'anthropic', 'claude-salah', run), (e) => e instanceof Conflict && /cadangan/.test(e.message));
  assert.ok(!calls.some((c) => c.includes('set')));
});

test('pengaturan cadangan tidak terbaca: jangan menulis apa pun', async () => {
  const rusak = async (args) => { if (args.includes('fallback_providers')) throw new Error('rusak'); return run(args); };
  await assert.rejects(setModel('penjadwal', 'anthropic', 'claude-b', rusak));
  assert.ok(!calls.some((c) => c.includes('set')));
});

test('ganti model lalu verifikasi ke provider', async () => {
  await setModel('penjadwal', 'openai-codex', 'gpt-x', run);
  assert.deepEqual(cfg, { default: 'gpt-x', provider: 'openai-codex' });
  assert.deepEqual(calls.at(-1).slice(0, 3), ['-p', 'penjadwal', '-z']);
});

test('model ditolak provider: konfigurasi lama dipulihkan utuh, alasan disampaikan', async () => {
  await assert.rejects(setModel('penjadwal', 'anthropic', 'claude-salah', run), (e) => e instanceof Conflict && /HTTP 404/.test(e.message) && /dipulihkan/.test(e.message));
  assert.deepEqual(cfg, awal);
});

test('gagal di tengah penulisan juga dipulihkan', async () => {
  gagal = 'set default';
  await assert.rejects(setModel('penjadwal', 'openai-codex', 'gpt-x', run), Conflict);
  assert.deepEqual(cfg, awal);
});

test('pemulihan gagal dilaporkan terang-terangan beserta nilai lama', async () => {
  const rusak = async (args) => {
    if (args.includes('set') && cfg.default === 'claude-salah') throw new Error('disk penuh');
    return run(args);
  };
  await assert.rejects(setModel('penjadwal', 'anthropic', 'claude-salah', rusak), /GAGAL dipulihkan.*claude-a/s);
});

test('katalog diambil dari Hermes lalu di-cache', async () => {
  let n = 0;
  const catalog = modelCatalog(async () => { n++; return JSON.stringify({ anthropic: ['a1', 'a2'], 'openai-codex': ['c1'] }); });
  assert.deepEqual(await catalog(), { models: { anthropic: ['a1', 'a2'], 'openai-codex': ['c1'] }, cadangan: false });
  await catalog();
  assert.equal(n, 1);
});

test('katalog tidak terbaca atau kosong: daftar cadangan, ditandai, dicoba lagi', async () => {
  let n = 0;
  const catalog = modelCatalog(async () => { if (++n === 1) throw new Error('x'); return '{"anthropic":[],"openai-codex":["c1"]}'; });
  assert.deepEqual(await catalog(), { models: MODELS, cadangan: true });
  assert.equal((await catalog()).cadangan, true);
  assert.equal(n, 2);
});
