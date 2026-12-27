# Memakai variabel untuk teks berulang
<!-- order: 80 -->

Simpan nilai yang sering muncul, seperti tahun penelitian, lalu sisipkan di beberapa paragraf. Saat nilainya berubah, kamu cukup memperbaruinya di satu tempat.

[Buka Dokumen lokal di HighTex Desktop](hightex://open/dashboard/projects/local)

## Menambah dan melihat variabel

1. Buka panel samping editor dan pilih **Variabel → Tambah variabel**.
2. Isi nama dan nilai dengan tanda sama dengan, misalnya `tahun = 2026`. Pakai nama singkat tanpa spasi. Tulis nama tanpa awalan `\` saat membuatnya.
3. Klik **Simpan** atau tekan **Enter**. Cari **tahun** di daftar variabel.

![Panel Variabel dengan isian tahun = 2026 dan tombol Simpan](../images/variabel.webp)

Jika gagal, periksa tanda `=` dan nama variabel. Nama bawaan seperti `title` sudah dicadangkan. Gunakan nama yang spesifik, misalnya `tahunSurvei`.

## Menggunakan variabel

Ketik `Penelitian ini dilakukan pada tahun `, lanjutkan dengan `\tahun`, lalu pilih **tahun** dari saran editor. Tambahkan titik setelah memilih. Hasilnya terbaca *Penelitian ini dilakukan pada tahun 2026.*

Gunakan cara yang sama di paragraf kedua, misalnya *Data dikumpulkan pada tahun 2026.* Pastikan kedua angka disisipkan dari menu saran.

## Menguji perubahan nilai

Kembali ke tab **Variabel**. Klik ikon pensil di baris **tahun**, ubah nilainya menjadi `2027`, lalu simpan dengan tanda centang. Periksa dua paragraf tadi. Angka yang kamu ketik sebagai teks biasa tetap sama. Jika ada angka yang tertinggal, hapus dan sisipkan kembali dari saran variabel.

Untuk membuang variabel buatan sendiri, periksa pemakaiannya di naskah terlebih dahulu, lalu pilih ikon tempat sampah di barisnya.

## Variabel bawaan

| Ketik di editor | Sumber nilai |
| --- | --- |
| `\title` dan `\altTitle` | Judul dan judul alternatif di detail dokumen |
| `\chapter1` | Judul bab pertama sesuai kategori. Ganti angka untuk bab lain. |
| `\name` dan `\nim` | Nama dan NIM penulis |
| `\advisorName` dan `\advisorNip` | Nama dan NIP pembimbing pertama |
| `\secondAdvisorName` dan `\secondAdvisorNip` | Nama dan NIP pembimbing kedua jika tersedia |

Perbaiki data bawaan melalui [detail dokumen](./editor.md#pengaturan-dokumen-di-panel-samping) atau [profil penulis](../01-memulai/profil-dan-cv.md). Untuk memasukkan karakter seperti α atau β, gunakan [simbol](./symbol.md).
