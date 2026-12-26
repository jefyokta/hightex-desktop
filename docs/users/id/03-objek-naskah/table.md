# Tabel

Pilih **Tabel** untuk menyajikan data yang perlu dirujuk. Gunakan **Grid** untuk menata isi berdampingan tanpa keterangan atau nomor.

## Figure Table

Figure Table digunakan untuk tabel yang merupakan bagian dari isi dokumen dan perlu dirujuk.

Baris pertama menjadi kepala tabel. Keterangan muncul di atasnya bersama nomor otomatis. Gunakan `/table` saat menyebut tabel di dalam kalimat.

### Memilih ukuran tabel

1. Letakkan kursor di paragraf tempat tabel akan disisipkan. Klik **Tabel** di toolbar, di antara **Grid** dan **Gambar**.
2. Untuk tiga kolom dan empat baris, klik kotak ketiga dari kiri pada baris keempat. Kamu juga bisa mengisi **Kolom** dengan `3` dan **Baris** dengan `4`, lalu klik **Sisipkan Tabel**.
3. Isi kepala tabel dan tiga baris data. Ubah keterangan di atas tabel tanpa mengetik nomornya.

![Pemilih Tabel menyorot tiga kolom dan empat baris. Kolom dan Baris bisa diisi langsung di bawah kisi](../images/ukuran-tabel.webp)

Untuk ukuran yang melebihi kisi 8 × 8, gunakan dua kolom angka. Keduanya harus berupa bilangan bulat positif dengan hasil kali maksimal 10.000 sel.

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

Pilih saran tabel lalu tekan **Enter**. Contoh tadi menghasilkan tiga kolom, satu baris judul, dan tiga baris data. Keterangannya menjadi *Data Mahasiswa*.

| Yang kamu ketik | Tabel yang dibuat |
| --- | --- |
| `!tab.3.3.Waktu_pencarian` | Tiga kolom, dua baris data, dan judul kolom |
| `!tab.2.4.Hasil_Pengujian` | Dua kolom, tiga baris data, dan judul kolom |
| `!tab.4.5` | Empat kolom dan lima baris. Ubah keterangan bawaan setelah tabel muncul. |

Gunakan huruf, angka, dan garis bawah dalam keterangan pintasan. Jika perlu tanda kurung atau tanda baca, tambahkan setelah tabel terbentuk.

### Merujuk tabel yang sudah dibuat

Ketik `/table` di kalimat yang akan menyebut tabel, lalu pilih nomor dan keterangannya. Pada contoh ini, pilihan **1.1 Hasil Pengujian** menyisipkan **Tabel 1.1**.

![Keterangan Tabel 1.1 Hasil Pengujian berada di tengah, dengan pilihan rujukan di bawah baris yang diketik](../images/rujukan-tabel.png)

## Standalone Table (Grid)

Gunakan Grid untuk mengatur posisi beberapa bagian isi. Jika kamu ingin tabel muncul di daftar tabel, gunakan **Figure Table**.

Karakteristik:

- Tidak memiliki border.
- Tidak memiliki header.
- Tidak memiliki caption.
- Tidak perlu dirujuk di dalam dokumen.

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

Untuk merujuk tabel di naskah, lihat [Merujuk gambar, tabel, dan persamaan](./merujuk-figure-dan-persamaan.md).
