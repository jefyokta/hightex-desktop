# Menyimpan dan mengunduh dokumen Cloud
<!-- order: 20 -->

Simpan versi naskah ke akun HighTex untuk diunduh kembali atau diajukan ke pembimbing. Draf di laptop tetap bisa kamu edit setelah mengunggahnya.

[Buka Dokumen cloud di HighTex Desktop](hightex://open/dashboard/projects/cloud)

## Memerlukan workspace Cloud

Buka **Dokumen cloud** dari sidebar. Halaman ini memerlukan workspace Cloud yang sudah login dan koneksi internet. Jika belum terhubung, HighTex menampilkan layar **Login Diperlukan** atau **Workspace cloud** untuk menghubungkan akun.

Kamu bisa melanjutkan pekerjaan saat koneksi terputus.

- Dokumen lokal di perangkat tetap aman dan dapat diedit.
- Status dan versi Cloud belum dapat diperiksa atau diperbarui.
- Menu Cloud dapat menampilkan kondisi offline tanpa menghapus data tersimpan.

## Satu slot dokumen Cloud

Setiap akun HighTex memiliki **satu slot dokumen Cloud**. Server menyimpan dokumen cloud terbaru beserta hingga **empat versi sebelumnya**.

Buka **Dokumen cloud** untuk memeriksa data yang tersimpan di akun.

- Koneksi dan status workspace.
- Versi dokumen yang sedang tersimpan di Cloud beserta judul, waktu simpan, dan catatan.
- Dokumen lokal yang tertaut ke versi Cloud tersebut.
- **Riwayat versi** untuk mengunduh atau memulihkan versi lama.
- Tombol **Buka pengajuan review** setelah versi tersimpan siap dikirim ke pembimbing.

![Dokumen cloud dengan pilihan dokumen lokal dan catatan di kiri serta versi terbaru dan riwayat di kanan](../images/cloud.webp)

Di kiri, pilih dokumen lokal yang akan dikirim. Di kanan, periksa versi yang sudah ada di server. Bandingkan judul dan catatannya sebelum menekan **Simpan versi**.

## Menyimpan versi pertama

1. Tutup jendela editor dokumen yang akan diunggah agar seluruh perubahan selesai disimpan.
2. Di halaman **Dokumen cloud**, buka **Simpan ke cloud**.
3. Pilih dokumen lokal yang ingin disimpan.
4. Tambahkan **Catatan** opsional, misalnya `Merapikan bab metodologi`.
5. Periksa peringatan yang muncul dan pilih **Simpan versi**.

Jika akun belum memiliki dokumen Cloud, simpanan pertama akan mengisi slot Cloud. Jika slot sudah berisi dokumen lain, HighTex meminta konfirmasi karena dokumen tersebut akan menggantikan isi slot Cloud. Versi Cloud saat ini dicadangkan ke perangkat terlebih dahulu.

Catatan maksimal 255 karakter. Ukuran paket yang dikirim maksimal 64 MiB.

### Tanggal yang ikut terkirim

HighTex mengambil tanggal dari naskah yang diunggah. Periksa [Tanggal dokumen](../01-memulai/tanggal-dokumen.md) di Desktop dan terapkan perubahan sebelum menyimpan versi. Jika muncul peringatan tanggal belum tersinkron, simpan sekali lagi ke Cloud. Kamu bisa mengulangi langkah ini tanpa mengedit bab. Jika tanggal yang terlihat di web masih lama, pastikan unggahan terakhir berhasil dan kamu memeriksa akun yang sama.

## Menyimpan perubahan berikutnya

Dokumen lokal yang sudah tertaut menampilkan status **Tertaut dengan** versi Cloud. Setelah terhubung ke internet, periksa status naskahmu.

- Pilih **Simpan perubahan lokal ke cloud** untuk menyimpan versi baru.
- Tambahkan catatan agar riwayat versi mudah dikenali.
- Jika versi Cloud belum berubah sejak unggahan atau unduhan terakhir, perubahan lokal disimpan sebagai versi baru.
- Jika hanya profil akademik berubah, HighTex memperbarui paket Cloud tanpa menambah versi isi bab.
- Jika versi Cloud berubah di perangkat lain, tindakan berikutnya mengikuti pengaturan konflik di server.

### Jika versi Cloud berubah

Pada pilihan manual, unduh salinan untuk membandingkan. Jika server mengutamakan Cloud, gunakan **Tarik Versi Terbaru** dan periksa konfirmasi penggantian dokumen tertaut. Jika kamu mengatur prioritas Desktop, server dapat langsung menerima versi lokal.

Kamu juga bisa memilih tindakan berikut.

- **Unduh sebagai salinan** untuk membandingkan perubahan Cloud dengan dokumen lokal.
- **Perbarui dokumen tertaut...** untuk menarik versi Cloud ke dokumen lokal yang tertaut. Isi lokal saat ini dicadangkan terlebih dahulu.
- **Force push dokumen lokal** / **Timpa versi cloud** bila isi lokal harus menggantikan versi Cloud. Versi Cloud diunduh dan dicadangkan ke perangkat lebih dahulu, lalu seluruh isi Cloud diganti.

Cadangan versi Cloud disimpan di folder `cloud-backups` aplikasi. Jika penerimaan Cloud gagal setelah perubahan lokal baru, pemulihan otomatis dihentikan agar perubahan tersebut tidak hilang.

## Riwayat versi Cloud

Pilih **Riwayat versi** untuk melihat versi sebelumnya yang disimpan server, lengkap dengan waktu simpan dan catatannya. Setiap versi lama dapat diunduh dengan dua pilihan.

| Pilihan | Hasil |
| --- | --- |
| **Unduh sebagai dokumen baru** | Membuat salinan lokal baru. |
| **Ganti isi dokumen lokal...** | Mengganti isi dokumen lokal tertentu. Isi dokumen tersebut dicadangkan lebih dahulu. |

Versi dasar sinkronisasi tetap sama setelah pemulihan, sehingga kamu dapat melanjutkan pengeditan dan menyimpan versi berikutnya.

## Dokumen kerja praktek

Dokumen kerja praktek (KP) tetap dapat dibuat, diedit, dan disimpan secara lokal. Sinkronisasi dan pengajuan KP online belum didukung server, sehingga dokumen KP tidak dapat dijadikan dokumen Cloud atau diajukan untuk review online.

## Tautan terkait

| Panduan | Kapan membukanya |
| --- | --- |
| [Pengajuan review](./pengajuan-review.md) | Mengirim versi Cloud ke pembimbing. |
| [Bimbingan, revisi, dan perbandingan](./bimbingan.md) | Membaca masukan dan mengerjakan revisi. |
| [Penyimpanan dan versi dokumen](../02-format-dan-referensi/versi-dan-penyimpanan.md) | Memeriksa status simpan lokal, file, Cloud, dan pengajuan. |

[Amankan perubahan jika versi di laptop dan Cloud berbeda](../06-masalah-umum/sinkronisasi-cloud.md).
