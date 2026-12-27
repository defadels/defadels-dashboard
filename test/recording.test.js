import { test, beforeEach, afterEach } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, mkdir, writeFile, readFile, readdir, rm } from 'node:fs/promises';
import { Readable } from 'node:stream';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { saveRecording, BadAudio } from '../lib/recording.js';

let dir;
beforeEach(async () => { dir = await mkdtemp(path.join(tmpdir(), 'rek-')); await mkdir(path.join(dir, 'assets')); });
afterEach(() => rm(dir, { recursive: true, force: true }));

// WAV mono 8 kHz berisi hening, 0,1 detik
function wav() {
  const data = Buffer.alloc(1600);
  const h = Buffer.alloc(44);
  h.write('RIFF', 0); h.writeUInt32LE(36 + data.length, 4); h.write('WAVEfmt ', 8); h.writeUInt32LE(16, 16);
  h.writeUInt16LE(1, 20); h.writeUInt16LE(1, 22); h.writeUInt32LE(8000, 24); h.writeUInt32LE(16000, 28);
  h.writeUInt16LE(2, 32); h.writeUInt16LE(16, 34); h.write('data', 36); h.writeUInt32LE(data.length, 40);
  return Buffer.concat([h, data]);
}
const save = (name, bytes, opts) => saveRecording(dir, name, Readable.from([bytes]), opts);
const assets = async () => (await readdir(path.join(dir, 'assets'))).sort();

test('format lain diubah ke .m4a asli, lalu .m4a diterima apa adanya', async () => {
  assert.equal(await save('Suara Ku.wav', wav()), 'Suara Ku.m4a');
  const m4a = await readFile(path.join(dir, 'assets/Suara Ku.m4a'));
  assert.equal(m4a.subarray(4, 8).toString(), 'ftyp');
  assert.equal(await save('dua.m4a', m4a), 'dua.m4a');
  assert.deepEqual(await assets(), ['Suara Ku.m4a', 'dua.m4a']);
});

test('WAV yang diberi nama .m4a tetap diubah', async () => {
  assert.equal(await save('palsu.m4a', wav()), 'palsu.m4a');
  assert.equal((await readFile(path.join(dir, 'assets/palsu.m4a'))).subarray(4, 8).toString(), 'ftyp');
});

test('tidak pernah menimpa file yang sudah ada', async () => {
  await writeFile(path.join(dir, 'assets/r.m4a'), 'asli');
  assert.equal(await save('r.wav', wav()), 'r (2).m4a');
  assert.equal(await readFile(path.join(dir, 'assets/r.m4a'), 'utf8'), 'asli');
});

test('nama berbahaya dibersihkan dan tidak keluar dari assets/', async () => {
  assert.equal(await save('../../.zshrc.wav', wav()), 'zshrc.m4a');
  assert.deepEqual(await assets(), ['zshrc.m4a']);
  assert.deepEqual(await readdir(dir), ['assets']);
});

test('ditolak tanpa meninggalkan file: bukan audio, kosong, atau terlalu besar', async () => {
  await assert.rejects(save('a.exe', wav()), BadAudio);
  await assert.rejects(save('a.mp3', Buffer.from('bukan audio')), BadAudio);
  await assert.rejects(save('a.m4a', Buffer.from('bukan audio')), BadAudio);
  await assert.rejects(save('a.wav', Buffer.alloc(0)), BadAudio);
  await assert.rejects(save('a.wav', wav(), { max: 100 }), BadAudio);
  assert.deepEqual(await assets(), []);
});
