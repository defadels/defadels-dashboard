import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFile, readdir } from 'node:fs/promises';
import { Script } from 'node:vm';

const PUBLIC = new URL('../public/', import.meta.url);

// Skrip di dalam halaman tidak pernah dimuat tes lain, jadi salah ketik baru terlihat di browser
test('skrip di dalam tiap halaman tidak salah sintaks', async () => {
  for (const name of (await readdir(PUBLIC)).filter((n) => n.endsWith('.html'))) {
    const html = await readFile(new URL(name, PUBLIC), 'utf8');
    for (const [, code] of html.matchAll(/<script>\n([\s\S]*?)<\/script>/g)) {
      assert.doesNotThrow(() => new Script(code), name);
    }
  }
});
