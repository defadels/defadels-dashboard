# Desain: dashboard tim agent konten defadels

Status: DRAF, menunggu persetujuan. Latar: `/Users/defadels/Project/defadels/dashboard-agent/HANDOFF.md`.

## Keputusan pemilik
- Pantau + kontrol penuh: buat kartu, jalankan produser, ganti model.
- Server kecil + satu halaman HTML.
- Hanya localhost.
- Tampilan utama: pipeline per konten.

## Usulan teknis (belum disetujui)
- Node 22, modul bawaan saja, tanpa dependency dan tanpa build.
  Alternatif: Python stdlib (versi sistem 3.9, sudah tua); Laravel/Next.js ditolak pemilik.
- Tanpa database. Data dibaca langsung dari folder `Konten/` dan CLI `hermes`.
- `server.js` (API + file statis), `public/index.html`.

## Tampilan
1. **Pipeline** (utama): satu baris per folder konten.
   `Brief -> Naskah -> Cek fakta -> Rekaman -> Produksi`
   Status tiap tahap dari file: `assets/brief.md`, `assets/script.md`,
   `assets/factcheck.md` (verdict baris 2), `assets/*.m4a`, `results/*.mp4`.
   Klik baris: isi file, gerbang yang belum terpenuhi, tombol "Jalankan produser".
2. **Kanban**: kartu per status, buat kartu, lihat log/riwayat run.
3. **Tim**: divisi, model aktif, gateway, ganti model.

Konten lama tanpa `brief.md`/`script.md` tampil apa adanya (tahap kosong), tidak dianggap error.

## Kontrol
- Jalankan produser: membuat kartu Kanban untuk `produser` berisi path folder konten.
- Ganti model: lewat `hermes -p <profile> config set`, tidak mengedit YAML.
- Semua aksi tulis minta konfirmasi di layar.
- Gerbang produksi tetap ditegakkan produser; dashboard hanya menampilkannya.

## Keamanan
- Bind `127.0.0.1`; tolak request dengan `Host`/`Origin` asing (mencegah situs lain memicu aksi).
- Perintah dijalankan tanpa shell; nama profile dan path divalidasi (tidak keluar dari `Konten/`).
- `auth.json` dan `.env` tidak pernah dibaca.

## Urutan kerja
1. Pipeline + Tim (baca saja).
2. Kanban + buat kartu + jalankan produser.
3. Ganti model.

## Di luar lingkup
Akses jarak jauh, login/multi-user, AI Gateway, upload rekaman, jadwal cron, grup chat.
