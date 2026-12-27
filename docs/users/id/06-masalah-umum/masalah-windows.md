# Mengatasi masalah HighTex di Windows
<!-- order: 11 -->

Cek penghalusan font jika teks PDF terpotong. Jika berkas .hightex atau tautan dari browser membuka aplikasi lain, periksa aplikasi default Windows.

[Buka Pengaturan di HighTex Desktop](hightex://open/settings)

## Teks terpotong di PDF

Kalau kalimat terlihat lengkap di editor, buka PDF dan catat halaman yang terpotong. Gunakan halaman itu untuk membandingkan hasil setelah mengubah pengaturan.

Saat HighTex bertanya **Aktifkan penghalusan font Windows?**, pilih **Aktifkan dan mulai ulang HighTex**. Perubahan ini berlaku untuk semua aplikasi di akun Windows kamu. Jika HighTex masih terbuka setelah muncul pesan **Penghalusan font aktif**, tutup dan buka kembali sebelum mengekspor.

Jika kamu melewatkan pertanyaan itu atau melihat **Status penghalusan font belum terkonfirmasi**, periksa langsung di Windows.

1. Tekan **Win + R**, ketik `SystemPropertiesPerformance.exe`, lalu tekan **Enter**.
2. Di tab **Visual Effects**, centang **Smooth edges of screen fonts** lalu klik **Apply**. Biarkan pilihan lain sesuai pengaturanmu.
3. Simpan naskah, tutup HighTex, lalu buka kembali.
4. [Ekspor PDF](../02-format-dan-referensi/ekspor-pdf.md#mengekspor-pdf) dengan nama baru. Bandingkan halaman yang tadi terpotong.

![Jendela Performance Options di Windows dengan Smooth edges of screen fonts tercentang pada baris ketiga dari bawah](../images/windows-performance-options.png)

*Di [tangkapan layar Piyush Yadav](https://stackoverflow.com/a/73546487), opsi penghalusan font ada di baris ketiga dari bawah. Gambar asli berlisensi [CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0/).*

Kalau penghalusan font sudah aktif dan hasilnya tetap sama, [laporkan masalah PDF](./melaporkan-masalah.md) dengan menyertakan nomor halaman, kategori dokumen, dan versi HighTex.

## Klik dua kali membuka aplikasi lain

1. Buka **Settings → Apps → Default apps**.
2. Cari ekstensi `.hightex`. Pilih hasilnya, lalu pilih **HighTex** jika tersedia.
3. Kembali ke File Explorer dan klik dua kali berkas tadi. Periksa judul serta bab yang terbuka.

Kalau HighTex belum muncul dalam daftar, coba buka dari menu Start. Bila aplikasinya belum terpasang, [jalankan installer Windows](../01-memulai/installation.md#windows). Untuk membawa naskah ke workspace, kamu juga bisa memilih [Dokumen lokal → Impor dari file](../01-memulai/dokumen-lokal.md#membuat-dan-mengimpor-dokumen).

## Tautan panduan tidak membuka HighTex

Windows mengatur pembuka berkas dan tautan secara terpisah. Di **Default apps**, cari protokol `hightex` tanpa titik awal. Jika tersedia, pilih HighTex untuk jenis tautan itu. Lihat [petunjuk Microsoft tentang aplikasi default](https://support.microsoft.com/en-us/windows/apps/change-default-apps-in-windows).

Kembali ke browser dan coba tombol **Buka Pengaturan di HighTex Desktop** di atas. Kalau browser tidak merespons, [periksa izin membuka aplikasi](./aplikasi-tidak-terbuka.md#aplikasi-bisa-dibuka-sendiri).
