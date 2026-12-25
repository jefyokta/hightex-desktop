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

## Built-in variable

HighTex menyediakan beberapa **global variable** bawaan yang tidak dapat di-override oleh pengguna. Nilainya dinamis dan menyesuaikan data dokumen.

| Variable | Value |
| --- | --- |
| `title` | Judul dokumen |
| `altTitle` | Judul dokumen dalam bahasa Inggris |
| `chapter{num}` | Judul chapter berdasarkan kategori dokumen |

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
