# Editor dan menulis

Editor HighTex menyediakan alat tulis terstruktur: judul dan subbab bernomor otomatis, objek bernomor, sitasi, variabel, serta panel bantuan dalam satu jendela. Kamu fokus pada isi tulisan, sementara struktur dan format mengikuti kategori dokumen.

## Mengenal antarmuka editor

Di bagian atas editor tersedia:

- **Kembali** ke daftar atau detail dokumen.
- Pemilih bagian untuk membuka lembar awal, bab, atau subbab. Gunakan tombol **⌘ K** di macOS atau **Ctrl K** di Windows/Linux, atau tombol panah untuk berpindah ke bagian sebelumnya dan berikutnya.
- Tombol **Undo** dan **Redo**.
- Alat pemformatan: **Heading 2**, **Heading 3**, **Tebal**, **Miring**, **Garis bawah**, **Coret**, **Daftar berurutan**, **Rumus matematika**, **Grid**, **Tabel**, **Gambar**, dan **Sitasi**.
- **Cari dan ganti di bab ini**, kontrol zoom, tombol panel samping, **Panduan penggunaan**, menu simpan dan versi, serta tombol ekspor PDF.

Panel samping editor memiliki beberapa tab:

- **Masukan** — komentar dan daftar revisi bimbingan untuk dokumen yang terhubung ke pengajuan.
- **Sitasi** — daftar referensi workspace untuk disalin atau disisipkan ke tulisan.
- **Dokumen** — detail dan pengaturan dokumen, kategori, kata kunci, tanggal, serta data akademik.
- **Variabel** — daftar dan pengelolaan variabel dokumen.

## Menulis paragraf dan judul

Judul bab utama disiapkan oleh kategori dokumen. Gunakan **Heading 2** untuk subbab dan **Heading 3** untuk anak subbab. Tulis judul tanpa nomor karena penomoran bab, subbab, dan daftar isi dikelola otomatis.

- Tekan **Enter** untuk membuat paragraf baru.
- Tekan **Shift + Enter** untuk membuat baris baru dalam paragraf yang sama.
- Klik kanan paragraf isi untuk memilih **Hapus inden** atau **Tambahkan inden**.
- Untuk istilah asing di dalam tulisan, gunakan huruf miring.
- Gunakan daftar berurutan dari toolbar atau ketik tanda minus lalu spasi. Tekan Enter untuk menambah item dan Enter pada item kosong untuk mengakhiri daftar.
- Bagian kutipan dapat dibuat dan dihapus melalui menu konteks.

Klik kanan objek atau paragraf untuk melihat tindakan tambahan seperti mengubah jenis paragraf, menambah atau mengurangi indentasi item daftar, menghapus kutipan, menggabungkan atau memecah sel tabel, serta menghapus gambar, tabel, atau rumus.

## Menyisipkan objek

Objek berikut memiliki penomoran dan rujukan otomatis:

- **Gambar** — gunakan tombol **Gambar** di toolbar atau ketik `!fig.{caption}`. Detail ada di [Gambar](../03-objek-naskah/image.md).
- **Tabel** — tombol **Tabel** membuat **Figure Table** bernomor dan ber-caption, sedangkan tombol **Grid** membuat tabel tata letak tanpa nomor. Detail ada di [Tabel](../03-objek-naskah/table.md).
- **Persamaan** — tombol **Σ** menyisipkan persamaan LaTeX. Kamu juga dapat menulis `$$...$$` untuk persamaan terpisah dan `$...$` untuk rumus di dalam kalimat. Detail ada di [Persamaan](../03-objek-naskah/persamaan.md).
- **Rujukan objek** — ketik `/img`, `/table`, atau `/eq` lalu pilih objeknya, atau gunakan **Copy Ref** pada pengaturan objek. Detail ada di [Merujuk Figure dan Persamaan](../03-objek-naskah/merujuk-figure-dan-persamaan.md).
- **Sitasi** — ketik `@` atau `#` lalu pilih sumber, atau gunakan tab **Sitasi** di panel samping. Detail ada di [Merujuk dengan Citation](./citation.md).
- **Variabel dan simbol** — ketik `\` lalu pilih saran variabel atau simbol, misalnya `\title` atau `\alpha`. Detail ada di [Variabel](./variable.md) dan [Symbol Variable](./symbol.md).

Saat memblok teks, menu seleksi menyediakan format **Tebal** dan **Miring**, **Definisikan alias** untuk satu kata singkatan, **Tambahkan catatan**, serta tombol untuk mengubah teks terpilih menjadi rumus inline atau persamaan blok. Alias disimpan untuk dokumen dan diurutkan otomatis di daftar singkatan.

## Mencari dan mengganti teks

Gunakan tombol **Cari dan ganti di bab ini** atau tombol pintas **⌘ F** di macOS dan **Ctrl F** di Windows/Linux. Pencarian berlaku untuk bab yang sedang aktif.

- Lihat jumlah kecocokan sebelum mengganti teks.
- Aktifkan **Cocokkan Huruf Besar/Kecil** bila diperlukan.
- Gunakan **Ganti** untuk satu kecocokan atau **Ganti semua di bab ini** untuk seluruh kecocokan.

## Pemindai dokumen

Panel **Pemindai** membantu memeriksa referensi dan tanda baca pada dokumen. Pilih **Mulai scan** atau **Scan ulang** untuk memeriksa ulang setelah mengubah isi.

Hasil pemindaian dapat mencakup:

- Tanda baca yang perlu diperiksa.
- Gambar, tabel, atau persamaan yang belum dirujuk di teks.
- Sitasi yang sumbernya tidak tersedia atau perlu diperbaiki.

Klik temuan untuk menuju lokasinya. Untuk beberapa sitasi dengan sumber yang sama, buka **Perbaiki sitasi**, pilih referensi pengganti, lalu terapkan sekaligus ke semua lokasi yang dipilih. Jika naskah berubah setelah pemindaian, jalankan scan ulang agar temuan sesuai isi terbaru.

## Pengaturan dokumen di panel samping

Buka tab **Dokumen** lalu bagian **Detail** untuk mengubah:

- Judul dan **Judul alternatif**.
- Kategori dokumen.
- Kata kunci bahasa Indonesia dan Inggris. Klik baris **Kata Kunci** pada lembar abstrak atau isi lewat editor kata kunci; maksimal 5 kata kunci per bahasa.
- Panitia penguji, tanggal dokumen (persetujuan, sidang, pengesahan, pernyataan), serta detail magang untuk dokumen kerja praktek.
- Nama dan NIP Kaprodi serta Dekan.

Tekan **Terapkan detail** untuk menyimpan perubahan ke perangkat. Menyimpan file `.hightex` juga menyertakan detail ini. Data profil penulis seperti nama, NIM, dan pembimbing diubah di halaman **Profil**, bukan di panel ini. Dokumen Cloud mengambil data penulis dan akademik dari server sehingga bidang tersebut hanya bisa dibaca.

## Mode halaman eksperimental

Aktifkan **Mode halaman (eksperimental)** di [Pengaturan](../01-memulai/pengaturan.md) untuk menampilkan halaman A4 langsung di editor. Nomor halaman pada editor dimulai dari 1 per bab.

- Indikator di toolbar menunjukkan status tata letak halaman.
- Jika tata letak gagal, isi dokumen tetap aman. Pilih **Coba tata letak lagi** atau matikan mode halaman.
- Tombol **Ekspor PDF** menyiapkan seluruh dokumen, termasuk bagian di luar bab yang sedang dibuka.
- Jika menemukan masalah tata letak, gunakan **Laporkan masalah mode halaman** dari pengaturan editor. Laporan tidak melampirkan teks dokumen, judul, ID, lokasi file, atau screenshot secara otomatis.

## Lembar dan navigasi bagian

Gunakan pemilih bagian (**⌘ K** / **Ctrl K**) untuk membuka sampul, lembar pengesahan, abstrak, daftar isi, daftar pustaka, lampiran, dan bab lainnya. Sebagian lembar diisi otomatis dari data dokumen:

- Daftar isi, daftar tabel, dan daftar gambar mengikuti judul serta objek di naskah.
- Daftar pustaka mengikuti sitasi yang digunakan.
- Daftar riwayat hidup mengikuti profil dan CV.
- Daftar singkatan dapat dikelola dari lembar singkatan.

Pelajari aturan lembar dan perubahan kategori di [Format dokumen dan pembaruan kategori](./format-naskah.md).
