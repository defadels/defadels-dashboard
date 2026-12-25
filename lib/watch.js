// Satu pemeriksa untuk semua tab: membaca hanya selagi ada pendengar, mengirim hanya yang berubah
export function createWatcher(readers, { interval = 3000, teamInterval = 60_000 } = {}) {
  const listeners = new Map(); // send -> { team }
  const last = new Map(); // sumber -> JSON terakhir
  const failed = new Set();
  let timer, busy = false, teamAt = 0, poked = false;

  const emit = (event, data) => {
    for (const [send, want] of listeners) if (event !== 'team' || want.team) send(event, data);
  };

  async function read(key) {
    try {
      const data = await readers[key]();
      const json = JSON.stringify(data);
      if (json !== last.get(key)) { last.set(key, json); emit(key, data); }
      if (failed.delete(key)) emit('problem', [...failed]);
    } catch (e) {
      console.error(new Date().toISOString(), key, e.message.trim(), e.code ?? e.signal ?? '');
      if (!failed.has(key)) { failed.add(key); emit('problem', [...failed]); }
    }
  }

  async function tick() {
    clearTimeout(timer);
    if (busy || !listeners.size) return;
    busy = true;
    const jobs = Object.keys(readers).filter((k) => k !== 'team').map(read);
    if ([...listeners.values()].some((w) => w.team) && Date.now() >= teamAt) {
      teamAt = Date.now() + teamInterval;
      jobs.push(read('team'));
    }
    await Promise.all(jobs);
    busy = false;
    const again = poked;
    poked = false;
    if (listeners.size) timer = setTimeout(tick, again ? 0 : interval);
  }

  return {
    subscribe(send, want = {}) {
      listeners.set(send, want);
      for (const [key, json] of last) if (key !== 'team' || want.team) send(key, JSON.parse(json));
      if (failed.size) send('problem', [...failed]);
      if (want.team && !last.has('team')) teamAt = 0;
      tick();
      return () => {
        listeners.delete(send);
        if (!listeners.size) clearTimeout(timer);
      };
    },
    // Dipanggil setelah aksi tulis supaya hasilnya tampil tanpa menunggu giliran
    poke() {
      teamAt = 0;
      if (busy) poked = true;
      else tick();
    },
  };
}
