// Tugas pemilik: diturunkan dari file konten, kalender, dan kartu; tidak disimpan di mana pun
const SELESAI = ['tayang', 'dilewati'];
const geser = (iso, days) => (iso ? new Date(Date.parse(iso) + days * 86_400_000).toISOString().slice(0, 10) : null);

export function buildTodo(content, calendar, tasks, today) {
  const slots = new Map(calendar.entries.filter((e) => e.contentId).map((e) => [e.contentId, e]));
  const of = (task) => content.find((c) => task.workspace_path?.endsWith(`/${c.id}`));
  const items = [];
  const add = (kind, title, due, detail, extra) => items.push({
    kind, title, due, detail, days: due ? Math.round((Date.parse(due) - Date.parse(today)) / 86_400_000) : null, ...extra,
  });

  for (const c of content) {
    const slot = slots.get(c.id);
    if (!slot || SELESAI.includes(slot.status)) continue;
    const recordBy = slot.recordBy ?? geser(slot.iso, -2);
    const extra = { contentId: c.id };
    if (c.stages.production) {
      add('upload', c.title, slot.iso, 'Tonton hasilnya, lalu upload', extra);
    } else if (c.stages.fact !== 'lolos') {
      continue; // masih giliran tim
    } else if (!c.files.assets.some((f) => /\.m4a$/i.test(f))) {
      const lain = c.missing.filter((m) => !m.startsWith('rekaman'));
      add('rekam', c.title, recordBy, `Rekam voiceover${lain.length ? `; juga belum ada: ${lain.join(', ')}` : ''}`, extra);
    } else if (c.missing.length) {
      add('lengkapi', c.title, recordBy, `Lengkapi: ${c.missing.join(', ')}`, extra);
    } else if (!tasks.some((t) => ['ready', 'running'].includes(t.status) && of(t)?.id === c.id)) {
      add('produksi', c.title, geser(slot.iso, -1), 'Aset lengkap, jalankan produser', extra);
    }
  }

  for (const t of tasks.filter((t) => t.status === 'blocked')) {
    const slot = slots.get(of(t)?.id);
    if (slot && SELESAI.includes(slot.status)) continue;
    add('keputusan', t.title, geser(slot?.iso, -3), 'Kartu terblokir, menunggu keputusanmu', { taskId: t.id });
  }

  return items.sort((a, b) => (a.due ?? '9999').localeCompare(b.due ?? '9999') || a.title.localeCompare(b.title));
}
