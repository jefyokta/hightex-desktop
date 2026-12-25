# Merujuk dengan Citation

Citation digunakan untuk merujuk sumber atau referensi yang tersimpan di HighTex. Citation yang digunakan di dalam dokumen menjadi dasar untuk menghasilkan **Daftar Pustaka secara otomatis**.

## Ringkasan pustaka

Buka **Referensi** dari sidebar untuk membuka **Perpustakaan Sitasi**. Di sini kamu dapat mencari, menambah, mengimpor, mengedit, dan menghapus referensi. Gunakan filter **Semua**, **Dirujuk**, atau **Belum dirujuk** untuk melihat pemakaian referensi.

Referensi di pustaka ini tersedia untuk semua dokumen dalam workspace aktif. Kamu dapat menambah referensi dengan:

- **Tambah referensi** — tempel konten BibTeX, unggah berkas `.bib`, atau ambil data dari tautan DOI melalui **Ambil BibTeX dari DOI**.
- **Impor dari Zotero** — cari dan impor referensi dari Zotero Desktop lokal.
- **Extension Chrome** — simpan referensi dari halaman web atau Google Scholar.

Setiap entri BibTeX perlu judul, tahun, dan minimal satu penulis atau editor. Setelah impor, HighTex menampilkan jumlah sitasi baru, sitasi yang sudah tersedia, dan entri yang tidak valid.

Referensi yang masih dipakai dalam dokumen tidak dapat dihapus. HighTex menampilkan dokumen dan bab yang menggunakannya, termasuk sitasi berkelompok dan sitasi di dalam tabel. Untuk membersihkan referensi yang tidak terpakai, gunakan **Hapus sitasi tak terpakai** di [Pengaturan](../01-memulai/pengaturan.md) atau dari pustaka.

## Menambahkan citation ke editor

Terdapat beberapa cara untuk memasukkan citation ke dalam tulisan.

### Shortcut

Gunakan shortcut dengan mengetik **`@`** atau **`#`** di dalam editor.

HighTex menampilkan referensi lokal. Jika integrasi Zotero diaktifkan, pencarian juga mengambil hasil dari Zotero Desktop. Ketik judul, penulis, tahun, DOI, atau key referensi; beberapa kata dapat digabung, misalnya `garcia editor 2026`. Pilih hasil dengan klik atau tombol panah dan Enter. Tekan Escape untuk menutup.

Popup `@`/`#` juga memiliki input pencarian. Klik input itu untuk mencari tanpa menambahkan kata pencarian ke isi dokumen.

Contoh:

```text
Penelitian sebelumnya menunjukkan bahwa @
```

Setelah mengetik `@`, daftar citation akan muncul dan dapat dipilih. Shortcut **`#`** bekerja dengan cara yang sama.

### Sidebar

Letakkan kursor di posisi yang diinginkan, buka tab **Sitasi** di sidebar, lalu pilih **Tambah sitasi**. Modal menyediakan pencarian referensi lokal dan Zotero. Hasil Zotero yang dipilih disimpan ke pustaka lokal sebelum dimasukkan ke dokumen.

Jika Zotero tidak tersedia, referensi lokal tetap bisa dicari dan digunakan.

### Salin-tempel

1. Buka **Sidebar** lalu tab **Sitasi**.
2. Cari citation yang ingin digunakan.
3. Tekan tombol **Salin** atau **Salin Cite** pada citation tersebut.
4. Pindahkan kursor ke posisi yang diinginkan di editor.
5. **Paste** citation tersebut.

Citation yang sudah dimasukkan ke dalam dokumen akan dikenali oleh HighTex dan digunakan untuk menghasilkan **Daftar Pustaka otomatis**.

## Zotero Desktop

Integrasi Zotero memungkinkan pencarian dan impor referensi langsung dari perpustakaan Zotero lokal. Aktifkan melalui **Pengaturan → Zotero**, lalu di Zotero buka **Settings → Advanced** dan centang **"Allow other applications on this computer to communicate with Zotero"**.

Default koneksi menggunakan port `23119`. Jika Zotero tidak berjalan atau koneksi gagal, referensi lokal HighTex tetap dapat digunakan. Langkah lengkap ada di [Pengaturan](../01-memulai/pengaturan.md#zotero).

## Pustaka bersama dalam satu workspace

HighTex memakai kembali referensi yang sama saat kamu mengimpor BibTeX, memilih sumber dari Zotero atau browser, maupun membuka salinan dokumen. Perbedaan key dan urutan kolom BibTeX tidak membuat entri baru. Jika metadata berbeda, misalnya judul atau tahun terbit, kedua entri tetap disimpan meskipun DOI sama. Duplikat lama tetap tersedia dengan key masing-masing.

File `.hightex` hanya membawa referensi yang dikutip dalam dokumen, termasuk versi bab yang tersimpan. Menghapus dokumen tidak menghapus referensinya dari pustaka.

## Melihat detail, mengedit, dan membuka sumber

Di **Perpustakaan Sitasi**, klik judul referensi atau **Lihat detail**. Tombol **Lihat detail** juga tersedia pada daftar sitasi di sidebar editor dan pembaca snapshot pengajuan.

Panel detail menampilkan:

- **Detail** — metadata seperti penulis, editor, jurnal, penerbit, tahun, volume, nomor, halaman, edisi, ISBN, ISSN, dan bahasa.
- **Sitasi & ekspor** — salin referensi dalam format **APA** atau **BibTeX**.
- **Akses sumber** — buka DOI atau URL HTTPS yang valid di browser utama.
- **Penggunaan** — lihat dokumen yang memakai referensi.

Untuk memperbaiki referensi, tekan **Edit referensi** di panel detail. Judul, jenis referensi, penulis/editor, detail publikasi, DOI, dan URL dapat diubah. Perubahan berlaku di semua dokumen, cabang, dan salinan pemulihan yang menggunakan key tersebut; key referensi tetap sama. Snapshot pengajuan yang sudah dikirim tetap hanya-baca.

Jika perubahan akan membuat duplikat, HighTex menampilkan key referensi yang sudah ada. Gunakan referensi tersebut atau perbaiki isian sebelum menyimpan kembali. Jika referensi sudah diubah di tempat lain, batalkan pengeditan lalu buka kembali detailnya.

> **Penting:** Jangan hanya menuliskan referensi secara manual di dalam dokumen. Agar sumber masuk ke Daftar Pustaka otomatis, sumber tersebut harus digunakan melalui citation HighTex.

## Referensi dari Chrome

Extension tersedia sebagai proyek terpisah di `hightex-ext`. Buka halaman sumber, klik ikon HighTex, lalu klik **Simpan ke HighTex**. Workspace Desktop yang tersambung terlihat di popup. Referensi langsung masuk ke pustaka workspace itu tanpa form kedua di Desktop. Jika penulis atau tahun belum tersedia, lengkapi langsung di popup sebelum menyimpan.

Di Google Scholar, gunakan **Simpan ke HighTex** pada hasil atau **Export BibTeX to HighTex** pada dialog **Cite**. DOI dan impor beberapa referensi juga tersedia di extension. **Riwayat** menunjukkan apakah Desktop sudah mengonfirmasi penyimpanan atau referensi masih menunggu koneksi.

Jika Desktop belum terbuka, extension meminta Chrome membukanya dan mempertahankan referensi dalam antrean. Detail pemasangan terdapat dalam `hightex-ext/docs/desktop-connector.md`.
