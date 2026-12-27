# Mengutip sumber dan mengelola referensi
<!-- order: 40 -->

Simpan referensi dari BibTeX atau Zotero di workspace. Ketik @ atau # di paragraf untuk memilih sumber yang ingin kamu kutip.

[Buka Referensi di HighTex Desktop](hightex://open/dashboard/citation)

## Latihan dengan BibTeX

Gunakan contoh fiktif ini di dokumen latihan. Untuk naskah yang akan dikumpulkan, pakai metadata dari publikasi yang benar-benar kamu baca.

1. Buka **Referensi → Tambah referensi**.
2. Tempel isi BibTeX berikut dan simpan. Periksa ringkasan impor untuk memastikan artikel tersedia.

```bibtex
@article{pratama2026latihan,
  author  = {Pratama, Dimas},
  title   = {Evaluasi Pengalaman Pengguna Perpustakaan Digital},
  journal = {Jurnal Sistem Informasi},
  year    = {2026},
  volume  = {12},
  number  = {3},
  pages   = {10--24}
}
```

Buka naskah di workspace yang sama. Ketik `@Pratama` di akhir kalimat dan pilih artikel dari daftar.
Buka **Daftar Pustaka** lewat pemilih bagian. Cari penulis dan judul tadi. Format nama dan tahun mengikuti kategori naskah.

## Ringkasan pustaka

Buka **Referensi** dari panel samping jendela utama. Di sini kamu dapat mencari, menambah, mengimpor, mengedit, dan menghapus referensi. Gunakan filter **Semua**, **Dirujuk**, atau **Belum dirujuk** untuk melihat pemakaian referensi.

![Halaman Referensi dengan pencarian, filter Dirujuk dan Belum dirujuk, serta tombol Impor dari Zotero dan Tambah referensi](../images/citation.webp)

Pada gambar, lima dari delapan sumber sudah digunakan di workspace. Buka **Lihat detail → Penggunaan** untuk mengetahui dokumen mana yang mengutip satu sumber.

Pilih cara menambah sumber sesuai bahan yang kamu miliki.

| Pilihan | Cara menambahkan sumber |
| --- | --- |
| **Tambah referensi** | Tempel konten BibTeX, unggah berkas `.bib`, atau ambil data dari tautan DOI melalui **Ambil BibTeX dari DOI**. |
| **Impor dari Zotero** | Cari dan impor referensi dari Zotero Desktop lokal. |
| **[Reference Connector](./connector.md)** | Simpan referensi dari halaman web atau Google Scholar. |

Setiap entri BibTeX perlu judul, tahun, dan minimal satu penulis atau editor. Setelah impor, HighTex menampilkan jumlah sitasi baru, sitasi yang sudah tersedia, dan entri yang tidak valid.

Referensi yang masih dipakai dalam dokumen tidak dapat dihapus. HighTex menampilkan dokumen dan bab yang menggunakannya, termasuk sitasi berkelompok dan sitasi di dalam tabel. Untuk membersihkan referensi yang tidak terpakai, gunakan **Hapus sitasi tak terpakai** di [Pengaturan](../01-memulai/pengaturan.md) atau dari pustaka.

## Menambahkan sitasi ke editor

Pilih salah satu cara di bawah. Kamu bisa mengutip satu entri pustaka berkali-kali.

### Shortcut

Gunakan shortcut dengan mengetik **`@`** atau **`#`** di dalam editor.

HighTex menampilkan referensi lokal. Jika integrasi Zotero diaktifkan, pencarian juga mengambil hasil dari Zotero Desktop. Ketik judul, penulis, tahun, DOI, atau key referensi. Beberapa kata dapat digabung, misalnya `garcia editor 2026`. Pilih hasil dengan klik atau tombol panah dan Enter. Tekan Escape untuk menutup.

Popup `@`/`#` juga memiliki input pencarian. Klik input itu untuk mencari tanpa menambahkan kata pencarian ke isi dokumen.

Coba ketik potongan kalimat ini di editor.

```text
Penelitian sebelumnya menunjukkan bahwa @
```

Setelah mengetik `@`, daftar sitasi akan muncul dan dapat dipilih. Shortcut **`#`** bekerja dengan cara yang sama.

### Sidebar

Letakkan kursor di posisi yang diinginkan, buka tab **Sitasi** di sidebar, lalu pilih **Tambah sitasi**. Modal menyediakan pencarian referensi lokal dan Zotero. Hasil Zotero yang dipilih disimpan ke pustaka lokal sebelum dimasukkan ke dokumen.

![Panel Sitasi di sebelah kiri editor dengan pencarian, tombol Tambah sitasi, dan pilihan impor dari Zotero](../images/sidebar.webp)

Jika Zotero tidak tersedia, referensi lokal tetap bisa dicari dan digunakan.

### Salin-tempel

1. Buka **Sidebar** lalu tab **Sitasi**.
2. Cari sitasi yang ingin digunakan.
3. Klik panah di samping tombol salin. Pilih **Salin Cite A** untuk menyebut penulis dalam kalimat atau **Salin Cite** untuk sitasi dalam kurung.
4. Pindahkan kursor ke posisi yang diinginkan dan tempel. Periksa hasilnya sesuai gaya sitasi kategori naskah.

## Menemukan kalimat yang mengutip sumber

1. Buka tab **Sitasi** di panel samping editor. Cari judul atau nama penulis.
2. Klik judul artikel, lalu pilih **Penggunaan**. Buka **Dipakai … kali** jika daftar masih tertutup.
3. Cocokkan bab dan kutipan singkatnya. Klik baris yang diinginkan untuk menuju kalimat tersebut.

![Tab Penggunaan menunjukkan artikel Utama tahun 2023 dipakai satu kali di Pendahuluan beserta potongan kalimatnya](../images/penggunaan.webp)

Di editor, daftar ini mengikuti dokumen yang sedang dibuka. Untuk memeriksa pemakaian di dokumen lain, buka **Referensi** dari jendela utama. Jika hanya ada nama penulis yang diketik sebagai teks, [sisipkan sitasi](./citation.md#shortcut) agar sumber terhubung dengan daftar pustaka.

## Zotero Desktop

Integrasi Zotero memungkinkan pencarian dan impor referensi langsung dari perpustakaan Zotero lokal. Aktifkan melalui **Pengaturan → Zotero**, lalu di Zotero buka **Settings → Advanced** dan centang **"Allow other applications on this computer to communicate with Zotero"**.

Default koneksi menggunakan port `23119`. Jika Zotero tidak berjalan atau koneksi gagal, referensi lokal HighTex tetap dapat digunakan. Langkah lengkap ada di [Pengaturan](../01-memulai/pengaturan.md#zotero).

## Pustaka bersama dalam satu workspace

HighTex memakai kembali referensi yang sama saat kamu mengimpor BibTeX, memilih sumber dari Zotero atau browser, maupun membuka salinan dokumen. Perbedaan key dan urutan kolom BibTeX tidak membuat entri baru. Jika metadata berbeda, misalnya judul atau tahun terbit, kedua entri tetap disimpan meskipun DOI sama. Duplikat lama tetap tersedia dengan key masing-masing.

File `.hightex` hanya membawa referensi yang dikutip dalam dokumen, termasuk versi bab yang tersimpan. Menghapus dokumen tidak menghapus referensinya dari pustaka.

## Melihat detail, mengedit, dan membuka sumber

Di **Referensi**, klik judul referensi atau **Lihat detail**. Tombol **Lihat detail** juga tersedia pada daftar sitasi di sidebar editor dan pembaca snapshot pengajuan.

Panel detail menampilkan.

| Tab | Isi dan tindakan |
| --- | --- |
| **Detail** | Metadata seperti penulis, editor, jurnal, penerbit, tahun, volume, nomor, halaman, edisi, ISBN, ISSN, dan bahasa. |
| **Sitasi & ekspor** | Salin referensi dalam format **APA** atau **BibTeX**. |
| **Akses sumber** | Buka DOI atau URL HTTPS yang valid di browser utama. |
| **Penggunaan** | Lihat dokumen yang memakai referensi. |

Untuk memperbaiki referensi, tekan **Edit referensi** di panel detail. Judul, jenis referensi, penulis/editor, detail publikasi, DOI, dan URL dapat diubah. Perubahan berlaku di semua dokumen, cabang, dan salinan pemulihan yang menggunakan key tersebut. Key referensi tetap sama. Snapshot pengajuan yang sudah dikirim tetap hanya-baca.

Jika perubahan akan membuat duplikat, HighTex menampilkan key referensi yang sudah ada. Gunakan referensi tersebut atau perbaiki isian sebelum menyimpan kembali. Jika referensi sudah diubah di tempat lain, batalkan pengeditan lalu buka kembali detailnya.

## Referensi dari Chrome

Untuk mengambil artikel dari halaman jurnal atau beberapa hasil Google Scholar, ikuti [panduan Reference Connector](./connector.md). Setelah statusnya **Tersimpan di HighTex**, cari artikel di panel **Sitasi** pada workspace tujuan.

Jika artikel sudah ada di pustaka tetapi belum muncul di naskah, periksa [cara kerja daftar pustaka](./daftar-pustaka.md) atau gunakan [Pemindai](./pemindai.md) untuk menemukan sitasi yang kehilangan sumber.

[Telusuri sitasi yang hilang dari daftar pustaka](../06-masalah-umum/sitasi-hilang.md).
