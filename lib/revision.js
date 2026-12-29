// Revisi dari pemilik: permintaannya disimpan di assets/revisi.md, selesai-tidaknya dibaca dari umur file
import { readdir, readFile, stat } from 'node:fs/promises';
import path from 'node:path';
import { AUDIO } from './recording.js';

// Hasil yang menandakan revisi bagian itu sudah dikerjakan
export const BAGIAN = {
  naskah: /\.mp4$/i,
  video: /\.mp4$/i,
  cover: /\.(png|jpe?g)$/i,
  caption: /^caption.*\.md$/i,
};
export const PEMISAH = '<!-- revisi -->';

const umur = async (file) => {
  try {
    return (await stat(file)).mtimeMs;
  } catch (e) {
    if (e.code === 'ENOENT') return null;
    throw e;
  }
};

export async function readRevision(dir) {
  const file = path.join(dir, 'assets', 'revisi.md');
  const at = await umur(file);
  if (at === null) return null;
  const blok = (await readFile(file, 'utf8')).split(PEMISAH)[1] ?? '';
  const m = /^\s*Bagian: (\w+)\nDiminta: .*\n\n([\s\S]*)$/.exec(blok);
  if (!m || !Object.hasOwn(BAGIAN, m[1])) return null; // dibatalkan atau ditulis tangan
  const results = path.join(dir, 'results');
  const hasil = await readdir(results).catch(() => []);
  const baru = await Promise.all(hasil.filter((n) => BAGIAN[m[1]].test(n)).map(async (n) => (await umur(path.join(results, n))) > at));
  return { scope: m[1], text: m[2].trim(), at, pending: !baru.includes(true) };
}

// Saat naskah diubah, verdict dan rekaman yang lebih tua dari naskah baru tidak berlaku
export async function sesudahNaskah(dir, assets, at) {
  const file = (n) => path.join(dir, 'assets', n);
  const naskah = await umur(file('script.md'));
  if (!(naskah > at)) return { fact: false, rekaman: [] };
  const rekaman = [];
  for (const n of assets.filter((n) => AUDIO.test(n))) if ((await umur(file(n))) > naskah) rekaman.push(n);
  return { fact: (await umur(file('factcheck.md'))) >= naskah, rekaman };
}
