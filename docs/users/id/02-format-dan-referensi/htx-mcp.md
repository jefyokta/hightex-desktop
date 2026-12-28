# Menulis dengan HTX dan agen MCP
<!-- order: 110 -->

Ubah teks HTX menjadi sitasi atau rumus di editor. Untuk meminta bantuan agen, pilih agen dan izin di MCP, lalu hubungkan chat.

[Buka Dokumen lokal di HighTex Desktop](hightex://open/dashboard/projects/local)

Untuk [menghubungkan agen](#menghubungkan-agen-lokal) atau [memulai chat](#chat-langsung-dari-hightex), buka **MCP** dan pilih izin sesuai tugas.

- **Baca saja** cocok untuk bertanya atau meminta masukan tanpa mengubah naskah.
- **Tinjau setiap draf** meminta keputusanmu setiap kali agen selesai mengusulkan perubahan.
- **Versi kerja agen** menyimpan revisi yang lolos evaluasi ke [versi lokal](../05-versi-dan-pemulihan/versi-lokal.md). Gunakan ini untuk tugas lintas bab.

## Mulai dengan VS Code dan Copilot

1. Di editor HighTex, pilih **MCP → VS Code · Copilot → Mulai koneksi**. Untuk mencoba, biarkan izin **Baca saja**.
2. Jika baru pertama kali, pilih **Salin konfigurasi** dan gabungkan entri `hightex` ke `mcpServers` di `~/.copilot/mcp-config.json`. Pertahankan entri lain. Hapus header `Authorization` lama dari entri HighTex. Jika sudah sesuai, pilih **Sudah diatur**.
3. Buka Copilot, pilih `hightex`, lalu **Sign in**. Kembali ke HighTex. Periksa nama klien, alamat, dokumen dan izin sebelum menyetujui. Minta Copilot memanggil `get_document` untuk mengecek bab aktif.
4. Saat **Terhubung**, pilih **Buka chat**. Jika agen belum menunggu pesan, ikuti [langkah chat MCP](#chat-mcp-dengan-agen-yang-sudah-terhubung).

HighTex mengingat pilihan agen per ruang kerja. Selama alamat dan konfigurasi tetap sama, kamu bisa langsung masuk lagi pada sesi berikutnya. Jika alamat berubah, buka **Bantuan koneksi → Atur ulang koneksi**. Untuk klien lama, **Salin token** ada di bantuan koneksi. Setelah token manual diterbitkan, hentikan sesi lalu mulai lagi untuk masuk lewat OAuth.

## Menyiapkan akses MCP

Buka [Pengaturan](hightex://open/settings) → **MCP**. Pilihan awal **Perangkat ini** dan **Baca saja** cocok untuk menguji koneksi. Pengaturan berlaku per ruang kerja. Kamu bisa memakai ruang kerja lokal tanpa akun Cloud.

1. Di ruang kerja lokal, pilih **Buat kata sandi MCP**. Masukkan minimal delapan karakter. Simpan kode pemulihan di tempat aman di luar komputer. HighTex hanya menampilkannya sekali.
2. Di ruang kerja Cloud, gunakan kata sandi akun HighTex yang sedang aktif. Masukkan kata sandi hanya di HighTex Desktop. Jangan mengirimkannya ke klien agen.
3. Untuk menggunakan Touch ID, Windows Hello atau autentikasi sistem Linux, pilih **Aktifkan verifikasi perangkat**. Konfirmasi kata sandi lalu ikuti permintaan sistem. Ruang kerja Cloud memerlukan koneksi ke server saat mengaktifkannya. Bila perangkat tidak mendukung fitur ini, gunakan kata sandi.
4. Buka dokumen, pilih **MCP**, pilih agen, periksa **Izin** lalu klik **Mulai koneksi**. Jika diminta membuat kata sandi, simpan kode pemulihan untuk melanjutkan. Alamat dan kode QR LAN ada di **Bantuan koneksi**. Klien lama memakai [token manual](#menghubungkan-agen-lokal). Untuk [ACP lokal](#acp-lokal-untuk-memulai-percakapan-dari-hightex), langsung buka chat tanpa menyalin token.

Jika lupa kata sandi lokal, pilih **Atur ulang dengan kode pemulihan**. Masukkan kode sekali pakai lalu buat kata sandi baru. Simpan kode pengganti. Mengubah atau memulihkan kata sandi mencabut sesi dan menonaktifkan verifikasi perangkat sampai kamu mengaktifkannya kembali.

HighTex menyimpan pengaturan, riwayat, dan data keamanan MCP di `~/.hightex/mcp/<id-ruang-kerja>/`. Token sesi hanya ada di memori. Jangan membagikan folder ini kepada agen.

Untuk Windows Hello, HighTex memerlukan [Windows build 22000 atau lebih baru](https://learn.microsoft.com/en-us/windows/win32/api/userconsentverifierinterop/nf-userconsentverifierinterop-iuserconsentverifierinterop-requestverificationforwindowasync). Di Linux, administrator perlu memasang kebijakan Polkit `com.hightex.mcp.policy` agar opsi verifikasi perangkat tersedia.

### Masuk dengan URL di perangkat ini

Gunakan `http://127.0.0.1:23121/mcp` setelah mengaktifkan MCP. Di klien yang mendukung OAuth, pilih **Sign in** atau **Masuk**. Periksa permintaan di HighTex dan verifikasi identitas. HighTex mengingat registrasi publik klien. Sesi baru tetap memerlukan persetujuan. Jika sudah memilih **Salin token**, hentikan dan aktifkan kembali MCP sebelum memulai OAuth.

### Menghubungkan agen lewat HTTPS

Untuk OAuth di LAN, aktifkan HTTPS. Di perangkat ini HTTPS bersifat opsional. Gunakan klien yang mendukung registrasi dinamis dan PKCE S256. Alamat lokal bawaan untuk HTTPS ialah `https://localhost:23122/mcp`.

1. Simpan pengaturan koneksi. Buka kembali dokumen lalu aktifkan server. HighTex membuat sertifikat saat HTTPS pertama kali dipakai. Untuk membuatnya lebih awal, pilih **Buat sertifikat** setelah menyimpan alamat.
2. Pilih **Ekspor sertifikat publik**. Salin berkas ke perangkat agen melalui jalur tepercaya. Cocokkan sidik jari SHA-256 dengan nilai di HighTex. Tambahkan sertifikat penerbit ke daftar yang dipercaya klien dan browser yang membuka halaman izin. Gunakan penyimpanan khusus klien jika tersedia. Jangan menonaktifkan pemeriksaan TLS.
3. Masukkan URL MCP di klien. Saat browser membuka permintaan izin, periksa IP, tujuan pengalihan, dokumen dan izin di HighTex. Nama agen dan OS berasal dari klien. Tolak permintaan yang tidak kamu mulai.
4. Pilih izin dan verifikasi identitas di HighTex. Permintaan berlaku dua menit. Untuk **Versi kerja agen**, tunggu sampai jendela salinan terbuka. Tinjau revisi di salinan sebelum menggabungkannya ke naskah utama.

Jika institusi menyediakan sertifikat, hentikan server lalu pilih **Impor sertifikat dan kunci**. Pilih sertifikat PEM lebih dahulu, lalu kunci privat PEM yang sesuai. Nama alternatif sertifikat (SAN) harus mencakup `localhost` atau alamat IP yang dipilih. Ikuti petunjuk institusi untuk memercayai penerbitnya. Simpan kunci privat di perangkat HighTex saja. Setelah mengganti sertifikat, periksa kembali masa berlaku dan sidik jari.

### Menggunakan LAN privat

Pilih nama antarmuka dan IP privat di **Pengaturan → MCP → Koneksi**. Cocokkan dengan alamat perangkat HighTex. Pastikan kedua perangkat ada di jaringan yang sama. Gunakan URL yang ditampilkan, misalnya `https://192.168.1.12:23122/mcp`. Kode QR hanya memuat URL. Jangan membuka port ke internet atau mengaktifkan penerusan port pada router.

HTTPS LAN aktif secara bawaan. Jika kamu sengaja menonaktifkannya, siapa pun yang menyadap lalu lintas dapat membaca token dan naskah. Gunakan HTTP hanya di jaringan privat yang kamu percaya. HighTex menandai koneksi tanpa enkripsi. Token manual LAN HTTP berlaku paling lama 15 menit. Mulai sesi baru untuk mendapatkan token baru.

Jika IP berubah, akses berhenti. Muat ulang daftar alamat, pilih antarmuka, simpan lagi dan periksa SAN sertifikat. Jika alamat baru belum tercantum, buat atau impor sertifikat baru lalu perbarui kepercayaan di perangkat agen.

### Sesi dan pemecahan masalah

Satu agen dapat memakai satu dokumen. Berpindah bab mempertahankan akses. Untuk **Ganti agen atau izin**, terima atau tolak draf yang tertunda, hentikan sesi lama, lalu mulai dan verifikasi sesi baru. Klien dengan token aktif bisa menyambung kembali dari alamat yang sama. Batas bawaan ialah 30 menit tanpa aktivitas dan 8 jam per sesi.

Untuk segera memutus akses, pilih **Cabut sekarang** di Pengaturan atau **Hentikan MCP** di editor. HighTex membuang draf sementara. Perubahan yang sudah diterima atau tersimpan dalam versi kerja tetap ada. Menutup dokumen, berpindah ruang kerja, keluar dari akun Cloud atau memulai ulang aplikasi juga mengakhiri akses. **Riwayat akses** memuat hingga 100 peristiwa selama 30 hari. Pilih **Hapus riwayat** untuk menghapusnya lebih awal.

- Bila port dipakai, pilih dua port berbeda, simpan dan perbarui URL klien.
- Bila server Cloud lama belum mendukung konfirmasi kata sandi, minta administrator memperbaruinya. Saat luring, gunakan verifikasi perangkat yang sudah diaktifkan atau tunggu koneksi pulih.
- Bila klien menolak sertifikat, cek tanggal perangkat, masa berlaku, nama host atau IP dan kepercayaan penerbit di klien. Untuk pesan penyimpanan kunci tidak tersedia, buka kunci penyimpanan sistem.

## Mengubah judul dan kata kunci

Agen dapat membaca judul utama, judul bahasa Inggris, dan dua daftar kata kunci. Untuk mengubahnya, gunakan **Tinjau setiap draf** atau **Versi kerja agen**. Contoh permintaan yang bisa kamu kirim ialah “Ubah judul bahasa Inggris dan tambahkan *pathfinding* ke kata kunci bahasa Inggris. Pertahankan kata kunci lainnya.”

Dalam mode tinjauan, panel **Judul dan kata kunci** menampilkan nilai lama dan usulan penggantinya. Pilih **Terima** atau **Tolak**. Dalam mode versi kerja, perubahan tersimpan di versi kerja dan bisa dibandingkan sebelum digabungkan. Jika sedang mengedit pengaturan dokumen, simpan atau batalkan perubahan itu dahulu agar agen membaca nilai terbaru.

HighTex menampilkan kata kunci dari detail dokumen. Tiap bahasa dapat memuat hingga lima istilah. Bila abstrak lama memuat baris kata kunci yang diketik manual, minta agen memindahkannya ke detail dokumen, memeriksa hasil simpan, lalu menghapus baris ganda dari isi abstrak.

## Merevisi beberapa bab

Agen membaca fungsi bab berdasarkan judul dan kategori aktif, serta rentang isi tiap subbab. Kamu bisa membatasi revisi, misalnya “Perbaiki rumusan masalah agar sesuai dengan tujuan. Jangan ubah latar belakang.” Panduan ini membantu agen menentukan tempat penulisan. Periksa kembali kesesuaian isi dengan pedoman program studi saat meninjau draf.

1. Dari naskah utama, pilih **MCP → Izin → Versi kerja agen**. Periksa nama salinan lalu pilih **Buat dan buka versi kerja**.
2. Di jendela salinan, buka **MCP**, periksa kembali nama versi dan pilih **Mulai koneksi**. Kamu juga bisa melanjutkan versi lokal yang sudah ada. Hentikan sesi sebelumnya jika masih aktif.
3. [Hubungkan agen](#menghubungkan-agen-lokal). Salin panduan di tab **Prompt agen** dan beri tugas yang spesifik, misalnya menyamakan istilah di bab metode dan hasil.
4. Buka tab **Revisi** di panel MCP atau chat untuk melihat draf tersimpan dan peringatan per bab. Pilih **Tinjau perubahan** untuk menjeda penulisan. Agen juga bisa meminta tinjauan.
5. [Bandingkan kedua versi](../05-versi-dan-pemulihan/membandingkan-versi.md). Jika sudah sesuai, tutup jendela naskah utama dan konfirmasi penggabungan seluruh versi dari jendela salinan.

### Melanjutkan revisi setelah meninjau

Saat **Penulisan dijeda** terlihat, agen tetap bisa membaca naskah. Menutup perbandingan mempertahankan jeda.

- Untuk meminta koreksi di chat HighTex, ketik pesan lalu pilih **Lanjutkan & kirim** atau tekan **Enter**. Agen bisa menulis lagi di versi kerja.
- Untuk bertanya sambil mempertahankan jeda, pilih **Tanya saja**.
- Jika kamu menggunakan chat di luar HighTex, pilih **Lanjutkan revisi** di jendela perbandingan atau tab **Revisi** sebelum mengirim perintah berikutnya.

Jika kamu mengubah naskah utama setelah membuat salinan, HighTex akan menolak penggabungan. Kedua versi tetap tersedia. Menghentikan MCP membuang draf yang masih berjalan dan mempertahankan revisi yang sudah tersimpan.

## Mengubah teks pilihan menjadi elemen editor

**Evaluasi HTX** bisa dipakai saat MCP mati.

1. Pastikan sumber sudah ada di [pustaka referensi](./citation.md). Ganti `knuth2025` dengan kunci sumbermu.
2. Ketik `Menurut @cite(knuth2025), algoritma ini efisien.`
3. Pilih hanya `@cite(knuth2025)`. Klik kanan dan pilih **Evaluasi HTX** atau gunakan tombol kode di menu pilihan teks.
4. Periksa sitasi yang muncul di tengah kalimat. Pakai Undo sekali untuk kembali ke teks awal.

Untuk blok seperti persamaan, pilih seluruh paragraf teks biasa termasuk isi baris berikutnya. Pertahankan dua spasi di awal baris rumus.

```md
@equation(id=energi)
  E = mc^2
```

Kalau sintaks atau kunci salah, perbaiki teks lalu evaluasi lagi. Elemen yang sudah dirender dan potongan kode tidak dapat dievaluasi sebagai teks biasa.

## Chat langsung dari HighTex

### Menambahkan seleksi ke chat

Setelah agen terhubung, pilih teks atau elemen di editor. Klik kanan lalu pilih **Tambahkan ke chat**, gunakan ikon penjepit kertas, atau tekan **⌘ Shift Enter** di Mac dan **Ctrl Shift Enter** di Windows atau Linux. Klik nama lampiran untuk memeriksanya. Pilih **Lepas lampiran** untuk membatalkan.

Tulis instruksi lalu pilih **Kirim**. Agen menerima akses ke salinan pilihan melalui chat HighTex. Di Copilot, agen harus sedang menunggu pesan dengan `wait_for_message`. Lampiran tidak muncul otomatis di kolom chat VS Code. Perpindahan kursor tidak mengubah lampiran. Jika isi bab berubah, pilih ulang bagian yang ingin dikirim. Untuk bagian yang terlalu panjang, kirim dalam beberapa pesan.

HighTex menyimpan hingga 20 lampiran terkirim terakhir di memori sesi. Izin baca dokumen tetap berlaku untuk bab yang dapat diakses agen. Untuk mengusulkan perubahan pada seleksi, agen memerlukan izin menulis. Kamu tetap meninjau draf interaktif atau menggabungkan versi kerja sendiri.

Agen bisa menawarkan sorotan sementara atau meminta klarifikasi. Pilih **Lihat di dokumen** untuk berpindah ke bagian yang dimaksud. Jangan masukkan kata sandi atau token dalam jawaban. Komentar yang kamu setujui berlaku selama sesi. Salinan pemulihan versi kerja hanya dibuat setelah kamu menyetujui permintaan.

### Bertanya langsung dari seleksi

Saat agen terhubung, blok teks lalu tekan **⌘ I** di Mac atau **Ctrl I** di Windows dan Linux. Kamu juga bisa memilih **Tanya agen tentang seleksi** di menu klik kanan atau ikon percakapan di bilah seleksi. Tulis pertanyaan dan tekan **Enter** atau pilih **Perbaiki bahasa**, **Parafrase**, **Ringkas**, atau **Periksa argumentasi**. Tekan **Esc** untuk menutupnya.

Saat agen siap menerima pesan dan kolom chat kosong, memilih aksi cepat langsung mengirim instruksi beserta seleksi. Kalau agen belum menunggu, ada pesan yang sedang ditulis, atau penulisan sedang dijeda, periksa pesan di chat sebelum mengirimnya. Jika ada lampiran sebelumnya, kirim atau lepas dahulu. Dalam mode baca saja, agen bisa menyarankan perbaikan lewat chat.

Ketika ada seleksi dan agen terhubung, gunakan tombol *miring* di toolbar untuk memiringkan teks. Di luar kondisi tersebut, pintasan miring tetap berfungsi seperti biasa.

### Memilih konteks dengan @

Di chat HighTex, ketik **@** lalu cari bab, judul subbab, nomor tabel atau keterangan tabel. Jika pesan sudah ditulis, klik tombol **@** di bawah pesan untuk mencari konteks di kolom terpisah. Tekan **Esc** untuk menutup pencarian tanpa mengubah pesan. Pilih hasil dengan panah dan **Enter**, atau klik namanya. Pilih **Referensi** untuk mengarahkan agen ke sumber yang tersedia. Pilih **Seleksi** untuk melampirkan bagian yang sedang dipilih di editor.

Kamu bisa menyertakan hingga delapan tautan konteks dan satu seleksi per pesan. Klik tanda silang pada tautan untuk melepasnya. Jika isi bab berubah, periksa bagian itu dan pilih ulang. Contohnya, pilih **@Bab 1** dan **@Bab 2**, lalu tulis “Periksa apakah tinjauan pustaka menjawab masalah penelitian yang saya rumuskan.”

### Komentar, pemeriksaan, dan preferensi

Klik **…** di bagian atas chat saat agen terhubung.

- **Komentar agen** menampilkan komentar yang kamu setujui selama sesi. Klik lokasi untuk melihat bagian terkait. Pilih **Balas** untuk menambahkan tanggapan yang dapat dibaca agen saat memeriksa komentar. **Minta perbaikan** menyiapkan pesan beserta tautan komentar untuk kamu tinjau dan kirim. Pilih **Selesai** untuk menutup pembahasan.
- **Pemeriksaan dokumen** memeriksa bab yang bisa diedit secara lokal. Buka kelompok temuan untuk melihat sitasi dan rujukan yang hilang, teks berulang, variasi kapitalisasi, format, serta hasil pemindai. Klik temuan yang memiliki lokasi untuk menyorot bagiannya. Gunakan **Periksa lagi** setelah mengedit. Perbedaan kapitalisasi dan pengulangan bisa disengaja.
- **Preferensi penulisan** menyimpan arahanmu untuk dokumen ini, misalnya gaya bahasa, istilah baku, atau aturan kampus. HighTex menyimpan hingga 4.000 karakter di `~/.hightex/mcp/<id-ruang-kerja>/`. Agen yang kamu izinkan pada dokumen ini bisa membacanya dan menerima preferensi bersama pesan chat. Hindari data rahasia. **Hapus preferensi** menghentikan penyertaan pada pesan berikutnya. Agen mungkin sudah menyimpan pesan terdahulu.

### Chat MCP dengan agen yang sudah terhubung

Pakai **Chat MCP** untuk melanjutkan percakapan di klien yang mendukung MCP lewat Streamable HTTP dan bisa menunggu hasil pemanggilan alat. Kamu bisa langsung memakai koneksi MCP yang sudah aktif tanpa mengisi lokasi program ACP.

1. [Hubungkan agen ke HighTex](#menghubungkan-agen-lokal). Berikan token hanya kepada klien yang kamu percaya. Nama agen di panel diisi oleh klien sendiri.
2. Klik ikon **Chat agen** di samping MCP, pilih **Chat MCP**, lalu klik **Salin prompt chat**. Tempel di percakapan agen tujuan. Izinkan pemanggilan `wait_for_message` jika diminta.
3. Sambil menunggu, ketik pesan di HighTex. Saat muncul **Siap menerima pesan**, periksa nama agen lalu tekan **Kirim** atau Enter. Gunakan Shift+Enter untuk baris baru.
4. Baca balasan di panel. Untuk melanjutkan, tunggu agen siap lagi. Kalau waktu habis atau agen berhenti menunggu, tempel ulang prompt di percakapan yang sama. Teks yang belum kamu kirim tetap ada selama sesi HighTex aktif.

Setelah kamu mengirim pesan, panel menampilkan **Menunggu balasan**. **Aktivitas terakhir MCP** menunjukkan alat terakhir yang dipanggil melalui koneksi MCP eksternal selama giliran ini. Jangan membagikan token ke lebih dari satu klien. **Sedang mengetik** muncul ketika balasan masuk bertahap. Kalau agen mengirim jawaban sekaligus, panel langsung menampilkan hasilnya.

HighTex melayani satu giliran pada satu waktu. Secara bawaan agen menunggu pesan selama 45 detik. HighTex hanya mengirim pesan saat agen menunggu. **Batalkan** mengakhiri waktu tunggu itu. Setelah mengirim pesan, kamu bisa memilih **Berhenti menunggu balasan** untuk menolak balasan berikutnya pada giliran tersebut. Agen eksternal bisa tetap bekerja. Tinjau atau batalkan draf di panel draf.

Riwayat Chat MCP terpisah dari ACP lokal. HighTex menyimpannya di memori selama sesi dokumen aktif, termasuk saat panel ditutup atau kamu berpindah bab. Menghentikan MCP atau menutup dokumen mengakhiri sesi. Klien agen dapat menyimpan riwayatnya sendiri.

### ACP lokal untuk memulai percakapan dari HighTex

Gunakan agen lokal yang mendukung ACP v1 lewat stdio dan server MCP lewat HTTP. ACP mengelola percakapan. MCP memberi agen akses ke alat baca dan penulisan HighTex.

1. Pasang agen tepercaya dan masuk ke akunmu lewat CLI agen. Buka bab yang bisa diedit, lalu pilih **MCP → ACP lokal → Mulai koneksi**.
2. Klik ikon **Chat agen** di samping MCP dan pilih **ACP lokal**. Isi nama agen, lokasi lengkap program, dan argumen yang diperlukan, satu per baris. Contohnya, untuk [OpenCode](https://opencode.ai/docs/cli/acp/) di macOS atau Linux, gunakan hasil `command -v opencode` sebagai lokasi program dan tulis `acp` di kolom argumen.
3. Klik **Hubungkan agen**. Periksa program dan argumen sebelum mengizinkan proses berjalan. HighTex memberikan token MCP khusus untuk sesi ini secara otomatis. Jangan masukkan kata sandi atau token di kolom argumen.
4. Coba kirim “Baca panduan penulisan HighTex dan sebutkan bab aktif tanpa mengubahnya.” Lanjutkan dengan permintaan spesifik. Tekan Enter untuk mengirim atau Shift+Enter untuk baris baru.
5. Klik **Lihat perubahan** untuk menuju draf di halaman. Setelah meninjau, lanjutkan chat dengan instruksi berikutnya. HighTex menyertakan hasil keputusan terakhir pada pesan berikutnya.

Menutup panel atau berpindah bab dalam dokumen yang sama mempertahankan percakapan. **Hentikan jawaban** menghentikan giliran agen. Draf yang sudah muncul bisa dibatalkan lewat panel draf. Gunakan **Chat baru** untuk memulai percakapan baru atau **Putuskan** untuk menutup koneksi agen. Menghentikan MCP atau menutup dokumen mengakhiri sesi.

> Program agen berjalan dengan hak akses akun lokalmu. Periksa permintaan izin yang muncul. HighTex menyimpan percakapan di memori selama sesi aktif. Agen dapat menyimpan riwayat sendiri atau mengirim isi naskah ke penyedia model.

## Menghubungkan agen lokal

Pasang dan masuk ke klien yang ingin kamu pakai di komputer yang menjalankan HighTex Desktop. Pilih nama aplikasi yang membuka koneksi MCP. Misalnya, jika kamu memakai model Claude lewat GitHub Copilot CLI, pilih **GitHub Copilot CLI**.

1. Buka bab yang bisa diedit. Klik **MCP**, pilih agen dan izin, lalu klik **Mulai koneksi**. Tunggu status **Menunggu agen**. Satu sesi memberi akses ke satu dokumen.
2. Pilih klien di **Pengaturan → MCP → Panduan → Koneksi**. Klik judul langkah berikon panah untuk memeriksa perintah atau JSON sebelum menyalinnya. Biarkan opsi token manual kosong untuk OAuth.
3. Untuk klien CLI, klik **Salin** di baris **Daftarkan sekali** lalu jalankan di terminal satu kali. Jika `hightex` sudah terdaftar dengan URL dan pengaturan token yang sama, langsung lanjut ke langkah berikutnya. Pengguna VS Code dan Cursor bisa mengikuti [panduan JSON](#vs-code-dan-cursor).
4. Pilih **Masuk** di klien lalu setujui permintaan di HighTex. Untuk klien lama, centang **Gunakan token manual untuk klien lama** sejak langkah 2, pilih jenis terminal, kemudian klik **Salin** di baris **Buka sesi** dan jalankan di terminal. Tunggu sampai muncul `HighTex token`. Di popup MCP editor, klik **Salin token**, verifikasi identitas, tempel di terminal, lalu tekan Enter. Input disembunyikan sehingga layar bisa terlihat kosong saat kamu menempelkan token.
5. Buka tab **Prompt agen** dan klik **Salin** di bagian **Uji koneksi**. Tempel prompt di percakapan agen. Periksa apakah bab aktif dan jumlah bab cocok dengan dokumen yang terbuka.

Token dimasukkan terpisah agar nilainya tidak ikut tersimpan di riwayat perintah terminal atau di JSON yang kamu salin. Gunakan **Salin token** hanya saat klien memintanya.

> Klien dengan token bisa membaca seluruh bab yang dapat diedit serta referensi yang dipakai. Klien AI mungkin mengirim isi dokumen ke penyedianya. Pakai klien dan folder proyek yang kamu percaya. Jangan tempel token ke percakapan, tangkapan layar, atau file proyek. Perintah pendaftaran hanya menyimpan nama variabel. Perintah pembuka meneruskan token ke klien dan proses turunannya.

### Perintah pendaftaran CLI dengan token manual

Panel HighTex menggunakan alamat server yang sedang aktif. Contoh di bawah memakai alamat bawaan. Pertahankan tanda petik tunggal supaya shell meneruskan nama variabel ke konfigurasi klien.

#### Codex CLI

[Codex](https://developers.openai.com/codex/mcp/) menyimpan alamat dan nama variabel Bearer di konfigurasi pengguna.

```sh
codex mcp add hightex --url http://127.0.0.1:23121/mcp --bearer-token-env-var HIGHTEX_MCP_TOKEN
```

#### Claude Code

Jalankan di folder proyek yang akan dipakai. Opsi `--scope local` pada [Claude Code](https://code.claude.com/docs/en/mcp) membatasi konfigurasi ke proyek tersebut untuk pengguna saat ini. Jika pindah proyek, daftarkan di folder baru.

```sh
claude mcp add --transport http --scope local hightex http://127.0.0.1:23121/mcp --header 'Authorization: Bearer ${HIGHTEX_MCP_TOKEN}'
```

#### Gemini CLI

[Gemini CLI](https://geminicli.com/docs/tools/mcp-server/) mendukung HTTP dan header khusus. `--scope user` menyimpan pengaturan di konfigurasi pengguna. [Gemini membaca variabel saat memuat pengaturan](https://geminicli.com/docs/reference/configuration/).

```sh
gemini mcp add --scope user --transport http --header 'Authorization: Bearer ${HIGHTEX_MCP_TOKEN}' hightex http://127.0.0.1:23121/mcp
```

#### GitHub Copilot CLI

[GitHub Copilot CLI](https://docs.github.com/en/copilot/how-tos/copilot-cli/customize-copilot/add-mcp-servers) dan Copilot Global di VS Code bisa memakai file pengguna yang sama. Jika `hightex` sudah ada di `~/.copilot/mcp-config.json`, periksa entri itu sebelum mendaftarkannya lagi.

```sh
copilot mcp add --transport http --header 'Authorization: Bearer ${HIGHTEX_MCP_TOKEN}' hightex http://127.0.0.1:23121/mcp
```

#### OpenCode

[OpenCode](https://opencode.ai/docs/mcp-servers/) memakai bentuk `{env:NAMA}` untuk variabel. Opsi `--global` mendaftarkan server untuk pengguna saat ini.

```sh
opencode mcp add hightex --global --url http://127.0.0.1:23121/mcp --header 'Authorization=Bearer {env:HIGHTEX_MCP_TOKEN}'
```

### Membuka sesi baru

Jalankan kembali perintah dari baris **Buka sesi** setiap kali server HighTex menghasilkan token baru. Tutup sesi klien lama dahulu. Contoh berikut membuka Codex CLI. Panel menyesuaikan nama program untuk setiap klien.

**Bash atau Zsh**

```sh
(printf 'HighTex token: ' && IFS= read -rs HIGHTEX_MCP_TOKEN && printf '\n' && [ -n "$HIGHTEX_MCP_TOKEN" ] && export HIGHTEX_MCP_TOKEN && codex)
```

**PowerShell**

```powershell
& {
  $old = $env:HIGHTEX_MCP_TOKEN
  try {
    $env:HIGHTEX_MCP_TOKEN = [System.Net.NetworkCredential]::new('', (Read-Host 'HighTex token' -AsSecureString)).Password
    if ($env:HIGHTEX_MCP_TOKEN) { codex }
  } finally {
    $env:HIGHTEX_MCP_TOKEN = $old
  }
}
```

### VS Code dan Cursor

Kedua editor menyediakan pengaturan JSON. Jika file sudah berisi server lain, gabungkan entri `hightex` ke objek yang sesuai dan pertahankan entri lain.

#### VS Code · Copilot

Pilih **VS Code · Copilot** di HighTex untuk [konfigurasi Copilot Global](https://code.visualstudio.com/docs/agents/reference/mcp-configuration). Buka `~/.copilot/mcp-config.json` atau `$COPILOT_HOME/mcp-config.json` jika kamu mengatur `COPILOT_HOME`. Pilih **Salin konfigurasi** di editor. Jika `mcpServers` sudah ada, gabungkan hanya entri `hightex` di dalamnya. Jika entri itu sudah ada, perbarui isinya.

```json
{
  "mcpServers": {
    "hightex": {
      "type": "http",
      "url": "http://127.0.0.1:23121/mcp",
      "tools": ["*"]
    }
  }
}
```

Hapus header `Authorization` lama dari entri `hightex`. Simpan file, lalu buka sesi Copilot baru agar konfigurasi dibaca ulang. Bila perlu, jalankan **Developer: Reload Window** di VS Code.

1. Aktifkan MCP pada dokumen HighTex. Tunggu sampai muncul **Menunggu agen**. Lewati **Salin token**.
2. Di sesi Copilot, hubungkan server `hightex`. Pilih **Sign in** saat diminta. Tunggu browser membuka halaman otorisasi.
3. Kembali ke HighTex, periksa dokumen dan izin, lalu verifikasi identitas. Tunggu hingga status berubah menjadi **Terhubung**.
4. Gunakan **Prompt agen → Uji koneksi**. Jika sesi berakhir, masuk lagi dari Copilot dengan konfigurasi yang sama.

Untuk klien lama, pilih token manual di panduan. Gunakan JSON dari opsi itu lalu tutup VS Code sepenuhnya dan jalankan perintah **Buka sesi** dari terminal terpisah. Saat diminta, tempel token di terminal. Jangan menyimpannya di JSON.

#### VS Code · Local (legacy)

Jika masih memakai mode Local lama dengan file profil `mcp.json` atau `.vscode/mcp.json`, pilih **VS Code · Local (legacy)**. Jalankan **MCP: Open User Configuration** untuk file profil. Gabungkan `servers.hightex` dari **Salin** di baris **Atur MCP**, lalu masuk lewat OAuth. Khusus token manual, sertakan entri `inputs` dan tempel token saat VS Code memintanya. Perbarui input tersimpan setiap kali token berganti. Format ini khusus untuk [konfigurasi yang dikelola editor](https://code.visualstudio.com/docs/agents/reference/mcp-configuration#_editormanaged-configuration-for-local-harness-compatibility).

#### Cursor

Pilih **Salin** di baris **Atur MCP**. Tambahkan server ke [konfigurasi MCP](https://cursor.com/docs/context/mcp) di `~/.cursor/mcp.json` atau `.cursor/mcp.json` milik proyek.

```json
{
  "mcpServers": {
    "hightex": {
      "url": "http://127.0.0.1:23121/mcp",
      "headers": { "Authorization": "Bearer ${env:HIGHTEX_MCP_TOKEN}" }
    }
  }
}
```

Tutup semua jendela dan keluar sepenuhnya dari Cursor. Di terminal, buka folder proyek lalu jalankan perintah dari baris **Buka sesi** dari panel HighTex. Perintah ini memanggil `cursor .`. Pastikan perintah `cursor` tersedia di terminal agar editor menerima variabel sesi baru.

### Klien lain

Gunakan klien lokal yang mendukung **Streamable HTTP** dan header Bearer. Buka **Bantuan koneksi** untuk menyalin alamat server. Alamat bawaannya `http://127.0.0.1:23121/mcp`. Untuk kolom token Bearer, tempel nilai dari **Salin token**. Jika klien meminta pasangan nama dan nilai header, gunakan nama `Authorization` dengan nilai `Bearer <token>`. Ganti `<token>` dengan token sesi. Alamat loopback hanya menjangkau mesin tempat klien berjalan.

### Uji koneksi dan penulisan

Gunakan prompt ini untuk memeriksa akses baca terlebih dahulu.

> Gunakan server MCP hightex untuk memanggil get_document. Sebutkan bab aktif dan jumlah bab tanpa mengubah dokumen.

Setelah hasilnya sesuai, coba permintaan berikut.

> Panggil get_writing_guide dan baca bab aktif. Usulkan satu paragraf penutup yang menjawab tujuan bab berdasarkan hasil yang dilaporkan. Kirim bertahap dengan append_draft, jalankan evaluate_draft, lalu tunggu persetujuanku.

### Panduan menulis untuk agen

Saat klien terhubung, HighTex meminta agen membaca panduan sebelum menulis. Jika klien melewatkan instruksi awal, buka **Pengaturan → MCP → Panduan → Prompt agen** dan klik **Salin** di bagian **Panduan menulis untuk agen**. Tempel di chat agen, lalu tambahkan tugasmu. Instruksi ini tidak menyertakan token.

- Jika klien menyediakan daftar prompt MCP, pilih `academic_writing`. Isi `task` dengan bagian yang dituju, perubahan yang kamu mau, dan batasannya.
- Jika klien hanya menyediakan alat, minta agen memanggil `get_writing_guide` sekali. Alat ini mengembalikan panduan beserta sintaks HTX tanpa membaca atau mengubah naskah.
- Klien yang mendukung resource MCP juga bisa membaca `hightex://guide/writing` dan `hightex://grammar/markdown`.

Panduan meminta agen menjaga gaya penulis, mendukung setiap klaim dengan bukti, dan menanyakan informasi yang kurang lewat chat. Contohnya, jika waktu pemrosesan turun dari 10 menjadi 8 menit, agen bisa melaporkan penurunan 20%. Klaim bahwa perubahan itu signifikan secara statistik memerlukan hasil uji yang sesuai.

**Untuk menyunting kalimat**, pilih teks dalam satu paragraf di editor, lalu kirim permintaan ini.

> Ringkas kalimat yang kupilih. Pertahankan makna, tingkat kepastian, istilah teknis, dan semua sitasi. Jangan ubah kalimat di sekitarnya.

**Untuk membahas tabel**, sebutkan perbandingan yang kamu butuhkan.

> Baca tabel waktu pemrosesan di bab hasil. Tambahkan satu paragraf di bawahnya yang membandingkan kondisi awal dan akhir. Sertakan satuan dan rujuk tabel dengan @ref. Jika angka dasarnya tidak jelas, tanyakan dulu.

**Untuk menyelaraskan istilah lintas bab**, tentukan juga bagian yang harus dibiarkan utuh.

> Cari penggunaan “responden” dan “partisipan” di bab metode dan hasil. Jika keduanya merujuk pada kelompok yang sama, usulkan istilah yang konsisten. Pertahankan kutipan langsung. Tunggu persetujuanku per bab.

Periksa kembali angka, kutipan, dan sumber sebelum menerima draf. Evaluasi HTX memeriksa apakah usulan bisa ditampilkan. Agen tetap bisa salah menafsirkan data.

### Jika koneksi gagal

| Gejala | Yang perlu diperiksa |
| --- | --- |
| `401 Unauthorized` | Untuk OAuth, hapus header Authorization lama dan pilih **Sign in** di klien. Untuk token manual, pastikan token masih berlaku. Jika sudah kedaluwarsa, mulai sesi baru dan salin token baru. Buka ulang klien dengan perintah pembuka. Jangan tambahkan kata `Bearer` saat mengisi prompt terminal. |
| `Connection refused` | Pastikan dokumen terbuka, server MCP aktif, serta URL dan port sesuai panel. Terminal di mesin jarak jauh bisa mempunyai loopback sendiri. |
| `hightex` sudah terdaftar | Periksa URL dan cara pengisian token. Jika sudah cocok, lewati pendaftaran. Jika berbeda, perbarui entri yang sudah ada. |
| `command not found` atau opsi tidak dikenali | Periksa apakah CLI sudah dipasang, tersedia di PATH, dan mendukung opsi pada panduan resmi klien. |
| Agen tidak menemukan alat | Pastikan klien dijalankan ulang setelah pendaftaran, koneksi diizinkan di klien, dan folder Claude Code sesuai. |

### Menghentikan akses

Klik **Hentikan MCP** untuk mencabut token dan membuang draf tertunda. Menutup atau memuat ulang dokumen juga mengakhiri sesi. Pendaftaran klien tetap ada agar bisa dipakai lagi.

Jika ingin menghapus pendaftaran, periksa dulu bahwa entri `hightex` memang milik HighTex Desktop.

| Klien | Hapus pendaftaran |
| --- | --- |
| Codex CLI | `codex mcp remove hightex` |
| Claude Code | `claude mcp remove --scope local hightex` dari folder proyek yang sama |
| Gemini CLI | `gemini mcp remove --scope user hightex` |
| GitHub Copilot CLI | `copilot mcp remove hightex` |
| OpenCode | Hapus `mcp.hightex` dari konfigurasi global |
| VS Code · Copilot | Hapus `mcpServers.hightex` dari `~/.copilot/mcp-config.json` jika Copilot CLI juga tidak memakainya |
| VS Code · Local (legacy) | Hapus `servers.hightex` dan input `hightex-token` yang tidak dipakai |
| Cursor | Hapus `mcpServers.hightex` dari file tempat kamu menambahkannya |

## Meninjau perubahan

Draf muncul langsung di halaman editor. Garis hijau di margin menandai bagian yang diubah dan kursor mengikuti teks yang muncul bertahap. HighTex mempercepat tampilan untuk kiriman panjang. Tabel, sitasi, gambar, dan persamaan muncul utuh setelah HTX valid. Selama menunggu potongan HTX berikutnya, halaman mempertahankan pratinjau terakhir yang berhasil ditampilkan.

Klik **Tampilkan semua** untuk melewati animasi. Pengaturan sistem untuk mengurangi gerakan juga menonaktifkan animasi. Di **Versi kerja agen**, HighTex menyimpan draf otomatis setelah evaluasi dan tata letak siap.

### Jika kamu memilih Tinjau setiap draf

Tombol **Terima** aktif setelah hasil evaluasi dan tata letak siap serta seluruh usulan terlihat.

Bab terkunci sejak agen memulai draf. Gulir halaman untuk berhenti mengikuti kursor, lalu klik **Ikuti agen** untuk kembali ke posisi penulisan. Gunakan **Isi sebelumnya** untuk membandingkan dengan naskah asli dan **Lihat usulan** untuk kembali. Buka **HTX** di panel bawah untuk memeriksa teks sumber. Isi naskah tetap sama sampai kamu memilih **Terima**.

- Setelah evaluasi berhasil, periksa pratinjau, teks HTX, dan isi sebelumnya. Periksa metadata BibTeX serta gambar baru bila ada.
- Klik **Terima** untuk menerapkan usulan di bab yang tampil. Gambar dan referensi baru yang dipakai akan disimpan. Klik **Tolak** untuk membuang usulan. Jika agen berhenti sebelum menyelesaikan usulan, klik **Batalkan draf**.
- Setelah panel ditutup, kamu bisa langsung mengetik atau meminta agen membaca ulang bab dan melanjutkan penulisan di sesi MCP yang sama. Untuk membatalkan perubahan yang baru diterima, klik **Urungkan** pada notifikasi. Jika kamu sudah mengedit bab lagi, gunakan Undo biasa untuk membatalkan perubahan secara berurutan.
- Jika ada peringatan, periksa nomor subbab manual atau tabel tanpa figure. HighTex menomori subbab secara otomatis. Gunakan **Figure Table** untuk tabel bernomor dengan caption dan **Grid** untuk tata letak. Kamu tetap bisa menerima HTX yang valid.
- Selama meninjau, penyimpanan dan ekspor memakai naskah yang sudah disetujui. Menolak atau membatalkan mengembalikan bab ke keadaan semula. Saat diminta konfirmasi pindah bab, pilih untuk tetap di bab ini jika ingin mempertahankan draf.
- Untuk pekerjaan lintas bab, agen membuka satu bab pada satu waktu. Setiap draf perlu persetujuan sendiri.
- Gunakan Undo biasa di bab aktif atau **MCP → Urungkan** selama sesi aktif. Opsi lintas bab membuka bab terkait dan memeriksa apakah isinya masih sama dengan hasil yang disetujui. Riwayat ini menyimpan hingga 30 perubahan dan hilang saat sesi dihentikan. Undo memulihkan isi naskah. Aset yang sudah ditambahkan ke pustaka tetap tersedia.

[Periksa izin jika agen bisa membaca tetapi gagal menulis](../06-masalah-umum/agen-tidak-menulis.md).
