# Mengatasi masalah HighTex di macOS
<!-- order: 12 -->

Cocokkan pesan Gatekeeper saat HighTex diblokir, cek paket untuk Apple Silicon atau Intel, dan atasi pembaruan yang meminta folder Applications.

[Buka Pengaturan di HighTex Desktop](hightex://open/settings)

## macOS memblokir HighTex saat pertama dibuka

Baca pesan lengkapnya sebelum memilih tindakan. [Apple menjelaskan perbedaan peringatan keamanan macOS](https://support.apple.com/en-us/102445).

| Pesan yang muncul | Langkah berikutnya |
| --- | --- |
| macOS meminta konfirmasi karena aplikasi berasal dari internet | Periksa nama aplikasi dan sumber unduhan. Buka hanya jika kamu memang mengunduhnya dari [situs HighTex](https://hightex.jefyokta.dev/download). |
| Pengembang tidak dapat diverifikasi atau Apple tidak dapat memeriksa aplikasi | Periksa apakah ada rilis lebih baru. Gunakan langkah **Open Anyway** di bawah hanya jika kamu yakin sumbernya tepercaya dan aplikasinya utuh. |
| Aplikasi rusak, akan membahayakan komputer, atau macOS mendeteksi malware | Hentikan pemasangan. Jangan paksa aplikasi berjalan. Catat pesan lengkap dan [laporkan masalah](./melaporkan-masalah.md) beserta nama paket yang kamu unduh. |

### Tombol Open Anyway tidak terlihat

Kalau pesan menyebut Apple tidak bisa memverifikasi aplikasi, kamu mungkin hanya melihat **Done** dan **Move to Trash**. Pilih **Done** untuk menutup pesan.

![Dialog macOS saat Apple tidak bisa memverifikasi Example App, dengan tombol Done dan Move to Trash](https://cdsassets.apple.com/live/7WUAS350/images/macos/sequoia/macos-sequoia-app-not-opened-could-not-verify-free-from-malware.png)

*Dalam [contoh dari Apple](https://support.apple.com/en-us/102445), nama aplikasinya **Example App**. Di Mac kamu, pastikan peringatan itu menyebut **HighTex**.*

Buka **System Settings → Privacy & Security**. Gulir ke bagian **Security** dan cari baris yang menyebut HighTex. Pilih **Open Anyway** hanya jika kamu yakin aplikasinya berasal dari sumber tepercaya dan berkasnya utuh.

![Panel Privacy & Security di macOS Sequoia dengan Open Anyway di sebelah kanan nama aplikasi yang diblokir](https://cdsassets.apple.com/live/7WUAS350/images/macos/sequoia/macos-sequoia-system-settings-privacy-and-security-open-app-anyway.png)

*Di [macOS Sequoia](https://support.apple.com/en-us/102445), tombol **Open Anyway** ada di bawah **Allow applications from**.*

Jika opsi itu tetap tidak ada, cek kembali jenis peringatannya. Untuk Mac yang dikelola kampus, minta pengelola perangkat memeriksa izin instalasi.

## Pembaruan meminta HighTex dipindah ke Applications

Pesan `Move HighTex to Applications before installing this update` bisa muncul saat kamu membuka aplikasi langsung dari berkas `.dmg`.

1. Simpan pekerjaan dan keluar dari HighTex dengan **⌘ Q**.
2. Buka **Finder → Applications**. Jika HighTex sudah ada, buka salinan itu. Jika belum, [seret HighTex.app dari jendela DMG ke Applications](../01-memulai/installation.md#macos-dmg) lalu buka dari sana.
3. Pilih **Pengaturan → Tentang → Cek Pembaruan**. Setelah [memasang pembaruan](../01-memulai/pengaturan.md#tentang-dan-pembaruan), periksa versi yang tampil di **Tentang**.

## Bingung memilih paket untuk Mac

Buka ** → About This Mac**. Jika bagian **Chip** menyebut Apple, cari paket ARM64. Jika **Processor** menyebut Intel, cari paket x64. [Lihat cara Apple mengenali jenis prosesor Mac](https://support.apple.com/en-us/116943).

Kalau kamu memakai [installer satu perintah](../01-memulai/installation.md#installer-satu-perintah-macos-dan-linux), installer memeriksa arsitektur perangkat sebelum mengunduh paket. Jika rilis yang cocok belum tersedia, catat jenis chip saat melaporkan masalah.
