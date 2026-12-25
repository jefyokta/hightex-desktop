# Pengaturan

Halaman **Pengaturan** mengatur tampilan aplikasi, perilaku editor, cara ekspor, integrasi Zotero, pembaruan, dan pembersihan data.

## Tampilan

Atur **Bahasa** aplikasi dan **Tema**:

- **Terang** — antarmuka terang.
- **Gelap** — antarmuka gelap; kertas editor ikut gelap, tetapi latar PDF tetap putih.
- **Sistem** — mengikuti pengaturan sistem operasi.

## Editor

Sesuaikan alat bantu menulis:

- **Pemeriksa Ejaan** untuk menandai ejaan yang mungkin salah.
- **Scrollbar Editor** untuk menampilkan atau menyembunyikan bilah gulir.
- **Selalu tampilkan garis bantu ukuran kolom** — jika dimatikan, garis bantu muncul saat kursor berada di tepi kolom tabel.
- **Aktifkan Petunjuk Alias** — menampilkan arti alias saat kursor diarahkan ke kata di editor.
- **Mode halaman (eksperimental)** — menampilkan halaman A4 saat mengedit. Nomor halaman dimulai dari 1 per bab; gunakan pratinjau cetak untuk pembagian halaman akhir.

Dari sini kamu juga dapat membuka **Pengaturan dokumen** untuk mengubah judul, kata kunci, dan data dokumen yang sedang aktif.

## Ekspor

Atur cara file hasil ekspor disimpan:

- **Tanyakan lokasi penyimpanan** — memilih lokasi setiap kali mengekspor.
- **Folder ekspor default** — file otomatis disimpan di folder ini bila dialog simpan dimatikan.
- **Batas waktu ekspor** — batas waktu dalam milidetik. Default `120000` ms (120 detik). Naikkan bila dokumen besar membutuhkan waktu lebih lama.

## Zotero

Hubungkan HighTex ke Zotero Desktop lokal untuk impor dan pencarian referensi langsung:

1. Buka pengaturan **Zotero**, lalu buka Zotero Desktop.
2. Di Zotero, buka **Settings → Advanced** dan centang **"Allow other applications on this computer to communicate with Zotero"**.
3. Di HighTex, aktifkan **Aktifkan Zotero lokal**.
4. Isi **Host** (umumnya `localhost`) dan **Port** (default `23119`).
5. Biarkan Zotero berjalan saat mengimpor atau mencari referensi.

Jika koneksi Zotero gagal, referensi lokal di HighTex tetap dapat digunakan. Detail penggunaan ada di [Merujuk dengan Citation](../02-format-dan-referensi/citation.md).

## Kategori dokumen

Halaman **Kategori dokumen** menampilkan format yang tersedia, versi terpasang, versi terbaru, tanggal rilis, dan dokumen yang memakai kategori tersebut. Di sini kamu dapat memeriksa pembaruan, memperbarui satu kategori, atau **Perbarui semua**.

Pembaruan format yang terpasang dapat dipakai offline. Detail paket `.hxc` dan perubahan kategori dijelaskan di [Format dokumen dan pembaruan kategori](../02-format-dan-referensi/format-naskah.md).

## Data dan pembersihan

Bagian **Data** berisi tindakan yang dapat menghapus data. Baca peringatannya sebelum melanjutkan.

- **Bersihkan Cache** — menghapus data sementara serta bab dan gambar yang tidak terpakai. Bab dan gambar yang tidak terpakai dihapus permanen.
- **Hapus semua dokumen** — menghapus permanen semua dokumen lokal di workspace aktif.
- **Reset Konfigurasi** — mengembalikan semua pengaturan aplikasi ke nilai awal.
- **Hapus sitasi tak terpakai** — memeriksa workspace dan menghapus referensi yang tidak digunakan di bab tersimpan pada dokumen lokal. Penghapusan tidak dapat dibatalkan.

## Tentang dan pembaruan

Bagian **Tentang** menampilkan versi terpasang, lisensi GPL-3.0-only, tautan source code, dan tombol **Cek Pembaruan**.

Jika pembaruan tersedia, unduh pembaruan, lalu pilih **Pasang dan buka ulang**. Simpan pekerjaanmu terlebih dahulu karena HighTex akan ditutup dan dibuka kembali. Di macOS, sistem mungkin meminta izin untuk mengganti aplikasi.
