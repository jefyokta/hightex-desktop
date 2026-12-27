# Memeriksa daftar pustaka
<!-- order: 60 -->

HighTex menyusun daftar pustaka dari sitasi yang disisipkan ke naskah. Gunakan pemilih bagian untuk memeriksa hasilnya sebelum mengekspor PDF.

[Buka Dokumen lokal di HighTex Desktop](hightex://open/dashboard/projects/local)

## Cara kerja

Bayangkan ada tiga artikel di workspace. Kamu mengutip artikel A di dua bab, mengetik nama penulis B sebagai teks biasa, dan belum memakai artikel C.

| Artikel | Cara pemakaian | Hasil di daftar pustaka |
| --- | --- | --- |
| A | Sumber yang sama dipilih dua kali lewat menu sitasi | Satu entri |
| B | Nama dan tahun diketik sebagai teks | Belum masuk |
| C | Hanya disimpan di pustaka | Belum masuk |

Untuk memasukkan artikel B, letakkan kursor di posisi kutipan. Ketik `@` atau `#` dan pilih sumber yang sesuai. Hapus bagian teks manual yang menjadi ganda.

## Memeriksa sumber yang dikutip

1. Buka [Referensi](./citation.md) dan cari nama penulis atau judul.
2. Pilih **Lihat detail** lalu **Penggunaan**. Cocokkan dokumen yang memakai sumber itu. Filter **Dirujuk** di pustaka mencakup workspace, jadi sebuah sumber bisa saja dipakai hanya di naskah lain.
3. Buka naskah yang sedang kamu siapkan. Tekan **Ctrl + K** atau **⌘ + K**, cari **Daftar Pustaka**, lalu buka lembar itu.
4. Cocokkan judul, penulis, tahun, dan identitas publikasi dengan sumber asli.

## Jika daftar pustaka kosong

| Gejala | Apa yang perlu diperiksa |
| --- | --- |
| Artikel ada di Chrome tetapi tidak ditemukan di Desktop | Buka [Riwayat Connector](./connector.md#riwayat-dan-status-pengiriman). Periksa status pengiriman dan workspace tujuan. |
| Artikel ditemukan di Desktop tetapi tidak muncul di daftar pustaka | Sisipkan sumber dari tab **Sitasi** di naskah ini. Salinan teks APA dari browser tidak membawa tautan ke pustaka. |
| Sitasi bermasalah setelah pindah perangkat | Buka [Pemindai](./pemindai.md#sumber-sitasi-hilang), pilih sumber pengganti yang tepat, lalu pindai ulang. |
| Artikel yang sama terlihat dua kali | Bandingkan metadata dan cek apakah kedua entri berbeda sama-sama dikutip. Gunakan satu entri yang benar di lokasi terkait. |
| Nama penulis atau tahun keliru | Buka **Lihat detail → Edit referensi**. Periksa pemakaian di naskah lain sebelum menyimpan perubahan. |
| Urutan atau gaya sitasi tidak sesuai | Periksa [kategori dokumen](./format-naskah.md) yang dipakai naskah. |

## Sebelum ekspor

Buka kembali daftar pustaka setelah mengubah referensi. Periksa hasil di [PDF terbaru](./ekspor-pdf.md) dan pastikan tidak ada daftar pustaka kedua yang kamu ketik sebagai paragraf biasa.

[Cari sumber yang hilang dan perbaiki sitasinya](../06-masalah-umum/sitasi-hilang.md).
