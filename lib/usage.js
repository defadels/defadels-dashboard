// Pemakaian: token dari state.db tiap profile (dibaca saja), limit dari `hermes usage`.
// Kredensial tidak pernah disentuh dashboard; yang lewat hanya persen dan waktu reset.
import { existsSync, readdirSync } from 'node:fs';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { PROFILES, hermes } from './hermes.js';

const NOL = () => ({ input: 0, output: 0, cacheRead: 0, cacheWrite: 0, total: 0 });
const SQL = `SELECT coalesce(sum(input_tokens),0) input, coalesce(sum(output_tokens),0) output,
  coalesce(sum(cache_read_tokens),0) cacheRead, coalesce(sum(cache_write_tokens),0) cacheWrite
  FROM session_model_usage WHERE last_seen >= ?`;

function readOne(file, sejak) {
  const kosong = Object.fromEntries(Object.keys(sejak).map((k) => [k, NOL()]));
  if (!existsSync(file)) return kosong;
  const db = new DatabaseSync(file, { readOnly: true });
  try {
    const query = db.prepare(SQL);
    return Object.fromEntries(Object.entries(sejak).map(([k, t]) => {
      const r = { ...query.get(t) };
      return [k, { ...r, total: r.input + r.output + r.cacheRead + r.cacheWrite }]; // reasoning sudah termasuk output
    }));
  } catch (e) {
    if (/no such table/.test(e.message)) return kosong;
    throw e;
  } finally {
    db.close();
  }
}

// Dicatat per sesi: sesi panjang masuk seluruhnya ke hari terakhir ia aktif
export async function readTokens(profilesRoot, now = Date.now() / 1000) {
  const tengahMalam = new Date(now * 1000).setHours(0, 0, 0, 0) / 1000;
  const sejak = { today: tengahMalam, week: now - 7 * 86_400, all: 0 };
  const lain = existsSync(profilesRoot)
    ? readdirSync(profilesRoot, { withFileTypes: true }).filter((d) => d.isDirectory() && !PROFILES.includes(d.name)).map((d) => d.name).sort()
    : [];
  return [...PROFILES, 'default', ...lain].map((profile) => {
    // Profile default tinggal satu tingkat di atas folder profiles
    const dir = profile === 'default' ? path.dirname(profilesRoot) : path.join(profilesRoot, profile);
    return { profile, team: PROFILES.includes(profile), ...readOne(path.join(dir, 'state.db'), sejak) };
  });
}

async function fetchLimits(run) {
  const perProvider = new Map();
  const shows = await Promise.all(PROFILES.map((p) => run(['profile', 'show', p]).catch((e) => { console.error(p, e.message); return ''; })));
  shows.forEach((out, i) => {
    const provider = /^Model:\s+.+?\s+\(([^)]+)\)\s*$/m.exec(out)?.[1];
    if (provider) perProvider.set(provider, [...(perProvider.get(provider) ?? []), PROFILES[i]]);
  });
  return Promise.all([...perProvider].map(async ([provider, profiles]) => {
    try {
      const data = JSON.parse(await run(['-p', profiles[0], 'usage', '--json']));
      const windows = data.windows
        .filter((w) => Number.isFinite(w.used_percent))
        .map((w) => ({ label: String(w.label), used: w.used_percent, resetsAt: w.resets_at ?? null }));
      return { provider, profiles, plan: data.plan ?? null, windows, error: windows.length ? null : 'Provider tidak memberi angka limit' };
    } catch (e) {
      console.error('usage', provider, e.message);
      return { provider, profiles, plan: null, windows: [], error: 'Limit tidak bisa dibaca, lihat terminal' };
    }
  }));
}

// Halaman menanyakan tiap beberapa detik; provider cukup ditanya sesekali
export function limitReader(run = hermes, { maxAge = 120_000, clock = Date.now } = {}) {
  let saved, at;
  return () => {
    if (!saved || clock() - at > maxAge) {
      at = clock();
      saved = fetchLimits(run).catch((e) => { saved = undefined; throw e; });
    }
    return saved;
  };
}
