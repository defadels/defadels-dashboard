import { existsSync } from 'node:fs';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { PROFILES } from './hermes.js';

const BASI = 600; // detik; sesi yang terputus tidak boleh tampak sibuk selamanya

// Hanya jenis kegiatan dan nama file yang keluar dari sini, bukan isi percakapan atau perintah
function describe(toolCalls) {
  let fn;
  try {
    fn = JSON.parse(toolCalls).at(-1).function;
  } catch {
    return 'Bekerja';
  }
  let args = {};
  try { args = JSON.parse(fn.arguments); } catch { /* argumen bukan JSON */ }
  const file = typeof args.path === 'string' ? ` ${path.basename(args.path)}` : ' file';
  const name = fn.name ?? '';
  if (name === 'read_file') return `Membaca${file}`;
  if (name === 'write_file' || name === 'patch') return `Menulis${file}`;
  if (name === 'search_files') return 'Mencari file';
  if (/^(web_|browser)/.test(name)) return 'Mencari sumber di web';
  if (name === 'vision_analyze') return 'Memeriksa gambar';
  if (name === 'image_generate') return 'Membuat gambar';
  if (name.startsWith('skill')) return 'Membaca panduan kerja';
  if (name.startsWith('kanban')) return 'Mengurus kartu Kanban';
  if (name === 'terminal' || name === 'execute_code') {
    const cmd = String(args.command ?? args.code ?? '');
    if (/render_cover/.test(cmd)) return 'Membuat cover';
    if (/render\.py\s+video/.test(cmd)) return 'Merender video';
    if (/captions\.py/.test(cmd)) return 'Membuat caption';
    if (/whisper|transcri|transkrip/i.test(cmd)) return 'Membuat transkrip';
    return 'Menjalankan perintah';
  }
  return 'Bekerja';
}

function readOne(file, now) {
  const idle = { busy: false, doing: null, at: null, recent: [] };
  if (!existsSync(file)) return idle;
  const db = new DatabaseSync(file, { readOnly: true });
  try {
    const last = db.prepare('SELECT role, tool_calls, timestamp FROM messages ORDER BY id DESC LIMIT 1').get();
    if (!last) return idle;
    const recent = db
      .prepare("SELECT tool_calls, timestamp FROM messages WHERE role = 'assistant' AND tool_calls IS NOT NULL ORDER BY id DESC LIMIT 6")
      .all()
      .map((r) => ({ at: Math.floor(r.timestamp), doing: describe(r.tool_calls) }));
    const finished = last.role === 'assistant' && !last.tool_calls;
    const busy = !finished && now - last.timestamp < BASI;
    const doing = !busy ? null : last.role === 'assistant' ? describe(last.tool_calls) : 'Sedang berpikir';
    return { busy, doing, at: Math.floor(last.timestamp), recent };
  } finally {
    db.close();
  }
}

export async function readActivity(profilesRoot, now = Date.now() / 1000) {
  return Object.fromEntries(PROFILES.map((name) => [name, readOne(path.join(profilesRoot, name, 'state.db'), now)]));
}
