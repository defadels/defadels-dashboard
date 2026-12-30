// Satu aturan untuk halaman Kanban dan server: kolom papan dan gerakan kartu yang diizinkan Hermes
globalThis.KOLOM = [
  ['antre', 'Antre', ['triage', 'todo', 'scheduled', 'ready']],
  ['running', 'Dikerjakan', ['running']],
  ['blocked', 'Terblokir', ['blocked']],
  ['review', 'Review', ['review']],
  ['done', 'Selesai', ['done']],
];

// null = tidak boleh. Kartu tidak pernah bisa dipaksa ke Dikerjakan: itu bagian agent.
globalThis.moveFor = (status, to) => {
  if (to === 'blocked' && status === 'ready') return { command: 'block', label: 'Tahan', warning: 'Agent tidak akan mengerjakannya sampai dilanjutkan.' };
  if (to === 'antre' && ['blocked', 'scheduled'].includes(status)) return { command: 'unblock', label: 'Lanjutkan', warning: 'Lakukan hanya kalau yang diminta kartu sudah lengkap. Agent langsung bekerja lagi dan memakai kuota; kalau belum lengkap, bisa berulang-ulang.' };
  if (to === 'antre' && status === 'review') return { command: 'reopen-review', label: 'Kembalikan', warning: 'Kartu dikerjakan ulang dan memakai kuota.' };
  if (to === 'done' && ['ready', 'blocked', 'review'].includes(status)) return { command: 'complete', label: 'Tandai selesai', warning: 'Pekerjaannya dianggap beres, jadi kartu yang menunggu kartu ini bisa langsung jalan.' };
  if (to === 'archived') return { command: 'archive', label: 'Arsipkan', warning: status === 'running' ? 'Agent yang sedang mengerjakannya DIHENTIKAN. Kartu hilang dari papan.' : 'Kartu hilang dari papan, dan kartu yang menunggunya bisa langsung jalan.' };
  return null;
};
