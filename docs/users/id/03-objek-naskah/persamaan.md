# Persamaan

Persamaan digunakan untuk menuliskan rumus atau ekspresi matematika menggunakan sintaks **LaTeX**. HighTex menampilkan rumus dan memberi nomor otomatis pada persamaan tersendiri agar dapat dirujuk di naskah.

## Persamaan terpisah

Gunakan tombol **Σ** di toolbar editor untuk menyisipkan persamaan, lalu isi sintaks LaTeX. Kamu juga dapat mengetik format berikut sebagai paragraf tersendiri:

```text
$$ LaTeX $$
```

Contoh:

```text
$$ E = mc^2 $$
```

Persamaan tersendiri mendapat nomor otomatis. Setiap persamaan yang dibuat **harus dirujuk** di dalam dokumen.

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

Kamu juga dapat menyalin rumus melalui menu konteks **Salin rumus** bila perlu memakai kembali isi persamaan.

Detail rujukan objek ada di [Merujuk Figure dan Persamaan](./merujuk-figure-dan-persamaan.md). Untuk simbol matematika di dalam teks atau rumus, lihat [Symbol Variable](../02-format-dan-referensi/symbol.md).
