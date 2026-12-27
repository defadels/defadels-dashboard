import { createWriteStream } from 'node:fs';
import { link, rm, stat } from 'node:fs/promises';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { pipeline } from 'node:stream/promises';
import { randomUUID } from 'node:crypto';
import path from 'node:path';

export const AUDIO = /\.(m4a|mp3|mpeg|wav|aac|aiff?|caf)$/i;
export const MAKS_REKAMAN = 200 * 1024 * 1024;
export class BadAudio extends Error {}
const run = promisify(execFile);

// Tim hanya menerima .m4a; afinfo/afconvert bawaan macOS memeriksa dan mengubahnya
export async function saveRecording(dir, name, input, { max = MAKS_REKAMAN } = {}) {
  const ext = path.extname(name).toLowerCase();
  if (!AUDIO.test(ext)) throw new BadAudio('format harus m4a, mp3, mpeg, wav, aac, aiff, atau caf');
  const base = path.basename(name).slice(0, -ext.length)
    .replace(/[^\p{L}\p{N} ()_.-]/gu, '').replace(/^[. ]+/, '').slice(0, 60).trim() || 'Rekaman';
  const assets = path.join(dir, 'assets');
  const tmp = path.join(assets, `.unggah-${randomUUID()}${ext}`);
  const converted = `${tmp}.hasil.m4a`;
  try {
    let size = 0;
    await pipeline(input, async function* (source) {
      for await (const chunk of source) {
        if ((size += chunk.length) > max) throw new BadAudio('file terlalu besar');
        yield chunk;
      }
    }, createWriteStream(tmp, { flags: 'wx' }));
    if (!(await stat(tmp)).size) throw new BadAudio('file kosong');
    let source = tmp;
    try {
      // Akhiran nama tidak bisa dipercaya: hanya wadah MPEG-4 asli yang dipakai apa adanya
      const asli = ext === '.m4a' && /File type ID:\s+(m4af|mp4f)/.test((await run('/usr/bin/afinfo', [tmp])).stdout);
      if (!asli) {
        // afconvert menebak format dari akhiran, jadi nama yang salah dibiarkan ia tolak atau baca dari isinya
        await run('/usr/bin/afconvert', ['-f', 'm4af', '-d', 'aac', tmp, converted]);
        source = converted;
      }
    } catch {
      throw new BadAudio('file tidak terbaca sebagai audio');
    }
    for (let n = 1; ; n++) {
      const target = n === 1 ? `${base}.m4a` : `${base} (${n}).m4a`;
      try {
        await link(source, path.join(assets, target)); // gagal bila sudah ada, jadi tidak pernah menimpa
        return target;
      } catch (e) {
        if (e.code !== 'EEXIST') throw e;
      }
    }
  } finally {
    await Promise.all([rm(tmp, { force: true }), rm(converted, { force: true })]);
  }
}
