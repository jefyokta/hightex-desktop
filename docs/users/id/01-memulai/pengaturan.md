# Pengaturan aplikasi dan pembaruan
<!-- order: 80 -->

Atur tampilan, editor, ekspor PDF, dan koneksi Zotero. Cek versi HighTex atau periksa data yang akan terhapus sebelum membersihkan workspace.

[Buka Pengaturan di HighTex Desktop](hightex://open/settings)

## Tampilan

Atur **Bahasa** aplikasi dan **Tema**.

| Tema | Tampilan |
| --- | --- |
| **Terang** | Antarmuka terang. |
| **Gelap** | Antarmuka gelap. Kertas editor ikut gelap, tetapi latar PDF tetap putih. |
| **Sistem** | Mengikuti pengaturan sistem operasi. |

## Editor

Sesuaikan alat bantu menulis.

| Alat bantu | Fungsi |
| --- | --- |
| **Pemeriksa Ejaan** | Menandai ejaan yang mungkin salah. |
| **Scrollbar Editor** | Menampilkan atau menyembunyikan bilah gulir. |
| **Selalu tampilkan garis bantu ukuran kolom** | Jika dimatikan, garis bantu muncul saat kursor berada di tepi kolom tabel. |
| **Aktifkan Petunjuk Alias** | Menampilkan arti [singkatan yang sudah diberi alias](../02-format-dan-referensi/alias.md) saat kursor diarahkan ke kata di editor. |
| **Mode halaman (eksperimental)** | Menampilkan halaman A4 saat mengedit. Nomor halaman dimulai dari 1 per bab. Gunakan pratinjau cetak untuk pembagian halaman akhir. |

Dari sini kamu juga dapat membuka **Pengaturan dokumen** untuk mengubah judul, kata kunci, dan data dokumen yang sedang aktif.

## Ekspor

Atur cara file hasil ekspor disimpan.

| Pengaturan | Fungsi |
| --- | --- |
| **Tanyakan lokasi penyimpanan** | Memilih lokasi setiap kali mengekspor. |
| **Folder ekspor default** | File otomatis disimpan di folder ini bila dialog simpan dimatikan. |
| **Batas waktu ekspor** | Batas waktu dalam milidetik. Default `120000` ms (120 detik). Naikkan bila dokumen besar membutuhkan waktu lebih lama. |

## Zotero

Hubungkan HighTex ke Zotero Desktop untuk mencari dan mengimpor referensi dari perangkat ini.

1. Buka pengaturan **Zotero**, lalu buka Zotero Desktop.
2. Di Zotero, buka **Settings → Advanced** dan centang **"Allow other applications on this computer to communicate with Zotero"**.
3. Di HighTex, aktifkan **Aktifkan Zotero lokal**.
4. Isi **Host** (umumnya `localhost`) dan **Port** (default `23119`).
5. Biarkan Zotero berjalan saat mengimpor atau mencari referensi.

### Menguji koneksi

Buka **Referensi → Impor dari Zotero**, lalu cari judul yang kamu kenal dari pustaka Zotero. Pilih satu hasil dan periksa penulis serta tahun sebelum mengimpor. Setelah tersimpan di HighTex, coba [sisipkan sitasi di editor](../02-format-dan-referensi/citation.md#shortcut).

Jika hasil Zotero tidak muncul, pastikan Zotero Desktop berjalan di perangkat yang sama, izin komunikasi lokal aktif, serta host dan port benar. Selama koneksi belum tersedia, kamu masih bisa mengutip sumber dari pustaka lokal atau mengimpor berkas `.bib`.

## Kategori dokumen

Halaman **Kategori dokumen** menampilkan format yang tersedia, versi terpasang, versi terbaru, tanggal rilis, dan dokumen yang memakai kategori tersebut. Di sini kamu dapat memeriksa pembaruan, memperbarui satu kategori, atau **Perbarui semua**.

Pembaruan format yang terpasang dapat dipakai offline. Detail paket `.hxc` dan perubahan kategori dijelaskan di [Format dokumen dan pembaruan kategori](../02-format-dan-referensi/format-naskah.md).

## Data dan pembersihan

Sebelum membersihkan data, pastikan kamu berada di workspace yang benar. [Simpan salinan naskah](./pindah-perangkat.md) dan pertahankan berkas BibTeX asli untuk artikel yang belum dikutip. Berkas `.hightex` hanya membawa referensi yang dipakai naskah.

| Tindakan | Data yang terpengaruh |
| --- | --- |
| **Bersihkan Cache** | Menghapus data sementara serta bab dan gambar yang tidak terpakai. Bab dan gambar yang tidak terpakai dihapus permanen. |
| **Hapus semua dokumen** | Menghapus permanen semua dokumen lokal di workspace aktif. |
| **Reset Konfigurasi** | Mengembalikan semua pengaturan aplikasi ke nilai awal. |
| **Hapus sitasi tak terpakai** | Memeriksa workspace dan menghapus referensi yang tidak digunakan di bab tersimpan pada dokumen lokal. Penghapusan tidak dapat dibatalkan. |

## Tentang dan pembaruan

Bagian **Tentang** menampilkan versi terpasang, lisensi GPL-3.0-only, tautan source code, dan tombol **Cek Pembaruan**.

Jika pembaruan tersedia, unduh pembaruan, lalu pilih **Pasang dan buka ulang**. Simpan pekerjaanmu terlebih dahulu karena HighTex akan ditutup dan dibuka kembali. Di macOS, sistem mungkin meminta izin untuk mengganti aplikasi. Kalau pembaruan meminta kamu memindahkan HighTex, [buka salinan di Applications](../06-masalah-umum/masalah-macos.md#pembaruan-meminta-hightex-dipindah-ke-applications).

Jika masalah masih muncul setelah pembaruan, [siapkan contoh untuk laporan masalah](../06-masalah-umum/melaporkan-masalah.md).
