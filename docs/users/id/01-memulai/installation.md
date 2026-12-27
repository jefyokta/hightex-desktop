# Memasang HighTex Desktop
<!-- order: 10 -->

Pilih paket untuk macOS, Windows, atau Linux. Setelah memasang HighTex Desktop, kamu bisa langsung menulis tanpa akun Cloud.

[Buka Workspace di HighTex Desktop](hightex://open/workspaces)

## Tujuan dan yang perlu disiapkan

Unduh [paket HighTex Desktop](https://hightex.jefyokta.dev/download) sesuai sistem operasi dan arsitektur perangkatmu. Pilih x64 untuk Intel atau AMD, atau ARM64 untuk Apple Silicon dan Linux ARM64.

Untuk installer satu perintah di macOS dan Linux, siapkan Terminal dan akses administrator (`sudo`). Di Windows, pastikan kamu punya izin menjalankan installer. Jika ingin memperbarui aplikasi, simpan pekerjaanmu lalu tutup HighTex terlebih dahulu.

## Pilih cara instalasi

| Sistem | Cara | Yang dipasang |
| --- | --- | --- |
| macOS dan Linux | [Installer satu perintah](#installer-satu-perintah-macos-dan-linux) | Aplikasi desktop dan `hightex-cli` |
| macOS, Windows, Linux | [Paket manual dari halaman unduhan](#manual) | Aplikasi desktop |
| macOS | [Homebrew](#homebrew-tidak-dirawat-lagi) | Aplikasi desktop (cara lama, tidak dirawat) |

Installer satu perintah belum tersedia untuk Windows. Di Windows, gunakan installer `.exe` dari halaman unduhan.

![Halaman unduhan HighTex Desktop menampilkan perintah instalasi terminal untuk macOS, tombol unduh terbaru, serta pilihan paket macOS, Windows, dan Linux](../images/instalasi-unduhan.webp)

## Installer satu perintah (macOS dan Linux)

Buka Terminal dan jalankan perintah berikut.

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
| Peluncur | Gunakan Applications | `hightex-desktop` di `/usr/local/bin` dan entri menu aplikasi |
| CLI | `/usr/local/bin/hightex` | `/usr/local/bin/hightex` |

Di macOS, installer juga menghapus atribut karantina dari aplikasi resmi agar bisa dibuka tanpa diblokir Gatekeeper.

Kalau perintah bisa dijalankan lewat lokasi lengkapnya saja, tambahkan `/usr/local/bin` ke `PATH`. Untuk Zsh, tambahkan baris berikut di `~/.zshrc`. Untuk Bash, gunakan `~/.bashrc`. Buka Terminal baru setelah menyimpan perubahan.

```bash
export PATH="/usr/local/bin:$PATH"
```

### Opsi installer

Tambahkan opsi yang kamu perlukan setelah `bash -s --`.

| Opsi | Fungsi |
| --- | --- |
| `--yes` | Lewati konfirmasi. Gunakan opsi ini jika menjalankan installer tanpa terminal interaktif. |
| `--no-cli` | Pasang aplikasi desktop saja |
| `--help` | Tampilkan bantuan installer |

Untuk melewati konfirmasi, gunakan `--yes`.

```bash
curl -fsSL https://hightex.jefyokta.dev/install.sh | bash -s -- --yes
```

Untuk memasang aplikasi desktop saja, gunakan `--no-cli`.

```bash
curl -fsSL https://hightex.jefyokta.dev/install.sh | bash -s -- --no-cli
```

### hightex-cli

`hightex-cli` tersedia untuk macOS dan Linux dan ikut terpasang oleh installer satu perintah. Pilih perintah sesuai kebutuhanmu.

| Perintah | Fungsi |
| --- | --- |
| `hightex open` | Buka HighTex Desktop |
| `hightex documents` | Tampilkan daftar dokumen HighTex |
| `hightex compile [docId] [saveTo]` | Kompilasi dokumen HighTex menjadi PDF. Tanpa `docId`, pilih dokumen dari daftar interaktif |
| `hightex update` | Periksa apakah ada versi HighTex Desktop yang lebih baru |
| `hightex upgrade` | Perbarui `hightex-cli` |
| `hightex version` | Tampilkan versi HighTex Desktop dan CLI |
| `hightex help` | Tampilkan bantuan |

Setelah pemasangan, jalankan perintah ini untuk memeriksa versi CLI dan aplikasi.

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

Kalau macOS menampilkan peringatan, [cocokkan isi pesannya sebelum membuka HighTex](../06-masalah-umum/masalah-macos.md#macos-memblokir-hightex-saat-pertama-dibuka). Jika pesan menyebut aplikasi rusak atau membahayakan komputer, hentikan pemasangan.

### Windows

1. Buka [halaman unduhan HighTex](https://hightex.jefyokta.dev/download), lalu unduh installer `.exe`.
2. Jalankan installer dan ikuti proses instalasi hingga selesai, lalu buka HighTex.
3. Saat pertama kali dibuka, HighTex mungkin meminta penghalusan font Windows diaktifkan agar isi PDF tidak terpotong. Pilih untuk mengaktifkan dan mulai ulang HighTex.

![Halaman unduhan HighTex Desktop saat dibuka di Windows dengan tombol Download versi terbaru dan paket .exe](../images/instalasi-windows.webp)

Jika pengaturan tidak berubah, [aktifkan penghalusan font secara manual dan periksa hasil ekspor](../06-masalah-umum/masalah-windows.md#teks-terpotong-di-pdf).

Untuk memperbarui, buka [Pengaturan → Tentang dan pembaruan](./pengaturan.md#tentang-dan-pembaruan), atau unduh dan jalankan installer `.exe` terbaru dari halaman unduhan.

### Linux (AppImage)

Ikuti langkah ini untuk memasang AppImage secara manual.

1. Buka [halaman unduhan HighTex](https://hightex.jefyokta.dev/download), lalu unduh paket **AppImage** dan simpan di folder yang mudah ditemukan.
2. Izinkan berkas dijalankan sebagai program. Buka properti berkas lalu aktifkan izin eksekusi, atau jalankan perintah ini dari Terminal.

   ```bash
   chmod +x HighTex-Linux-*.AppImage
   ```

3. Buka AppImage untuk memulai HighTex.

Jika AppImage gagal dibuka, [periksa izin berkas, arsitektur paket, dan pesan FUSE di Terminal](../06-masalah-umum/masalah-linux.md#appimage-tidak-bereaksi-saat-diklik).

Paket manual Linux tidak memasang entri menu aplikasi atau `hightex-cli`. Gunakan installer satu perintah bila kamu membutuhkan keduanya.

### Homebrew (tidak dirawat lagi)

Cask Homebrew HighTex tidak lagi dirawat dan bisa tertinggal dari rilis resmi. Gunakan installer satu perintah atau paket manual. Perintah lama berikut hanya untuk referensi.

```bash
brew tap jefyokta/hightex
brew trust jefyokta/hightex
brew install --cask jefyokta/hightex/hightex
```

Jika sebelumnya memasang lewat Homebrew, hapus dulu cask tersebut sebelum beralih ke installer resmi.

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

- **macOS:** hapus `/Applications/HighTex.app`. Jika memakai CLI, hapus juga `/usr/local/bin/hightex`.
- **Linux:** hapus `/usr/local/libexec/HighTex.AppImage`, `/usr/local/bin/hightex-desktop`, `/usr/local/bin/hightex`, dan `/usr/local/share/applications/hightex.desktop`.
- **Windows:** hapus HighTex lewat **Settings → Apps**.

## Jika mengalami masalah

| Gejala | Solusi |
| --- | --- |
| macOS memblokir HighTex saat pertama dibuka | [Cocokkan pesan Gatekeeper](../06-masalah-umum/masalah-macos.md#macos-memblokir-hightex-saat-pertama-dibuka). |
| Perintah `hightex` atau `hightex-desktop` tidak ditemukan | Periksa [lokasi pemasangan](#lokasi-pemasangan) dan [cara memasang peluncur Linux](../06-masalah-umum/masalah-linux.md#terminal-menampilkan-command-not-found). |
| AppImage menampilkan pesan `libfuse.so.2` | [Cari pustaka FUSE yang sesuai dengan distribusi Linux](../06-masalah-umum/masalah-linux.md#appimage-meminta-fuse). |
| Installer berhenti karena tidak ada terminal interaktif | Jalankan `sudo -v` lebih dulu, lalu jalankan ulang installer dengan `bash -s -- --yes`. |
| Teks PDF terpotong di Windows | [Periksa penghalusan font lalu ekspor ulang PDF](../06-masalah-umum/masalah-windows.md#teks-terpotong-di-pdf). |
| Paket gagal diverifikasi | Periksa koneksi lalu jalankan ulang installer. Jangan memakai paket dengan checksum yang salah. |

Desktop sudah terpasang? [Periksa cara membuka menu aplikasi dari browser](../06-masalah-umum/aplikasi-tidak-terbuka.md).
