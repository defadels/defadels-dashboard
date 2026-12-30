import http from 'node:http';
import { readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
import os from 'node:os';
import { contentDir, listContent, readContentFile } from './lib/content.js';
import { Conflict, PROFILES, createTask, getTask, listTasks, listTeam, runProducer, moveTask, requestRevision, cancelRevision, MODELS, modelCatalog, setModel, setEffort, EFFORTS } from './lib/hermes.js';
import { createWatcher } from './lib/watch.js';
import { readCalendar } from './lib/calendar.js';
import { readProgress } from './lib/progress.js';
import { readActivity } from './lib/activity.js';
import { limitReader, readTokens } from './lib/usage.js';
import { BAGIAN } from './lib/revision.js';
import { buildTodo } from './lib/todo.js';
import { BadAudio, MAKS_REKAMAN, saveRecording } from './lib/recording.js';

// Daftar tetap: tidak ada path dari permintaan yang menyentuh disk
const FILES = {
  '/pipeline': ['pipeline.html', 'text/html'],
  '/kanban': ['kanban.html', 'text/html'],
  '/tim': ['tim.html', 'text/html'],
  '/kalender': ['kalender.html', 'text/html'],
  '/kantor': ['kantor.html', 'text/html'],
  '/rekam': ['rekam.html', 'text/html'],
  '/pemakaian': ['pemakaian.html', 'text/html'],
  '/kantor.js': ['kantor.js', 'text/javascript'],
  '/vendor/three.min.js': ['vendor/three.min.js', 'text/javascript'],
  '/app.css': ['app.css', 'text/css'],
  '/app.js': ['app.js', 'text/javascript'],
  '/moves.js': ['moves.js', 'text/javascript'],
};
const MAKS_BODY = 20_000;

class BadInput extends Error {}

async function readJson(req) {
  let raw = '';
  req.setEncoding('utf8'); // karakter multibyte bisa terpotong antar chunk
  for await (const chunk of req) {
    raw += chunk;
    if (raw.length > MAKS_BODY) throw new BadInput('isian terlalu panjang');
  }
  try {
    const data = JSON.parse(raw);
    if (data && typeof data === 'object') return data;
  } catch { /* jatuh ke bawah */ }
  throw new BadInput('isian bukan JSON objek');
}

const teks = (v, nama, maks) => {
  if (typeof v !== 'string' || !v.trim() || v.length > maks) throw new BadInput(`${nama} wajib diisi, maksimal ${maks} karakter`);
  return v.trim();
};

async function folderOf(root, id) {
  const dir = await contentDir(root, id);
  if (!dir) throw new BadInput('folder konten tidak dikenal');
  return dir;
}

async function write(req, url, root, run) {
  const data = await readJson(req);
  const ganti = /^\/api\/team\/(\w+)\/model$/.exec(url.pathname);
  if (ganti) {
    if (!Object.hasOwn(MODELS, data.provider)) throw new BadInput('provider tidak dikenal');
    if (typeof data.model !== 'string' || !/^[a-z0-9][\w.:-]{0,79}$/i.test(data.model)) throw new BadInput('nama model tidak sah');
    return setModel(ganti[1], data.provider, data.model, run);
  }
  const effort = /^\/api\/team\/(\w+)\/effort$/.exec(url.pathname);
  if (effort) {
    if (data.effort !== '' && !EFFORTS.includes(data.effort)) throw new BadInput('level effort tidak dikenal');
    return setEffort(effort[1], data.effort, run);
  }
  const geser = /^\/api\/tasks\/(t_[0-9a-f]+)\/move$/.exec(url.pathname);
  if (geser) return moveTask(geser[1], data, run);
  if (url.pathname === '/api/run-producer') {
    const { note } = data;
    if (note !== undefined && (typeof note !== 'string' || note.length > 2000)) throw new BadInput('arahan tambahan maksimal 2000 karakter');
    return runProducer(await folderOf(root, data.folder), run, note?.trim());
  }
  if (url.pathname === '/api/revision') {
    const dir = await folderOf(root, data.folder);
    if (data.cancel === true) return cancelRevision(dir, run);
    const { scope } = data;
    if (!Object.hasOwn(BAGIAN, scope)) throw new BadInput('bagian revisi tidak dikenal');
    const note = teks(data.note, 'isi revisi', 2000);
    const { files } = (await listContent(root)).find((c) => c.id === data.folder);
    const ada = scope === 'naskah' ? files.assets.includes('script.md') : files.results.some((n) => /\.mp4$/i.test(n));
    if (!ada) throw new BadInput('belum ada yang bisa direvisi di bagian itu');
    return requestRevision(dir, scope, note, run);
  }
  if (!PROFILES.includes(data.profile)) throw new BadInput('divisi tidak dikenal');
  const title = teks(data.title, 'judul', 200);
  const body = teks(data.body, 'instruksi', 5000);
  return createTask({ title, body, profile: data.profile, dir: await folderOf(root, data.folder) }, run);
}

export function createServer({ root, run, catalog = modelCatalog(), profiles = path.join(os.homedir(), '.hermes', 'profiles') }) {
  // Satu panggilan CLI dipakai bersama pembaca kartu dan progres
  let pending;
  const limits = limitReader(run);
  const tasks = () => (pending ??= listTasks(run).finally(() => { pending = undefined; }));
  const watcher = createWatcher({
    content: () => listContent(root),
    calendar: () => readCalendar(root),
    tasks,
    progress: async () => readProgress(root, await tasks()),
    todo: async () => buildTodo(await listContent(root), await readCalendar(root), await tasks(), new Date().toLocaleDateString('sv-SE')),
    activity: () => readActivity(profiles),
    team: async () => ({ members: await listTeam(run), catalog: await catalog() }),
  });
  return http.createServer(async (req, res) => {
    const send = (status, body, type = 'text/plain') => {
      res.writeHead(status, {
        'content-type': `${type}; charset=utf-8`,
        'cache-control': 'no-store',
        'x-content-type-options': 'nosniff',
        'content-security-policy': "frame-ancestors 'none'",
      });
      res.end(body);
    };
    try {
      // Cegah situs lain memanggil server ini (DNS rebinding / lintas origin)
      const { port } = req.socket.address();
      const hosts = [`127.0.0.1:${port}`, `localhost:${port}`];
      const { host, origin } = req.headers;
      if (!hosts.includes(host) || (origin && !hosts.some((h) => origin === `http://${h}`))) return send(403, 'ditolak');
      const url = new URL(`http://${host}${req.url}`);
      // GET lintas situs tidak membawa Origin, tapi tetap akan menjalankan proses hermes
      const site = req.headers['sec-fetch-site'];
      if (url.pathname.startsWith('/api/') && site && !['same-origin', 'none'].includes(site)) return send(403, 'ditolak');
      const json = (data) => send(200, JSON.stringify(data), 'application/json');

      // Unggahan biner: Origin wajib, dan octet-stream memaksa preflight bagi situs lain
      if (req.method === 'POST' && url.pathname === '/api/recording') {
        if (!origin) return send(403, 'ditolak');
        if (req.headers['content-type'] !== 'application/octet-stream') return send(415, 'harus berupa file');
        if (Number(req.headers['content-length']) > MAKS_REKAMAN) return send(413, 'file terlalu besar');
        const dir = await folderOf(root, url.searchParams.get('folder') ?? '');
        try {
          return json({ name: await saveRecording(dir, url.searchParams.get('name') ?? '', req) });
        } finally {
          watcher.poke();
        }
      }

      const ganti = /^\/api\/team\/(\w+)\/(?:model|effort)$/.exec(url.pathname);
      const bisaTulis = ['/api/tasks', '/api/run-producer', '/api/revision'].includes(url.pathname) || /^\/api\/tasks\/t_[0-9a-f]+\/move$/.test(url.pathname) || PROFILES.includes(ganti?.[1]);
      if (req.method === 'POST' && ganti && !bisaTulis) return send(404, 'divisi tidak dikenal');
      if (req.method === 'POST' && bisaTulis) {
        if (!origin) return send(403, 'ditolak');
        if (req.headers['content-type'] !== 'application/json') return send(415, 'harus JSON');
        try {
          return json(await write(req, url, root, run));
        } finally {
          watcher.poke(); // gagal pun bisa mengubah sesuatu (mis. konfigurasi dipulihkan)
        }
      }
      if (req.method !== 'GET') return send(405, 'metode tidak didukung');

      if (url.pathname === '/api/tasks') return json(await listTasks(run));
      const task = /^\/api\/tasks\/(t_[0-9a-f]+)$/.exec(url.pathname);
      if (task) return json(await getTask(task[1], run));
      if (url.pathname === '/') {
        res.writeHead(302, { location: '/pipeline' });
        return res.end();
      }
      if (Object.hasOwn(FILES, url.pathname)) {
        const [name, type] = FILES[url.pathname];
        return send(200, await readFile(new URL(`./public/${name}`, import.meta.url)), type);
      }
      if (url.pathname === '/api/events') {
        res.writeHead(200, { 'content-type': 'text/event-stream', 'cache-control': 'no-store', 'x-content-type-options': 'nosniff' });
        res.write('retry: 3000\n\n');
        const stop = watcher.subscribe(
          (event, data) => res.write(`event: ${event}\ndata: ${JSON.stringify(data)}\n\n`),
          { team: url.searchParams.get('team') === '1' },
        );
        return res.on('close', stop);
      }
      if (url.pathname === '/api/content') return send(200, JSON.stringify(await listContent(root)), 'application/json');
      if (url.pathname === '/api/models') return json(await catalog());
      if (url.pathname === '/api/usage') return json({ limits: await limits(), tokens: await readTokens(profiles) });
      if (url.pathname === '/api/team') return send(200, JSON.stringify(await listTeam(run)), 'application/json');
      if (url.pathname === '/api/file') {
        try {
          return send(200, await readContentFile(root, url.searchParams.get('path') ?? ''));
        } catch {
          return send(404, 'file tidak bisa dibaca');
        }
      }
      send(404, 'tidak ada');
    } catch (e) {
      if (e instanceof BadInput || e instanceof BadAudio) return send(400, e.message);
      if (e instanceof Conflict) return send(409, e.message);
      console.error(e);
      send(500, 'kesalahan server, lihat terminal');
    }
  });
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const root = process.env.KONTEN_ROOT ?? path.join(os.homedir(), 'Project/defadels/Konten');
  const port = Number(process.env.PORT ?? 4317);
  createServer({ root })
    .on('error', (e) => {
      console.error(e.code === 'EADDRINUSE' ? `Port ${port} sudah dipakai server lain.` : e.message);
      process.exit(1);
    })
    .listen(port, '127.0.0.1', () => console.log(`Dashboard: http://127.0.0.1:${port}`));
}
