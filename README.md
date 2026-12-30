# defadels-dashboard

Dashboard lokal untuk memantau dan mengendalikan tim agent konten **defadels** di Hermes, tanpa terminal: dari brief, naskah, cek fakta, rekaman, sampai video jadi.

Node tanpa dependency, tanpa database, tanpa build. Hanya berjalan di `127.0.0.1`.

![Halaman Pipeline: tugas pemilik dan progres tim](docs/screenshot/pipeline.png)

> Semua screenshot memakai **data contoh**, bukan konten asli.

## Daftar isi
- [Tim](#tim)
- [Fitur dan tampilan](#fitur-dan-tampilan)
- [Menjalankan](#menjalankan)
- [Cara pakai sehari-hari](#cara-pakai-sehari-hari)
- [Progres pengerjaan](#progres-pengerjaan)
- [Belum selesai atau belum diuji](#belum-selesai-atau-belum-diuji)
- [Keamanan dan hal yang perlu diketahui](#keamanan-dan-hal-yang-perlu-diketahui)
- [Struktur kode](#struktur-kode)

## Tim
| Divisi (profile Hermes) | Tugas |
|---|---|
| `produser` | koordinator dan pintu masuk; satu-satunya yang membuat kartu tahap berikutnya |
| `penjadwal` | kalender, tema, brief |
| `copywriter` | naskah voiceover |
| `factchecker` | cek fakta |
| `illustrator` | maskot, ilustrasi per adegan, stiker (gambar lewat akun ChatGPT) |
| `produksi` | video, cover, caption |

Alurnya: **Brief → Naskah → Cek fakta → Ilustrasi → Rekaman (pemilik) → Produksi**. Serah-terima lewat file di `Konten/<tanggal>/<judul>/{assets,references,results}`.

## Fitur dan tampilan
Semua halaman saling menaut dan diperbarui sendiri tanpa muat ulang.

### Pipeline
- **Tugas kamu**: yang harus direkam, dilengkapi, diproduksi, diupload, atau diputuskan, dengan tenggat dari `kalender.md` (cadangan: H-2 untuk rekaman).
- **Progres tim**: tahap, persen, lama, dan perkiraan sisa waktu untuk pekerjaan yang berjalan, plus notifikasi saat selesai atau terblokir. Semuanya perkiraan: produksi dari file di `results/`, divisi lain dari lama pekerjaan sebelumnya.
- **Daftar konten**: tayang terdekat di atas, yang sudah jadi di bawah, dengan filter dan pencarian.

![Daftar konten dengan status tiap tahap](docs/screenshot/pipeline-daftar.png)

### Panel konten: jalankan, arahan, revisi
- Isi file teks (`brief.md`, `script.md`, `factcheck.md`, caption) bisa dibaca langsung.
- **Jalankan produser** dengan **arahan tambahan** opsional. Arahan diteruskan ke divisi dan disimpan di `assets/arahan.md`.
- **Minta revisi** untuk konten yang sudah punya naskah atau video:

| Pilihan | Yang dikerjakan tim | Dari pemilik |
|---|---|---|
| Video | render ulang video | - |
| Cover | cover saja | - |
| Caption | caption saja | - |
| Naskah | naskah, lalu cek fakta, lalu berhenti | rekam ulang, lalu Jalankan produser |

Hasil lama disalin ke `results/versi-lama/rev-<nomor>/`, satu folder per revisi. Permintaan dan riwayatnya ada di `assets/revisi.md`, dan revisi bisa dibatalkan.

![Form minta revisi di panel konten](docs/screenshot/revisi.png)

### Rekam
Teleprompter dari bagian "Teks voiceover" di `script.md` (spasi untuk mulai atau jeda, ukuran huruf dan durasi bisa diatur), catatan ejaan dari cek fakta, dan unggah rekaman langsung ke `assets/`. Selain `.m4a` diubah dengan `afconvert`; file lama tidak ditimpa.

![Mode rekam dengan teleprompter](docs/screenshot/rekam.png)

### Kanban
Papan bergaya Jira dengan lima kolom tetap: Antre, Dikerjakan, Terblokir, Review, Selesai. Kartu bisa digeser; kolom yang boleh dituju menyala, dan selalu ada konfirmasi. Di layar sentuh, gerakan yang sama ada sebagai tombol di detail kartu. Form buat kartu tetap ada.

| Geser | Dari | Perintah Hermes |
|---|---|---|
| ke Terblokir (tahan) | Antre yang sudah siap | `kanban block` |
| ke Antre | Terblokir atau Review | `kanban unblock` / `reopen-review` |
| ke Selesai | Antre siap, Terblokir, Review | `kanban complete` |
| ke Arsip (zona muncul saat menggeser) | semua kolom | `kanban archive` |

Kartu tidak bisa dipaksa ke Dikerjakan; itu bagian agent.

![Kanban tim](docs/screenshot/kanban.png)

### Kalender
Tampilan bulanan dari `Konten/kalender.md`. Hanya baca; yang mengubahnya Penjadwal.

![Kalender konten](docs/screenshot/kalender.png)

### Kantor virtual
Kantor 3D bergaya blok. Karakter bekerja di mejanya sesuai kartu Kanban dan langkah terakhir agent. Yang menganggur berkeliaran di pantry, ruang game, ping pong, gym, ruang santai, dan kamar tidurnya sendiri (tiap karyawan punya kamar bernama; hiasan, bukan kegiatan agent). Ada mode malam, dan kamera bisa mengikuti satu karakter.

![Kantor virtual 3D](docs/screenshot/kantor.png)

### Tim
Model, effort, provider, gateway, dan pekerjaan tiap divisi. Model bisa diganti dari sini, dengan verifikasi dan pemulihan otomatis kalau gagal. **Effort** (`low` sampai `max`, atau bawaan) berlaku mulai kartu berikutnya; `minimal` dan `ultra` tidak ditampilkan karena hanya alias.

![Halaman Tim](docs/screenshot/tim.png)

### Pemakaian
Sisa limit akun (sesi 5 jam dan mingguan) dengan waktu reset, dan token per profile untuk hari ini, 7 hari, atau semua. Limit diambil dari `hermes usage` (dashboard tidak membaca kredensial) dan diperbarui tiap 2 menit; token dibaca dari `state.db`, dicatat per sesi menurut kapan terakhir aktif. Provider hanya memberi persen, bukan jumlah token maksimum.

![Halaman Pemakaian: limit dan token](docs/screenshot/pemakaian.png)

### Mode gelap
Tema otomatis, terang, atau gelap, dengan warna brand defadels (oranye dan navy).

![Pipeline dalam mode gelap](docs/screenshot/mode-gelap.png)

## Menjalankan
Butuh Node 22.13+ dan perintah `hermes` di PATH. Tanpa `npm install`. Gateway Hermes harus menyala supaya kartu dikerjakan. Unggah rekaman memakai `afinfo` dan `afconvert` bawaan macOS.

    npm start   # http://127.0.0.1:4317
    npm test

| Environment | Bawaan |
|---|---|
| `PORT` | `4317` |
| `KONTEN_ROOT` | `~/Project/defadels/Konten` |

Sesudah `git pull` atau mengubah `server.js` atau `lib/`, **restart server**. Halaman di `public/` langsung berubah, jadi server lama bisa menampilkan form baru tetapi mengabaikan isinya.

### Layanan otomatis (macOS)
Supaya tidak perlu `npm start` manual:

    sh scripts/layanan.sh pasang   # menyala saat login, hidup lagi kalau mati
    sh scripts/layanan.sh ulang    # sesudah kode server berubah
    sh scripts/layanan.sh status
    sh scripts/layanan.sh lepas

## Cara pakai sehari-hari
1. Buka Pipeline dan kerjakan **Tugas kamu** dari atas.
2. Kalau diminta rekam, buka mode rekam, rekam, lalu unggah. Lengkapi cover buku, logo, dan video referensi.
3. Buka konten, tulis arahan bila perlu, lalu **Jalankan produser**.
4. Pantau progres. Sesudah video jadi, tonton, lalu **minta revisi** atau upload.
5. Sebelum menjalankan yang berat, cek **Pemakaian** supaya limit tidak habis di tengah jalan.

## Progres pengerjaan
| Tanggal (2026) | Yang selesai |
|---|---|
| 23 Des | Pipeline, Tim, Kanban, Jalankan produser, ganti model dengan verifikasi |
| 23 Des | Gaya brand, mode gelap, review keamanan pertama |
| 23 Des | Halaman terpisah dengan pembaruan langsung (SSE), Kalender |
| 25 Des | Progres tim langsung dengan persen dan perkiraan sisa waktu |
| 26 Des | Kantor virtual 3D dan ruang istirahat; kalender membaca format Penjadwal |
| 27 Des | Tugas kamu, mode rekam dan unggah, urutan tayang, skrip layanan; perbaikan hasil review |
| 27 Des | Ruang game, ping pong, gym, dan kamar tidur diperbesar |
| 29 Des | Arahan tambahan untuk produser |
| 29 Des | Minta revisi per tahap |
| 29 Des | Ubah effort tiap divisi |
| 29 Des | Halaman Pemakaian: token dan limit |
| 29 Des | Kantor: kamar sendiri untuk tiap karyawan, pantry diperlebar |
| 29 Des | Kanban bergaya Jira: kolom tetap dan geser kartu |

106 tes otomatis (`npm test`).

## Belum selesai atau belum diuji
- **Arahan tambahan** dan **revisi video** sudah dipakai dengan agent sungguhan. Revisi cover, caption, dan naskah belum; cek di Kanban kartu yang dibuat produser.
- **Layanan otomatis** (`scripts/layanan.sh`): skripnya ada, belum pernah dipasang atau diuji.
- **Tarik-lepas file** di mode rekam belum dicoba.
- **Higgsfield** belum tersambung ke tim produksi. **Remotion** belum punya skill; video dirender dari HTML lewat Playwright.
- **Profile di luar enam divisi** belum tampil di Kantor.

## Keamanan dan hal yang perlu diketahui
- Tanpa login. Hanya `127.0.0.1`, dengan pemeriksaan `Host`, `Origin`, dan asal permintaan. **Jangan dibuka ke jaringan.**
- Perintah `hermes` dijalankan tanpa shell; path dibatasi ke folder konten yang terdaftar.
- Dari `state.db` tiap profile hanya dibaca jenis kegiatan dan nama file, bukan isi percakapan.
- Jalankan produser, Kirim revisi, Buat kartu, dan Ganti model **memakai kuota langganan**.
- **Jangan unblock kartu yang asetnya belum lengkap.** Hermes bisa melemparnya ke `triage` lalu menjalankannya berulang. Lengkapi aset, lalu tekan Jalankan produser (kartu lama diarsipkan).
- Daftar model memanggil fungsi internal Hermes. Bila pembaruan Hermes merusaknya, tampil daftar cadangan.

## Struktur kode
| Lokasi | Isi |
|---|---|
| `server.js` | server HTTP, rute, pemeriksaan keamanan |
| `lib/` | pembaca konten, kalender, progres, kegiatan, tugas, revisi, rekaman, pemakaian, dan pemanggil CLI `hermes` |
| `public/` | satu file HTML per halaman, `app.js`, `app.css`, `kantor.js` |
| `public/vendor/` | three.js r149 (MIT), satu-satunya pustaka luar |
| `test/` | tes `node:test` |
| `scripts/layanan.sh` | layanan launchd |
| `docs/` | rancangan (`rancangan.md`, `halaman.md`), urutan kerja (`todo.md`), mockup, screenshot |
