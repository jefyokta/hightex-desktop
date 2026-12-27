# Ekspor PDF gagal atau isi PDF keliru
<!-- order: 40 -->

Simpan dulu berkas .hightex. Periksa langkah untuk ekspor yang berhenti, teks terpotong di Windows, nomor gambar keliru, atau tanggal yang salah.

[Buka Dokumen lokal di HighTex Desktop](hightex://open/dashboard/projects/local)

## Ekspor berhenti sebelum selesai

1. Buka **Lihat detail masalah** jika tersedia. Catat bab atau objek yang muncul di pesan.
2. Kalau tata letak gagal dimuat, tunggu font siap dan pilih **Coba tata letak lagi**. Kalau ada gambar yang tidak bisa dibaca, periksa berkas aslinya dan [sisipkan kembali gambar](../03-objek-naskah/image.md) yang bisa kamu buka.
3. Jika pesan menyebut batas waktu, periksa **Pengaturan → Ekspor → Batas waktu ekspor**. Coba ekspor lagi setelah menyesuaikannya.

Jika masalah berulang, [catat langkah dan pesan yang muncul](./melaporkan-masalah.md).

## Teks terpotong di Windows

Periksa [penghalusan font di Windows](./masalah-windows.md#teks-terpotong-di-pdf). Buka ulang HighTex setelah mengubah pengaturan, ekspor sekali lagi dengan nama berbeda, lalu bandingkan halaman yang sama.

## Nomor gambar, tabel, atau rumus salah

Kalau PDF menampilkan **Gambar ?**, cari gambarnya di editor. Jika objek sudah ada, pilih ulang tujuannya lewat [menu rujukan](../03-objek-naskah/merujuk-figure-dan-persamaan.md). Gunakan `/img`, `/table`, atau `/eq` sesuai objeknya. Nomor yang kamu ketik sendiri tetap sama saat urutan objek berubah.

Buka **Pemindai** dan pilih **Scan ulang**. Kalau objek tetap ditandai, [periksa cara kamu merujuknya](../02-format-dan-referensi/pemindai.md#objek-sudah-disebut-tetapi-masih-ditandai).

## Tanggal di lembar awal berbeda

Buka **Dokumen → Detail → Tanggal dokumen**. Periksa setiap tanggal yang dipakai lembar tersebut. Jika memakai jadwal sidang, cek tanggal yang masuk sebelum memilih **Terapkan detail**. Simpan berkas lalu [periksa lembar hasil ekspor](../01-memulai/tanggal-dokumen.md#memeriksa-hasil).
