# Mengambil referensi dari Chrome
<!-- order: 50 -->

Kirim data artikel dari Chrome ke pustaka referensi di HighTex Desktop lewat HighTex Reference Connector.

[Buka Referensi di HighTex Desktop](hightex://open/dashboard/citation)

Kamu bisa menyalin sitasi di Chrome, mengekspor BibTeX, atau mengirim sumber langsung ke Desktop.

## Memasang Connector

1. Buka [rilis HighTex Reference Connector](https://github.com/jefyokta/hightex-ext/releases). Di bagian **Assets**, pilih `hightex-chrome-extension-v<versi>.zip`.
2. Ekstrak ZIP ke folder yang akan kamu pertahankan di perangkat.
3. Buka `chrome://extensions` di Chrome dan aktifkan **Developer mode**.
4. Klik **Load unpacked** dan pilih folder hasil ekstraksi yang berisi `manifest.json`.
5. Buka halaman artikel. Dari menu ekstensi Chrome, pilih **HighTex**.

Jika Chrome menampilkan kesalahan tentang `scholar.js`, cek nama arsip. Paket **Source code** berisi kode pengembangan. Unduh paket ekstensi yang sudah disiapkan di **Assets**.

## Mengambil data artikel

Klik **Ambil halaman** jika data yang tampil belum sesuai. Di tab **Metadata**, cocokkan judul, jenis sumber, tahun, dan urutan penulis dengan artikel asli. Lengkapi kolom yang kosong. Untuk penulis lembaga, gunakan **Organisasi / nama lengkap**.

![Tab Metadata di Connector memperlihatkan judul artikel, tahun, nama penulis, dan workspace Riset Skripsi di bagian bawah](../images/metadata.webp)

Periksa bagian **Detail referensi** untuk melengkapi jurnal, volume, nomor, halaman, atau DOI. Semua data artikel pada gambar hanya contoh latihan.

## Menyalin BibTeX dari halaman artikel

Di **Referensi**, pilih **BibTeX** dan klik **Salin** di kanan atas kotak kode. Di Desktop, buka **Referensi → Tambah referensi**, tempel kodenya, lalu periksa judul dan penulis sebelum menyimpan. Cara ini juga bisa dipakai jika Connector belum tersambung ke workspace tujuan.

![Tab BibTeX di Connector dengan tombol Salin di kanan atas kode dan Simpan ke HighTex di bawah](../images/connector-bibtex.webp)

## Menyalin sitasi tanpa Desktop

Pilih **Pratinjau**, lalu periksa format sitasi. Bagian **Dalam teks** dipakai untuk menyebut sumber dalam paragraf. Tombol **Salin daftar pustaka** menyalin entri lengkap.

![Pratinjau APA 7 dengan tombol Salin daftar pustaka dan bagian Dalam teks](../images/preview.webp)

Hasil salinan tersebut berupa teks. Jika kamu ingin HighTex memperbarui daftar pustaka otomatis, simpan sumber ke Desktop dan [sisipkan sitasi dari editor](./citation.md#shortcut).

## Mengirim ke pustaka Desktop

1. Di HighTex Desktop, pilih workspace yang menyimpan naskahmu.
2. Cocokkan namanya dengan tulisan **Tersambung ke** di bagian bawah Connector.
3. Klik **Simpan ke HighTex**. Jika Chrome menawarkan untuk membuka HighTex, lanjutkan dan pilih workspace tujuan.
4. Tunggu status **Tersimpan di HighTex**. Di Desktop, buka **Referensi** dan cari judul artikel.
5. Di naskah, ketik `@` lalu nama penulis dan pilih sumber yang sesuai.

## Google Scholar, DOI, dan BibTeX

| Sumber | Langkah |
| --- | --- |
| Satu hasil Google Scholar | Klik **Simpan ke HighTex** pada hasil pencarian. |
| Beberapa hasil Scholar | Centang artikel yang diperlukan di halaman hasil, lalu gunakan tindakan pada bilah seleksi. |
| Data Scholar kurang lengkap | Buka **Cite** pada hasil dan pilih **Export BibTeX to HighTex**. |
| DOI | Buka **Impor**, masukkan DOI, lalu cocokkan data publikasi yang ditemukan. |
| Berkas atau teks BibTeX | Buka **Impor**, pilih berkas atau tempel teks, lalu periksa entri yang akan dikirim. |

Jika Scholar meminta verifikasi, selesaikan di halaman Scholar terlebih dahulu.

## Riwayat dan status pengiriman

Buka **Riwayat** di profil Chrome yang kamu gunakan saat menyimpan artikel. Cari berdasarkan judul, penulis, DOI, atau tag. Untuk membawa beberapa sumber ke aplikasi lain, pilih entrinya dan buka **Filter dan ekspor** untuk menyimpan BibTeX.

![Riwayat menampilkan tiga artikel, kotak pilihan, menu Filter dan ekspor, dan status pengiriman setiap artikel](../images/history.webp)

| Status | Langkah berikutnya |
| --- | --- |
| **Tersimpan di HighTex** | Desktop sudah mengonfirmasi penyimpanan. Jika sumber belum terlihat, periksa workspace dan filter pencarian. |
| **Dalam antrean** | Buka Desktop dan aktifkan workspace tujuan. Tunggu konfirmasi sebelum mencoba lagi. |
| **Perlu diperbaiki** | Periksa penulis, tahun, dan judul. Perbaiki data lalu simpan kembali. |
| **Belum dikirim** | Pilih sumber yang ingin dikirim dan klik **Simpan**. |

Menghapus entri dari riwayat Chrome tidak menghapus sumber yang sudah tersimpan di pustaka Desktop.

[Periksa artikel yang belum masuk ke Referensi](../06-masalah-umum/sitasi-hilang.md).
