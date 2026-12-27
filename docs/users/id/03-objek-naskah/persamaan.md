# Menulis rumus dan persamaan bernomor
<!-- order: 30 -->

Tulis rumus di tengah kalimat atau buat persamaan bernomor. Editor visual dan masukan LaTeX bisa kamu gunakan tanpa internet.

[Buka Dokumen lokal di HighTex Desktop](hightex://open/dashboard/projects/local)

## Menggunakan editor visual

1. Letakkan kursor di paragraf dan klik **Σ**. Pilih **Dalam teks** atau **Persamaan bernomor**.
2. Di tab **Visual**, ketik rumus atau pilih simbol. Untuk membuat pecahan, klik **a/b**, isi pembilang dan penyebut, lalu gunakan tombol panah untuk keluar dari pecahan. Kamu juga bisa menyisipkan akar, pangkat, integral, dan matriks.
3. Buka **LaTeX** untuk melihat atau mengubah kode. Periksa **Pratinjau naskah** dan lengkapi isian yang masih kosong.
4. Klik **Terapkan** untuk menyimpan. Klik **Batal** atau tekan Esc untuk mempertahankan isi sebelumnya.

Klik rumus yang sudah ada untuk mengeditnya. Rujukan ke persamaan bernomor tetap terhubung saat isinya diubah. Gunakan **Undo** sekali untuk membatalkan satu perubahan.

## Menempelkan rumus

Tempel satu rumus ke paragraf biasa. HighTex membuka editor rumus jika mengenali MathML, rumus dengan data LaTeX, atau teks berpembungkus `$...$`, `$$...$$`, `\(...\)`, atau `\[...\]`. Periksa hasil konversi sebelum menerapkan, terutama simbol dan struktur pecahan. Untuk kode LaTeX tanpa pembungkus, buka **Σ → LaTeX** dan tempel kode di sana.

Teks campuran dan gambar tetap mengikuti cara tempel biasa. Untuk rumus dari tangkapan layar, susun ulang rumus memakai tombol visual.

## Persamaan terpisah

Buat paragraf kosong dan ketik satu baris berikut, termasuk kedua pasang tanda dolar.

```text
$$E=mc^2$$
```

Saat kamu menyelesaikan pasangan `$$` terakhir, HighTex mengubah baris tadi menjadi persamaan. Angka **(1)** muncul di samping persamaan pertama. Nomor berikutnya menjadi **(2)** meskipun kamu menulisnya di bab lain.

Untuk rumus yang lebih panjang, gunakan **Σ → LaTeX** di toolbar. Misalnya, masukkan isi berikut untuk menampilkan rata-rata waktu pencarian.

```latex
\bar{t}=\frac{1}{n}\sum_{i=1}^{n}t_i
```

Jika kamu mengetik langsung di paragraf, gunakan bentuk lengkap berikut.

```text
$$\bar{t}=\frac{1}{n}\sum_{i=1}^{n}t_i$$
```

Jika rumus tetap berupa teks, periksa apakah kamu mengetiknya pada paragraf tersendiri dan menutupnya dengan dua tanda dolar. Untuk ekspresi dengan spasi di dalamnya, gunakan tombol **Σ**. Jika teks sudah terlanjur ditempel, gunakan menu seleksi di bawah.

## Rumus di dalam kalimat

Untuk rumus singkat yang menyatu dengan kalimat, apit LaTeX dengan satu tanda dolar di setiap sisi.

```text
Energi dinyatakan sebagai $E=mc^2$.
```

Gunakan persamaan terpisah bila rumus membutuhkan nomor dan rujukan.

## Mengubah teks menjadi rumus

Kamu dapat mengetik atau menempelkan teks rumus terlebih dahulu, lalu membloknya di dalam satu paragraf. Gunakan salah satu pilihan di menu seleksi.

- **Jadikan rumus inline** untuk mengganti teks terpilih menjadi rumus di dalam kalimat.
- **Jadikan persamaan blok** untuk mengganti teks terpilih menjadi persamaan tersendiri bernomor.

Editor rumus membuka teks pilihan dan melepas pembungkus rumus. Perbaiki sintaks yang ditandai sampai pratinjau KaTeX sesuai, lalu klik **Terapkan** untuk mengganti teks pilihan.

## Merujuk persamaan

Ketik `/eq` di editor lalu pilih persamaan yang ingin dirujuk, atau buka pengaturan persamaan dan pilih **Copy Ref** lalu tempel hasilnya. Rujukan akan mengikuti nomor persamaan jika susunan dokumen berubah.

![Persamaan E sama dengan mc kuadrat diberi nomor (1), lalu dirujuk di dalam kalimat sebagai Persamaan 1](../images/hasil-rujukan.png)

Untuk menyebut persamaan yang sudah ada, pilih **Persamaan 1** dari menu `/eq`. Di dalam kalimat, nomor tampil tanpa kurung. Kamu juga dapat menyalin rumus melalui menu konteks **Salin rumus** bila perlu memakai kembali isi persamaan.

Detail rujukan objek ada di [Merujuk Figure dan Persamaan](./merujuk-figure-dan-persamaan.md). Untuk simbol matematika di dalam teks atau rumus, lihat [Symbol Variable](../02-format-dan-referensi/symbol.md).
