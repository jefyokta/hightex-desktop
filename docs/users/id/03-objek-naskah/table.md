# Tabel

HighTex menyediakan dua jenis tabel: **Standalone Table** (grid) untuk tata letak dan **Figure Table** untuk tabel data yang bernomor. Kamu dapat membuat keduanya dari toolbar editor atau shortcut.

## Figure Table

Figure Table digunakan untuk tabel yang merupakan bagian dari isi dokumen dan perlu dirujuk.

Karakteristik:

- Memiliki header pada baris pertama.
- Memiliki caption.
- Mendapat penomoran tabel otomatis.
- Wajib dirujuk apabila digunakan sebagai referensi di dalam dokumen.

Gunakan tombol **Tabel** di toolbar editor untuk menyisipkan Figure Table. Isi nama kolom dan data, lalu ubah caption sesuai isi tabel.

### Shortcut

Gunakan shortcut berikut untuk membuat Figure Table:

```text
!tab.{col}.{row}.{caption}
```

Urutannya adalah jumlah kolom, jumlah baris, lalu caption. Tanda garis bawah pada caption akan menjadi spasi.

Contoh:

```text
!tab.3.4.Data_Mahasiswa
```

Shortcut tersebut membuat tabel dengan **3 kolom**, **4 baris**, dan caption **"Data Mahasiswa"**.

## Standalone Table (Grid)

Standalone Table adalah tabel berbentuk grid yang digunakan untuk **layouting** atau mengatur susunan konten.

Karakteristik:

- Tidak memiliki border.
- Tidak memiliki header.
- Tidak memiliki caption.
- Tidak perlu dirujuk di dalam dokumen.
- Digunakan hanya untuk kebutuhan layouting.

Gunakan tombol **Grid** di toolbar untuk membuat tabel tata letak. Untuk data yang perlu disebut sebagai "Tabel" di dalam tulisan, gunakan Figure Table.

## Mengatur tabel

Klik kanan sel atau header untuk membuka menu tabel. Tindakan yang tersedia antara lain:

- Menambah baris atau kolom setelah sel aktif.
- Menghapus baris, kolom, atau seluruh tabel.
- Menggabungkan dan memecah sel.
- Mengatur perataan teks: kiri, tengah, kanan, atau kiri-kanan.
- Menyisipkan atau memindahkan baris dan kolom melalui alat tabel.
- Mengosongkan isi sel.

### Lebar kolom

- Tarik tepi kolom untuk mengubah lebarnya. Garis bantu ukuran kolom dapat diatur di [Pengaturan](../01-memulai/pengaturan.md).
- Untuk menyamakan lebar, klik kanan sel atau header yang lebarnya ingin dipakai, lalu pilih **Terapkan lebar sel ini ke semua sel**. Semua kolom akan memakai lebar acuan yang sama. Jika terlalu lebar, hasilnya disesuaikan agar muat di area isi.
- Perubahan lebar dan struktur tabel dapat dibatalkan dengan Undo.

Sel gabungan mempertahankan span, dengan lebar acuan dihitung per kolom. Pada tabel bersarang, aksi hanya berlaku pada tabel tempat sel diklik.

Untuk merujuk tabel di naskah, lihat [Merujuk Figure dan Persamaan](./merujuk-figure-dan-persamaan.md).
