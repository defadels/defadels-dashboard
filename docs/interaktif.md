# Rancangan: tampilan lebih interaktif

Status: disetujui (gaya A + mode gelap); selesai. Identitas visual, fungsi, dan aturan keamanan tetap. Tanpa dependency.

## Perubahan
1. **Sel tahap bisa diklik.** Klik ✓ atau LOLOS langsung membuka file tahap itu. Klik yang kosong menampilkan apa yang kurang.
2. **Panel samping.** Detail konten dan kartu muncul di kanan tanpa menggulir ke bawah; `Esc` menutup.
3. **Cari dan saring.** Kotak cari, serta tombol Semua / Menunggu kamu / Selesai dengan jumlahnya.
4. **Hidup sendiri.** Selama ada kartu berjalan, status diperbarui otomatis; berhenti saat tab tidak dilihat.
5. **Umpan balik.** Tabel muncul tanpa menunggu Kanban, ada kerangka saat memuat, dialog konfirmasi dan notifikasi sendiri (bukan `confirm()` browser).
6. **Gerak seperlunya.** Transisi singkat pada panel dan baris; dimatikan bila sistem meminta `prefers-reduced-motion`.

Tidak termasuk: seret-dan-lepas kartu Kanban (mengubah status lewat seret bisa memicu agent tanpa sengaja), grafik.

7. **Tampilan tidak polos.** Warna brand dari cover (oranye #F26A1F, navy #1B2232). Gaya dipilih dari `docs/mockup.html` (A, B, atau C).

## To-do
- [x] Terapkan gaya terpilih
- [x] Tabel tampil dulu, Kanban menyusul; kerangka saat memuat
- [x] Panel samping + `Esc` + fokus kembali ke pemicu
- [x] Sel tahap bisa diklik
- [x] Cari dan saring
- [x] Dialog konfirmasi + notifikasi
- [x] Segarkan otomatis
- [x] Transisi, lalu cek di browser (lebar penuh dan sempit, keyboard)
