import http from 'node:http';
import { readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
import os from 'node:os';
import { listContent, readContentFile } from './lib/content.js';
import { listTeam } from './lib/hermes.js';

const PAGE = new URL('./public/index.html', import.meta.url);

export function createServer({ root, run }) {
  return http.createServer(async (req, res) => {
    const send = (status, body, type = 'text/plain') => {
      res.writeHead(status, {
        'content-type': `${type}; charset=utf-8`,
        'cache-control': 'no-store',
        'x-content-type-options': 'nosniff',
      });
      res.end(body);
    };
    try {
      // Cegah situs lain memanggil server ini (DNS rebinding / lintas origin)
      const { port } = req.socket.address();
      const hosts = [`127.0.0.1:${port}`, `localhost:${port}`];
      const { host, origin } = req.headers;
      if (!hosts.includes(host) || (origin && !hosts.some((h) => origin === `http://${h}`))) return send(403, 'ditolak');
      if (req.method !== 'GET') return send(405, 'hanya baca');

      const url = new URL(`http://${host}${req.url}`);
      if (url.pathname === '/') return send(200, await readFile(PAGE), 'text/html');
      if (url.pathname === '/api/content') return send(200, JSON.stringify(await listContent(root)), 'application/json');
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
      console.error(e);
      send(500, 'kesalahan server, lihat terminal');
    }
  });
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const root = process.env.KONTEN_ROOT ?? path.join(os.homedir(), 'Project/defadels/Konten');
  const port = Number(process.env.PORT ?? 4317);
  createServer({ root }).listen(port, '127.0.0.1', () => console.log(`Dashboard: http://127.0.0.1:${port}`));
}
