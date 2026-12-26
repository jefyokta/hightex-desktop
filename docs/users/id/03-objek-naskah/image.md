# Gambar

Sisipkan gambar sebagai Figure Image bernomor dan ber-caption, atau gambar biasa yang tidak memengaruhi penomoran.

**Figure Image** menjadi bagian dari isi dokumen. Gambar figur mendapat caption dan penomoran otomatis sehingga dapat dirujuk di naskah.

## Pilih jenis gambar

| Kebutuhan | Tindakan |
| --- | --- |
| Diagram yang akan disebut dalam pembahasan | Buat **Figure Image**, isi keterangan, lalu rujuk dengan `/img`. |
| Gambar yang berdiri sendiri tanpa keterangan | Pilih **Ubah menjadi gambar biasa** jika gambar sudah berada dalam figur. |
| Gambar biasa yang perlu diberi nomor | Pilih gambar, gunakan **Bungkus dalam figur**, lalu isi keterangannya. |

Jika kamu mengubah figur yang sudah dirujuk menjadi gambar biasa, cek kembali kalimat yang sebelumnya merujuk gambar tersebut.

## Menambahkan Figure Image

Letakkan kursor pada posisi gambar, lalu pilih tombol **Gambar** di toolbar editor. Pilih berkas gambar yang ingin dimasukkan, lalu isi keterangan/caption. Kamu juga dapat menyeret gambar ke editor.

Karakteristik Figure Image:

- Memiliki caption.
- Mendapat penomoran gambar otomatis mengikuti kategori dokumen.
- Sebaiknya dirujuk di dalam naskah menggunakan reference agar nomor yang disebut selalu mengikuti urutan gambar.

### Shortcut

Gunakan shortcut berikut untuk membuat Figure Image:

```text
!fig.{caption}
```

Contoh:

```text
!fig.Gambar_Data_Mahasiswa
```

Pilih saran gambar dan masukkan berkasnya. Garis bawah berubah menjadi spasi sehingga keterangannya terbaca *Gambar Data Mahasiswa*. Untuk menghindari pengulangan kata Gambar, kamu juga bisa memakai `!fig.Data_Mahasiswa` dan membiarkan HighTex menambahkan nomor otomatis.

## Mengubah dan menghapus gambar

Klik gambar untuk memilihnya. Menu konteks atau tindakan objek menyediakan pilihan seperti **Salin gambar**, **Bungkus dalam figur**, **Ubah menjadi gambar biasa**, **Lihat di Pratinjau**, dan **Hapus gambar**.

Jika gambar sebagai bagian isi dokumen, gunakan Figure Image agar caption dan nomornya dikelola otomatis. Untuk merujuk gambar di kalimat, lihat [Merujuk Figure dan Persamaan](./merujuk-figure-dan-persamaan.md).

## Tips

Gunakan berkas gambar yang jelas dan tidak terlalu besar agar tata letak dan ekspor PDF berjalan lancar. Jika gambar gagal dimuat saat ekspor, pilih ulang berkas atau hapus gambar kosong sesuai peringatan ekspor.
