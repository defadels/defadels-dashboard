# To-do

Aturan: kerjakan berurutan, tiap tahap diuji dan di-commit sebelum lanjut.

## Tahap 1: Pipeline (baca saja)
- [x] Kerangka server di 127.0.0.1 + cek Host/Origin
- [x] `lib/content.js`: status tahap dari file, dengan tes (termasuk konten lama dan LOLOS/REVISI)
- [x] `/api/content` dan `/api/file` (tes: path keluar dari Konten/ ditolak)
- [x] Halaman Pipeline + panel detail + "Menunggu kamu"
- Selesai bila: dua konten Psychology of Money tampil sesuai isi foldernya

## Tahap 2: Tim (baca saja)
- [x] `/api/team` dari `hermes profile show` dan `kanban assignees`
- [x] Tab Tim
- Selesai bila: model sama dengan `hermes profile list`

## Tahap 3: Kanban dan jalankan produser
- [x] `/api/tasks` + detail + log
- [x] Tab Kanban + form buat kartu
- [x] Tombol Jalankan produser (konfirmasi + cek kartu aktif)
- Selesai bila: kartu uji pada folder percobaan dikerjakan produser

## Tahap 4: Ganti model
- [ ] Uji cara ganti provider/model di profile percobaan
- [ ] `/api/team/:profile/model` + dialog
- Selesai bila: ganti lalu kembalikan satu profile, dan profile itu masih bisa menjawab

## Penutup
- [ ] README: cara menjalankan
- [ ] Review kode dan cek keamanan
