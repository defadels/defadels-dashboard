import { readdir, readFile, realpath, stat } from 'node:fs/promises';
import path from 'node:path';
import { AUDIO } from './recording.js';
import { readRevision, sesudahNaskah } from './revision.js';

const BULAN = ['januari', 'februari', 'maret', 'april', 'mei', 'juni', 'juli', 'agustus', 'september', 'oktober', 'november', 'desember'];
const TEKS = new Set(['.md', '.txt', '.json']);
const MAKS_BYTE = 200_000;

async function entries(dir) {
  try {
    return (await readdir(dir, { withFileTypes: true })).filter((e) => !e.name.startsWith('.'));
  } catch (e) {
    if (e.code === 'ENOENT') return [];
    throw e;
  }
}
const names = async (dir) => (await entries(dir)).filter((e) => e.isFile()).map((e) => e.name).sort();
const dirs = async (dir) => (await entries(dir)).filter((e) => e.isDirectory()).map((e) => e.name);

// "30 Januari 2026" -> "2026-01-30"; bukan tanggal nyata -> null
export function parseDate(name) {
  const m = /^(\d{1,2}) (\S+) (\d{4})$/.exec(name);
  const bulan = m ? BULAN.indexOf(m[2].toLowerCase()) + 1 : 0;
  if (!bulan) return null;
  const iso = `${m[3]}-${String(bulan).padStart(2, '0')}-${m[1].padStart(2, '0')}`;
  const d = new Date(`${iso}T00:00:00Z`);
  return !Number.isNaN(d.getTime()) && d.toISOString().startsWith(iso) ? iso : null;
}
const dateKey = (name) => Number(parseDate(name)?.replaceAll('-', '') ?? 0);

async function verdictOf(file) {
  const line = (await readFile(file, 'utf8')).split('\n')[1] ?? '';
  const m = /^\**Verdict:\**\s*\**(LOLOS|REVISI)\**\s*$/i.exec(line.trim());
  return m ? m[1].toLowerCase() : 'unknown';
}

async function readItem(root, date, title) {
  const dir = path.join(root, date, title);
  const [assets, references, results] = await Promise.all(['assets', 'references', 'results'].map((s) => names(path.join(dir, s))));
  const ilustrasi = await names(path.join(dir, 'assets', 'ilustrasi'));
  const has = (list, re) => list.some((n) => re.test(n));
  const revision = await readRevision(dir);
  // Selama revisi terbuka, konten dianggap belum selesai lagi
  let rekaman = assets;
  let factBerlaku = true;
  if (revision?.pending && revision.scope === 'naskah') {
    ({ fact: factBerlaku, rekaman } = await sesudahNaskah(dir, assets, revision.at));
  }
  const stages = {
    brief: assets.includes('brief.md'),
    script: assets.includes('script.md'),
    fact: factBerlaku && assets.includes('factcheck.md') ? await verdictOf(path.join(dir, 'assets', 'factcheck.md')) : null,
    recording: has(rekaman, AUDIO),
    production: has(results, /\.mp4$/i) && !revision?.pending,
  };
  const missing = [
    [stages.fact === 'lolos', 'cek fakta LOLOS'],
    [has(rekaman, /\.m4a$/i), stages.recording ? 'rekaman berformat .m4a' : 'rekaman .m4a'],
    [has(assets, /cover.*\.(jpe?g|png|webp)$/i), 'cover buku'],
    [has(assets, /logo.*\.(jpe?g|png|webp|svg)$/i), 'logo'],
    [has(references, /\.mp4$/i), 'video referensi .mp4'],
  ].filter(([ok]) => !ok).map(([, label]) => label);

  let waiting = null;
  if (!stages.production) {
    if (stages.fact === 'revisi') waiting = 'Cek fakta minta revisi';
    else if (stages.fact === 'unknown') waiting = 'Verdict di factcheck.md tidak terbaca';
    else if (stages.fact === 'lolos') waiting = missing.length ? `Belum ada: ${missing.join(', ')}` : 'Aset lengkap, siap diproduksi';
    if (revision?.pending && waiting === 'Aset lengkap, siap diproduksi') waiting = `Revisi ${revision.scope} belum selesai`;
  }
  return { id: `${date}/${title}`, date, title, stages, missing, waiting, revision, files: { assets, references, results, ...(ilustrasi.length && { 'assets/ilustrasi': ilustrasi }) } };
}

export async function listContent(root) {
  await stat(root); // folder Konten hilang = error, bukan daftar kosong
  const items = [];
  for (const date of await dirs(root)) {
    for (const title of await dirs(path.join(root, date))) {
      if ((await dirs(path.join(root, date, title))).includes('assets')) items.push(await readItem(root, date, title));
    }
  }
  // Yang masih harus dikerjakan di atas (tayang terdekat dulu); yang sudah diproduksi di bawah
  const done = (c) => Number(c.stages.production);
  return items.sort((a, b) => done(a) - done(b)
    || (done(a) ? dateKey(b.date) - dateKey(a.date) : dateKey(a.date) - dateKey(b.date))
    || a.title.localeCompare(b.title));
}

// Hanya folder konten yang benar-benar terdaftar; null bila bukan
export async function contentDir(root, id) {
  return (await listContent(root)).some((c) => c.id === id) ? path.join(root, id) : null;
}

export async function readContentFile(root, rel) {
  const base = await realpath(root);
  const file = await realpath(path.resolve(base, rel)); // realpath: symlink ikut diperiksa
  if (!file.startsWith(base + path.sep)) throw new Error('di luar folder Konten');
  if (!TEKS.has(path.extname(file).toLowerCase())) throw new Error('bukan file teks');
  if ((await stat(file)).size > MAKS_BYTE) throw new Error('file terlalu besar');
  return readFile(file, 'utf8');
}
