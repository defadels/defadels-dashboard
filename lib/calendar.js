import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { listContent, parseDate } from './content.js';

// kalender.md milik divisi Penjadwal: di sini hanya dibaca
export async function readCalendar(root) {
  const content = await listContent(root);
  let text = null;
  try {
    text = await readFile(path.join(root, 'kalender.md'), 'utf8');
  } catch (e) {
    if (e.code !== 'ENOENT') throw e;
  }
  const entries = [];
  const notes = [];
  let columns = null; // letak kolom di tabel yang sedang dibaca; null = bukan tabel jadwal
  let inTable = false;
  for (const line of (text ?? '').split('\n').map((l) => l.trim())) {
    if (!line.startsWith('|')) {
      inTable = false;
      if (line.startsWith('Catatan:')) notes.push(line);
      continue;
    }
    const cells = line.replace(/^\||\|$/g, '').split(/(?<!\\)\|/).map((c) => c.replaceAll('\\|', '|').trim());
    if (!inTable) {
      inTable = true;
      columns = header(cells);
      continue;
    }
    if (!columns || cells.every((c) => /^:?-*:?$/.test(c))) continue;
    const [date, format, title, status, note] = columns.map((i) => cells[i] ?? '');
    const iso = parseDate(date.replace(/^[^,]+,\s*/, '')); // "Sabtu, 26 Desember 2026"
    entries.push({ date, iso, format, title, status, note, contentId: folderOf(content, iso, title) });
  }
  const listed = new Set(entries.map((e) => e.contentId));
  return { exists: text !== null, entries, notes, unlisted: content.map((c) => c.id).filter((id) => !listed.has(id)) };
}

// Urutan kolom milik Penjadwal bisa berubah, jadi dicari lewat judulnya
function header(cells) {
  const find = (pattern) => cells.findIndex((c) => pattern.test(c));
  const columns = [/^tanggal/i, /^(format|pilar)/i, /judul/i, /^status/i, /^catatan/i].map(find);
  return columns[0] < 0 || columns[2] < 0 ? null : columns;
}

// Folder bertanggal sama lebih dipercaya; kalau tidak ada, cocokkan judul (tanpa "Usulan:" dan nama penulis)
function folderOf(content, iso, title) {
  const sameDay = content.filter((c) => iso && parseDate(c.date) === iso);
  if (sameDay.length === 1) return sameDay[0].id;
  const plain = title.toLowerCase().replace(/^usulan:\s*/, '');
  const match = content
    .filter((c) => plain.startsWith(c.title.toLowerCase()) && !/^[\p{L}\p{N}]/u.test(plain.slice(c.title.length)))
    .sort((a, b) => b.title.length - a.title.length);
  return match[0]?.id ?? null;
}
