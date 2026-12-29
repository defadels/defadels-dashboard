import { test, beforeEach, afterEach } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, mkdir, writeFile, symlink, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { listContent, readContentFile } from '../lib/content.js';

let base, root;
beforeEach(async () => {
  base = await mkdtemp(path.join(tmpdir(), 'dash-'));
  root = path.join(base, 'Konten');
  await mkdir(root);
});
afterEach(() => rm(base, { recursive: true, force: true }));

async function make(id, files) {
  await mkdir(path.join(root, id, 'assets'), { recursive: true });
  for (const [name, body] of Object.entries(files)) {
    await mkdir(path.dirname(path.join(root, id, name)), { recursive: true });
    await writeFile(path.join(root, id, name), body);
  }
}
const one = async () => (await listContent(root))[0];
const verdict = (v) => `# Cek fakta: x\nVerdict: ${v}\n`;
const complete = {
  'assets/factcheck.md': verdict('LOLOS'),
  'assets/Recording (1).m4a': '',
  'assets/book cover.jpg': '',
  'assets/profile:logo.png': '',
  'references/a.mp4': '',
};

test('folder kosong: semua tahap belum, tidak menunggu pemilik', async () => {
  await make('1 Januari 2027/a', {});
  const c = await one();
  assert.deepEqual(c.stages, { brief: false, script: false, fact: null, recording: false, production: false });
  assert.equal(c.waiting, null);
});

test('file lepas dan folder tanpa assets/ diabaikan', async () => {
  await mkdir(path.join(root, '1 Januari 2027/tanpa-assets'), { recursive: true });
  await writeFile(path.join(root, 'catatan.txt'), '');
  await writeFile(path.join(root, '1 Januari 2027/video.mp4'), '');
  assert.deepEqual(await listContent(root), []);
});

test('konten lama: ada video hasil tanpa brief/naskah, tidak menunggu apa pun', async () => {
  await make('1 Januari 2027/a', { 'assets/r.m4a': '', 'results/v.mp4': '' });
  const c = await one();
  assert.equal(c.stages.production, true);
  assert.equal(c.stages.brief, false);
  assert.equal(c.waiting, null);
});

test('gambar dari Illustrator tampil sebagai folder sendiri, hanya kalau ada', async () => {
  await make('1 Januari 2027/a', {});
  assert.deepEqual(Object.keys((await one()).files), ['assets', 'references', 'results']);
  await make('1 Januari 2027/a', { 'assets/ilustrasi/daftar.md': '', 'assets/ilustrasi/senang.png': '' });
  assert.deepEqual((await one()).files['assets/ilustrasi'], ['daftar.md', 'senang.png']);
});

test('mp4 di subfolder results/ bukan hasil produksi', async () => {
  await make('1 Januari 2027/a', { 'results/uji/x.mp4': '' });
  assert.equal((await one()).stages.production, false);
});

test('LOLOS tapi aset kurang: menunggu pemilik dan menyebut yang kurang', async () => {
  await make('1 Januari 2027/a', { 'assets/factcheck.md': verdict('LOLOS') });
  const c = await one();
  assert.equal(c.stages.fact, 'lolos');
  assert.deepEqual(c.missing, ['rekaman .m4a', 'cover buku', 'logo', 'video referensi .mp4']);
  assert.match(c.waiting, /rekaman \.m4a/);
});

test('LOLOS dan aset lengkap: tidak ada yang kurang', async () => {
  await make('1 Januari 2027/a', complete);
  const c = await one();
  assert.deepEqual(c.missing, []);
  assert.match(c.waiting, /siap diproduksi/i);
});

test('REVISI menunggu pemilik', async () => {
  await make('1 Januari 2027/a', { ...complete, 'assets/factcheck.md': verdict('REVISI') });
  const c = await one();
  assert.equal(c.stages.fact, 'revisi');
  assert.match(c.waiting, /revisi/i);
});

test('verdict yang masih template atau rusak tidak dianggap LOLOS', async () => {
  await make('1 Januari 2027/a', { ...complete, 'assets/factcheck.md': verdict('LOLOS | REVISI') });
  const c = await one();
  assert.equal(c.stages.fact, 'unknown');
  assert.ok(c.missing.includes('cek fakta LOLOS'));
});

test('belum diproduksi di atas dari tanggal terdekat; yang selesai di bawah, terbaru dulu', async () => {
  await make('2 Februari 2026/nanti', {});
  await make('30 Januari 2026/dekat', {});
  await make('1 Januari 2026/lama-selesai', { 'results/v.mp4': '' });
  await make('5 Januari 2026/baru-selesai', { 'results/v.mp4': '' });
  assert.deepEqual((await listContent(root)).map((c) => c.title), ['dekat', 'nanti', 'baru-selesai', 'lama-selesai']);
});

test('rekaman selain .m4a terbaca, tapi masih diminta dalam .m4a', async () => {
  await make('1 Januari 2027/a', { 'assets/factcheck.md': verdict('LOLOS'), 'assets/New Recording.mpeg': '' });
  const c = await one();
  assert.equal(c.stages.recording, true);
  assert.ok(c.missing.includes('rekaman berformat .m4a'));
});

test('baca file teks di dalam Konten', async () => {
  await make('1 Januari 2027/a', { 'assets/script.md': 'halo' });
  assert.equal(await readContentFile(root, '1 Januari 2027/a/assets/script.md'), 'halo');
});

test('tolak path keluar, symlink keluar, dan file bukan teks', async () => {
  await writeFile(path.join(base, 'rahasia.md'), 's');
  await symlink(path.join(base, 'rahasia.md'), path.join(root, 'link.md'));
  await writeFile(path.join(root, '.env'), 's');
  await writeFile(path.join(root, 'v.mp4'), 's');
  for (const p of ['../rahasia.md', path.join(base, 'rahasia.md'), 'link.md', '.env', 'v.mp4', '', 'tidak-ada.md']) {
    await assert.rejects(readContentFile(root, p), undefined, p);
  }
});
