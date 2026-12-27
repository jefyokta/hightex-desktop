# Dari dokumen kosong sampai PDF pertama
<!-- order: 20 -->

Buat satu bab latihan berisi tabel, persamaan, dan sitasi. Setelah selesai, kamu punya naskah yang bisa diedit lagi dan PDF untuk dibaca.

[Buka Dokumen lokal di HighTex Desktop](hightex://open/dashboard/projects/local)

## Buat dokumen latihan

1. Setelah [memasang HighTex](./installation.md), pilih [workspace lokal](./workspace.md). Kamu bisa mengikuti latihan ini tanpa akun Cloud.
2. Buka **Dokumen lokal → Dokumen baru**. Beri judul `Evaluasi Pencarian Artikel`.
3. Pilih [kategori dokumen](../02-format-dan-referensi/format-naskah.md) yang sesuai dengan pedomanmu, lalu klik **Buat & mulai menulis**.
4. Buka bab Pendahuluan lewat pemilih bagian di kiri atas editor. Tekan **Ctrl + K** di Windows atau **⌘ + K** di macOS untuk mencari bagian.

![Formulir Dokumen baru dengan judul Evaluasi Pencarian Artikel, pilihan kategori Skripsi dan tombol Buat dan mulai menulis](../images/dokumen-baru.webp)

Kategori pada gambar hanya contoh. Setelah editor terbuka, cari tombol H2 dan H3 di toolbar untuk latihan berikutnya.

![Editor HighTex menampilkan Bab 1 dengan pemilih bagian di kiri atas, tombol H2 dan H3 di tengah, serta Simpan .hightex di kanan](../images/editor.webp)

## Tulis subbab pertama

Pilih **H2**, ketik `Latar Belakang`, lalu tekan **Enter**. Jika ini subbab pertama di Bab 1, hasilnya **1.1 Latar Belakang**. Nomornya muncul otomatis.

Tulis satu paragraf, misalnya *Mahasiswa mencari artikel dengan kata kunci atau dengan filter topik*. Buat H2 kedua bernama `Hasil Pengujian`. Gunakan **H3** jika kamu ingin membuat anak subbab di bawahnya.

## Buat tabel dari pintasan

Di paragraf kosong, ketik teks berikut, lalu pilih saran tabel dengan **Enter**.

```text
!tab.3.3.Waktu_pencarian
```

Tabel ini punya tiga kolom dan tiga baris, termasuk baris judul. Isi selnya mengikuti contoh data latihan berikut. Kedua kolom uji memakai satuan detik (s).

| Metode | Uji 1 (s) | Uji 2 (s) |
| --- | ---: | ---: |
| Kata kunci | 48 | 42 |
| Filter topik | 30 | 24 |

Periksa keterangan di atas tabel. Jika ini tabel pertama di Bab 1, kamu akan melihat **Tabel 1.1 Waktu pencarian**. Untuk mengubah lebar kolom atau meratakan angka, lihat [pengaturan tabel](../03-objek-naskah/table.md#lebar-kolom).

## Tambahkan rumus dan rujukan

Ketik rumus berikut sebagai satu paragraf tersendiri setelah tabel. Tutup dengan dua tanda dolar.

```text
$$\bar{t}=\frac{1}{n}\sum_{i=1}^{n}t_i$$
```

HighTex menampilkan rumus rata-rata. Jika ini persamaan pertama di seluruh naskah, angka **(1)** muncul di sampingnya.

1. Di paragraf berikutnya, ketik `Data pada ` lalu `/table`. Pilih **1.1 Waktu pencarian**.
2. Lanjutkan dengan ` diolah dengan ` lalu ketik `/eq`. Pilih **Persamaan 1**, kemudian tambahkan titik.
3. Tulis kesimpulan berdasarkan data latihan, misalnya *Waktu pencarian rata-rata turun dari 45 menjadi 27 detik.*

Kalimat pertamamu akan terbaca *Data pada Tabel 1.1 diolah dengan Persamaan 1.* Coba sisipkan tabel lain sebelum tabel pertama. [Rujukan di dalam kalimat](../03-objek-naskah/merujuk-figure-dan-persamaan.md) ikut berubah menjadi **Tabel 1.2**.

## Kutip satu sumber

Buka **Referensi → Tambah referensi** dan masukkan sumber yang kamu baca. Kalau belum punya berkas BibTeX, gunakan [contoh data latihan](../02-format-dan-referensi/citation.md#latihan-dengan-bibtex).

Kembali ke paragraf yang memakai sumber tersebut. Ketik `@`, cari nama penulis, lalu pilih hasilnya. Buka **Daftar Pustaka** lewat pemilih bagian dan pastikan sumber muncul di sana.

## Simpan dua hasil

1. Buka [Pemindai](../02-format-dan-referensi/pemindai.md) dan periksa apakah tabel serta persamaan masih ditandai **Tidak dirujuk di teks**.
2. Pilih **Simpan .hightex** untuk menyimpan berkas yang bisa kamu edit lagi. Periksa lokasi dan status berkas dari menu simpan.
3. Pilih **Ekspor PDF**, lalu **Buka file**. Periksa judul bab, keterangan tabel, nomor persamaan, dan daftar pustaka.

Jika ingin mencoba pembukaan lain, [buat versi lokal](../05-versi-dan-pemulihan/versi-lokal.md) sebelum mengganti paragraf pertama. Dengan begitu kamu bisa membandingkan kedua pembukaan.

Untuk naskah sebenarnya, lengkapi [profil penulis](./profil-dan-cv.md) dan [tanggal dokumen](./tanggal-dokumen.md). Jika pembimbingmu memakai HighTex, lanjutkan ke [Dokumen Cloud](../04-bimbingan-dan-publikasi/cloud.md).
