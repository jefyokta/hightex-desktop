# Instalasi HighTex Desktop

Pasang HighTex Desktop di macOS, Windows, atau Linux sampai aplikasi siap dibuka. Installer macOS dan Linux sekaligus memasang `hightex-cli`.

Setelah terpasang, kamu bisa membuat dokumen lokal tanpa akun. Halaman ini mencakup pilihan cara instalasi, langkah manual per sistem, verifikasi setelah memasang, pembaruan, dan penanganan masalah.

## Tujuan dan yang perlu disiapkan

Setelah mengikuti panduan ini, kamu akan memiliki:

- **HighTex Desktop** yang bisa dibuka dari Applications (macOS), menu aplikasi (Linux), atau Start Menu (Windows).
- **`hightex-cli`** bila memasang lewat installer satu perintah di macOS atau Linux.

Siapkan sebelum mulai:

- Koneksi internet untuk mengunduh rilis resmi.
- Terminal dan akses administrator (`sudo`) untuk installer di macOS/Linux, atau izin menjalankan installer di Windows.
- Arsitektur perangkat: x64 (Intel/AMD) atau ARM64 (Apple Silicon/Linux ARM64). Paket manual harus sesuai arsitektur.
- Tutup HighTex yang sedang berjalan sebelum memasang pembaruan.

## Pilih cara instalasi

| Sistem | Cara | Yang dipasang |
| --- | --- | --- |
| macOS dan Linux | [Installer satu perintah](#installer-satu-perintah-macos-dan-linux) | Aplikasi desktop dan `hightex-cli` |
| macOS, Windows, Linux | [Paket manual dari halaman unduhan](#manual) | Aplikasi desktop |
| macOS | [Homebrew](#homebrew-tidak-dirawat-lagi) | Aplikasi desktop (cara lama, tidak dirawat) |

Installer satu perintah belum tersedia untuk Windows. Di Windows, gunakan installer `.exe` dari halaman unduhan.

![Halaman unduhan HighTex Desktop menampilkan perintah instalasi terminal untuk macOS, tombol unduh terbaru, serta pilihan paket macOS, Windows, dan Linux](../images/instalasi-unduhan.webp)

## Installer satu perintah (macOS dan Linux)

Jalankan perintah berikut di Terminal:

```bash
curl -fsSL https://hightex.jefyokta.dev/install.sh | bash
```

Installer akan memeriksa sistem dan arsitektur (x64 atau ARM64), mengambil rilis terbaru, memverifikasi checksum SHA-256 paket, lalu memasang aplikasi desktop dan `hightex-cli`. Kamu akan diminta konfirmasi dan akses administrator (`sudo`).

![Empat tahap installer: memeriksa sistem, mengambil rilis terbaru, memverifikasi SHA-256, dan memasang aplikasi serta hightex-cli](../images/instalasi-alur.webp)

- Tekan `Ctrl + C` kapan saja untuk membatalkan sebelum pemasangan selesai.
- Jika unduhan gagal atau checksum tidak cocok, installer berhenti tanpa mengubah pemasangan lama.
- Saat memperbarui, tutup HighTex terlebih dahulu. Installer mengganti aplikasi lama dan mempertahankan datamu.

### Lokasi pemasangan

| Komponen | macOS | Linux |
| --- | --- | --- |
| Aplikasi | `/Applications/HighTex.app` | `/usr/local/libexec/HighTex.AppImage` |
| Peluncur | — | `hightex-desktop` di `/usr/local/bin` dan entri menu aplikasi |
| CLI | `/usr/local/bin/hightex` | `/usr/local/bin/hightex` |

Di macOS, installer juga menghapus atribut karantina dari aplikasi resmi agar bisa dibuka tanpa diblokir Gatekeeper.

Di Linux, jika AppImage melaporkan `libfuse.so.2`, pasang FUSE 2 melalui package manager distribusimu. Jika perintah `hightex` atau `hightex-desktop` tidak ditemukan setelah instalasi, tambahkan `/usr/local/bin` ke `PATH` di `~/.zshrc` atau `~/.bashrc`:

```bash
export PATH="/usr/local/bin:$PATH"
```

### Opsi installer

Tambahkan opsi setelah `bash -s --`:

| Opsi | Fungsi |
| --- | --- |
| `--yes` | Lewati konfirmasi; diperlukan bila dijalankan tanpa terminal interaktif |
| `--no-cli` | Pasang aplikasi desktop saja |
| `--help` | Tampilkan bantuan installer |

Contoh menjalankan tanpa konfirmasi:

```bash
curl -fsSL https://hightex.jefyokta.dev/install.sh | bash -s -- --yes
```

Contoh memasang aplikasi desktop saja:

```bash
curl -fsSL https://hightex.jefyokta.dev/install.sh | bash -s -- --no-cli
```

### hightex-cli

`hightex-cli` tersedia untuk macOS dan Linux dan ikut terpasang oleh installer satu perintah. Perintah yang tersedia:

| Perintah | Fungsi |
| --- | --- |
| `hightex open` | Buka HighTex Desktop |
| `hightex documents` | Tampilkan daftar dokumen HighTex |
| `hightex compile [docId] [saveTo]` | Kompilasi dokumen HighTex menjadi PDF; tanpa `docId`, pilih dokumen dari daftar interaktif |
| `hightex update` | Periksa apakah ada versi HighTex Desktop yang lebih baru |
| `hightex upgrade` | Perbarui `hightex-cli` |
| `hightex version` | Tampilkan versi HighTex Desktop dan CLI |
| `hightex help` | Tampilkan bantuan |

Setelah pemasangan, periksa CLI dan versi aplikasi dengan:

```bash
hightex version
hightex help
```

### Membuka aplikasi

- **macOS:** buka dari Applications, atau jalankan `open /Applications/HighTex.app`.
- **Linux:** buka HighTex dari menu aplikasi, atau jalankan `hightex-desktop`.

## Manual

Gunakan paket manual jika kamu tidak memakai installer satu perintah, memakai Windows, atau ingin mengunduh installer langsung dari [halaman unduhan](https://hightex.jefyokta.dev/download). Paket manual hanya memasang aplikasi desktop, tanpa `hightex-cli` atau peluncur `hightex-desktop`.

### macOS (.dmg)

1. Buka [halaman unduhan HighTex](https://hightex.jefyokta.dev/download), lalu unduh paket `.dmg`.
2. Buka berkas `.dmg`, lalu seret `HighTex.app` ke folder **Applications**.
3. Buka HighTex dari Applications.

Jika macOS memblokir HighTex saat pertama kali dibuka dan menampilkan pesan yang meminta aplikasi dihapus, biasanya tidak tersedia opsi **Open Anyway** pada dialog tersebut. **Jangan hapus `HighTex.app`.** Untuk mengizinkan aplikasi:

1. Coba buka **HighTex** terlebih dahulu hingga macOS menampilkan peringatan keamanan.
2. Buka **System Settings**.
3. Pilih **Privacy & Security**.
4. Gulir ke bagian **Security**.
5. Cari catatan bahwa **HighTex diblokir karena berasal dari developer yang tidak dapat diverifikasi**.
6. Klik **Open Anyway**, lalu konfirmasi untuk membuka HighTex.

![Empat langkah mengizinkan HighTex di macOS: buka aplikasi sampai peringatan muncul, buka System Settings, cari catatan blokir, lalu klik Open Anyway](../images/instalasi-macos-keamanan.webp)

Jika cara di atas tidak berhasil, hapus atribut karantina lewat Terminal:

```bash
xattr -cr /Applications/HighTex.app
```

Sesuaikan path bila HighTex tidak berada di folder `/Applications/`.

### Windows

1. Buka [halaman unduhan HighTex](https://hightex.jefyokta.dev/download), lalu unduh installer `.exe`.
2. Jalankan installer dan ikuti proses instalasi hingga selesai, lalu buka HighTex.
3. Saat pertama kali dibuka, HighTex mungkin meminta penghalusan font Windows diaktifkan agar isi PDF tidak terpotong. Pilih untuk mengaktifkan dan mulai ulang HighTex.

![Halaman unduhan HighTex Desktop saat dibuka di Windows dengan tombol Download versi terbaru dan paket .exe](../images/instalasi-windows.webp)

Jika perlu mengatur penghalusan font secara manual, buka **Win + R**, jalankan `SystemPropertiesPerformance.exe`, centang **Smooth edges of screen fonts**, klik **Apply**, lalu mulai ulang HighTex.

Untuk memperbarui, buka [Pengaturan → Tentang dan pembaruan](./pengaturan.md#tentang-dan-pembaruan), atau unduh dan jalankan installer `.exe` terbaru dari halaman unduhan.

### Linux (AppImage)

Jika kamu tidak memakai installer satu perintah:

1. Buka [halaman unduhan HighTex](https://hightex.jefyokta.dev/download), lalu unduh paket **AppImage** dan simpan di folder yang mudah ditemukan.
2. Izinkan berkas dijalankan sebagai program. Buka properti berkas lalu aktifkan izin eksekusi, atau jalankan dari Terminal:

   ```bash
   chmod +x HighTex-Linux-*.AppImage
   ```

3. Buka AppImage untuk memulai HighTex.

Jika AppImage tidak bisa dibuka, pastikan arsitektur paket (x64 atau ARM64) sesuai dengan perangkat dan periksa izin eksekusi berkas. Jika muncul pesan tentang `libfuse.so.2`, pasang FUSE 2 melalui package manager distribusimu.

Paket manual Linux tidak memasang entri menu aplikasi atau `hightex-cli`. Gunakan installer satu perintah bila kamu membutuhkan keduanya.

### Homebrew (tidak dirawat lagi)

Cask Homebrew HighTex tidak lagi dirawat dan bisa tertinggal dari rilis resmi. Gunakan installer satu perintah atau paket manual. Perintah lama tetap disimpan untuk referensi:

```bash
brew tap jefyokta/hightex
brew trust jefyokta/hightex
brew install --cask jefyokta/hightex/hightex
```

Jika sebelumnya memasang lewat Homebrew, hapus dulu cask tersebut sebelum beralih ke installer resmi:

```bash
brew uninstall --cask hightex
```

## Setelah terpasang

1. Buka HighTex. Saat pertama membuka, kamu dapat mulai sebagai tamu atau menyiapkan workspace. Langkah berikutnya dijelaskan di [Workspace](./workspace.md) dan [Dokumen lokal](./dokumen-lokal.md).
2. Periksa versi dari [Pengaturan → Tentang dan pembaruan](./pengaturan.md#tentang-dan-pembaruan), atau jalankan `hightex version` di macOS/Linux.
3. Coba [membuat naskah pertama sampai PDF](./mulai-cepat.md).

### Memperbarui HighTex

- **macOS dan Linux:** tutup HighTex, lalu jalankan kembali perintah installer. Pemasangan lama diganti dan datamu tetap tersimpan.
- **Semua sistem:** buka [Pengaturan → Tentang dan pembaruan](./pengaturan.md#tentang-dan-pembaruan), pilih **Cek Pembaruan**, unduh pembaruan, lalu pilih **Pasang dan buka ulang**.
- **Windows:** unduh dan jalankan installer `.exe` terbaru dari halaman unduhan.
- **`hightex-cli`:** jalankan `hightex upgrade` untuk memperbarui CLI. Perintah `hightex update` hanya memeriksa apakah ada versi aplikasi yang lebih baru.

### Menghapus HighTex

Data dokumen dan pengaturan workspace tidak ikut terhapus otomatis. [Simpan salinan `.hightex`](./pindah-perangkat.md) lebih dulu bila perlu.

- **macOS:** hapus `/Applications/HighTex.app`; jika memakai CLI, hapus juga `/usr/local/bin/hightex`.
- **Linux:** hapus `/usr/local/libexec/HighTex.AppImage`, `/usr/local/bin/hightex-desktop`, `/usr/local/bin/hightex`, dan `/usr/local/share/applications/hightex.desktop`.
- **Windows:** hapus HighTex lewat **Settings → Apps**.

## Jika mengalami masalah

| Gejala | Solusi |
| --- | --- |
| macOS memblokir HighTex saat pertama dibuka | Ikuti [langkah izin macOS](#macos-dmg) atau jalankan `xattr -cr /Applications/HighTex.app`. |
| Perintah `hightex` atau `hightex-desktop` tidak ditemukan | Tambahkan `/usr/local/bin` ke `PATH` di `~/.zshrc` atau `~/.bashrc`, lalu buka terminal baru. |
| AppImage menampilkan pesan `libfuse.so.2` | Pasang FUSE 2 melalui package manager distribusimu. |
| Installer berhenti karena tidak ada terminal interaktif | Jalankan `sudo -v` lebih dulu, lalu jalankan ulang installer dengan `bash -s -- --yes`. |
| Teks PDF terpotong di Windows | Aktifkan penghalusan font sesuai [langkah Windows](#windows), lalu mulai ulang HighTex. |
| Paket gagal diverifikasi | Periksa koneksi lalu jalankan ulang installer. Jangan memakai paket dengan checksum yang salah. |
