# Desain: dashboard tim agent konten defadels

Status: disetujui; semua tahap selesai. Latar: `/Users/defadels/Project/defadels/dashboard-agent/HANDOFF.md`.

## 1. Tujuan
Satu layar untuk tahu tiap konten sampai tahap mana, apa yang menunggu pemilik, dan menggerakkan tim tanpa terminal.

## 2. Keputusan pemilik
Pantau + kontrol penuh; server kecil + satu halaman HTML; hanya localhost; tampilan utama pipeline per konten.

## 3. Teknis (usulan)
Node 22 modul bawaan, tanpa dependency, tanpa build, tanpa database.

    server.js          HTTP, validasi, routing
    lib/content.js     baca folder Konten/ -> status tahap
    lib/hermes.js      panggil CLI hermes (tanpa shell)
    public/index.html  satu halaman, tiga tab
    test/              node:test

## 4. Layar

### Pipeline (utama)
    [Pipeline] [Kanban] [Tim]                              muat ulang

    Menunggu kamu
      <judul konten> : <apa yang kurang>

    Konten                  Brief  Naskah  Fakta  Rekaman  Produksi
    30 Jan / money 1          -      -       -       ✓        ✓
    30 Jan / money 2          -      -       -       ✓        ·

Klik baris membuka panel: daftar file per tahap (isi .md bisa dibaca), syarat produksi yang belum terpenuhi, tombol **Jalankan produser**.

### Kanban
Kolom per status, tombol **Buat kartu** (judul, divisi, folder konten, instruksi), klik kartu untuk riwayat run dan log.

### Tim
Satu kartu per divisi: peran, provider, model, gateway, jumlah tugas, tombol **Ganti model**.

## 5. Aturan status
| Tahap | Selesai bila |
|---|---|
| Brief | ada `assets/brief.md` |
| Naskah | ada `assets/script.md` |
| Fakta | `assets/factcheck.md` baris 2 LOLOS; REVISI tampil merah |
| Rekaman | ada `assets/*.m4a` |
| Produksi | ada `results/*.mp4` |

- Konten = `Konten/<tanggal>/<judul>/` yang punya `assets/`. File lepas diabaikan.
- Konten lama tanpa brief/naskah: tahap tampil `-`, bukan error.
- "Menunggu kamu": Fakta LOLOS tapi rekaman/aset belum lengkap, Fakta masih REVISI, atau kartu berstatus blocked.
- Syarat produksi: LOLOS, `.m4a`, cover buku, logo, minimal satu mp4 di `references/`.

## 6. API
| Method | Path | Isi |
|---|---|---|
| GET | `/api/events` | perubahan langsung (SSE); halaman terpisah, lihat `halaman.md`. Halaman `/kalender` membaca `Konten/kalender.md` (hanya baca) lewat aliran ini |
| | `/kantor` | kantor virtual 3D; `lib/activity.js` membaca `~/.hermes/profiles/<divisi>/state.db` (hanya baca) dan hanya meneruskan jenis kegiatan + nama file |
| POST | `/api/recording?folder=&name=` | unggah rekaman (biner, Origin wajib, maks 200 MB) ke `assets/`, selalu jadi `.m4a`, tidak menimpa |
| GET | `/api/content` | daftar konten + status |
| GET | `/api/file?path=` | isi file teks di dalam `Konten/` |
| GET | `/api/tasks`, `/api/tasks/:id` | kartu, detail, log |
| GET | `/api/team` | divisi, model, gateway, jumlah tugas (lewat CLI) |
| POST | `/api/tasks` | buat kartu |
| POST | `/api/run-producer` | kartu untuk `produser` pada satu folder |
| GET | `/api/models` | provider dan katalog model (sama dengan `hermes model`, lewat fungsi internal Hermes; cache 1 jam, ada daftar cadangan) |
| POST | `/api/team/:profile/model` | ganti provider + model |

## 7. Keamanan
Bind `127.0.0.1`; tolak `Host`/`Origin` asing; aksi tulis hanya JSON POST dan minta konfirmasi; tanpa shell; profile dari daftar tetap; path tidak boleh keluar dari `Konten/`; `auth.json` dan `.env` tidak dibaca. Halaman tidak bisa dibingkai; API menolak `Sec-Fetch-Site` selain `same-origin`/`none`. Ganti model ditolak bila profile punya model cadangan.

## 8. Risiko
- **Ganti model** lewat `hermes config set` (provider lalu model; Hermes menghapus `base_url`/`api_mode` milik provider lama dan menentukannya sendiri). Model dicoba sekali; gagal berarti konfigurasi lama dipulihkan.
- Kartu hanya jalan bila gateway hidup; dashboard menampilkan peringatan bila mati.
- Klik ganda "Jalankan produser" bisa membuat kartu ganda; server menolak bila folder masih punya kartu belum `done`, kecuali kartu produser `blocked` yang diarsipkan lalu diganti. `--idempotency-key` tidak dipakai karena akan memblokir jalan ulang setelah kartu `done`.
- **Jangan unblock kartu yang asetnya belum lengkap.** Setelah blokir kedua, Hermes memindahkannya ke `triage`; `kanban.auto_decompose` menulis ulang dan menjalankannya lagi, berulang tanpa henti (terjadi saat uji). Karena itu dashboard tidak punya tombol unblock.

## 9. Di luar lingkup
Akses jarak jauh, login, AI Gateway, cron, grup chat, mengubah kalender dari dashboard.
