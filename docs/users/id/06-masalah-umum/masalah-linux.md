# Mengatasi masalah HighTex di Linux
<!-- order: 13 -->

Kalau AppImage tidak terbuka, cari pesan Permission denied atau libfuse.so.2. Cek juga cara pemasangan jika perintah hightex-desktop tidak ditemukan.

[Buka Pengaturan di HighTex Desktop](hightex://open/settings)

## AppImage tidak bereaksi saat diklik

Buka Terminal di folder tempat kamu menyimpan AppImage. Ketik `./` diikuti nama berkas yang kamu unduh, lalu tekan **Enter**. Kamu bisa mengetik beberapa huruf pertama dan menekan **Tab** untuk melengkapi namanya. Periksa pesan yang muncul.

| Pesan | Yang perlu kamu periksa |
| --- | --- |
| `Permission denied` | [Periksa izin menjalankan AppImage](#mengaktifkan-izin-menjalankan-appimage) di pengelola berkas. |
| `Exec format error` | Jalankan `uname -m`. Untuk `x86_64`, periksa apakah paketnya x64. Untuk `aarch64` atau `arm64`, periksa apakah paketnya ARM64. |
| `libfuse.so.2` atau `AppImages require FUSE to run` | [Periksa pustaka FUSE](#appimage-meminta-fuse) yang tersedia untuk distribusimu. |

## Mengaktifkan izin menjalankan AppImage

Klik kanan berkas HighTex dari [halaman unduhan resmi](https://hightex.jefyokta.dev/download), lalu buka **Properties → Permissions**. Centang **Allow executing file as program**, tutup jendela properti, lalu klik dua kali berkas itu.

![Rekaman layar Linux saat membuka Properties, memilih tab Permissions, dan mencentang Allow executing file as program](../images/linux-appimage-permissions.gif)

*Rekaman [dokumentasi AppImage](https://docs.appimage.org/introduction/quickstart.html) memakai berkas **Some.AppImage**. Nama pilihan izin bisa berbeda di pengelola berkas lain. [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/).*

## AppImage meminta FUSE

Kalau sistem sudah memakai FUSE 3, pertahankan paket itu. Beberapa AppImage juga memerlukan pustaka FUSE 2. Di Ubuntu 22.04, cari `libfuse2` di pengelola paket. Di Ubuntu 24.04, namanya `libfuse2t64`.

Untuk distribusi lain, cocokkan versi sistemmu dengan [petunjuk FUSE dari AppImage](https://docs.appimage.org/user-guide/troubleshooting/fuse.html). Setelah memasang pustaka yang sesuai, jalankan kembali AppImage dari Terminal dan periksa apakah pesan tadi masih muncul.

## HighTex tidak muncul di menu aplikasi

Jika kamu [mengunduh AppImage secara manual](../01-memulai/installation.md#linux-appimage), buka berkas itu langsung. Untuk menambahkan HighTex ke menu aplikasi dan mendaftarkan tautan `hightex://`, gunakan [installer satu perintah](../01-memulai/installation.md#installer-satu-perintah-macos-dan-linux).

Setelah memasang, buka **HighTex** dari menu aplikasi. Coba tombol **Buka Pengaturan di HighTex Desktop** di atas untuk [memeriksa tautan dari browser](./aplikasi-tidak-terbuka.md).

## Terminal menampilkan command not found

Installer satu perintah memasang peluncur `hightex-desktop`. Perintah `hightex` menjalankan CLI dan hanya tersedia kalau kamu ikut memasangnya. Opsi `--no-cli` melewati langkah itu.

Cek lokasi kedua perintah di Terminal.

```bash
command -v hightex-desktop
command -v hightex
```

Jika hasil pertama kosong, coba jalankan `/usr/local/bin/hightex-desktop`. Kalau aplikasi terbuka, [tambahkan folder peluncur ke PATH](../01-memulai/installation.md#lokasi-pemasangan) lalu buka Terminal baru. Jika berkas peluncur tidak ada, periksa kembali cara pemasangan dan pesan terakhir dari installer.

Jika HighTex tetap gagal dibuka, [sertakan nama distribusi, versi, hasil uname -m, dan pesan kesalahan](./melaporkan-masalah.md) saat membuat laporan. Samarkan nama pengguna dan lokasi folder pribadi.
