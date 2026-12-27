# Memulihkan draf dan menemukan file sumber
<!-- order: 30 -->

Jika isi editor berbeda dari berkas di laptop, pertahankan kedua salinan dulu. Periksa workspace, versi aktif, dan lokasi berkas sebelum mengganti isi naskah.

[Buka Dokumen lokal di HighTex Desktop](hightex://open/dashboard/projects/local)

## Menemukan tulisan terakhir

1. Periksa nama [workspace](../01-memulai/workspace.md) di kiri bawah jendela utama. Buka **Dokumen lokal** dan kosongkan pencarian serta filter kategori.
2. Cari judul atau nama [versi lokal](./versi-lokal.md). Jika kamu menulis di versi kerja, buka nama revisinya, bukan hanya judul dokumen.
3. Di editor, periksa bab aktif. Buka panah di samping **Simpan .hightex → Penyimpanan dan versi**. Cocokkan nama dan lokasi file dengan yang kamu cari.

Saat membuka kembali dokumen yang sudah tersimpan di perangkat, HighTex dapat menampilkan draf lokal walaupun file di disk berbeda. **Muat ulang dari file…** mengganti draf dengan isi file. Perubahan yang belum masuk ke file dapat hilang.

![Opsi penyimpanan memuat Simpan .hightex sebagai, Temukan file sumber, Muat ulang dari file, dan Pemulihan](../images/menu-simpan.webp)

## Jika file dipindah atau diganti nama

- Masih punya berkas asal? Pilih **Temukan file sumber…** dan tunjuk berkas yang sama di lokasi baru. Setelah berhasil, isi editor tetap ada dan penyimpanan berikutnya memakai lokasi baru.
- Jika file asal tidak bisa ditemukan atau dibaca, pilih **Simpan .hightex sebagai…**. Gunakan nama baru di folder yang bisa kamu buka, lalu [cek status file](../02-format-dan-referensi/versi-dan-penyimpanan.md#autosave-dan-file-hightex).
- Jika file itu milik dokumen lain, buka secara terpisah lewat **Dokumen lokal → Impor dari file**.

## Jika file berubah di luar HighTex

Misalnya, folder bersama menerima revisi dari laptop lain saat kamu masih mengetik. Saat HighTex menampilkan peringatan, pilih tindakan sesuai isi yang ingin dipertahankan.

| Pilihan | Hasil |
| --- | --- |
| **Simpan salinan…** | Menulis draf lokal ke nama atau lokasi berbeda. Pakai ini bila kedua versi penting. |
| **Tetap mengedit** | Membatalkan tindakan saat ini. Kamu tetap bisa memeriksa draf di editor. |
| **Gunakan versi file** | Mengganti draf lokal dengan isi file sumber. Pilih hanya jika perubahan lokal sudah diamankan atau memang ingin dibuang. |

Sebelum memakai **Muat ulang dari file…**, periksa lagi lokasi file yang tertaut. Setelah **Simpan .hightex sebagai…**, lokasi penyimpanan dapat berubah. Untuk menyimpan cadangan tanpa mengubah tujuan simpan editor, gunakan **Ekspor .hightex** dari menu dokumen utama di [Dokumen lokal](../01-memulai/dokumen-lokal.md).

## Membuka salinan pemulihan

**Pemulihan** menampilkan salinan autosave lama yang masih tersedia. Daftarnya bisa kosong. HighTex tidak menyediakan salinan untuk setiap kali kamu mengetik atau menyimpan.

1. Buka **Opsi penyimpanan → Pemulihan** di editor. Jika ada salinan di workspace, kamu juga dapat membuka **Pemulihan** dari **Dokumen lokal**.
2. Cocokkan judul, tanggal, jam, dan lokasi sumber. Pilih **Buka** untuk memeriksa isinya.
3. Pilih **Simpan salinan…** dan beri nama baru, misalnya `TA-pulih-bab-2.hightex`. Membuka atau menyimpan salinan tidak mengganti dokumen sumber.

![Salinan Pemulihan autosave dengan judul naskah, waktu, lokasi sumber, tombol Buka dan Simpan salinan](../images/pemulihan.webp)

Periksa isi berkas yang disimpan sebelum menggunakan ikon tempat sampah **Hapus salinan pemulihan**. Jika yang dicari adalah versi yang pernah diunggah, buka [Riwayat versi Cloud](../04-bimbingan-dan-publikasi/cloud.md#riwayat-versi-cloud) dan pilih **Unduh sebagai dokumen baru** agar draf saat ini tetap ada.

Jika daftar pemulihan kosong, [cari revisi di versi lokal atau workspace lain](../06-masalah-umum/dokumen-hilang.md).
