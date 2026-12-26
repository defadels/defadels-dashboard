# defadels-dashboard

Dashboard lokal untuk tim agent konten defadels di Hermes.

## Menjalankan
Butuh Node 22+ dan perintah `hermes` di PATH. Tanpa `npm install`.

    npm start   # http://127.0.0.1:4317
    npm test

`PORT` (bawaan 4317) dan `KONTEN_ROOT` (bawaan `~/Project/defadels/Konten`) bisa diubah lewat environment.

## Isi
Halaman yang diperbarui sendiri (`/pipeline`, `/kanban`, `/kalender`, `/tim`) dan saling menaut.

- **Progres**: di Pipeline, tiap pekerjaan yang berjalan menampilkan tahap, persen, dan sisa waktu. Semuanya perkiraan: produksi dari file di `results/`, divisi lain dari lama pekerjaan sebelumnya.
- **Kantor**: kantor virtual 3D. Yang tidak punya tugas berkeliaran di pantry, ruang game, ping pong, kamar tidur, dan gym (hiasan, bukan kegiatan agent). Karakter lain bergerak mengikuti kartu Kanban dan langkah terakhir di `state.db` tiap profile (dibaca saja; hanya jenis kegiatan dan nama file yang ditampilkan). 3D memakai three.js r149 di `public/vendor/`.
- **Kalender**: tampilan bulanan dari `Konten/kalender.md` (hanya baca; diubah oleh Penjadwal).
- **Pipeline**: tahap tiap konten, yang menunggu kamu, isi file teks, tombol Jalankan produser.
- **Kanban**: kartu per status, riwayat, log, buat kartu.
- **Tim**: model, provider, gateway tiap divisi; ganti model.

## Perlu diketahui
- Jalankan produser, Buat kartu, dan Ganti model memakai kuota langganan.
- **Jangan unblock kartu yang asetnya belum lengkap.** Hermes bisa melemparnya ke `triage` lalu menjalankannya berulang. Lengkapi aset, lalu tekan Jalankan produser (kartu lama diarsipkan).
- Ganti model dicoba sekali ke provider; kalau gagal, konfigurasi lama dipulihkan.
- Daftar model memanggil fungsi internal Hermes. Bila pembaruan Hermes merusaknya, tampil daftar cadangan.
- Hanya untuk mesin sendiri: tanpa login, hanya `127.0.0.1`. Jangan dibuka ke jaringan.

Rancangan: `docs/rancangan.md`, `docs/halaman.md`. Urutan kerja: `docs/todo.md`.
