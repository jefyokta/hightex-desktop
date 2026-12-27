# Menyiapkan formulir dan kartu bimbingan B2
<!-- order: 60 -->

Pilih formulir Proposal atau Sidang, periksa data tiap lembar, lalu unduh PDF dalam satu arsip ZIP.

[Buka Formulir di HighTex Desktop](hightex://open/dashboard/forms)

## Memilih dokumen dan tahap

1. Buka **Formulir** dari sidebar.
2. Pilih **Dokumen tugas akhir** dari daftar dokumen lokal.
3. Di **Tahap tugas akhir**, pilih **Seminar Proposal** atau **Sidang Akhir**.

Pilihan tahap menentukan jadwal, formulir yang tersedia, dan pilihan formulir yang disimpan. Pilihan Proposal dan Sidang diingat secara terpisah.

![Halaman Pembuatan Formulir dengan pilihan tahap Seminar Proposal dan Sidang Akhir, data administrasi, jadwal, serta tombol Pratinjau dan unduh](../images/forms.webp)

Cocokkan judul dokumen dan identitas mahasiswa yang tampil di sisi kanan. Jika nama atau NIM keliru, periksa [profil penulis](../01-memulai/profil-dan-cv.md) sebelum mengisi formulir lain.

## Data formulir

HighTex mengambil data dari sumber berikut.

| Data | Sumber dan cara mengisi |
| --- | --- |
| **Identitas mahasiswa** | Nama dan NIM dari profil workspace dan judul dari dokumen terpilih. |
| **Pembimbing dan tim penguji** | Mengikuti profil workspace aktif. Ubah melalui halaman **Profil**. |
| **Dari dokumen terpilih** | Program studi, judul, data Kaprodi/Dekan, dan data akademik dokumen. |
| **Isian bersama profil** | Kota penandatanganan, tanggal, jadwal, dan data administrasi tambahan. Isian ini dipakai bersama saat berganti dokumen. |
| **Jadwal kegiatan dan pilihan formulir** | Dipisahkan untuk Proposal dan Sidang. |
| **Data kerja praktek (B1)** | Dapat mengambil judul dan pembimbing KP dari dokumen KP yang dipilih, atau diisi manual. |

Isian tambahan disimpan otomatis di profil perangkat ini. Jika data dari profil atau dokumen berubah, nilai yang bersumber dari sana mengikuti sumbernya. Periksa ringkasan **Periksa data formulir** untuk melihat isian kosong atau tidak valid sebelum membuat PDF.

Periksa isian yang sering menyebabkan formulir belum bisa dibuat.

- Nama, NIM, dan judul (bila formulir memerlukannya) wajib tersedia.
- **IPK** harus angka antara 0 dan 4.
- **Jumlah SKS** harus bilangan bulat nol atau positif.
- Tanggal harus tanggal kalender yang valid.
- Waktu harus antara `00:00` sampai `23:59`.

### Zona waktu kegiatan

Di **Jadwal kegiatan**, isi jam lalu pilih **WIB**, **WITA**, **WIT**, atau **Tanpa zona** di sebelahnya. HighTex memakai **WIB** sebagai pilihan awal. Kamu bisa memilih zona berbeda untuk Seminar Proposal dan Sidang Akhir.

Pilihan ini hanya mengubah keterangan pada presensi (TA-01), berita acara (TA-07), dan rekapitulasi nilai (TA-08). Misalnya, jika kamu mengisi `09:00` dan memilih **WITA**, pratinjau dan PDF menampilkan **09:00 WITA**. Jika jam kosong, kolom waktu tetap kosong.

## Daftar formulir

| Kode | Nama formulir | Tahap | Penerima/data khusus |
| --- | --- | --- | --- |
| B0 | Bukti Menghadiri Seminar Proposal | Proposal | Tanpa penerima khusus |
| B1 | Bukti Selesai Laporan Kerja Praktek | Proposal | Memuat data laporan KP |
| B2 | Kartu Bimbingan Tugas Akhir | Proposal dan Sidang | Satu kartu untuk tiap pembimbing, bisa diisi dari riwayat bimbingan |
| B3 | Bukti Perbaikan Laporan | Proposal dan Sidang | Pembimbing dan penguji |
| TA-01 | Daftar Hadir/Presensi | Proposal dan Sidang | Jadwal kegiatan |
| TA-02 | Penilaian Pembimbing | Proposal dan Sidang | Pembimbing |
| TA-03 | Daftar Penilaian Ujian | Proposal dan Sidang | Pembimbing dan penguji |
| TA-04 | Penilaian Ketua Sidang | Sidang Akhir | Data ketua sidang |
| TA-07 | Berita Acara Seminar/Sidang | Proposal dan Sidang | Jadwal kegiatan |
| TA-08 | Rekapitulasi Nilai Proposal/Sidang | Proposal dan Sidang | Jadwal kegiatan |
| TA-09 | Nilai Tugas Akhir 1 (Proposal) | Proposal | Memuat data Kaprodi dan penandatanganan |
| TA-10 | Nilai Tugas Akhir 2 (Sidang) | Sidang Akhir | Memuat data Kaprodi dan penandatanganan |

Jika **Pembimbing Kedua** tidak diaktifkan di profil, formulir untuk pembimbing kedua tidak dibuat. B0 dan B1 hanya tersedia untuk Proposal. TA-04 dan TA-10 hanya tersedia untuk Sidang Akhir.

## Kartu Bimbingan B2 dari riwayat

Kalau dokumen terhubung ke Cloud, HighTex otomatis mencentang **Isi dari riwayat Bimbingan** pada B2. Setiap baris mencantumkan nomor dan tanggal selesai review dalam WIB.

Klik jumlah review untuk memeriksa tanggal, bab, dan komentar per pembimbing. Jika ada review yang baru selesai, klik ikon muat ulang. Pilih **Atur tanggal** untuk membatasi periode lewat kolom **Mulai** dan **Sampai**.

- Lepas centang **Isi dari riwayat Bimbingan** untuk mencetak kartu kosong.
- Biarkan B2 tercentang agar kartunya tetap masuk ke arsip ZIP.
- Kolom bab dan komentar yang dilewati pembimbing tetap kosong dan dapat diisi manual pada lembar cetak.
- Paraf dan persetujuan selalu diisi manual.
- Kartu Proposal mengambil tahap dari pembimbing. Jika tahap belum tercatat, riwayat mengikuti tanggal seminar proposal yang diisi. Bila belum ada tanggal, tentukan rentang tanggal sendiri.
- Kartu Sidang mencakup seluruh tahap.
- Pengajuan lama tanpa identitas pembimbing ditampilkan pada lembar tersendiri. Review tanpa tanggal selesai ditandai di panel.

Dokumen lokal yang tidak terhubung ke Cloud menghasilkan kartu kosong. Detail riwayat bimbingan ada di [Bimbingan, revisi, dan perbandingan](./bimbingan.md).

## Memilih formulir dan pratinjau

Setelah memilih dokumen dan tahap, buka **Pratinjau dan unduh**.

- Semua formulir yang sesuai tahap awalnya tercentang.
- Centang judul kelompok untuk memilih seluruh kelompok atau ubah pilihan satu per satu.
- Klik nama formulir untuk melihat pratinjau A4 tanpa mengubah pilihan ZIP.
- Gunakan **Satu halaman** atau **Selebar panel** untuk menyesuaikan tampilan pratinjau.
- Pratinjau menampilkan jumlah lembar dan halaman tambahan bila isian kartu lebih panjang.

Nilai, komentar, skor, perbaikan laporan, paraf, dan tanda tangan untuk dosen tetap dibiarkan kosong atau mengikuti isian opsional yang kamu isi. Isian opsional yang kosong tetap menyediakan ruang untuk ditulis tangan.

## Mengunduh paket

Pilih **Unduh ZIP** untuk menyimpan arsip berisi PDF terpisah untuk setiap formulir terpilih, atau gunakan unduhan PDF bila hanya membutuhkan satu formulir.

Formulir ini tidak mengirim data ke server dan tidak menggantikan tanda tangan basah atau persetujuan resmi. Pastikan identitas dan data dosen sudah benar sebelum dicetak.

[Cari penyebab kartu B2 kosong atau kurang baris](../06-masalah-umum/kartu-b2-kosong.md).
