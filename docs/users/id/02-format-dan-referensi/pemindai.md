# Memeriksa naskah dengan Pemindai
<!-- order: 120 -->

Gunakan Pemindai untuk menemukan tanda baca yang perlu diperiksa, objek yang belum dirujuk, dan sitasi yang kehilangan sumber.

[Buka Dokumen lokal di HighTex Desktop](hightex://open/dashboard/projects/local)

## Jalankan pemeriksaan

1. Buka dokumen di editor. Klik **Buka pemindai** di sudut kanan bawah.
2. Pilih **Mulai scan** dan tunggu pemeriksaan selesai. Jika dibatalkan, jumlah yang terlihat hanya mencakup temuan sementara.
3. Pilih kelompok temuan, lalu klik salah satu baris untuk membuka bagian naskah yang terkait.
4. Periksa kalimat di sekitarnya, perbaiki bila perlu, lalu pilih **Scan ulang**.

![Panel Pemindai menampilkan lima temuan tanda baca, satu objek yang belum dirujuk, dan tombol Scan ulang](../images/scanner.webp)

Pada contoh ini, ada enam temuan. Periksa tab **Tidak dirujuk di teks** untuk menemukan satu objek yang belum disebut di dalam kalimat.

## Memperbaiki tanda baca

Baca beberapa kata sebelum dan sesudah penanda. Misalnya, pada kalimat `Artikel ditemukan ,lalu disimpan.`, hapus spasi sebelum koma dan tambahkan spasi sesudahnya. Hasilnya menjadi `Artikel ditemukan, lalu disimpan.`

Perhatikan konteks angka, singkatan, dan istilah teknis sebelum mengikuti saran. Jika posisi teks sudah berubah setelah kamu mengedit, jalankan pemeriksaan lagi.

## Objek sudah disebut tetapi masih ditandai

Kalimat yang memuat teks biasa seperti *Tabel 1.1* belum tentu terhubung ke tabel. Hapus bagian nomor beserta nama jenis objeknya, kemudian sisipkan [rujukan objek](../03-objek-naskah/merujuk-figure-dan-persamaan.md) di posisi yang sama.

| Temuan | Cara memperbaiki |
| --- | --- |
| Gambar | Ketik `/img` dan pilih gambar sesuai keterangannya. |
| Tabel | Ketik `/table` dan pilih tabel yang dimaksud. |
| Persamaan | Ketik `/eq` dan pilih nomor persamaannya. |

Jika ada dua objek dengan keterangan serupa, cocokkan bab dan nomor sebelum memilih. Jalankan **Scan ulang** untuk memastikan rujukan mengarah ke objek yang benar.

## Sumber sitasi hilang

1. Cari sumber berdasarkan judul, penulis, atau DOI di **Referensi** dalam workspace aktif.
2. Jika sumber belum tersedia, [tambahkan ke pustaka](./citation.md) terlebih dahulu.
3. Untuk satu kutipan, buka lokasinya dan sisipkan kembali sumber yang benar. Jika masalah yang sama muncul berulang, buka **Perbaiki sitasi**.
4. Periksa sumber pengganti dan lokasi yang dipilih sebelum menerapkan perubahan sekaligus.
5. Buka [Daftar Pustaka](./daftar-pustaka.md) dan pastikan sumber yang dimaksud muncul.

## Sebelum membagikan PDF

Buka [hasil ekspor](./ekspor-pdf.md) dan cek halaman yang baru diperbaiki. Pemindai membantu menemukan masalah teknis. Kesesuaian isi kutipan dengan sumber dan ketepatan rumus tetap perlu kamu periksa sendiri.

Jika peringatan muncul lagi saat ekspor, [periksa objek yang bermasalah di PDF](../06-masalah-umum/pdf-bermasalah.md).
