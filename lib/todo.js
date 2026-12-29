// Tugas pemilik: diturunkan dari file konten, kalender, dan kartu; tidak disimpan di mana pun
import { AUDIO } from './recording.js';

const SELESAI = ['tayang', 'dilewati'];
const geser = (iso, days) => (iso ? new Date(Date.parse(iso) + days * 86_400_000).toISOString().slice(0, 10) : null);

export function buildTodo(content, calendar, tasks, today) {
  // Dua slot bisa menunjuk folder yang sama; slot yang masih aktif menang
  const slots = new Map();
  for (const e of calendar.entries) {
    if (e.contentId && (!slots.has(e.contentId) || SELESAI.includes(slots.get(e.contentId).status))) slots.set(e.contentId, e);
  }
  const of = (task) => content.find((c) => task.workspace_path?.endsWith(`/${c.id}`));
  const items = [];
  const add = (kind, title, due, detail, extra) => items.push({
    kind, title, due, detail, days: due ? Math.round((Date.parse(due) - Date.parse(today)) / 86_400_000) : null, ...extra,
  });

  for (const c of content) {
    const slot = slots.get(c.id);
    // Tanpa slot (atau tanpa kalender) tetap dilacak, kecuali sudah diproduksi: itu konten lama
    const revisi = c.revision?.pending;
    if (!revisi && (slot ? SELESAI.includes(slot.status) : c.stages.production)) continue;
    const sibuk = tasks.some((t) => ['ready', 'running'].includes(t.status) && of(t)?.id === c.id);
    const recordBy = slot?.recordBy ?? geser(slot?.iso, -2);
    const extra = { contentId: c.id };
    // Saat naskah direvisi, rekaman lama masih ada di assets tapi sudah tidak berlaku
    const m4a = revisi ? !c.missing.some((m) => m.startsWith('rekaman')) : c.files.assets.some((f) => /\.m4a$/i.test(f));
    if (c.stages.production) {
      if (sibuk) continue; // video sudah ada tapi tim belum selesai
      add('upload', c.title, slot.iso, 'Tonton hasilnya, lalu upload', extra);
    } else if (c.stages.fact === 'unknown') {
      add('periksa', c.title, geser(slot?.iso, -3), 'Verdict di factcheck.md tidak terbaca', extra);
    } else if (c.stages.fact !== 'lolos') {
      continue; // masih giliran tim
    } else if (!m4a) {
      const lain = c.missing.filter((m) => !m.startsWith('rekaman'));
      const apa = !revisi && c.files.assets.some((f) => AUDIO.test(f)) ? 'Rekaman ada tapi belum .m4a: unggah lewat mode rekam' : 'Rekam voiceover';
      add(apa.startsWith('Rekam ') ? 'rekam' : 'lengkapi', c.title, recordBy, `${apa}${lain.length ? `; juga belum ada: ${lain.join(', ')}` : ''}`, extra);
    } else if (c.missing.length) {
      add('lengkapi', c.title, recordBy, `Lengkapi: ${c.missing.join(', ')}`, extra);
    } else if (!sibuk) {
      add('produksi', c.title, geser(slot?.iso, -1), revisi ? `Revisi ${c.revision.scope} belum dikerjakan, jalankan produser` : 'Aset lengkap, jalankan produser', extra);
    }
  }

  for (const t of tasks.filter((t) => t.status === 'blocked')) {
    const slot = slots.get(of(t)?.id);
    if (slot && SELESAI.includes(slot.status)) continue;
    // "Jalankan produser" mengganti kartu produser lama, jadi cukup satu tugas
    if (t.assignee === 'produser' && items.some((i) => i.kind === 'produksi' && i.contentId === of(t)?.id)) continue;
    add('keputusan', t.title, geser(slot?.iso, -3), 'Kartu terblokir, menunggu keputusanmu', { taskId: t.id });
  }

  return items.sort((a, b) => (a.due ?? '9999').localeCompare(b.due ?? '9999') || a.title.localeCompare(b.title));
}
