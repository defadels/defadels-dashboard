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
  const numbers = new Map(); // nomor slot -> entri, untuk menyambung tabel tenggat
  const recordBy = new Map(); // nomor slot -> "27 Desember (padat)"
  let deadline = null;
  let columns = null; // letak kolom di tabel yang sedang dibaca; null = bukan tabel jadwal
  let inTable = false;
  let numberAt = -1;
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
      const no = cells.findIndex((c) => /^no$/i.test(c));
      const rec = cells.findIndex((c) => /^rekaman/i.test(c));
      deadline = no >= 0 && rec >= 0 ? [no, rec] : null;
      numberAt = no;
      continue;
    }
    if (cells.every((c) => /^:?-*:?$/.test(c))) continue;
    if (deadline) recordBy.set(cells[deadline[0]], cells[deadline[1]] ?? '');
    if (!columns) continue;
    const [date, format, title, status, note] = columns.map((i) => cells[i] ?? '');
    const iso = parseDate(date.replace(/^[^,]+,\s*/, '')); // "Sabtu, 26 Desember 2026"
    entries.push({ date, iso, format, title, status, note, contentId: folderOf(content, iso, title) });
    if (numberAt >= 0) numbers.set(cells[numberAt], entries.at(-1));
  }
  for (const [no, entry] of numbers) {
    const by = deadlineDate(recordBy.get(no), entry.iso);
    if (by) entry.recordBy = by;
  }
  const listed = new Set(entries.map((e) => e.contentId));
  return { exists: text !== null, entries, notes, unlisted: content.map((c) => c.id).filter((id) => !listed.has(id)) };
}

// "27 Desember (padat)" tanpa tahun: tahun terdekat yang tidak melewati tanggal tayang
function deadlineDate(text, iso) {
  const m = /(\d{1,2}) (\p{L}+)/u.exec(text ?? ''); // boleh didahului "**" atau nama hari
  if (!m || !iso) return null;
  const year = Number(iso.slice(0, 4));
  const jarak = (d) => Math.abs(Date.parse(d) - Date.parse(iso));
  return [year - 1, year, year + 1]
    .map((y) => parseDate(`${m[1]} ${m[2]} ${y}`))
    .filter(Boolean)
    .sort((a, b) => jarak(a) - jarak(b))[0] ?? null;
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
