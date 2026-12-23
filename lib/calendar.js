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
  for (const line of (text ?? '').split('\n').map((l) => l.trim())) {
    if (!line.startsWith('|')) {
      if (line.startsWith('Catatan:')) notes.push(line);
      continue;
    }
    const cells = line.replace(/^\||\|$/g, '').split(/(?<!\\)\|/).map((c) => c.replaceAll('\\|', '|').trim());
    if (cells[0] === 'Tanggal' || cells.every((c) => /^:?-*:?$/.test(c))) continue;
    const [date = '', format = '', title = '', status = '', note = ''] = cells;
    const match = content.find((c) => c.date === date && c.title.toLowerCase() === title.toLowerCase());
    entries.push({ date, iso: parseDate(date), format, title, status, note, contentId: match?.id ?? null });
  }
  const listed = new Set(entries.map((e) => e.contentId));
  return { exists: text !== null, entries, notes, unlisted: content.map((c) => c.id).filter((id) => !listed.has(id)) };
}
