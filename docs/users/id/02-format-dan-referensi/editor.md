# Menulis dan berpindah bab di editor
<!-- order: 10 -->

Pelajari cara membuat subbab bernomor, mencari dan mengganti teks, serta meninjau halaman sebelum ekspor.

[Buka Dokumen lokal di HighTex Desktop](hightex://open/dashboard/projects/local)

![Editor HighTex dengan pemilih bab di kiri, alat pemformatan di tengah, serta pencarian dan menu simpan di kanan](../images/editor.webp)

Jika kamu baru membuka HighTex, ikuti [latihan membuat satu bab sampai menjadi PDF](../01-memulai/mulai-cepat.md).

## Mengenal antarmuka editor

Gunakan tombol di bagian atas editor untuk berpindah bagian dan mengatur tulisan.

- **Kembali** ke daftar atau detail dokumen.
- Pemilih bagian untuk membuka lembar awal, bab, atau subbab. Gunakan tombol **⌘ K** di macOS atau **Ctrl K** di Windows/Linux, atau tombol panah untuk berpindah ke bagian sebelumnya dan berikutnya.
- Ikon bercabang [Versi dokumen](../05-versi-dan-pemulihan/versi-lokal.md) untuk mencoba revisi terpisah, membandingkan hasilnya, dan menggabungkannya ke naskah utama.
- Tombol **Undo** dan **Redo**.
- [Evaluasi HTX dan MCP](./htx-mcp.md) untuk mengubah teks terpilih menjadi elemen naskah atau meninjau usulan agen AI.
- Alat pemformatan: **Heading 2**, **Heading 3**, **Tebal**, **Miring**, **Garis bawah**, **Coret**, **Daftar berurutan**, **Rumus matematika**, **Grid**, **Tabel**, **Gambar**, dan **Sitasi**.
- **Cari dan ganti di bab ini**, kontrol zoom, tombol panel samping, **Panduan penggunaan**, [menu simpan](./versi-dan-penyimpanan.md), dan tombol ekspor PDF.

Buka panel samping untuk melihat masukan atau mengubah data naskah.

| Tab | Isi panel |
| --- | --- |
| **Masukan** | Komentar dan daftar revisi bimbingan untuk dokumen yang terhubung ke pengajuan. |
| **Sitasi** | Daftar referensi workspace untuk disalin atau disisipkan ke tulisan. |
| **Dokumen** | Detail dan pengaturan dokumen, kategori, kata kunci, tanggal, serta data akademik. |
| **Variabel** | Daftar dan pengelolaan variabel dokumen. |

## Menulis paragraf dan judul

Judul bab utama disiapkan oleh kategori dokumen. Gunakan **Heading 2** untuk subbab dan **Heading 3** untuk anak subbab. Tulis judul tanpa nomor karena penomoran bab, subbab, dan daftar isi dikelola otomatis.

- Tekan **Enter** untuk membuat paragraf baru.
- Tekan **Shift + Enter** untuk membuat baris baru dalam paragraf yang sama.
- Klik kanan paragraf isi untuk memilih **Hapus inden** atau **Tambahkan inden**.
- Untuk istilah asing di dalam tulisan, gunakan huruf miring.
- Untuk membuat daftar bernomor, pilih **Daftar berurutan** atau ketik tanda minus dan spasi di awal paragraf. Tekan **Enter** untuk menambah butir. Tekan **Enter** sekali lagi pada butir kosong untuk mengakhiri daftar.
- Saat menempel daftar berpoin, HighTex mengubahnya menjadi daftar bernomor. Untuk teks biasa, salin hanya baris daftar yang masing-masing diawali `-`, `+`, `*`, atau `•` dan spasi. Tempel paragraf pengantar secara terpisah.
- Untuk kutipan langsung, tulis kutipan dalam paragraf dan tambahkan sitasi sumber. Editor tidak menyediakan blok kutipan terpisah.

Klik kanan objek atau paragraf untuk melihat tindakan tambahan seperti mengubah jenis paragraf, menambah atau mengurangi indentasi item daftar, menggabungkan atau memecah sel tabel, serta menghapus gambar, tabel, atau rumus.

### Contoh susunan bab

Di Bab 2, ketik judul berikut tanpa menambahkan nomor sendiri. Gunakan tombol yang sesuai sebelum menulis setiap judul.

| Tombol | Judul yang diketik | Hasil |
| --- | --- | --- |
| H2 | Penelitian Terdahulu | 2.1 Penelitian Terdahulu |
| H2 | Landasan Teori | 2.2 Landasan Teori |
| H3 | Perpustakaan Digital | 2.2.1 Perpustakaan Digital |

Jika judul tidak masuk ke daftar isi, periksa apakah baris itu memakai H2 atau H3. Teks paragraf yang ditebalkan tetap dibaca sebagai paragraf.

## Menyisipkan objek

Gunakan pintasan berikut di area tulisan. Pilih saran yang muncul untuk menyisipkan objek atau rujukan.

| Elemen | Cara menyisipkan |
| --- | --- |
| **Gambar** | Gunakan tombol **Gambar** di toolbar atau ketik `!fig.{caption}`. Detail ada di [Gambar](../03-objek-naskah/image.md). |
| **Tabel** | Tombol **Tabel** membuat **Figure Table** bernomor dan ber-caption, sedangkan tombol **Grid** membuat tabel tata letak tanpa nomor. Detail ada di [Tabel](../03-objek-naskah/table.md). |
| **Persamaan** | Tombol **Σ** membuka editor visual dan LaTeX untuk rumus dalam teks atau persamaan bernomor. Kamu juga dapat menulis `$$...$$` untuk persamaan terpisah dan `$...$` untuk rumus di dalam kalimat. Detail ada di [Persamaan](../03-objek-naskah/persamaan.md). |
| **Rujukan objek** | Ketik `/img`, `/table`, atau `/eq` lalu pilih objeknya, atau gunakan **Copy Ref** pada pengaturan objek. Detail ada di [Merujuk Figure dan Persamaan](../03-objek-naskah/merujuk-figure-dan-persamaan.md). |
| **Sitasi** | Ketik `@` atau `#` lalu pilih sumber, atau gunakan tab **Sitasi** di panel samping. Detail ada di [Mengutip sumber dan mengelola referensi](./citation.md). |
| **Variabel dan simbol** | Ketik `\` lalu pilih saran variabel atau simbol, misalnya `\title` atau `\alpha`. Detail ada di [Variabel](./variable.md) dan [Symbol Variable](./symbol.md). |

## Menggunakan menu seleksi

Blok teks dalam satu paragraf untuk membuka menu di bawahnya. Arahkan penunjuk ke ikon untuk membaca nama tindakan.

| Tujuan | Pilihan |
| --- | --- |
| Menyimpan kepanjangan satu singkatan | [Definisikan alias](./alias.md) |
| Menandai kalimat yang perlu diperiksa | [Tambahkan catatan](./catatan.md) |
| Mengubah teks LaTeX menjadi rumus | [Jadikan rumus inline atau persamaan blok](../03-objek-naskah/persamaan.md#mengubah-teks-menjadi-rumus) |
| Mengubah sintaks HTX menjadi elemen editor | [Evaluasi HTX](./htx-mcp.md#mengubah-teks-pilihan-menjadi-elemen-editor) |

## Mencari dan mengganti teks

1. Di bab yang ingin diperbaiki, klik **Cari dan ganti di bab ini** atau tekan **Ctrl + F** di Windows/Linux dan **⌘ + F** di macOS.
2. Ketik `artikel` di kolom atas. Tekan **Enter** untuk hasil berikutnya atau **Shift + Enter** untuk hasil sebelumnya. Gunakan **Aa** untuk membedakan huruf besar dan kecil.
3. Klik ikon dua panah berlawanan arah **Ganti…**. Ketik `publikasi` di kolom bawah.

![Kolom atas menemukan empat kata artikel di bab aktif. Kolom bawah berisi publikasi dan dua tombol penggantian](../images/cari-ganti.webp)

Di kolom bawah, tekan **Enter** untuk mengganti satu hasil. Gunakan **Ganti semua di bab ini** di ujung kanan hanya bila semua pemakaian memang perlu diubah. Tekan **Esc** untuk menutup pencarian. Ulangi di bab lain jika perlu.

Untuk menemukan kalimat yang mengutip artikel tertentu, gunakan [tab Penggunaan](./citation.md#menemukan-kalimat-yang-mengutip-sumber).

## Pemindai dokumen

Panel **Pemindai** membantu memeriksa referensi dan tanda baca pada dokumen. Pilih **Mulai scan** atau **Scan ulang** untuk memeriksa ulang setelah mengubah isi.

Periksa setiap temuan di panel.

- Tanda baca yang perlu diperiksa.
- Gambar, tabel, atau persamaan yang belum dirujuk di teks.
- Sitasi yang sumbernya tidak tersedia atau perlu diperbaiki.

Klik temuan untuk menuju lokasinya. Untuk beberapa sitasi dengan sumber yang sama, buka **Perbaiki sitasi**, pilih referensi pengganti, lalu terapkan sekaligus ke semua lokasi yang dipilih. Jika naskah berubah setelah pemindaian, jalankan scan ulang agar temuan sesuai isi terbaru.

Lihat [panduan Pemindai](./pemindai.md) untuk contoh hasil pemeriksaan dan langkah perbaikannya.

## Pengaturan dokumen di panel samping

Buka **Dokumen → Detail** untuk memeriksa atau mengubah data naskah.

- Judul dan **Judul alternatif**.
- Kategori dokumen.
- Kata kunci bahasa Indonesia dan Inggris. Klik baris **Kata Kunci** pada lembar abstrak atau isi lewat editor kata kunci. Kamu bisa memasukkan hingga 5 kata kunci per bahasa.
- Panitia penguji, tanggal dokumen (persetujuan, sidang, pengesahan, pernyataan), serta detail magang untuk dokumen kerja praktek.
- Nama dan NIP Kaprodi serta Dekan.

Tekan **Terapkan detail** untuk menyimpan perubahan ke perangkat. Menyimpan file `.hightex` juga menyertakan detail ini. Data profil penulis seperti nama, NIM, dan pembimbing diubah di halaman **Profil**, bukan di panel ini. Untuk dokumen Cloud, data identitas dan panitia mengikuti akun. Kamu tetap dapat [mengisi tanggal dokumen](../01-memulai/tanggal-dokumen.md) di Desktop.

## Mode halaman eksperimental

Aktifkan **Mode halaman (eksperimental)** di [Pengaturan](../01-memulai/pengaturan.md) untuk menampilkan halaman A4 langsung di editor. Nomor halaman pada editor dimulai dari 1 per bab.

- Indikator di toolbar menunjukkan status tata letak halaman.
- Jika tata letak gagal, isi dokumen tetap aman. Pilih **Coba tata letak lagi** atau matikan mode halaman.
- Tombol **Ekspor PDF** menyiapkan seluruh dokumen, termasuk bagian di luar bab yang sedang dibuka.
- Jika menemukan masalah tata letak, gunakan **Laporkan masalah mode halaman** dari pengaturan editor. Laporan tidak melampirkan teks dokumen, judul, ID, lokasi file, atau screenshot secara otomatis.

## Lembar dan navigasi bagian

Gunakan pemilih bagian (**⌘ K** / **Ctrl K**) untuk membuka sampul, lembar pengesahan, abstrak, daftar isi, daftar pustaka, lampiran, dan bab lainnya. HighTex mengisi sebagian lembar dari data dokumen.

- Daftar isi, daftar tabel, dan daftar gambar mengikuti judul serta objek di naskah.
- Daftar pustaka mengikuti sitasi yang digunakan.
- Daftar riwayat hidup mengikuti profil dan CV.
- [Daftar singkatan](./alias.md) dapat dikelola dari lembar singkatan.

Pelajari aturan lembar dan perubahan kategori di [Format dokumen dan pembaruan kategori](./format-naskah.md).
