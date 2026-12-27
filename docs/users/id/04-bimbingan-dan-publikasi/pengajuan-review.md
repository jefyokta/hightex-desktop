# Mengajukan naskah ke pembimbing
<!-- order: 30 -->

Kirim naskah ke pembimbing lewat Pengajuan review. Pembimbing melihat salinan saat pengiriman meskipun kamu melanjutkan revisi di laptop.

[Buka Pengajuan review di HighTex Desktop](hightex://open/dashboard/submissions)

Draf lokal tetap bisa kamu edit selama pengajuan berjalan.

Untuk melihat langkah dari persiapan naskah hingga menanggapi komentar, baca [Alur bimbingan](./alur-bimbingan.md).

## Sebelum mengajukan

Periksa data dan status dokumen sebelum membuka halaman pengajuan.

- Workspace sudah terhubung ke akun HighTex dan online.
- Dokumen sudah disimpan ke Cloud melalui halaman [Dokumen Cloud](./cloud.md) dengan **Simpan versi**.
- Jendela editor dokumen sudah ditutup agar perubahan selesai disimpan.
- Judul, isi bab, nama, dan NIM tersedia pada data akun server.
- Kamu memilih pembimbing tujuan yang masih aktif.

Dokumen Kerja Praktek belum dapat diajukan secara online.

## Mengirim pengajuan

1. Buka **Pengajuan review** dari sidebar.
2. Pilih dokumen lokal yang sudah tertaut ke Cloud.
3. Pilih satu **Pembimbing tujuan** dari daftar pembimbing yang tersedia.
4. Klik **Simpan dan ajukan review**.
5. Periksa konfirmasi, lalu kirim.

Dialog **Pengaturan pengajuan** merangkum dokumen dan pembimbing tujuan yang kamu pilih. Catatan di dialog mengingatkan agar editor ditutup dan server memakai versi Cloud terbaru.

![Dialog Pengaturan pengajuan berisi pilihan Dokumen, Pembimbing tujuan, catatan penyimpanan arsip, dan tombol Selesai](../images/atur-review.webp)

Sebelum dikirim, HighTex meminta konfirmasi berisi nama pembimbing tujuan. Pilih **Simpan dan ajukan review** untuk melanjutkan atau **Batal** untuk kembali.

![Dialog konfirmasi Simpan dan ajukan untuk review dengan tombol Batal dan Simpan dan ajukan review](../images/konfirmasi-review.webp)

Saat dikirim, HighTex menyiapkan versi tersimpan, mengunggahnya ke Cloud, membekukannya sebagai snapshot pengajuan, dan memverifikasi hash snapshot di server. Jika versi Cloud berubah di perangkat lain sebelum salinan dibuat, HighTex menghentikan pengajuan. Periksa versi yang akan dikirim dan siapkan ulang.

Satu pembimbing hanya dapat menerima **satu pengajuan aktif** dari dokumenmu. Jika masih ada pengajuan yang menunggu atau sedang direview oleh pembimbing tersebut, selesaikan review tersebut atau pilih pembimbing lain.

Jika kuota harian berlaku, satu dokumen hanya bisa diajukan sekali sehari ke pembimbing yang sama, termasuk setelah review selesai. HighTex menampilkan kapan kamu bisa mengajukan lagi. Kamu tetap bisa memilih pembimbing lain.

### Jika pembimbing berganti

Buka riwayat pengajuan. Jika pembimbing sebelumnya sudah tidak aktif atau tujuan belum dipilih, pilih nama pembimbing aktif dan konfirmasi **Alihkan pengajuan**. Versi yang diajukan dan komentar umum ikut dialihkan. Instruksi pembimbing lama tetap bisa dibaca sebagai riwayat. Pembimbing baru memulai review dan membuat instruksi sendiri. Pengalihan tidak memakai kuota harian pembimbing baru.

## Status pengajuan

Cek status pada riwayat pengajuan sebelum mengirim revisi.

| Status | Artinya |
| --- | --- |
| **Menunggu review** | Sudah terkirim, belum mulai diperiksa. |
| **Sedang direview** | Pembimbing sedang memeriksa. |
| **Selesai direview** | Pembimbing selesai memeriksa. Revisi yang masih terbuka tetap perlu dikerjakan. Persetujuan akademik dilakukan terpisah. |

Setelah review selesai, kamu dapat **membaca snapshot** dalam mode hanya-baca. Snapshot menampilkan dokumen lengkap atau tata letak, data penulis, referensi, dan riwayat hidup. Dari pembaca snapshot kamu dapat mengunduh file `.hightex`, mengekspor PDF, melihat hasil review, dan membandingkan pengajuan.

> Riwayat review dan komentar tetap tersedia meskipun file arsip pengajuan sudah dibersihkan. Server mempertahankan dua arsip selesai terbaru per pembimbing aktif. Arsip untuk bimbingan nonaktif dibersihkan otomatis.

## Jika hasil pengajuan belum pasti

Jika koneksi terputus atau hasil belum terkonfirmasi, **periksa riwayat terlebih dahulu**.

- Gunakan **Periksa hasil pengajuan** untuk memeriksa status di server.
- Jika versi sudah tersimpan di Cloud tetapi pengajuan belum terkonfirmasi, gunakan **Ajukan versi tersimpan** tanpa mengubah draft berikutnya.
- HighTex tidak mengirim ulang pengajuan secara otomatis selama hasilnya belum pasti.
- Jika server mengonfirmasi pengajuan tetapi snapshot belum terverifikasi, periksa kembali tanpa membuat submission baru.
- Jika pemeriksaan tetap belum berhasil, pilih **Tutup pemeriksaan** setelah mengecek riwayat. HighTex mengecek sekali lagi dan menutup pengingat lokal. Pengajuan yang sudah tercatat tetap ada di server.
- Jika snapshot server berbeda dari versi yang disiapkan, buka snapshot untuk memeriksa versi yang benar-benar diajukan dan jangan mengajukan ulang sebelum review selesai.

## Setelah pengajuan

- Untuk mengerjakan revisi dari pembimbing, lihat [Bimbingan, revisi, dan perbandingan](./bimbingan.md).
- Ikuti kabar pengajuan melalui [Notifikasi](./notifikasi.md).
- Cetak kartu bimbingan B2 dan formulir lain melalui [Formulir](./formulir.md).

## Untuk pembimbing

Dosen yang memiliki akses pembimbing akan melihat antrean **Bimbingan** dan riwayat mahasiswa bimbingannya. Pembimbing dapat memulai review, memberi komentar umum, meminta revisi per bagian, serta menyelesaikan review. Detailnya ada di [Bimbingan, revisi, dan perbandingan](./bimbingan.md).

[Periksa pengajuan yang tertunda atau gagal terkirim](../06-masalah-umum/pengajuan-tertunda.md).
