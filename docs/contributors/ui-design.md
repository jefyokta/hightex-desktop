# Aturan desain UI HighTex Desktop

Panduan ini mencatat arah desain jendela utama. Contoh di bawah adalah opsi untuk ditinjau sebelum implementasi. Nama warna menjelaskan peran visual dan tidak mengharuskan perubahan nama token CSS.

## Tiga peran warna

Tema harus langsung terbaca dari bidang terbesar di layar. Gunakan warna netral yang berlawanan dengan tema terutama untuk tipografi dan blok pilihan, lalu gunakan lime secara hemat untuk aksi utama dan penanda kecil.

| Peran | Latar terang | Latar gelap | Penggunaan |
| --- | --- | --- | --- |
| **Primary** — dasar tema | Putih, putih redup, abu terang | Hitam, arang, abu gelap | Latar jendela, sidebar, isi halaman, daftar, bidang isian |
| **Secondary** — netral yang berlawanan dengan tema | Hitam atau abu gelap | Putih atau abu terang | Terutama judul, isi teks, label, dan angka. Gunakan juga sebagai latar blok pilihan atau terangkat dan area kecil agar hierarki terbaca. |
| **Third** — lime dan turunannya | Lime solid untuk indikator, lime tua untuk aksen teks | Lime solid untuk indikator, lime terang untuk aksen teks | Aksi utama, indikator pilihan aktif, lencana kecil, dan sesekali tautan atau angka penting. Hindari bidang lime yang lebar. |

### Lime di jendela utama

Gunakan lime yang lebih pekat di atas permukaan terang dan lime yang lebih lembut di atas permukaan gelap. Keduanya solid. Saat berganti tema, sesuaikan juga warna hover dan teks aksen.

| Peran | Latar terang | Latar gelap |
| --- | --- | --- |
| Bidang aktif dan aksi utama | `#A6DE22` | `#C4E581` |
| Hover aksi utama | `#95CC19` | `#D1EF96` |
| Teks aksen di atas permukaan tema | `#476409` | `#B9DF70` |

Pilih varian lime sesuai latar langsung komponen. Contohnya, avatar profil di blok gelap memakai lime untuk latar gelap meski jendela memakai tema terang. Aturan yang sama berlaku sebaliknya.

Utamakan **lime solid** pada kedua tema. Jika aksen terlalu dominan, perkecil bidangnya atau gunakan permukaan netral dengan ikon lime. Gunakan opasitas rendah hanya jika hasilnya lebih jelas dan tetap kontras saat ditinjau di kedua tema.

Gunakan turunan dari ketiga keluarga ini. Hindari aksen tambahan seperti kuning, biru, ungu, mint, atau hijau tua yang berdiri sendiri. Ikon produk pihak ketiga boleh mempertahankan identitas aslinya.

## Menempatkan warna pada blok

Mulai dengan menentukan informasi mana yang perlu dibaca sebagai satu kelompok. Warna mengikuti batas kelompok tersebut.

| Pola | Komposisi | Contoh kandidat |
| --- | --- | --- |
| **Secondary sebagai tipografi** | Gunakan teks gelap di atas permukaan terang dan teks terang di atas permukaan gelap. | Judul dokumen, nama kategori, dan tanggal pembaruan. |
| **Secondary sebagai blok kontras** | Gunakan arang di tema terang dan abu terang di tema gelap. Batasi pada satu pilihan atau ringkasan singkat agar isi halaman tetap dominan. | Kategori aktif, jumlah sitasi, jumlah notifikasi yang belum dibaca, atau ringkasan isian formulir. |
| **Third sebagai aksi utama** | Gunakan lime hanya pada satu aksi utama dalam satu area. | Tombol simpan, ekspor, atau mulai presentasi. |
| **Third sebagai pilihan aktif** | Gunakan lime solid dengan teks gelap pada satu pilihan ringkas. | Filter notifikasi aktif. |
| **Third sebagai aksen teks atau lencana** | Pilih satu tautan, angka, atau lencana kecil yang terbaca jelas di atas latarnya. | Lencana pada lonceng, tautan ke sumber sitasi, atau label aktif. |

Primary tetap mengisi sebagian besar layar. Saat sebuah blok perlu ditonjolkan, gunakan secondary berupa permukaan netral yang terangkat; simpan lime untuk aksi dan penanda kecil. Sesuaikan warna teks dengan latar aktual. Teks di atas lime terang tetap gelap, termasuk dalam dark mode.

- **Light mode harus tetap terasa terang.** Hindari header hitam selebar layar, sidebar gelap permanen, dan pengulangan blok hitam di setiap baris.
- **Dark mode harus tetap nyaman dalam cahaya redup.** Batasi luas bidang putih. Gunakan teks terang atau abu terang pada bagian kecil jika putih penuh terasa menyilaukan.
- **Pisahkan blok yang berdampingan.** Jika dua panel dengan latar sama sulit dibedakan, beri salah satunya latar netral lain atau hilangkan bidangnya. Latar yang sama tetap boleh jika pengelompokannya jelas. Tombol sejenis boleh berbagi warna.
- **Input tetap mengikuti tema.** Kolom pencarian, isian formulir, dropdown, dan filter memakai permukaan netral. Filter aktif yang ringkas boleh memakai lime solid.
- **Periksa proporsi di jendela sempit.** Panel kecil di kanan bisa berubah menjadi bidang selebar halaman. Bila terlalu dominan, batasi kontras pada judul atau pindahkan aksen ke teks.
- **Hindari ketergantungan pada konten kondisional.** Halaman tetap punya hierarki yang jelas saat belum ada dokumen, riwayat, atau opsi lanjut menulis.

## Warna status

Warna semantik hanya muncul ketika ada keadaan yang perlu disampaikan. Pilih turunan yang terbaca di kedua tema. Sertakan teks yang menjelaskan keadaan dan langkah berikutnya bila diperlukan.

| Status | Nuansa | Contoh penggunaan |
| --- | --- | --- |
| Danger | Merah | Gagal menyimpan, konfirmasi hapus |
| Warning | Amber | Sebagian data gagal dimuat, pembaruan aplikasi diperlukan |
| Info | Biru | Mode offline, data yang ditampilkan berasal dari penyimpanan lokal |
| Success | Hijau | Pembaruan kategori berhasil dipasang |

Lime menunjukkan identitas dan interaksi. Hijau success hanya menyatakan hasil yang sudah berhasil. Untuk pesan panjang, gunakan warna status pada ikon atau judul dan pertahankan teks penjelas tetap netral.

## Tata letak dan interaksi

- Gunakan tipografi, jarak, dan perbedaan permukaan untuk membentuk hierarki. Hindari bayangan, garis tepi berulang, gradasi dekoratif, dan kartu bersarang.
- Hindari titik dekoratif di judul, status workspace, dan daftar. Gunakan angka pada lonceng dan bobot teks untuk membedakan notifikasi belum dibaca. Sediakan label yang terbaca pembaca layar.
- Pertahankan Pengaturan dan Notifikasi di kanan atas. Jaga area drag macOS tetap bebas dari kontrol interaktif.
- Pastikan hover, fokus keyboard, pilihan aktif, dan kondisi nonaktif dapat dibedakan. Gunakan transisi singkat dan hormati preferensi pengurangan gerakan.
- Batasi gaya pada antarmuka aplikasi. Jangan mewariskan tema UI ke isi dokumen, gaya HXC, paginasi, atau PDF.

## Checklist tinjauan visual

- [ ] Saat dilihat sekilas, tema terang atau gelap langsung dikenali.
- [ ] Lime terutama menandai aksi utama dan penanda kecil, bukan latar blok lebar.
- [ ] Warna netral yang berlawanan dengan tema lebih banyak digunakan untuk tipografi daripada latar blok.
- [ ] Aksi utama terlihat tanpa bersaing dengan blok informasi atau pesan status.
- [ ] Teks lime, label kecil, dan fokus keyboard terbaca di atas latar masing-masing.
- [ ] Tampilan tetap seimbang pada jendela lebar dan sempit, dengan data kosong maupun penuh.
- [ ] Perubahan desain ditinjau lewat contoh sebelum diterapkan ke aplikasi.
