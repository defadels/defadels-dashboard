import { execFile } from 'node:child_process';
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
    execFile(bin, args, { timeout: 30_000 }, (err, stdout) => (err ? reject(err) : resolve(stdout)));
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
  const [show, log] = await Promise.all([
    run(['kanban', 'show', id, '--json']),
    run(['kanban', 'log', id, '--tail', '8000']).catch(() => ''), // belum ada log = belum pernah jalan
  ]);
  const { task, latest_summary: summary = null } = JSON.parse(show);
  return { task, summary, log };
}

// "--body=" dan "--" menjaga isi yang diawali "-" tidak dibaca sebagai opsi
export async function createTask({ title, profile, dir, body }, run = hermes) {
  const args = ['kanban', 'create', '--assignee', profile, '--workspace', `dir:${dir}`, `--body=${body}`, '--json', '--', title];
  return JSON.parse(await run(args));
}

const instruksiProduser = (dir) => `Folder: ${dir}
Eksekusi: periksa isi folder, lalu lanjutkan hanya tahap yang sesuai dengan file yang ada.
Kalau berhenti di gerbang (menunggu rekaman atau aset), sebutkan persis yang kurang.
(Kartu dibuat dari dashboard.)`;

let antrean = Promise.resolve();
// Diantrekan supaya klik ganda tidak lolos dari pemeriksaan kartu aktif
export function runProducer(dir, run = hermes) {
  const next = antrean.then(async () => {
    const aktif = (await listTasks(run)).filter((t) => t.workspace_path === dir && !['done', 'archived'].includes(t.status));
    // Kartu produser yang berhenti di gerbang diganti, tidak di-unblock: unblock berulang
    // membuat Hermes melempar kartu ke triage lalu menjalankannya terus-menerus.
    const usang = (t) => t.assignee === 'produser' && t.status === 'blocked';
    const sibuk = aktif.find((t) => !usang(t));
    if (sibuk) throw new Conflict(`Folder ini masih punya kartu aktif: ${sibuk.id} (${sibuk.status})`);
    for (const t of aktif) await run(['kanban', 'archive', t.id]);
    return createTask({ title: `Produser: ${path.basename(dir)}`, profile: 'produser', dir, body: instruksiProduser(dir) }, run);
  });
  antrean = next.catch(() => {});
  return next;
}
