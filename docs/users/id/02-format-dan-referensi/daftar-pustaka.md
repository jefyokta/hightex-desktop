# Daftar Pustaka

Daftar pustaka HighTex dibuat otomatis dari referensi yang benar-benar digunakan di dalam dokumen. Kamu tidak perlu menulis atau menyusun daftar pustaka secara manual.

## Cara kerja

1. Tambahkan data referensi ke **Perpustakaan Sitasi**.
2. Gunakan referensi tersebut di dalam dokumen melalui citation (`@`, `#`, atau tab Sitasi).
3. HighTex mencatat referensi yang dikutip digunakan.
4. Saat dokumen dirender, bagian **Daftar Pustaka** disusun dari citation yang ada di dokumen.

Hanya sumber yang dirujuk melalui citation yang masuk ke daftar pustaka. Sumber yang tersimpan di pustaka tetapi tidak pernah digunakan tidak ikut dimasukkan.

Contohnya, dokumen memiliki lima referensi:

```text
Referensi A
Referensi B
Referensi C
Referensi D
Referensi E
```

Jika hanya `Referensi A` dan `Referensi C` yang dikutip di naskah, daftar pustaka hanya berisi:

```text
Referensi A
Referensi C
```

Cara menambahkan citation dapat dilihat di [Merujuk dengan Citation](./citation.md).

## Jangan menulis daftar pustaka secara manual

**Jangan menuliskan daftar pustaka secara manual di dalam isi dokumen.** HighTex tidak membaca teks manual tersebut sebagai sumber daftar pustaka.

Jika seluruh citation dan daftar pustaka diketik manual, misalnya:

```text
Menurut penelitian A (2024), ...
```

lalu daftar pustaka diketik sendiri sebagai teks biasa, HighTex tidak akan menganggapnya sebagai citation. Akibatnya, **daftar pustaka otomatis akan kosong**. Ini adalah perilaku yang diharapkan karena HighTex hanya membuat daftar pustaka dari referensi yang diketahui melalui citation.

## Contoh penggunaan yang benar

1. Simpan sumber di pustaka referensi.
2. Sisipkan citation saat merujuk sumber di naskah.

Contoh isi dokumen:

```text
Penelitian mengenai sistem informasi menunjukkan bahwa
penggunaan sistem terintegrasi dapat meningkatkan efisiensi
pengelolaan data [citation].
```

Citation tersebut menjadi dasar HighTex memasukkan sumber terkait ke daftar pustaka.

## Jika daftar pustaka kosong

Periksa hal berikut:

- Apakah dokumen memiliki citation?
- Apakah citation dibuat dengan fitur citation HighTex, bukan angka atau teks manual?
- Apakah citation merujuk ke referensi yang valid?
- Apakah referensi sudah tersedia di pustaka workspace?
- Apakah sumber yang dikutip sudah diperbaiki jika ada peringatan sitasi saat ekspor?

Jika tidak ada citation yang digunakan, tidak ada sumber yang bisa dimasukkan ke daftar pustaka.

> **Ringkasan:** Citation → referensi yang digunakan → daftar pustaka otomatis. Gunakan citation HighTex untuk setiap sumber yang dirujuk.
