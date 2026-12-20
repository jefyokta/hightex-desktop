# Merujuk dengan Citation

Citation digunakan untuk merujuk sumber atau referensi yang tersimpan di HighTex. Citation yang digunakan di dalam dokumen akan menjadi dasar untuk menghasilkan **Daftar Pustaka secara otomatis**.

Terdapat dua cara untuk menambahkan citation ke dalam editor.

## Shortcut

Gunakan shortcut dengan mengetik **`@`** atau **`#`** di dalam editor.

HighTex menampilkan referensi lokal. Jika integrasi Zotero diaktifkan, pencarian
juga mengambil hasil dari Zotero Desktop. Ketik judul, penulis, tahun, DOI, atau
key referensi; beberapa kata dapat digabung, misalnya `garcia editor 2026`.
Pilih hasil dengan klik atau tombol panah dan Enter. Tekan Escape untuk menutup.
Popup `@`/`#` juga memiliki input pencarian. Klik input itu untuk mencari tanpa
menambahkan kata pencarian ke isi dokumen.

Contoh:

```text
Penelitian sebelumnya menunjukkan bahwa @
```

Setelah mengetik `@`, daftar citation akan muncul dan dapat dipilih.

Shortcut **`#`** juga dapat digunakan dengan cara yang sama.

## Manual

Citation juga dapat dimasukkan melalui **Sidebar**.

Letakkan kursor di posisi yang diinginkan, buka tab **Citation**, lalu tekan
**Tambah sitasi**. Modal menyediakan input pencarian referensi lokal dan Zotero.
Hasil Zotero yang dipilih disimpan ke pustaka lokal sebelum dimasukkan ke dokumen.
Jika Zotero tidak tersedia, referensi lokal tetap bisa dicari dan digunakan.

Cara salin-tempel tetap tersedia:

1. Buka **Sidebar**.
2. Masuk ke tab **Citation**.
3. Cari citation yang ingin digunakan.
4. Tekan tombol **Copy** pada citation tersebut.
5. Pindahkan kursor ke posisi yang diinginkan di editor.
6. **Paste** citation tersebut.

Citation yang sudah dimasukkan ke dalam dokumen akan dikenali oleh HighTex dan digunakan untuk menghasilkan **Daftar Pustaka otomatis**.

Modal **Impor dari Zotero** juga menyediakan pencarian, termasuk referensi di luar
daftar yang pertama kali dimuat. Pilih hasilnya, lalu impor.

Referensi lokal yang masih dipakai dalam dokumen tidak dapat dihapus. HighTex
menampilkan dokumen dan bab yang menggunakannya, termasuk sitasi berkelompok dan
sitasi di dalam tabel.

## Pustaka bersama dalam satu workspace

HighTex memakai kembali referensi yang sama saat Anda mengimpor BibTeX,
memilih sumber dari Zotero atau browser, maupun membuka salinan dokumen.
Perbedaan key dan urutan kolom BibTeX tidak membuat entri baru. Jika metadata
berbeda, misalnya judul atau tahun terbit, kedua entri tetap disimpan meskipun
DOI sama. Duplikat lama tetap tersedia dengan key masing-masing.

Setelah impor, lihat jumlah sitasi baru, sitasi yang sudah tersedia, dan entri
tidak valid. Jika semua sitasi sudah tersedia, Anda dapat langsung menggunakannya.

File `.hightex` hanya membawa referensi yang dikutip dalam dokumen, termasuk
versi bab yang tersimpan. Menghapus dokumen tidak menghapus referensinya dari
pustaka. Gunakan **Hapus sitasi tak terpakai** untuk meninjau dan membersihkan
referensi yang sudah tidak digunakan.

## Melihat detail dan membuka sumber

Di **Pustaka Sitasi**, klik judul referensi atau **Lihat detail**. Tombol
**Lihat detail** juga tersedia pada daftar sitasi di sidebar editor dan tampilan
referensi dokumen yang dibagikan.

Panel detail menampilkan metadata yang tersedia, seperti penulis, jurnal,
penerbit, tahun, volume, dan halaman. Gunakan tab **APA** atau **BibTeX**
untuk menyalin referensi dalam format tersebut.

Jika referensi menyertakan DOI atau URL sumber HTTPS yang valid, klik tautannya
untuk membuka sumber di browser utama. Tautan DOI dan sumber juga dapat dibuka
langsung dari kartu pustaka. Referensi tanpa tautan tetap dapat dilihat; HighTex
tidak menambahkan metadata yang belum tersedia.

Untuk memperbaiki referensi pustaka, tekan **Edit referensi** di panel detail.
Judul, jenis referensi, penulis/editor, detail publikasi, DOI, dan URL
dapat diubah. Tekan **Simpan** untuk menyimpan atau **Batal** untuk membuang
perubahan. Perubahan berlaku di semua dokumen, cabang, dan salinan pemulihan
yang menggunakan key tersebut. Snapshot yang sudah dibagikan tetap hanya-baca.

Jika perubahan akan membuat duplikat, HighTex menampilkan key referensi yang
sudah ada. Gunakan referensi itu atau perbaiki isian sebelum menyimpan kembali.

Jika penyimpanan gagal, isian tetap tersedia untuk dicoba kembali. Jika referensi
sudah diubah di tempat lain, batalkan pengeditan dan buka kembali detailnya
sebelum mengubah data terbaru.

> **Penting:** Jangan hanya menuliskan referensi secara manual di dalam dokumen. Agar sumber masuk ke Daftar Pustaka otomatis, sumber tersebut harus digunakan melalui citation HighTex.

## Referensi dari Chrome

Extension tersedia sebagai proyek terpisah di `hightex-ext`. Buka halaman sumber,
klik ikon HighTex, lalu klik **Simpan ke HighTex**. Workspace Desktop yang
tersambung terlihat di popup. Referensi langsung masuk ke pustaka workspace itu
tanpa form kedua di Desktop. Jika penulis atau tahun belum tersedia, lengkapi
langsung di popup sebelum menyimpan.

Di Google Scholar, gunakan **Simpan ke HighTex** pada hasil atau **Export BibTeX
to HighTex** pada dialog **Cite**. DOI dan impor beberapa referensi juga tersedia
di extension. **Riwayat** menunjukkan apakah Desktop sudah mengonfirmasi
penyimpanan atau referensi masih menunggu koneksi.

Jika Desktop belum terbuka, extension meminta Chrome membukanya dan mempertahankan
referensi dalam antrean. Detail pemasangan terdapat dalam
`hightex-ext/docs/desktop-connector.md`.
