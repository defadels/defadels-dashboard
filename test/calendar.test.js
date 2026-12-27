import { test, beforeEach, afterEach } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, mkdir, writeFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { readCalendar } from '../lib/calendar.js';

let root;
beforeEach(async () => { root = await mkdtemp(path.join(tmpdir(), 'kal-')); });
afterEach(() => rm(root, { recursive: true, force: true }));

const folder = (id) => mkdir(path.join(root, id, 'assets'), { recursive: true });
const tulis = (text) => writeFile(path.join(root, 'kalender.md'), text);
const TABEL = `# Kalender Konten defadels

Status: dijadwalkan -> script -> tayang

| Tanggal | Format | Tema / Judul | Status | Catatan |
|---|---|---|---|---|
| 30 Januari 2026 | Reels | psychology of money 1 | produksi | ada \\| garis |
| minggu depan | Reels | tema baru | dijadwalkan |

Catatan: folder lama belum dimasukkan.
`;

test('belum ada kalender.md bukan error; semua folder dianggap belum tercatat', async () => {
  await folder('1 Januari 2027/a');
  assert.deepEqual(await readCalendar(root), { exists: false, entries: [], notes: [], unlisted: ['1 Januari 2027/a'] });
});

test('baca baris tabel, tanggal, tautan folder, dan catatan', async () => {
  await folder('30 Januari 2026/psychology of money 1');
  await folder('30 Januari 2026/psychology of money 2');
  await tulis(TABEL);
  const k = await readCalendar(root);
  assert.equal(k.exists, true);
  assert.deepEqual(k.entries[0], {
    date: '30 Januari 2026', iso: '2026-01-30', format: 'Reels', title: 'psychology of money 1',
    status: 'produksi', note: 'ada | garis', contentId: '30 Januari 2026/psychology of money 1',
  });
  assert.deepEqual([k.entries[1].iso, k.entries[1].note, k.entries[1].contentId], [null, '', null]);
  assert.deepEqual(k.notes, ['Catatan: folder lama belum dimasukkan.']);
  assert.deepEqual(k.unlisted, ['30 Januari 2026/psychology of money 2']);
});

test('tanggal yang tidak ada di kalender dunia tidak diterima', async () => {
  await tulis('| Tanggal | Format | Tema / Judul | Status |\n|---|---|---|---|\n| 31 Februari 2026 | R | x | script |\n');
  assert.equal((await readCalendar(root)).entries[0].iso, null);
});

const SLOT = `| No | Tanggal tayang | Pilar | Tema / Judul | Status | Catatan |
|---|---|---|---|---|---|
| 1 | Sabtu, 26 Desember 2026 | Buku | psychology of money 2 (Morgan Housel) | tayang | a |
| 4 | Kamis, 31 Desember 2026 | Teknologi | Usulan: bug komputer pertama, kisah ngengat | siap-rekam | b |
| 2 | Senin, 28 Desember 2026 | belum ditentukan | DILEWATI | dilewati | c |

| No | Brief siap | Naskah selesai | Aktual |
|---|---|---|---|
| 1 | selesai | selesai | tayang |
`;

test('format bernomor: kolom dibaca dari judulnya, tabel tenggat tidak dianggap jadwal', async () => {
  await folder('30 Januari 2026/psychology of money 2');
  await folder('31 Desember 2026/bug komputer pertama');
  await tulis(SLOT);
  const { entries, unlisted } = await readCalendar(root);
  assert.deepEqual(entries.map((e) => [e.iso, e.format, e.status]), [
    ['2026-12-26', 'Buku', 'tayang'], ['2026-12-31', 'Teknologi', 'siap-rekam'], ['2026-12-28', 'belum ditentukan', 'dilewati'],
  ]);
  assert.deepEqual(entries.map((e) => e.contentId), ['30 Januari 2026/psychology of money 2', '31 Desember 2026/bug komputer pertama', null]);
  assert.deepEqual(unlisted, []);
});

test('tenggat sesudah tanggal tayang tidak mundur setahun; tebal dan nama hari diterima', async () => {
  await tulis(`| No | Tanggal tayang | Tema / Judul | Status |
|---|---|---|---|
| 1 | Selasa, 29 Desember 2026 | a | siap-rekam |
| 2 | Jumat, 1 Januari 2027 | b | siap-rekam |

| No | Rekaman diterima |
|---|---|
| 1 | 30 Desember |
| 2 | **Rabu, 30 Desember** |
`);
  assert.deepEqual((await readCalendar(root)).entries.map((e) => e.recordBy), ['2026-12-30', '2026-12-30']);
});

test('tenggat rekaman diambil dari tabel tenggat, tahunnya mengikuti tanggal tayang', async () => {
  await tulis(`| No | Tanggal tayang | Tema / Judul | Status |
|---|---|---|---|
| 3 | Selasa, 29 Desember 2026 | a | siap-rekam |
| 5 | Jumat, 1 Januari 2027 | b | siap-rekam |

| No | Brief siap | Rekaman diterima |
|---|---|---|
| 3 | 26 Desember | 27 Desember (padat) |
| 5 | 27 Desember | 30 Desember |
`);
  assert.deepEqual((await readCalendar(root)).entries.map((e) => e.recordBy), ['2026-12-27', '2026-12-30']);
});
