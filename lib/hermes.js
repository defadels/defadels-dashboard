import '../public/moves.js';
import { execFile } from 'node:child_process';
import { existsSync, realpathSync } from 'node:fs';
import { mkdir, readFile, rename, rm, writeFile } from 'node:fs/promises';
import { randomUUID } from 'node:crypto';
import { PEMISAH, readRevision } from './revision.js';
import os from 'node:os';
import path from 'node:path';

const DIVISI = [
  ['produser', 'Koordinator, pintu masuk'],
  ['penjadwal', 'Kalender, tema, brief'],
  ['copywriter', 'Naskah voiceover'],
  ['factchecker', 'Cek fakta'],
  ['illustrator', 'Maskot, ilustrasi, stiker'],
  ['produksi', 'Video, cover, caption'],
];

// Tanpa shell: argumen tidak pernah ditafsirkan
export function hermes(args, bin = 'hermes') {
  return new Promise((resolve, reject) => {
    // 120 dtk: verifikasi model menunggu jawaban provider. cwd netral agar tidak memuat konteks proyek.
    execFile(bin, args, { timeout: 120_000, cwd: os.tmpdir() }, (err, stdout, stderr) => (err ? reject(Object.assign(err, { stdout, stderr })) : resolve(stdout)));
  });
}

// null = belum diatur
async function bacaConfig(profile, key, run) {
  try {
    return JSON.parse(await run(['-p', profile, 'config', 'get', key, '--json']));
  } catch (e) {
    if (/not set/i.test(`${e.stdout ?? ''}${e.stderr ?? ''}`)) return null;
    throw e;
  }
}

async function member(run, profile, role) {
  try {
    const out = await run(['profile', 'show', profile]);
    const model = /^Model:\s+(.+?)\s+\(([^)]+)\)\s*$/m.exec(out);
    const gateway = /^Gateway:\s+(.+?)\s*$/m.exec(out);
    if (!model || !gateway) throw new Error('format keluaran `hermes profile show` tidak dikenali');
    // Gagal membaca effort tidak boleh menjatuhkan seluruh kartu divisi
    const effort = await bacaConfig(profile, 'agent.reasoning_effort', run).catch((e) => { console.error(profile, e.message); });
    return { profile, role, model: model[1], provider: model[2], gateway: gateway[1], effort, error: null };
  } catch (e) {
    console.error(profile, e.message);
    return { profile, role, model: null, provider: null, gateway: null, error: 'Gagal membaca profile, lihat terminal' };
  }
}

async function taskCounts(run) {
  try {
    const list = JSON.parse(await run(['kanban', 'assignees', '--json']));
    return new Map(list.map((a) => [a.name, a.counts]));
  } catch (e) {
    console.error('kanban', e.message);
    return null;
  }
}

export async function listTeam(run = hermes) {
  const [counts, ...team] = await Promise.all([taskCounts(run), ...DIVISI.map(([p, r]) => member(run, p, r))]);
  return team.map((m) => ({ ...m, tasks: counts ? (counts.get(m.profile) ?? {}) : null }));
}
export const PROFILES = DIVISI.map(([p]) => p);

export class Conflict extends Error {}

export const listTasks = async (run = hermes) => JSON.parse(await run(['kanban', 'list', '--json']));

// `from` = status yang dilihat pemilik saat mengonfirmasi; kalau sudah berubah, peringatannya tidak berlaku lagi
export async function moveTask(id, { from, to }, run = hermes) {
  const task = (await listTasks(run)).find((t) => t.id === id);
  if (!task) throw new Conflict('kartu tidak ada di papan');
  if (task.status !== from) throw new Conflict(`status kartu sudah berubah jadi ${task.status}, coba lagi`);
  const move = moveFor(from, to);
  if (!move) throw new Conflict(`kartu berstatus ${from} tidak bisa dipindah ke sana`);
  const { command } = move;
  const args = {
    block: ['--kind', 'needs_input', '--', id, 'Ditahan pemilik dari dashboard'],
    complete: ['--result=Ditandai selesai oleh pemilik dari dashboard', '--', id],
  }[command] ?? ['--', id];
  await run(['kanban', command, ...args]);
  return { id };
}

export async function getTask(id, run = hermes) {
  const [show, runs, log] = await Promise.all([
    run(['kanban', 'show', id, '--json']),
    run(['kanban', 'runs', id, '--json']).then(JSON.parse),
    run(['kanban', 'log', id, '--tail', '8000']).catch(() => ''), // belum ada log = belum pernah jalan
  ]);
  const { task, latest_summary: summary = null } = JSON.parse(show);
  return { task, summary, runs, log };
}

// "--body=" dan "--" menjaga isi yang diawali "-" tidak dibaca sebagai opsi
export async function createTask({ title, profile, dir, body }, run = hermes) {
  const args = ['kanban', 'create', '--assignee', profile, '--workspace', `dir:${dir}`, `--body=${body}`, '--json', '--', title];
  return JSON.parse(await run(args));
}

// Disimpan di folder konten supaya tidak hilang saat produser berhenti di gerbang lalu dijalankan lagi
async function simpan(dir, name, isi) {
  const file = path.join(dir, 'assets', name);
  if (!isi) return rm(file, { force: true });
  await mkdir(path.dirname(file), { recursive: true });
  const tmp = `${file}.${randomUUID()}.tmp`;
  await writeFile(tmp, isi, { flag: 'wx' });
  await rename(tmp, file); // mengganti file, tidak menulis lewat symlink
}

// Permintaan terbaru di atas; yang lama tetap tersimpan sebagai riwayat
async function catatRevisi(dir, blok) {
  const lama = await readFile(path.join(dir, 'assets', 'revisi.md'), 'utf8').catch((e) => {
    if (e.code === 'ENOENT') return '';
    throw e;
  });
  await simpan(dir, 'revisi.md', `${PEMISAH}\n${blok}\n\n${lama}`);
}

const LANGKAH = {
  naskah: `1. Copywriter merevisi assets/script.md. 2. Pengecek Fakta memeriksa ulang dan memperbarui assets/factcheck.md. 3. BERHENTI dan minta pemilik merekam ulang: rekaman yang lebih lama dari script.md baru TIDAK berlaku. 4. Setelah rekaman baru ada, Produksi memakai rekaman terbaru.
Periksa umur file di folder, lalu lanjutkan dari langkah pertama yang belum terpenuhi.`,
  video: 'Perbaiki videonya, pakai sumber di results/source/ sebagai dasar. Naskah dan rekaman tidak berubah. Kalau butuh gambar baru atau gambar diubah (maskot, ilustrasi, stiker), buat kartu Illustrator dulu, lalu Produksi dengan parent kartu itu; selain itu cukup kartu Produksi.',
  cover: 'Buat kartu Produksi saja: perbaiki cover (dan preview grid) saja, jangan render ulang video.',
  caption: 'Buat kartu Produksi saja: perbaiki caption-instagram.md saja, jangan render ulang video atau cover.',
};

const bagianRevisi = ({ scope, text }, rev = `rev-${Date.now()}`) => `
REVISI dari pemilik (bagian: ${scope}). Ini permintaan eksplisit untuk mengulang tahap meski filenya sudah ada. Permintaannya (juga di blok teratas assets/revisi.md):
${text}

${LANGKAH[scope]}
File lama: sebelum mengganti file di results/, salin ke results/versi-lama/${rev}/ (jangan hapus atau timpa isi versi-lama), lalu tulis hasil baru dengan nama yang sama.
Kartu divisi harus baru: akhiri --idempotency-key dengan "-${rev}" supaya tidak tertahan kartu lama yang sudah done. Salin permintaan revisi dan aturan file lama utuh ke --body tiap kartu.`;

const bagianArahan = (note) => `
Arahan tambahan dari pemilik untuk konten ini (salinan di assets/arahan.md):
${note}

Salin arahan ini utuh ke --body setiap kartu divisi yang kamu buat. Arahan ini tidak menghapus gerbang cek fakta maupun syarat aset. Kalau alat yang diminta tidak tersedia, atau butuh akun atau biaya, berhenti dan laporkan; jangan diam-diam menggantinya.`;

const instruksiProduser = (dir, note, revisi) => `Folder: ${dir}
Eksekusi: periksa isi folder, lalu lanjutkan hanya tahap yang sesuai dengan file yang ada.
Kalau berhenti di gerbang (menunggu rekaman atau aset), sebutkan persis yang kurang.${note ? bagianArahan(note) : ''}${revisi ? bagianRevisi(revisi) : ''}
(Kartu dibuat dari dashboard.)`;

let antrean = Promise.resolve();
// Diantrekan supaya klik ganda tidak lolos dari pemeriksaan kartu aktif
function antre(kerja) {
  const next = antrean.then(kerja);
  antrean = next.catch(() => {});
  return next;
}

async function kartuAktif(dir, run) {
  const aktif = (await listTasks(run)).filter((t) => t.workspace_path === dir && !['done', 'archived'].includes(t.status));
  // Kartu produser yang berhenti di gerbang diganti, tidak di-unblock: unblock berulang
  // membuat Hermes melempar kartu ke triage lalu menjalankannya terus-menerus.
  const usang = (t) => t.assignee === 'produser' && t.status === 'blocked';
  const sibuk = aktif.find((t) => !usang(t));
  if (sibuk) throw new Conflict(`Folder ini masih punya kartu aktif: ${sibuk.id} (${sibuk.status})`);
  return aktif;
}

async function kirimProduser(dir, run, aktif, note) {
  for (const t of aktif) await run(['kanban', 'archive', t.id]);
  const revisi = await readRevision(dir);
  const body = instruksiProduser(dir, note, revisi?.pending ? revisi : null);
  return createTask({ title: `Produser: ${path.basename(dir)}`, profile: 'produser', dir, body }, run);
}

// note undefined = tidak disentuh; '' = hapus
export function runProducer(dir, run = hermes, note) {
  return antre(async () => {
    const aktif = await kartuAktif(dir, run);
    if (note !== undefined) await simpan(dir, 'arahan.md', note && `${note}\n`);
    return kirimProduser(dir, run, aktif, note);
  });
}

export function requestRevision(dir, scope, text, run = hermes) {
  return antre(async () => {
    const aktif = await kartuAktif(dir, run);
    const waktu = new Date().toLocaleString('sv-SE').slice(0, 16);
    await catatRevisi(dir, `Bagian: ${scope}\nDiminta: ${waktu}\n\n${text.replaceAll(PEMISAH, '')}`);
    return kirimProduser(dir, run, aktif);
  });
}

export function cancelRevision(dir, run = hermes) {
  return antre(async () => {
    await kartuAktif(dir, run);
    await catatRevisi(dir, `Dibatalkan: ${new Date().toLocaleString('sv-SE').slice(0, 16)}`);
    return { cancelled: true };
  });
}
// Cadangan bila katalog Hermes tidak terbaca. Nama lain tetap boleh: setiap penggantian diverifikasi.
export const MODELS = {
  anthropic: ['claude-opus-5-5', 'claude-sonnet-5-5', 'claude-haiku-5-5', 'claude-fable-5-2'],
  'openai-codex': ['gpt-6.3-astra', 'gpt-6-sol', 'gpt-6-luna', 'gpt-5.6-terra'],
};

// Level yang benar-benar berbeda; minimal dan ultra hanya alias (jadi low dan max)
export const EFFORTS = ['low', 'medium', 'high', 'xhigh', 'max', 'persistent'];

export function setEffort(profile, effort, run = hermes) {
  return antre(async () => {
    const overrides = await bacaConfig(profile, 'agent.reasoning_overrides', run);
    if (overrides && Object.keys(overrides).length) throw new Conflict(`${profile} punya agent.reasoning_overrides yang mengalahkan effort. Ubah lewat config.yaml profile itu.`);
    const args = ['-p', profile, 'config'];
    if (effort) await run([...args, 'set', 'agent.reasoning_effort', effort]);
    else if (await bacaConfig(profile, 'agent.reasoning_effort', run) !== null) await run([...args, 'unset', 'agent.reasoning_effort']);
    return { profile, effort: effort || null };
  });
}

// `-z` memakai model cadangan bila model utama gagal, sehingga verifikasi tidak berarti
async function adaCadangan(profile, run) {
  for (const key of ['fallback_providers', 'fallback_model']) {
    try {
      const value = JSON.parse(await run(['-p', profile, 'config', 'get', key, '--json']));
      if (value && Object.keys(value).length) return true;
    } catch (e) {
      if (!/not set/i.test(`${e.stdout ?? ''}${e.stderr ?? ''}`)) throw e;
    }
  }
  return false;
}

export function setModel(profile, provider, model, run = hermes) {
  const set = (key, value) => run(['-p', profile, 'config', 'set', `model.${key}`, value]);
  const next = antrean.then(async () => {
    if (await adaCadangan(profile, run)) throw new Conflict(`${profile} punya model cadangan, sehingga model baru tidak bisa diverifikasi. Ganti lewat \`hermes -p ${profile} model\`.`);
    const lama = JSON.parse(await run(['-p', profile, 'config', 'get', 'model', '--json']));
    try {
      await set('provider', provider); // Hermes menghapus base_url/api_mode milik provider lama
      await set('default', model);
      await run(['-p', profile, '-z', 'Balas persis: OK']);
    } catch (e) {
      console.error(profile, e.message, e.stdout ?? '');
      const alasan = /Provider said:.*$/m.exec(e.stdout ?? '')?.[0] ?? 'lihat terminal';
      try {
        for (const key of ['provider', 'default', 'base_url', 'api_mode']) if (lama[key]) await set(key, lama[key]);
      } catch (e2) {
        console.error(profile, e2.message);
        throw new Conflict(`Ganti model gagal dan konfigurasi GAGAL dipulihkan. Perbaiki dengan \`hermes -p ${profile} model\`. Nilai lama: ${lama.provider} / ${lama.default}`);
      }
      throw new Conflict(`Ganti model dibatalkan, ${lama.provider} / ${lama.default} dipulihkan. ${alasan}`);
    }
    return { profile, provider, model };
  });
  antrean = next.catch(() => {});
  return next;
}
// Katalog yang sama dengan `hermes model`. Tidak ada perintah CLI-nya, jadi memanggil fungsi
// internal Hermes lewat python bawaannya; bisa rusak saat Hermes diperbarui (ada cadangan).
function katalogHermes() {
  const bin = process.env.PATH.split(path.delimiter).map((d) => path.join(d, 'hermes')).find((f) => existsSync(f));
  const root = path.resolve(realpathSync(bin), '../..');
  const kode = 'import json,sys\nfrom hermes_cli.models import provider_model_ids as f\nprint(json.dumps({p: f(p) for p in sys.argv[1:]}))';
  return new Promise((resolve, reject) => {
    execFile(path.join(root, 'venv/bin/python'), ['-W', 'ignore', '-c', kode, ...Object.keys(MODELS)], {
      timeout: 60_000,
      env: { ...process.env, PYTHONPATH: path.join(root, 'hermes-agent') },
    }, (err, stdout) => (err ? reject(err) : resolve(stdout)));
  });
}

export function modelCatalog(ambil = katalogHermes, umur = 3_600_000) {
  let simpan, sampai = 0;
  return async () => {
    if (Date.now() < sampai) return simpan;
    try {
      const semua = JSON.parse(await ambil());
      if (!Object.keys(MODELS).every((p) => semua[p]?.length)) throw new Error('katalog kosong');
      simpan = { models: semua, cadangan: false };
      sampai = Date.now() + umur;
      return simpan;
    } catch (e) {
      console.error('katalog model', e.message);
      return { models: MODELS, cadangan: true };
    }
  };
}
