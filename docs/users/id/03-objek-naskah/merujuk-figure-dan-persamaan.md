# Merujuk gambar, tabel, dan persamaan
<!-- order: 40 -->

Sisipkan rujukan dari menu editor agar nomor dalam kalimat mengikuti objeknya ketika kamu menambah, menghapus, atau memindahkan objek lain.

[Buka Dokumen lokal di HighTex Desktop](hightex://open/dashboard/projects/local)

## Pilih perintah yang sesuai

| Yang ingin disebut | Ketik | Contoh hasil di kalimat |
| --- | --- | --- |
| [Gambar dengan keterangan](./image.md) | `/img` | Gambar 1.1 |
| [Tabel data](./table.md) | `/table` | Tabel 1.1 |
| [Persamaan terpisah](./persamaan.md) | `/eq` | Persamaan 1 |
| Artikel atau buku | `@` atau `#` | [Sitasi sesuai kategori](../02-format-dan-referensi/citation.md) |

Buat objeknya terlebih dahulu. Saat menu saran terbuka, pilih hasil dengan klik atau gunakan tombol panah lalu **Enter**. Tekan **Escape** untuk menutup menu.

## Contoh merujuk tabel

Misalnya, di Bab 1 sudah ada tabel berjudul *Hasil Pengujian*. Ketik `Data pada ` di paragraf, kemudian ketik `/table`. Pilih **1.1 Hasil Pengujian**.

![Editor menampilkan kalimat Data pada /table dengan pilihan 1.1 Hasil Pengujian di bawah kursor](../images/rujukan-tabel.png)

Editor menyisipkan **Tabel 1.1** beserta tautan ke objek. Kamu cukup mengetik *Data pada* sebelum perintah. Jika kamu sudah mengetik *Tabel*, nama jenis objek akan muncul dua kali.

## Lanjutkan dengan persamaan

Setelah rujukan tabel, ketik ` dihitung dengan `, lalu `/eq`. Pilih **Persamaan 1** dan tambahkan titik.

![Setelah Tabel 1.1 dipilih, menu /eq menawarkan Persamaan 1](../images/rujukan-persamaan.png)

Angka **(1)** di samping rumus menunjukkan urutan persamaan di seluruh dokumen. Dalam kalimat, HighTex menulis **Persamaan 1** tanpa tanda kurung. Nomor gambar dan tabel mengikuti bab, sehingga tabel pertama di Bab 4 dapat bernomor **Tabel 4.1** sementara persamaan pertama di dokumen tetap **(1)**.

Hasil akhirnya terbaca *Data pada Tabel 1.1 dihitung dengan Persamaan 1.* Untuk melihat posisi nomor pada rumus, buka [contoh persamaan di editor](./persamaan.md#merujuk-persamaan).

## Manual dengan Copy Ref

1. Buka tindakan atau pengaturan objek yang akan dirujuk.
2. Pilih **Copy Ref** atau **Salin referensi**.
3. Letakkan kursor di tempat rujukan dan tempel hasil salinan.

## Memeriksa pemakaian dan rujukan

- Untuk mencari kalimat yang memuat nama objek, gunakan [Cari dan ganti di bab ini](../02-format-dan-referensi/editor.md#mencari-dan-mengganti-teks) pada teks di sekitar rujukan. Untuk artikel atau buku, buka [Penggunaan sitasi](../02-format-dan-referensi/citation.md#menemukan-kalimat-yang-mengutip-sumber).
- Jika nomor tidak berubah setelah menyisipkan tabel lain, hapus teks rujukan lama dan pilih ulang objek melalui `/table`.
- Jika objek tidak muncul di menu, periksa jenisnya. Grid, gambar biasa tanpa figur, dan rumus sebaris tidak memiliki nomor objek.
- Jika objek tujuan terhapus, periksa kembali kalimat yang menyebutnya. Pilih pengganti yang benar atau hapus rujukan yang sudah tidak relevan.
- Jalankan [Pemindai](../02-format-dan-referensi/pemindai.md) sebelum ekspor untuk menemukan objek yang belum dirujuk.
