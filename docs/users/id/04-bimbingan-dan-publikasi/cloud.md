# Dokumen Cloud

Dokumen Cloud menyimpan satu versi dokumen di server akun HighTex sehingga dapat dipakai untuk bimbingan dan pengajuan review. Dokumen lokal tetap tersimpan di perangkat; menyimpan ke Cloud membuat salinan versi yang dapat diunduh kembali.

## Memerlukan workspace Cloud

Buka **Dokumen cloud** dari sidebar. Halaman ini memerlukan workspace Cloud yang sudah login dan koneksi internet. Jika belum terhubung, HighTex menampilkan layar **Login Diperlukan** atau **Workspace cloud** untuk menghubungkan akun.

Saat offline:

- Dokumen lokal di perangkat tetap aman dan dapat diedit.
- Status dan versi Cloud belum dapat diperiksa atau diperbarui.
- Menu Cloud dapat menampilkan kondisi offline tanpa menghapus data tersimpan.

## Satu slot dokumen Cloud

Setiap akun HighTex memiliki **satu slot dokumen Cloud**. Server menyimpan dokumen cloud terbaru beserta hingga **empat versi sebelumnya**.

Di halaman **Dokumen cloud** kamu dapat melihat:

- Koneksi dan status workspace.
- Versi dokumen yang sedang tersimpan di Cloud beserta judul, waktu simpan, dan catatan.
- Dokumen lokal yang tertaut ke versi Cloud tersebut.
- **Riwayat versi** untuk mengunduh atau memulihkan versi lama.
- Tombol **Buka pengajuan review** setelah versi tersimpan siap dikirim ke pembimbing.

## Menyimpan versi pertama

1. Tutup jendela editor dokumen yang akan diunggah agar seluruh perubahan selesai disimpan.
2. Di halaman **Dokumen cloud**, buka **Simpan ke cloud**.
3. Pilih dokumen lokal yang ingin disimpan.
4. Tambahkan **Catatan** opsional, misalnya `Merapikan bab metodologi`.
5. Periksa peringatan yang muncul dan pilih **Simpan versi**.

Jika akun belum memiliki dokumen Cloud, simpanan pertama akan mengisi slot Cloud. Jika slot sudah berisi dokumen lain, HighTex meminta konfirmasi karena dokumen tersebut akan menggantikan isi slot Cloud. Versi Cloud saat ini dicadangkan ke perangkat terlebih dahulu.

Catatan maksimal 255 karakter. Ukuran paket yang dikirim maksimal 64 MiB.

## Menyimpan perubahan berikutnya

Dokumen lokal yang sudah tertaut menampilkan status **Tertaut dengan** versi Cloud. Saat online:

- Pilih **Simpan perubahan lokal ke cloud** untuk menyimpan versi baru.
- Tambahkan catatan agar riwayat versi mudah dikenali.
- Jika versi Cloud belum berubah sejak unggahan atau unduhan terakhir, perubahan lokal disimpan sebagai versi baru.
- Jika versi Cloud sudah berubah, HighTex menampilkan konflik.

### Jika versi Cloud berubah

HighTex tidak menimpa perubahan Cloud secara diam-diam. Pilihan yang tersedia:

- **Unduh sebagai salinan** untuk membandingkan perubahan Cloud dengan dokumen lokal.
- **Perbarui dokumen tertaut...** untuk menarik versi Cloud ke dokumen lokal yang tertaut. Isi lokal saat ini dicadangkan terlebih dahulu.
- **Force push dokumen lokal** / **Timpa versi cloud** bila isi lokal harus menggantikan versi Cloud. Versi Cloud diunduh dan dicadangkan ke perangkat lebih dahulu, lalu seluruh isi Cloud diganti.

Cadangan versi Cloud disimpan di folder `cloud-backups` aplikasi. Jika penerimaan Cloud gagal setelah perubahan lokal baru, pemulihan otomatis dihentikan agar perubahan tersebut tidak hilang.

## Riwayat versi Cloud

Pilih **Riwayat versi** untuk melihat versi sebelumnya yang disimpan server, lengkap dengan waktu simpan dan catatannya. Setiap versi lama dapat diunduh dengan dua pilihan:

- **Unduh sebagai dokumen baru** — membuat salinan lokal baru.
- **Ganti isi dokumen lokal...** — mengganti isi dokumen lokal tertentu. Isi dokumen tersebut dicadangkan lebih dahulu.

Versi dasar sinkronisasi tetap sama setelah pemulihan, sehingga kamu dapat melanjutkan pengeditan dan menyimpan versi berikutnya.

## Dokumen kerja praktek

Dokumen kerja praktek (KP) tetap dapat dibuat, diedit, dan disimpan secara lokal. Sinkronisasi dan pengajuan KP online belum didukung server, sehingga dokumen KP tidak dapat dijadikan dokumen Cloud atau diajukan untuk review online.

## Tautan terkait

- [Pengajuan review](./pengajuan-review.md) — mengirim versi Cloud ke pembimbing.
- [Bimbingan, revisi, dan perbandingan](./bimbingan.md) — membaca masukan dan mengerjakan revisi.
- [Penyimpanan dan versi dokumen](../02-format-dan-referensi/versi-dan-penyimpanan.md) — memeriksa status simpan lokal, file, Cloud, dan pengajuan.
