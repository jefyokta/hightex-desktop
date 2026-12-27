# Mengatur format naskah dan memperbarui kategori
<!-- order: 20 -->

Pilih paket kategori .hxc untuk mengatur susunan bab, lembar awal, margin, nomor halaman, sitasi, dan daftar pustaka.

[Buka Kategori dokumen di HighTex Desktop](hightex://open/dashboard/categories)

## Sebelum memilih kategori

Cocokkan jenis naskah, susunan bab, dan lembar awal dengan pedoman yang kamu terima. Misalnya, saat berpindah dari proposal ke naskah akhir, periksa apakah kategori tujuan menyediakan bab hasil dan penutup.

Jika kamu ingin mempertahankan versi proposal, [simpan salinan .hightex](./versi-dan-penyimpanan.md) sebelum mengganti kategori. Setelah perubahan, periksa bab yang terbuka, daftar isi, dan hasil PDF.

## Melihat kategori dokumen

Buka **Kategori dokumen** dari sidebar Desktop. Setiap kategori menampilkan rincian format seperti varian, versi, dan tanggal yang tersedia. Klik kategori untuk membuka informasi lengkapnya.

| Keterangan | Yang bisa kamu periksa |
| --- | --- |
| **Kategori dibuat** | Tanggal pembuatan kategori. |
| **Data kategori diperbarui** | Perubahan data kategori. |
| **Rilis HXC terbaru** | Versi paket format terbaru. |
| **Paket disimpan di perangkat** | Kapan paket terakhir disimpan. |
| **Dokumen yang memakai kategori ini** | Pilih **Lihat dokumen** untuk melihat dokumen lokal yang memakainya. |

Tanggal yang belum tersedia ditandai **Belum tercatat**. Paket yang disertakan bersama aplikasi ditandai **Disertakan dengan aplikasi**, sedangkan paket yang diunduh ditandai **Terpasang**.

## Memeriksa dan memasang pembaruan

1. Klik **Periksa pembaruan** untuk memperbarui daftar kategori dan memeriksa versi yang tersedia.
2. Bandingkan versi terpasang dengan versi yang tersedia.
3. Pilih **Perbarui** pada kategori yang ingin kamu pakai, atau **Perbarui semua** untuk memasang seluruh pembaruan.
4. Versi yang sudah terpasang bisa digunakan secara offline saat membuat dokumen baru.

Jika format terbaru membutuhkan versi HighTex Desktop yang lebih baru, perbarui aplikasi terlebih dahulu. Jika ada format yang gagal dipasang, pesan kesalahan akan menyebutkan kategori yang bermasalah. Kamu dapat mencoba lagi satu per satu.

### Pembaruan saat dokumen terbuka

Kalau kategori berubah saat kamu menulis, pilih kapan ingin memakai format baru.

- **Simpan draf dan muat ulang** untuk memakai versi baru.
- **Nanti** untuk melanjutkan dengan versi saat ini.

Pindah bab tetap memakai versi yang sama. Klik kembali nomor versi yang ditawarkan untuk menampilkan pilihan. Setiap jendela bisa memilih sendiri.

Saat dokumen dibuka kembali, HighTex memeriksa format terbaru yang tersedia. Bila format baru tidak mendukung bagian yang sudah berisi tulisan, pembaruan dihentikan dan draf dipertahankan. Simpan file untuk mencatat versi yang dipakai ke dalam `.hightex`.

## Mengganti kategori

Di dashboard, edit detail dokumen lokal yang sedang tertutup. Untuk dokumen terbuka atau file `.hightex`, gunakan **Pengaturan** di editor lalu panel **Dokumen → Detail → Kategori**.

Pilih kategori tujuan dan periksa ringkasan sebelum mengonfirmasi.

| Bagian | Dampak perubahan |
| --- | --- |
| **Bab baru yang masih kosong** | Bab yang ditambahkan mengikuti kategori baru. |
| **Bagian yang akan dihapus** | Daftar bagian beserta isinya yang tidak lagi didukung kategori tujuan. |

Pilih **Ganti kategori** untuk melanjutkan atau **Batal** untuk mempertahankan kategori dan seluruh isi. Perubahan berlaku langsung pada draf dan tidak dapat dibatalkan dengan Undo setelah editor dimuat ulang. Untuk memperbarui file di disk, simpan file di editor.

HighTex mempertahankan bagian dengan ID yang sama dan mencocokkan bab yang berganti ID menurut urutan cetak. Jika dokumen lima bab dipindahkan ke kategori enam bab, bab keenam dibuat kosong. Saat berpindah kembali, periksa daftar bagian yang akan dihapus.

## Membuka dan mengisi lembar

Buka lembar dari navigasi editor (**⌘ K** / **Ctrl K**). Lembar seperti sampul, persetujuan, daftar isi, dan daftar pustaka dapat dilihat dari editor. HighTex mengisi lembar itu dari dokumen, pengaturan dokumen, dan profil.

| Lembar | Yang bisa kamu isi |
| --- | --- |
| Bab, abstrak, kata pengantar, dan lampiran | Ubah isi pada bagian yang menyediakan editor. Abstrak menyediakan kontrol kata kunci bahasa Indonesia dan Inggris. |
| Sampul dan lembar persetujuan | Ubah judul, data profil, pembimbing, atau tanggal melalui pengaturan yang sesuai. |
| Daftar isi, tabel, dan gambar | Ubah judul atau keterangan pada bagian asalnya. |
| Daftar singkatan | [Tambahkan singkatan dan kepanjangannya](./alias.md#memeriksa-daftar-singkatan) jika lembar ini tersedia. |
| Daftar pustaka | Kelola sitasi dan referensi pada dokumen. |
| Daftar riwayat hidup | Lengkapi data profil dan CV. |

Paket format menentukan lembar yang tersedia dan pengaturan yang bisa diisi. Sebagian lembar dapat ditandai tidak disertakan dengan pengaturan dokumen saat ini.

Untuk mengubah aturan kampus, seperti susunan bab atau gaya sitasi, pengelola dapat menerbitkan [revisi format melalui Admin](../../../contributors/hxc/admin.md).
