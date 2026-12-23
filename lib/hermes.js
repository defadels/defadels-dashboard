import { execFile } from 'node:child_process';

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
