# Menambahkan data dosen
<!-- order: 60 -->

Kelola direktori dosen lokal di perangkatmu untuk memilih pembimbing, penguji, dan ketua sidang dengan nama serta NIP yang konsisten.

[Buka Data dosen di HighTex Desktop](hightex://open/dashboard/lecturers)

Daftar ini dapat diisi manual, diimpor dari file JSON, atau diambil dari Cloud.

## Pilih cara mengisi direktori

| Situasi | Pilihan |
| --- | --- |
| Satu nama belum muncul | Cari NIP dahulu. Jika belum ada, gunakan **Tambah dosen**. |
| Kamu memiliki berkas daftar dosen | Pilih **Impor JSON** dan periksa jumlah entri baru. |
| Kamu sudah masuk ke workspace Cloud | Pilih **Ambil dari Cloud** saat terhubung ke internet. |
| Gelar pada sampul masih memakai data lama | Buka [Profil](./profil-dan-cv.md), pilih ulang dosen, lalu simpan profil lokal. |

## Mengelola daftar dosen

Buka **Data dosen** di bilah samping untuk mengelola daftar dosen.

- Menambah dosen dengan tombol **Tambah dosen** dan mengisi **Nama lengkap dan gelar** serta **NIP / NIK**.
- Mengubah atau menghapus dosen dari menu tindakan.
- Mencari nama atau NIP melalui kolom pencarian.
- Memfilter berdasarkan sumber data: **Manual**, **File**, **Cloud**, atau **Belum dicatat**.
- Berpindah halaman daftar bila dosen sudah banyak.

Data dosen lokal tersedia offline dan tidak diunggah otomatis. Kolom sumber data membantu membedakan asal setiap entri.

## Impor JSON

Pilih **Impor JSON** untuk menambahkan banyak dosen dari file di perangkatmu. File diproses secara lokal dan tidak diunggah.

Gunakan array berisi `name` dan `nip`, atau objek dengan array `data` seperti pada contoh ini.

```json
[
  { "name": "Dosen A, M.Kom.", "nip": "000123" },
  { "name": "Dosen B", "nip": "000456" }
]
```

Sebelum mengimpor, periksa isi berkas.

- Nama dan NIP wajib diisi, dan NIP harus berupa teks dalam tanda kutip.
- Ukuran file maksimal 16 MiB dan maksimal 50.000 dosen.
- NIP yang sudah ada dilewati. Data lama tidak ditimpa.
- ID dan klaim sumber di dalam file diabaikan.

Periksa ringkasan jumlah dosen sebelum memilih **Impor dosen**. Hasil impor menampilkan jumlah dosen baru dan jumlah data yang dilewati.

## Mengambil data dari Cloud

Workspace Cloud yang sedang login dan online dapat memakai **Ambil dari Cloud** untuk mengambil direktori dosen server. Data yang sudah ada di perangkat tetap dipertahankan. Hasilnya akan menampilkan jumlah yang ditambahkan, diperbarui, dan dilewati.

Jika memakai workspace lokal, pindahkan daftar dosen lewat berkas JSON.

1. Login ke web HighTex dan unduh JSON data dosen.
2. Kembali ke HighTex Desktop, lalu pilih **Impor JSON**.
3. Pilih file JSON yang sudah diunduh. File tetap dapat diimpor saat offline.

Jika pengambilan Cloud gagal karena koneksi, sesi, atau hak akses, daftar yang sudah tersimpan tetap utuh.

## Hubungan dengan profil dan dokumen

Memilih dosen di halaman **Profil** hanya menyalin nama dan NIP ke profil workspace. Setelah tersimpan, nilai tersebut tidak berubah meskipun kamu mengedit atau menghapus dosen dari daftar.

Data dosen yang sudah tercatat di profil, dokumen, atau formulir tetap tersedia. Daftar lokal yang berubah hanya memengaruhi pilihan untuk pengisian berikutnya.
