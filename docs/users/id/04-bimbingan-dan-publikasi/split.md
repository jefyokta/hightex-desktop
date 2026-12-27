# Memisahkan PDF publik dan privat
<!-- order: 70 -->

Siapkan lampiran untuk repositori kampus, lalu periksa pembagian bab di PDF publik dan privat sebelum mengunggahnya.

[Buka Pisahkan dokumen di HighTex Desktop](hightex://open/dashboard/splitter)

Kalau kampus hanya meminta naskah publik, unggah `public.pdf` saja. Arsip ZIP juga memuat bab privat dan naskah asli.

## Menyiapkan dokumen utama

Buka **Pisahkan dokumen** dari sidebar, lalu pilih salah satu jenis dokumen utama.

| Sumber | Yang perlu disiapkan |
| --- | --- |
| **File PDF** | Pilih PDF yang diekspor dari HighTex. PDF harus memiliki metadata HighTex yang valid. PDF dari aplikasi lain akan ditolak. PDF dari ekspor HighTex versi lama juga dapat diproses menggunakan metadata lamanya. |
| **Dokumen HighTex** | Pilih dokumen lokal yang tersimpan. HighTex akan mengompilasi dokumen tersebut menjadi PDF dengan watermark terlebih dahulu. Dokumen aslinya tidak diubah. |

## Melampirkan lembar pendukung

Unggah tiga berkas PDF yang sudah diproses.

| Lampiran | Yang perlu kamu periksa |
| --- | --- |
| **Lembar Pernyataan** | Pastikan sudah ditandatangani. |
| **Lembar Persetujuan** | Pastikan sudah ditandatangani. |
| **Halaman Plagiarisme** | Pastikan sudah ditandatangani dan distempel. |

Ketiga berkas wajib diisi sebelum proses dapat berjalan. Ketiganya ditempatkan setelah sampul pada `public.pdf`. Lembar pernyataan dan persetujuan dari dokumen asli diganti dengan unggahan tersebut. Lembar pengesahan dan lembar lain tetap disertakan.

## Aturan halaman publik dan privat

HighTex membagi halaman PDF sesuai urutan bab.

- **`public.pdf`** memuat sampul, bagian awal, Bab I–III, bab terakhir/penutup, daftar pustaka, lampiran, dan daftar riwayat hidup.
- **`private.pdf`** memuat bab di antara Bab III dan bab terakhir/penutup.

Jika tidak ada bab di antara Bab III dan bab terakhir, seluruh bab masuk ke berkas publik. Bab awal yang lama dan halaman awal pada ekspor lama juga mengikuti metadata yang tersimpan di PDF.

### Contoh naskah lima bab

Jika Bab V adalah penutup, periksa bahwa Bab I–III dan Bab V ada di `public.pdf`, sedangkan Bab IV ada di `private.pdf`. Cocokkan judul pada halaman pertama dan terakhir setiap berkas sebelum mengunggahnya.

## Menjalankan proses

1. Periksa kembali dokumen utama dan ketiga lampiran.
2. Klik **Mulai Pecah**.
3. Tunggu proses kompilasi (bila memilih dokumen HighTex), pembacaan metadata, penggabungan lampiran, pembuatan `public.pdf` dan `private.pdf`, lalu pembuatan arsip ZIP.
4. Setelah selesai, simpan arsip ZIP ke lokasi pilihanmu.

## Isi arsip ZIP

Arsip hasil pemisahan berisi.

| Berkas | Isi |
| --- | --- |
| `public.pdf` | Dokumen yang dapat dipublikasikan. |
| `private.pdf` | Bab privat yang dipisahkan. |
| `original.pdf` | PDF gabungan asli hasil kompilasi/ekspor. |
| `payload.json` | Metadata dan rencana pemisahan halaman. |

Dokumen HighTex yang dipilih tetap tersimpan tanpa perubahan. Untuk membagikan bagian publik saja, ambil `public.pdf` dari ZIP. Arsip lengkap juga memuat bab privat dan dokumen asli.

## Jika gagal

| Pesan | Langkah berikutnya |
| --- | --- |
| **PDF tidak valid** | Pastikan file berasal dari ekspor HighTex, bukan PDF dari aplikasi lain atau hasil pindaian. |
| **File pernyataan/persetujuan/plagiarisme wajib diisi** | Unggah ketiga PDF tersebut. |
| **Metadata dokumen HighTex tidak valid** | Ekspor ulang PDF dari HighTex atau pilih dokumen HighTex langsung. |
| **Dokumen utama tidak ditemukan** | Pilih ulang dokumen atau file PDF. |

Untuk membuat PDF HighTex terlebih dahulu, lihat [Ekspor PDF dan .hightex](../02-format-dan-referensi/ekspor-pdf.md).
