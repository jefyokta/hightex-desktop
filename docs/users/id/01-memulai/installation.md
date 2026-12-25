# Instalasi HighTex Desktop

Pilih paket HighTex Desktop untuk macOS, Windows, atau Linux. Setelah terpasang, kamu bisa membuat dokumen lokal tanpa akun.

## Mengunduh HighTex

Buka [halaman unduhan HighTex](https://hightex.jefyokta.dev/download) dan pilih paket yang sesuai dengan sistem operasi serta arsitektur perangkatmu.

## macOS

### Opsi paling mudah + hightex-cli

```bash
curl -fsSL https://hightex.jefyokta.dev/macos/install.sh | bash
```

### Manual

Jika kamu mengunduh file `.dmg` secara langsung dan menginstalnya, macOS mungkin akan memblokir HighTex saat pertama kali dibuka dan menampilkan pesan yang meminta aplikasi untuk dihapus. Pada kondisi ini, biasanya tidak tersedia opsi **Open Anyway** pada dialog tersebut.

**Jangan hapus `HighTex.app`.**

Untuk mengizinkan aplikasi:

1. Coba buka **HighTex** terlebih dahulu hingga macOS menampilkan peringatan keamanan.
2. Buka **System Settings**.
3. Pilih **Privacy & Security**.
4. Scroll ke bagian **Security**.
5. Di sana akan muncul catatan bahwa **HighTex telah diblokir karena berasal dari developer yang tidak dapat diverifikasi**.
6. Tekan **Open Anyway**.
7. Konfirmasi untuk membuka HighTex.

Jika cara di atas tidak berhasil, kamu dapat menghapus quarantine attribute dari HighTex menggunakan Terminal:

```bash
xattr -cr /Applications/HighTex.app
```

Jika HighTex tidak berada di folder `/Applications/`, sesuaikan path dengan lokasi aplikasi, kemudian jalankan kembali perintah tersebut.

### Install via Homebrew

Cara yang lebih sederhana adalah menginstal HighTex menggunakan Homebrew:

```bash
brew tap jefyokta/hightex
brew trust jefyokta/hightex
brew install --cask jefyokta/hightex/hightex
```

## Windows

1. Unduh dan jalankan installer HighTex dari halaman unduhan.
2. Ikuti proses instalasi hingga selesai, lalu buka HighTex.

Saat pertama kali dibuka, HighTex mungkin meminta penghalusan font Windows diaktifkan agar isi PDF tidak terpotong. Pilih untuk mengaktifkan dan mulai ulang HighTex. Jika perlu mengatur manual, buka **Win + R**, jalankan `SystemPropertiesPerformance.exe`, centang **Smooth edges of screen fonts**, klik **Apply**, lalu mulai ulang HighTex.

## Linux

Jika paket **AppImage** tersedia di halaman unduhan, pilih paket tersebut dan simpan di folder yang mudah ditemukan. Buka properti berkas lalu izinkan berkas dijalankan sebagai program. Buka AppImage untuk memulai HighTex.

Jika paket tidak bisa dibuka, pastikan arsitektur paket sesuai dengan perangkat dan periksa izin eksekusi berkas.

## Setelah Terpasang

Saat pertama membuka HighTex, kamu dapat mulai sebagai tamu atau menyiapkan workspace. Langkah berikutnya dijelaskan di [Workspace](./workspace.md) dan [Dokumen lokal](./dokumen-lokal.md).

Pembaruan aplikasi dan format kategori dapat diperiksa dari halaman [Pengaturan](./pengaturan.md). Setelah itu, coba [membuat naskah pertama](./mulai-cepat.md).
