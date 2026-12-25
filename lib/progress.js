import { readdir, stat } from 'node:fs/promises';
import path from 'node:path';

// Urutan kerja skill produksi: [kegiatan, file yang menandai selesai (relatif ke results/), persen sesudahnya].
// Persen mengikuti waktu tiap tahap pada satu produksi nyata (13 menit), jadi sifatnya perkiraan.
const TAHAP = [
  ['Membuat transkrip', /^source\/(raw|voice)\.json$/, 4],
  ['Menyiapkan suara', /^source\/voice\.wav$/, 16],
  ['Membuat caption', /^source\/captions\.js$/, 33],
  ['Menyusun video', /^source\/video\.html$/, 37],
  ['Membuat cover', /^Cover - (?!preview)[^/]*\.png$/, 42],
  ['Merender video', /^(?![^/]*720x1280)[^/]+\.mp4$/, 88],
  ['Membuat versi 720p', /^[^/]*720x1280[^/]*\.mp4$/, 92],
];

async function milestones(dir, since) {
  const results = path.join(dir, 'results');
  const names = [];
  for (const sub of ['', 'source']) {
    const list = await readdir(path.join(results, sub)).catch(() => []);
    names.push(...list.map((n) => (sub ? `${sub}/${n}` : n)));
  }
  let reached = -1;
  let stepAt = since;
  for (const [i, [, pattern]] of TAHAP.entries()) {
    for (const name of names.filter((n) => pattern.test(n))) {
      const info = await stat(path.join(results, name)).catch(() => null);
      const at = Math.floor((info?.mtimeMs ?? 0) / 1000);
      if (at >= since) { reached = i; stepAt = at; break; } // file sisa produksi lama diabaikan
    }
  }
  return { percent: reached < 0 ? 0 : TAHAP[reached][2], stepAt, step: TAHAP[reached + 1]?.[0] ?? 'Merapikan dan melapor' };
}

const median = (list) => {
  const s = [...list].sort((a, b) => a - b);
  return s.length ? s[Math.floor(s.length / 2)] : null;
};

export async function readProgress(root, tasks) {
  const base = path.resolve(root) + path.sep;
  return Promise.all(tasks.filter((t) => t.status === 'running').map(async (t) => {
    const dir = t.workspace_path && path.resolve(t.workspace_path);
    const inside = Boolean(dir?.startsWith(base));
    // Produser menunggu divisi lain, jadi lamanya tidak bisa diperkirakan
    const history = t.assignee === 'produser' ? [] : tasks
      .filter((d) => d.status === 'done' && d.assignee === t.assignee && d.started_at && d.completed_at)
      .map((d) => d.completed_at - d.started_at);
    const files = inside && t.assignee === 'produksi' && t.started_at ? await milestones(dir, t.started_at) : null;
    return {
      id: t.id, title: t.title, assignee: t.assignee, startedAt: t.started_at,
      typical: median(history), samples: history.length,
      contentId: inside ? dir.slice(base.length).split(path.sep).join('/') : null,
      percent: files?.percent ?? null, step: files?.step ?? null, stepAt: files?.stepAt ?? null,
    };
  }));
}
