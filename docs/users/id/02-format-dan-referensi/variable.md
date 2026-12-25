# Variabel

Variabel menyimpan nilai yang dapat digunakan ulang di dalam dokumen, misalnya tahun penelitian atau nama instansi. Nilai variabel dapat disisipkan ke naskah agar konsisten di seluruh bagian.

## Menggunakan variabel

Ketik `\` di editor, lalu pilih variabel dari saran yang muncul atau ketik namanya. Contoh:

```text
Penelitian ini dilakukan pada tahun \tahun.
```

Jika variabel `tahun` bernilai `2026`, hasilnya menjadi:

```text
Penelitian ini dilakukan pada tahun 2026.
```

## Menguji perubahan nilai

Coba gunakan variabel `tahun` di dua paragraf berbeda. Ubah nilainya dari `2026` menjadi `2027` di panel **Variabel**. Kedua pemakaian mengikuti nilai baru. Angka yang sebelumnya kamu ketik sebagai teks biasa tetap sama.

Jika salah satu angka tidak berubah, hapus teks angka tersebut lalu sisipkan kembali dari saran variabel.

## Variabel bawaan

Nilai variabel bawaan mengikuti data dokumen. Namanya sudah dicadangkan oleh HighTex.

| Nama | Nilai |
| --- | --- |
| `title` | Judul dokumen |
| `altTitle` | Judul dokumen dalam bahasa Inggris |
| `chapter{num}` | Judul bab berdasarkan kategori dokumen |

Contoh: `chapter1` menghasilkan judul bab pertama dokumen.

## Menambah dan melihat variabel

1. Buka **Sidebar** editor.
2. Pilih tab **Variabel**.
3. Pilih **Tambah variabel**.
4. Isi dalam format `key = value`, misalnya:

```text
tahun = 2026
```

Gunakan nama singkat tanpa spasi. Nama yang dicadangkan untuk HighTex tidak dapat dipakai. Jika format tidak valid, HighTex menampilkan pesan dan variabel belum tersimpan.

Di tab yang sama kamu dapat melihat daftar variabel, mengedit nilainya, dan menghapus variabel buatan sendiri. Perubahan variabel langsung dipakai di naskah. Untuk simbol matematika dan karakter khusus, lihat [Symbol Variable](./symbol.md).
