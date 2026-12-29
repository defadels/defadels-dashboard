import { execFile } from 'node:child_process';
import { existsSync, realpathSync } from 'node:fs';
import { mkdir, rename, rm, writeFile } from 'node:fs/promises';
import { randomUUID } from 'node:crypto';
import os from 'node:os';
import path from 'node:path';

const DIVISI = [
  ['produser', 'Koordinator, pintu masuk'],
  ['penjadwal', 'Kalender, tema, brief'],
  ['copywriter', 'Naskah voiceover'],
  ['factchecker', 'Cek fakta'],
  ['produksi', 'Video, cover, caption'],
];

// Tanpa shell: argumen tidak pernah ditafsirkan
export function hermes(args, bin = 'hermes') {
  return new Promise((resolve, reject) => {
    // 120 dtk: verifikasi model menunggu jawaban provider. cwd netral agar tidak memuat konteks proyek.
    execFile(bin, args, { timeout: 120_000, cwd: os.tmpdir() }, (err, stdout, stderr) => (err ? reject(Object.assign(err, { stdout, stderr })) : resolve(stdout)));
  });
}

async function member(run, profile, role) {
  try {
    const out = await run(['profile', 'show', profile]);
    const model = /^Model:\s+(.+?)\s+\(([^)]+)\)\s*$/m.exec(out);
    const gateway = /^Gateway:\s+(.+?)\s*$/m.exec(out);
    if (!model || !gateway) throw new Error('format keluaran `hermes profile show` tidak dikenali');
    return { profile, role, model: model[1], provider: model[2], gateway: gateway[1], error: null };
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
async function simpanArahan(dir, note) {
  const file = path.join(dir, 'assets', 'arahan.md');
  if (!note) return rm(file, { force: true });
  await mkdir(path.dirname(file), { recursive: true });
  const tmp = `${file}.${randomUUID()}.tmp`;
  await writeFile(tmp, `${note}\n`, { flag: 'wx' });
  await rename(tmp, file); // mengganti file, tidak menulis lewat symlink
}

const bagianArahan = (note) => `
Arahan tambahan dari pemilik untuk konten ini (salinan di assets/arahan.md):
${note}

Salin arahan ini utuh ke --body setiap kartu divisi yang kamu buat. Arahan ini tidak menghapus gerbang cek fakta maupun syarat aset. Kalau alat yang diminta tidak tersedia, atau butuh akun atau biaya, berhenti dan laporkan; jangan diam-diam menggantinya.`;

const instruksiProduser = (dir, note) => `Folder: ${dir}
Eksekusi: periksa isi folder, lalu lanjutkan hanya tahap yang sesuai dengan file yang ada.
Kalau berhenti di gerbang (menunggu rekaman atau aset), sebutkan persis yang kurang.${note ? bagianArahan(note) : ''}
(Kartu dibuat dari dashboard.)`;

let antrean = Promise.resolve();
// Diantrekan supaya klik ganda tidak lolos dari pemeriksaan kartu aktif
// note undefined = tidak disentuh; '' = hapus
export function runProducer(dir, run = hermes, note) {
  const next = antrean.then(async () => {
    const aktif = (await listTasks(run)).filter((t) => t.workspace_path === dir && !['done', 'archived'].includes(t.status));
    // Kartu produser yang berhenti di gerbang diganti, tidak di-unblock: unblock berulang
    // membuat Hermes melempar kartu ke triage lalu menjalankannya terus-menerus.
    const usang = (t) => t.assignee === 'produser' && t.status === 'blocked';
    const sibuk = aktif.find((t) => !usang(t));
    if (sibuk) throw new Conflict(`Folder ini masih punya kartu aktif: ${sibuk.id} (${sibuk.status})`);
    for (const t of aktif) await run(['kanban', 'archive', t.id]);
    if (note !== undefined) await simpanArahan(dir, note);
    return createTask({ title: `Produser: ${path.basename(dir)}`, profile: 'produser', dir, body: instruksiProduser(dir, note) }, run);
  });
  antrean = next.catch(() => {});
  return next;
}
// Cadangan bila katalog Hermes tidak terbaca. Nama lain tetap boleh: setiap penggantian diverifikasi.
export const MODELS = {
  anthropic: ['claude-opus-5-5', 'claude-sonnet-5-5', 'claude-haiku-5-5', 'claude-fable-5-2'],
  'openai-codex': ['gpt-6.3-astra', 'gpt-6-sol', 'gpt-6-luna', 'gpt-5.6-terra'],
};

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
