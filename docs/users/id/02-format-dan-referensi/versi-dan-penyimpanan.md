# Penyimpanan dan versi dokumen

Periksa di mana perubahan terakhir tersimpan sebelum pindah laptop, membagikan berkas, atau mengirim revisi ke pembimbing.

| Tujuan | Tindakan | Yang perlu dicek |
| --- | --- | --- |
| Melanjutkan pekerjaan di laptop yang sama | Tunggu simpan otomatis | Dokumen ada di workspace yang aktif |
| [Pindah laptop](../01-memulai/pindah-perangkat.md) | **Simpan .hightex** | Status **File sudah diperbarui** |
| Mencoba revisi tanpa mengubah naskah utama | **Buat dan buka** versi | Nama versi aktif |
| Menyimpan salinan di server | **Simpan versi** di Dokumen cloud | Waktu unggah dan catatan |
| Mengirim naskah ke pembimbing | **Simpan dan ajukan review** | Penerima dan status pengajuan |

## Autosave dan file .hightex

Perubahan tulisan di editor disimpan otomatis di perangkat. Di menu simpan, status dapat menunjukkan:

- **Hanya di perangkat ini** — dokumen belum memiliki file `.hightex` atau disimpan sebagai dokumen lokal.
- **File belum diperbarui** — perubahan terbaru sudah di perangkat, tetapi belum masuk ke file `.hightex`.
- **File sudah diperbarui** — isi file sesuai dengan dokumen di perangkat.

Untuk menyimpan file yang dapat dipindahkan atau diedit lagi:

- Tekan **Simpan .hightex** atau **⌘ S** / **Ctrl S**.
- Pilih **Simpan .hightex sebagai...** atau **⇧ ⌘ S** / **Ctrl Shift S** untuk menyimpan ke lokasi atau nama lain.
- Gunakan **Tampilkan di folder** untuk membuka lokasi file.
- Gunakan **Muat ulang dari file...** untuk memakai isi file sumber menggantikan draf di perangkat. Perubahan yang belum masuk ke file akan hilang.

Jika file sumber tidak ditemukan, kamu dapat menghubungkan lokasinya kembali atau menyimpan sebagai file baru. Jika penyimpanan gagal karena izin, ruang disk penuh, atau lokasi tidak tersedia, pilih lokasi lain melalui **Simpan sebagai**.

## File berubah di luar HighTex

Jika file `.hightex` diubah oleh aplikasi lain atau perangkat lain saat dokumen terbuka, HighTex menampilkan pilihan:

- **Simpan salinan...** — mempertahankan draf lokal sebagai file baru.
- **Gunakan versi file** — mengganti draf lokal dengan isi file.
- **Tetap mengedit** — membatalkan tindakan dan melanjutkan draf saat ini.

Pilih dengan hati-hati karena memakai versi file akan menggantikan draf di perangkat.

## Ringkasan penyimpanan dan versi

Buka panah di samping **Simpan .hightex**, lalu pilih **Penyimpanan dan versi**. Panel ini merangkum:

- **Workspace di perangkat ini** — status autosave dan pemeriksaan simpan lokal.
- **File .hightex** — status file dan draf detail dokumen yang belum diterapkan.
- **Versi cloud** — status dokumen Cloud tertaut, perubahan cloud, dan tautan ke workspace Cloud.
- **Pengajuan terakhir ke setiap penerima** — status pengajuan review yang pernah dikirim.

Draf lokal, versi Cloud, dan pengajuan tersimpan terpisah. Mengedit atau mengunggah ke Cloud tidak mengubah pengajuan yang sudah dikirim. Muat ulang status Cloud dan pengajuan untuk memeriksa perubahan terbaru.

## Versi dokumen

Versi dokumen memungkinkan kamu mencoba perubahan terpisah dari **versi utama**, lalu membandingkan atau menggabungkannya kembali.

### Membuat dan membuka versi

1. Buka menu **Versi dokumen** di toolbar editor.
2. Pilih **Buat versi**, isi nama versi (maksimal 64 karakter), lalu pilih **Buat versi** atau **Buat dan buka**.
3. Versi baru dibuat dari isi dokumen saat ini dan berdiri sendiri dari versi utama.
4. Untuk membuka versi lain, pilih **Buka** pada versi tersebut.

Versi utama ditandai **Versi utama**, sedangkan versi yang sedang dibuka ditandai **Versi aktif**. Jika ada perubahan detail dokumen yang belum diterapkan, terapkan detailnya terlebih dahulu agar ikut saat membuat atau menggabungkan versi.

### Menggabungkan ke versi utama

1. Buka versi yang ingin digabungkan.
2. Tutup jendela versi utama terlebih dahulu, lalu pilih **Gabungkan ke versi utama** / **Gabungkan**.
3. Konfirmasi bahwa isi versi tersebut akan memperbarui versi utama. Salinan versi tetap tersedia.

Jika versi utama berubah sejak versi dibuat, penggabungan ditolak dan kedua versi tetap utuh. Bandingkan isinya sebelum melanjutkan. Untuk membuat versi baru lagi, buka versi utama.

### Menghapus versi

Hapus versi dari menu **Versi dokumen** atau dialog **Versi dari ...** di halaman Dokumen lokal. Menghapus versi tidak menghapus versi utama. Konfirmasi penghapusan karena versi tersebut hilang permanen dari perangkat.

## Membandingkan versi

Pilih **Bandingkan dengan versi utama** pada versi yang ingin diperiksa. Perbandingan bersifat hanya baca dan tidak mengubah salah satu versi.

![Perbandingan Bab 1 dengan versi utama di kiri, revisi bimbingan di kanan, serta daftar perubahan di samping](../images/versions.webp)

Pada contoh ini, kata yang dihapus ditandai merah di kiri. Penggantinya ditandai hijau di kanan. Pilih **Fokus perubahan** untuk membaca bagian yang berubah atau **Bab lengkap** untuk melihat konteks paragraf.

Perbandingan mencakup beberapa bagian berikut.

- Detail dokumen, konfigurasi, dan profil penulis.
- Bab beserta teksnya.
- Gambar, aset, dan foto profil.
- Variabel, alias, dan referensi.

Gunakan daftar **Perubahan** untuk menelusuri temuan:

- Cari teks atau judul bab.
- Saring jenis perubahan: **Ditambahkan**, **Dihapus**, atau **Diubah**.
- Berpindah dengan tombol panah atau **Alt + ↑** dan **Alt + ↓**.
- Pilih **Fokus perubahan** untuk melihat bagian yang berubah beserta konteksnya, atau **Bab lengkap** untuk membaca bab secara utuh.
- Di layar sempit, gunakan tab **Sebelum** dan **Sesudah**.
- Buka **Informasi teknis** untuk melihat nilai tersimpan bila tersedia.

Jika dokumen berubah saat dialog terbuka, pilih **Perbarui** untuk memuat perbandingan terbaru.

## Pemulihan

Salinan pemulihan autosave lama tetap tersedia melalui menu **Pemulihan** pada opsi penyimpanan.

- Pilih **Buka** untuk melanjutkan salinan.
- Pilih **Simpan salinan...** untuk menyimpannya sebagai file baru.
- Pilih **Hapus salinan pemulihan** untuk membuangnya.

Membuka salinan tidak mengganti dokumen sumber. Simpan sebagai file baru bila ingin mempertahankannya.

> File `.hightex` hanya membawa referensi yang dikutip dalam dokumen beserta versi bab yang tersimpan. Referensi lain tetap berada di pustaka workspace.
