# Rancangan: halaman terpisah dan real-time

Status: disetujui; selesai. Gaya A + mode gelap dan semua aturan keamanan tetap. Tanpa dependency.

## Halaman
| Alamat | Isi |
|---|---|
| `/pipeline` (`/` diarahkan ke sini) | konten, saring, panel detail |
| `/kanban` | papan kartu, buat kartu |
| `/tim` | divisi, model, ganti model, **sedang mengerjakan apa** |

File: `public/pipeline.html`, `kanban.html`, `tim.html`, plus `app.css` dan `app.js` bersama (menu, tema, panel, dialog, notifikasi).

## Saling terhubung
- Menu di tiap halaman menampilkan angka langsung: menunggu kamu, kartu berjalan.
- Konten di Pipeline menampilkan kartu yang sedang mengerjakannya; klik membuka kartu itu di `/kanban#<id>`.
- Kartu di Kanban menaut ke kontennya; nama divisi menaut ke `/tim`.
- Kartu di Tim menaut ke tugas yang sedang dikerjakan divisi itu.

## Real-time
- Server mengirim perubahan lewat `/api/events` (Server-Sent Events), satu pemeriksa untuk semua tab.
- Konten dan kartu diperiksa tiap 3 detik, hanya selagi ada halaman terbuka; dikirim hanya bila berubah. Perubahan tampil dalam sekitar 3-6 detik, bukan seketika.
- Model dan gateway lambat dibaca, jadi diperbarui tiap 60 detik dan setelah ganti model.
- Putus sambungan: tampil tanda "Terputus", tersambung lagi sendiri.
- Tombol "Muat ulang" dan penyegaran 8 detik yang lama dihapus.

## To-do
- [x] Pecah jadi tiga halaman + `app.css`/`app.js` (perilaku sama)
- [x] `/api/events`: tes dulu, lalu pemeriksa bersama
- [x] Halaman memakai aliran itu + indikator tersambung
- [x] Tautan antar halaman dan angka di menu
- [x] Tim: tugas yang sedang dikerjakan
- [x] Cek di browser: dua tab sekaligus, server dimatikan lalu dinyalakan, lebar ponsel
