# Agen MCP bisa membaca tetapi tidak bisa menulis
<!-- order: 80 -->

Kalau agen melaporkan canWrite false atau reviewing true, periksa izin dan status jeda di panel MCP pada jendela versi kerja.

[Buka Dokumen lokal di HighTex Desktop](hightex://open/dashboard/projects/local)

## Status Penulisan dijeda

Saat agen meminta tinjauan, HighTex menjeda penulisan. Menutup jendela perbandingan atau mengetik “lanjut” di chat eksternal tetap membiarkan jeda aktif.

- **Dari Chat agen di HighTex**, tulis koreksimu lalu pilih **Lanjutkan & kirim** atau tekan **Enter**. Pilih **Tanya saja** kalau kamu masih ingin membahas hasil tanpa memberi izin menulis.
- **Dari aplikasi agen lain**, buka tab **Revisi** di HighTex atau jendela perbandingan. Pilih **Lanjutkan revisi**, baru kirim instruksi berikutnya di aplikasi agen.

Periksa bahwa status jeda sudah hilang. Minta agen membaca ulang bab yang akan diubah. Kamu bisa [meninjau hasil berikutnya](../02-format-dan-referensi/htx-mcp.md#melanjutkan-revisi-setelah-meninjau) sebelum menggabungkan versi kerja.

## Tidak ada tombol Lanjutkan revisi

Periksa nama versi dan izin sesi di **MCP**. Kalau kamu memilih **Baca saja**, hentikan sesi itu dan pilih **Tinjau setiap draf** untuk menyetujui perubahan satu per satu. Untuk pekerjaan lintas bab, [buka versi kerja agen](../02-format-dan-referensi/htx-mcp.md#merevisi-beberapa-bab) dan aktifkan MCP di jendela salinan.

Jika masih ada draf yang menunggu keputusanmu, tinjau isinya sebelum menghentikan sesi. Draf yang belum tersimpan akan hilang saat sesi berakhir.

## Agen mengatakan bab atau draf sudah berubah

Jika `begin_draft` ditolak, pastikan agen membaca versi dan bab yang sedang kamu buka. Minta agen menjalankan `read_chapter` dan memakai revisi dari hasil baca itu dengan ID draf baru. Kalau tugasnya hanya untuk satu bagian, pilih ulang teks lalu minta agen menjalankan `read_selection` sebelum mencoba lagi.

## Koneksi gagal atau chat terus menunggu

- `401 Unauthorized` berarti kamu perlu memeriksa token sesi. [Hubungkan ulang klien](../02-format-dan-referensi/htx-mcp.md#jika-koneksi-gagal) dengan token aktif. Jangan tempel token ke chat atau laporan masalah.
- Untuk `Connection refused`, cek indikator MCP, alamat, dan port di jendela dokumen yang benar.
- Jika **Chat MCP** belum siap menerima pesan, salin ulang [prompt chat](../02-format-dan-referensi/htx-mcp.md#chat-langsung-dari-hightex) ke percakapan agen dan tunggu **Siap menerima pesan**.
