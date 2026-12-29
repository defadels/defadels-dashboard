// Bagian bersama ketiga halaman: kerangka, notifikasi, panel, tema, dan data langsung
const $ = (id) => document.getElementById(id);
// Semua teks dari file dipasang sebagai teks, bukan HTML
function el(tag, text, attrs = {}) {
  const n = document.createElement(tag);
  if (text != null) n.textContent = text;
  for (const [k, v] of Object.entries(attrs)) n.setAttribute(k, v);
  return n;
}

const PAGE = location.pathname;
const AKTIF = ['triage', 'ready', 'running'];
document.body.insertAdjacentHTML('afterbegin', `
<header class="row">
  <div class="logo"><i aria-hidden="true">&lt;/&gt;</i> defadels</div>
  <nav aria-label="Halaman">
    <a href="/pipeline">Pipeline <span class="badge" id="b-waiting" title="tugasmu yang telat, hari ini, atau besok" hidden></span></a>
    <a href="/rekam">Rekam</a>
    <a href="/kanban">Kanban <span class="badge" id="b-running" title="kartu berjalan" hidden></span></a>
    <a href="/kalender">Kalender</a>
    <a href="/kantor">Kantor</a>
    <a href="/tim">Tim</a>
    <a href="/pemakaian">Pemakaian</a>
  </nav>
  <small id="conn" role="status">Menyambung…</small>
  <button id="theme" type="button"></button>
</header>
<p id="error" class="bad" role="alert"></p>`);
document.body.insertAdjacentHTML('beforeend', `
<dialog id="panel" aria-label="Detail">
  <button id="close" type="button">Tutup (Esc)</button>
  <div id="detail"></div>
</dialog>
<dialog id="ask" aria-labelledby="question">
  <p id="question"></p>
  <form method="dialog" class="row">
    <button value="no" autofocus>Batal</button>
    <button value="yes" class="primary">Ya, lanjutkan</button>
  </form>
</dialog>
<div id="toast" popover="manual" role="status"></div>`);
document.querySelector(`nav a[href="${PAGE}"]`)?.setAttribute('aria-current', 'page');

async function api(url, data) {
  const res = await fetch(url, data && { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(data) });
  if (!res.ok) throw new Error(await res.text());
  return res.json();
}

/* ---------- notifikasi dan konfirmasi ---------- */
let toastTimer;
// kind: 'info' hilang sendiri, 'busy' menunggu pesan berikutnya, 'error' sampai ditutup
function toast(message, kind = 'info') {
  const box = $('toast');
  clearTimeout(toastTimer);
  if (box.matches(':popover-open')) box.hidePopover();
  box.className = kind;
  box.replaceChildren(el('span', message));
  if (kind === 'error') {
    const b = el('button', 'Tutup', { type: 'button' });
    b.onclick = () => box.hidePopover();
    box.append(b);
  }
  box.showPopover(); // lapisan teratas, tetap terlihat di atas panel
  if (kind === 'info') toastTimer = setTimeout(() => box.hidePopover(), 5000);
}

function ask(question) {
  const box = $('ask');
  $('question').textContent = question;
  box.returnValue = 'no'; // Esc tidak mengubah returnValue
  box.showModal();
  return new Promise((resolve) => box.addEventListener('close', () => resolve(box.returnValue === 'yes'), { once: true }));
}

// Semua aksi tulis kartu lewat sini: konfirmasi, kunci tombol, laporkan hasil
async function act(button, question, url, data) {
  if (!(await ask(question))) return false;
  button.disabled = true;
  toast('Mengirim ke Hermes…', 'busy');
  try {
    const task = await api(url, data);
    toast(`Kartu ${task.id} dibuat. Lihat tab Kanban.`);
    return true;
  } catch (e) {
    toast(e.message, 'error');
    return false;
  } finally {
    button.disabled = false;
  }
}

/* ---------- fokus: pembaruan langsung membangun ulang daftar ---------- */
const focusKey = (key) => key && [...document.querySelectorAll('[data-key]')].find((n) => n.dataset.key === key && !n.closest('#panel'))?.focus();
function keepFocus(build) {
  const key = document.activeElement?.dataset?.key;
  build();
  if (!$('panel').open) focusKey(key);
}

/* ---------- panel samping ---------- */
let trigger, onPanelClose;
function openPanel(...nodes) {
  if (!$('panel').open) {
    trigger = document.activeElement?.dataset?.key;
    $('panel').showModal(); // Esc ditangani <dialog>
  }
  $('detail').replaceChildren(...nodes);
  $('panel').scrollTop = 0;
}
$('close').onclick = () => $('panel').close();
$('panel').onclose = () => {
  if (location.hash) history.replaceState(null, '', PAGE);
  onPanelClose?.();
  focusKey(trigger);
};
// Klik latar menutup panel
$('panel').onclick = (e) => { if (e.target === $('panel') && e.clientX < $('panel').getBoundingClientRect().left) $('panel').close(); };

/* ---------- data langsung ---------- */
const state = { content: null, tasks: null, progress: null, activity: null, calendar: null, todo: null, team: null };
let onData = () => {};
const SUMBER = { content: 'konten', tasks: 'Kanban', calendar: 'kalender', progress: 'progres', activity: 'kegiatan', todo: 'tugasmu', team: 'tim' };
const contentOf = (task) => state.content?.find((c) => task.workspace_path?.endsWith(`/${c.id}`));
const tasksOf = (c) => (state.tasks ?? []).filter((t) => t.status !== 'done' && t.workspace_path?.endsWith(`/${c.id}`));

function badges() {
  const set = (id, n) => { $(id).textContent = n; $(id).hidden = !n; };
  set('b-waiting', (state.todo ?? []).filter((t) => t.days !== null && t.days <= 1).length);
  set('b-running', (state.tasks ?? []).filter((t) => t.status === 'running').length);
}

// Kabari di halaman mana pun saat pekerjaan yang tadinya berjalan berakhir
function announce(before, after) {
  for (const t of after) {
    if (before?.find((b) => b.id === t.id)?.status !== 'running') continue;
    if (t.status === 'done') toast(`Selesai: ${t.title}`);
    if (t.status === 'blocked') toast(`Terblokir: ${t.title}`, 'error');
  }
}

let source, retry;
const status = (text, off) => { $('conn').textContent = text; $('conn').classList.toggle('off', off); };
function connect() {
  clearTimeout(retry);
  source?.close();
  source = new EventSource(PAGE === '/tim' ? '/api/events?team=1' : '/api/events');
  source.onopen = () => status('● Langsung', false);
  source.onerror = () => {
    status('Terputus, mencoba lagi…', true);
    if (source.readyState === EventSource.CLOSED) retry = setTimeout(connect, 5000);
  };
  for (const key of Object.keys(state)) {
    source.addEventListener(key, (e) => {
      const next = JSON.parse(e.data);
      if (key === 'tasks') announce(state.tasks, next);
      state[key] = next;
      badges();
      onData(key);
    });
  }
  source.addEventListener('problem', (e) => {
    const list = JSON.parse(e.data).map((k) => SUMBER[k]);
    $('error').textContent = list.length ? `Tidak terbaca: ${list.join(', ')}. Yang tampil adalah data terakhir.` : '';
  });
}
// Tab yang tidak dilihat memutus sambungan supaya server berhenti memanggil Hermes
document.addEventListener('visibilitychange', () => {
  if (!document.hidden) return connect();
  clearTimeout(retry);
  source?.close();
});

const THEMES = { auto: 'Tema: otomatis', light: 'Tema: terang', dark: 'Tema: gelap' };
function setTheme(name) {
  if (!THEMES[name]) name = 'auto';
  if (name === 'auto') delete document.documentElement.dataset.theme;
  else document.documentElement.dataset.theme = name;
  $('theme').textContent = THEMES[name];
  $('theme').dataset.value = name;
  try { localStorage.setItem('theme', name); } catch { /* penyimpanan diblokir: tema tidak diingat */ }
}
$('theme').onclick = () => {
  const names = Object.keys(THEMES);
  setTheme(names[(names.indexOf($('theme').dataset.value) + 1) % names.length]);
};
let saved;
try { saved = localStorage.getItem('theme'); } catch { saved = null; }
setTheme(saved);

