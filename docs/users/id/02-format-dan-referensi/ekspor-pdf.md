# Mengekspor PDF dan menyimpan berkas .hightex
<!-- order: 130 -->

Buat PDF untuk dibaca atau dicetak. Simpan juga berkas .hightex kalau kamu ingin melanjutkan penulisan di perangkat lain.

[Buka Dokumen lokal di HighTex Desktop](hightex://open/dashboard/projects/local)

Ekspor PDF selalu memakai seluruh dokumen, bukan hanya bab yang sedang terbuka.

## Mengekspor file .hightex

Gunakan **Simpan .hightex** di editor atau menu **Ekspor .hightex** di halaman Dokumen lokal. File ini menyimpan naskah, format, aset gambar, variabel, alias, dan referensi yang dikutip di dalam dokumen sehingga dapat dipindahkan ke perangkat lain dan diedit lagi.

Jika kamu mengerjakan [versi lokal](../05-versi-dan-pemulihan/versi-lokal.md), buka versi yang ingin dibawa lalu gunakan **Simpan .hightex sebagai…**. Berkas hanya memuat naskah yang dipilih. Versi lokal lain dan sumber yang belum dikutip tetap berada di workspace.

## Mengekspor PDF

Pilih tombol **Ekspor PDF** di toolbar editor atau menu **Ekspor PDF** pada dokumen lokal. HighTex menyiapkan seluruh dokumen beserta lembar awal, bab, daftar pustaka, lampiran, dan riwayat hidup.

Proses ekspor berjalan bertahap.

| Tahap | Proses |
| --- | --- |
| **Tata letak** | Menyiapkan halaman dan memeriksa referensi. |
| **Buat PDF** | Mencetak halaman. |
| **Simpan** | Menyusun halaman dan tautan lalu menyimpan file. |

Kamu dapat membatalkan ekspor kapan saja. Setelah selesai, pilih **Buka file** atau **Buka folder** untuk melihat hasilnya. Jika file tidak dapat dibuka otomatis, buka dari lokasi penyimpanan yang ditampilkan.

### PDF dengan watermark

Dari menu dokumen lokal, pilih **Ekspor PDF dengan watermark** untuk menghasilkan PDF dengan watermark. Opsi ini juga dipakai saat dokumen HighTex dikompilasi di [Pisahkan dokumen](../04-bimbingan-dan-publikasi/split.md).

## Opsi ekspor

Atur perilaku ekspor di [Pengaturan](../01-memulai/pengaturan.md) bagian **Ekspor**.

| Pengaturan | Fungsi |
| --- | --- |
| **Tanyakan lokasi penyimpanan** | Pilih lokasi setiap kali menyimpan PDF. |
| **Folder ekspor default** | Lokasi otomatis bila dialog simpan dinonaktifkan. |
| **Batas waktu ekspor** | Default 120 detik. Naikkan untuk dokumen besar bila ekspor sering melewati batas waktu. |

## Memeriksa masalah sebelum ekspor

Jika dokumen perlu perhatian, HighTex menampilkan peringatan sebelum atau saat ekspor.

| Pesan | Yang perlu kamu lakukan |
| --- | --- |
| **Sitasi bermasalah** | Buka **Perbaiki sitasi** untuk menautkan beberapa sitasi dengan sumber yang sama, atau buka lokasi untuk mengganti satu sitasi. |
| **Variabel, rujukan, rumus, gambar, atau tabel tidak ditemukan** | Perbaiki bagian yang ditandai. Saat PDF tetap dibuat, konten yang hilang dapat ditampilkan dengan penanda sementara. |
| **Gambar tidak dapat dibaca** | Pilih ulang gambar atau hapus gambar kosong. |
| **Font atau gambar masih dimuat** | Tunggu selesai memuat lalu coba ekspor lagi. |
| **Tata letak gagal** | Pilih **Coba tata letak lagi**. Isi dokumen tetap aman meskipun tata letak halaman belum berhasil diselesaikan. |
| **Ekspor gagal** | Buka **Lihat detail masalah** untuk melihat penyebabnya, lalu coba lagi. |

Setelah ekspor berhasil, simpan juga file `.hightex` bila kamu masih ingin mengedit dokumen di kemudian hari.

## Memeriksa PDF sebelum dikirim

1. Buka berkas yang baru dibuat dan cocokkan judul, nama penulis, NIM, serta [tanggal dokumen](../01-memulai/tanggal-dokumen.md).
2. Periksa satu gambar, tabel, dan persamaan yang baru diubah. Cocokkan nomornya dengan rujukan di kalimat.
3. Buka bagian akhir dokumen. Cocokkan daftar pustaka dengan sitasi, lalu periksa lampiran dan halaman terakhir.
4. Jika ada objek yang ditandai hilang atau belum dirujuk, buka [Pemindai](./pemindai.md), perbaiki sumbernya di editor, lalu ekspor ulang.

### Teks terpotong di Windows

Jika teks normal di editor tetapi terpotong di PDF, periksa penghalusan font Windows. Ikuti [langkah untuk Windows](../06-masalah-umum/masalah-windows.md#teks-terpotong-di-pdf), mulai ulang HighTex, lalu ekspor PDF baru. Bandingkan bagian yang sama di kedua berkas.

Jika masalah tetap muncul, catat versi aplikasi, kategori, dan halaman yang terkena. Siapkan contoh naskah tanpa data pribadi jika perlu melaporkan masalah.

## Ringkasan

| Kebutuhan | Pilihan |
| --- | --- |
| Membagikan hasil final untuk dibaca | **Ekspor PDF** |
| Menyimpan file yang dapat diedit kembali | **Simpan .hightex** |
| PDF dengan watermark | **Ekspor PDF dengan watermark** |
| Menyiapkan halaman publik dan privat | [Pisahkan dokumen](../04-bimbingan-dan-publikasi/split.md) |

[Periksa penyebab ekspor gagal, teks terpotong, atau nomor gambar keliru](../06-masalah-umum/pdf-bermasalah.md).
