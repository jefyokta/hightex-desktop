# Persamaan

Tulis rumus LaTeX di dalam kalimat atau buat persamaan terpisah yang memiliki nomor dan bisa dirujuk dengan `/eq`.

## Persamaan terpisah

Buat paragraf kosong dan ketik satu baris berikut, termasuk kedua pasang tanda dolar.

```text
$$E=mc^2$$
```

Saat kamu menyelesaikan pasangan `$$` terakhir, HighTex mengubah baris tadi menjadi persamaan. Angka **(1)** muncul di samping persamaan pertama. Nomor berikutnya menjadi **(2)** meskipun kamu menulisnya di bab lain.

Untuk rumus yang lebih panjang, gunakan **Σ** di toolbar, lalu isi sintaks LaTeX di kotak rumus. Misalnya, masukkan isi berikut untuk menampilkan rata-rata waktu pencarian.

```latex
\bar{t}=\frac{1}{n}\sum_{i=1}^{n}t_i
```

Jika kamu mengetik langsung di paragraf, gunakan bentuk lengkap berikut.

```text
$$\bar{t}=\frac{1}{n}\sum_{i=1}^{n}t_i$$
```

Jika rumus tetap berupa teks, periksa apakah kamu mengetiknya pada paragraf tersendiri dan menutupnya dengan dua tanda dolar. Untuk ekspresi dengan spasi di dalamnya, gunakan tombol **Σ**. Jika teks sudah terlanjur ditempel, gunakan menu seleksi di bawah.

## Rumus di dalam kalimat

Untuk rumus singkat yang menyatu dengan kalimat, apit LaTeX dengan satu tanda dolar di setiap sisi:

```text
Energi dinyatakan sebagai $E=mc^2$.
```

Gunakan persamaan terpisah bila rumus membutuhkan nomor dan rujukan.

## Mengubah teks menjadi rumus

Kamu dapat mengetik atau menempelkan teks rumus terlebih dahulu, lalu membloknya di dalam satu paragraf. Pada menu seleksi, pilih:

- **Jadikan rumus inline** untuk mengganti teks terpilih menjadi rumus di dalam kalimat.
- **Jadikan persamaan blok** untuk mengganti teks terpilih menjadi persamaan tersendiri bernomor.

Teks terpilih langsung menjadi rumus dengan mesin **KaTeX** yang sama seperti penyisipan biasa. Pembungkus seperti `$...$`, `$$...$$`, `\(...\)`, dan `\[...\]` dilepas otomatis. Jika sintaks LaTeX tidak valid, HighTex menampilkan fallback rumus tanpa membatalkan perubahan. Kamu dapat membatalkannya dalam satu langkah dengan **Undo**.

## Merujuk persamaan

Ketik `/eq` di editor lalu pilih persamaan yang ingin dirujuk, atau buka pengaturan persamaan dan pilih **Copy Ref** lalu tempel hasilnya. Rujukan akan mengikuti nomor persamaan jika susunan dokumen berubah.

![Persamaan E sama dengan mc kuadrat diberi nomor (1), lalu dirujuk di dalam kalimat sebagai Persamaan 1](../images/hasil-rujukan.png)

Untuk menyebut persamaan yang sudah ada, pilih **Persamaan 1** dari menu `/eq`. Di dalam kalimat, nomor tampil tanpa kurung. Kamu juga dapat menyalin rumus melalui menu konteks **Salin rumus** bila perlu memakai kembali isi persamaan.

Detail rujukan objek ada di [Merujuk Figure dan Persamaan](./merujuk-figure-dan-persamaan.md). Untuk simbol matematika di dalam teks atau rumus, lihat [Symbol Variable](../02-format-dan-referensi/symbol.md).
