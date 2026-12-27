# Menulis dengan HTX dan agen MCP
<!-- order: 110 -->

Ubah teks HTX menjadi sitasi atau rumus di editor. Untuk meminta bantuan agen, pilih izin menulis di MCP dan hubungkan chat.

[Buka Dokumen lokal di HighTex Desktop](hightex://open/dashboard/projects/local)

Untuk [menghubungkan agen](#menghubungkan-agen-lokal) atau [memulai chat](#chat-langsung-dari-hightex), buka **MCP** dan pilih izin sesuai tugas.

- **Baca saja** cocok untuk bertanya atau meminta masukan tanpa mengubah naskah.
- **Tinjau setiap draf** meminta keputusanmu setiap kali agen selesai mengusulkan perubahan.
- **Versi kerja agen** menyimpan revisi yang lolos evaluasi ke [versi lokal](../05-versi-dan-pemulihan/versi-lokal.md). Gunakan ini untuk tugas lintas bab.

## Merevisi beberapa bab

1. Dari naskah utama, pilih **MCP → Versi kerja agen**. Periksa nama salinan lalu pilih **Buat dan buka versi kerja**.
2. Di jendela salinan, buka **MCP**, periksa kembali nama versi dan pilih **Aktifkan untuk dokumen ini**. Kamu juga bisa melanjutkan versi lokal yang sudah ada. Hentikan sesi sebelumnya jika masih aktif.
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

### Chat MCP dengan agen yang sudah terhubung

Pakai **Chat MCP** untuk melanjutkan percakapan di klien yang mendukung MCP lewat Streamable HTTP dan bisa menunggu hasil pemanggilan alat. Kamu bisa langsung memakai koneksi MCP yang sudah aktif tanpa mengisi lokasi program ACP.

1. [Hubungkan agen ke HighTex](#menghubungkan-agen-lokal). Berikan token hanya kepada klien yang kamu percaya. Nama agen di panel diisi oleh klien sendiri.
2. Klik ikon **Chat agen** di samping MCP, pilih **Chat MCP**, lalu klik **Salin prompt chat**. Tempel di percakapan agen tujuan. Izinkan pemanggilan `wait_for_message` jika diminta.
3. Sambil menunggu, ketik pesan di HighTex. Saat muncul **Siap menerima pesan**, periksa nama agen lalu tekan **Kirim** atau Enter. Gunakan Shift+Enter untuk baris baru.
4. Baca balasan di panel. Untuk melanjutkan, tunggu agen siap lagi. Kalau waktu habis atau agen berhenti menunggu, tempel ulang prompt di percakapan yang sama. Teks yang belum kamu kirim tetap ada selama sesi HighTex aktif.

Setelah kamu mengirim pesan, panel menampilkan **Menunggu balasan**. **Aktivitas terakhir MCP** menunjukkan alat terakhir yang dipanggil melalui koneksi MCP eksternal selama giliran ini. Jika beberapa klien menggunakan token yang sama, aktivitas bisa berasal dari salah satunya. **Sedang mengetik** muncul ketika balasan masuk bertahap. Kalau agen mengirim jawaban sekaligus, panel langsung menampilkan hasilnya.

HighTex melayani satu giliran pada satu waktu. Secara bawaan agen menunggu pesan selama 45 detik. HighTex hanya mengirim pesan saat agen menunggu. **Batalkan** mengakhiri waktu tunggu itu. Setelah mengirim pesan, kamu bisa memilih **Berhenti menunggu balasan** untuk menolak balasan berikutnya pada giliran tersebut. Agen eksternal bisa tetap bekerja. Tinjau atau batalkan draf di panel draf.

Riwayat Chat MCP terpisah dari ACP lokal. HighTex menyimpannya di memori selama sesi dokumen aktif, termasuk saat panel ditutup atau kamu berpindah bab. Menghentikan MCP atau menutup dokumen mengakhiri sesi. Klien agen dapat menyimpan riwayatnya sendiri.

### ACP lokal untuk memulai percakapan dari HighTex

Gunakan agen lokal yang mendukung ACP v1 lewat stdio dan server MCP lewat HTTP. ACP mengelola percakapan. MCP memberi agen akses ke alat baca dan penulisan HighTex.

1. Pasang agen tepercaya dan masuk ke akunmu lewat CLI agen. Buka bab yang bisa diedit, lalu pilih **MCP → Aktifkan untuk dokumen ini**.
2. Klik ikon **Chat agen** di samping MCP dan pilih **ACP lokal**. Isi nama agen, lokasi lengkap program, dan argumen yang diperlukan, satu per baris. Contohnya, untuk [OpenCode](https://opencode.ai/docs/cli/acp/) di macOS atau Linux, gunakan hasil `command -v opencode` sebagai lokasi program dan tulis `acp` di kolom argumen.
3. Klik **Hubungkan agen**. Periksa program dan argumen sebelum mengizinkan proses berjalan. HighTex memberikan token MCP khusus untuk sesi ini secara otomatis. Jangan masukkan kata sandi atau token di kolom argumen.
4. Coba kirim “Baca panduan penulisan HighTex dan sebutkan bab aktif tanpa mengubahnya.” Lanjutkan dengan permintaan spesifik. Tekan Enter untuk mengirim atau Shift+Enter untuk baris baru.
5. Klik **Lihat perubahan** untuk menuju draf di halaman. Setelah meninjau, lanjutkan chat dengan instruksi berikutnya. HighTex menyertakan hasil keputusan terakhir pada pesan berikutnya.

Menutup panel atau berpindah bab dalam dokumen yang sama mempertahankan percakapan. **Hentikan jawaban** menghentikan giliran agen. Draf yang sudah muncul bisa dibatalkan lewat panel draf. Gunakan **Chat baru** untuk memulai percakapan baru atau **Putuskan** untuk menutup koneksi agen. Menghentikan MCP atau menutup dokumen mengakhiri sesi.

> Program agen berjalan dengan hak akses akun lokalmu. Periksa permintaan izin yang muncul. HighTex menyimpan percakapan di memori selama sesi aktif. Agen dapat menyimpan riwayat sendiri atau mengirim isi naskah ke penyedia model.

## Menghubungkan agen lokal

Pasang dan masuk ke klien yang ingin kamu pakai di komputer yang menjalankan HighTex Desktop. Pilih nama aplikasi yang membuka koneksi MCP. Misalnya, jika kamu memakai model Claude lewat GitHub Copilot CLI, pilih **GitHub Copilot CLI**.

![Menu server MCP lokal menjelaskan akses klien dan menampilkan tombol Aktifkan untuk dokumen ini](../images/mcp-aktifkan.webp)

1. Buka bab yang bisa diedit. Klik **MCP**, pilih akses, lalu klik **Aktifkan untuk dokumen ini**. Titik hijau menandakan server aktif. Satu sesi memberi akses ke satu dokumen.
2. Pilih klien di tab **Koneksi**. Klik judul langkah berikon panah untuk memeriksa perintah atau JSON sebelum menyalinnya. Untuk perintah terminal, pilih **Bash / Zsh** atau **PowerShell** sesuai terminalmu. Di Windows gunakan PowerShell, termasuk jika kamu membuka terminal dari VS Code.
3. Untuk klien CLI, klik **Salin** di baris **Daftarkan sekali** lalu jalankan di terminal satu kali. Jika `hightex` sudah terdaftar dengan URL dan pengaturan token yang sama, langsung lanjut ke langkah berikutnya. Pengguna VS Code dan Cursor bisa mengikuti [panduan JSON](#vs-code-dan-cursor).
4. Klik **Salin** di baris **Buka sesi** dan jalankan di terminal. Tunggu sampai muncul `HighTex token`. Baru setelah itu klik **Salin token**, tempel di terminal, lalu tekan Enter. Input disembunyikan sehingga layar bisa terlihat kosong saat kamu menempelkan token.
5. Buka tab **Prompt agen** dan klik **Salin** di bagian **Uji koneksi**. Tempel prompt di percakapan agen. Periksa apakah bab aktif dan jumlah bab cocok dengan dokumen yang terbuka.

![Tab Koneksi untuk Codex CLI di Bash atau Zsh menunjukkan urutan Daftarkan sekali, Buka sesi, dan Masukkan token](../images/mcp-koneksi.webp)

Token dimasukkan terpisah agar nilainya tidak ikut tersimpan di riwayat perintah terminal atau di JSON yang kamu salin. Gunakan **Salin token** hanya saat klien memintanya.

> Klien dengan token bisa membaca seluruh bab yang dapat diedit serta referensi yang dipakai. Klien AI mungkin mengirim isi dokumen ke penyedianya. Pakai klien dan folder proyek yang kamu percaya. Jangan tempel token ke percakapan, tangkapan layar, atau file proyek. Perintah pendaftaran hanya menyimpan nama variabel. Perintah pembuka meneruskan token ke klien dan proses turunannya.

### Perintah pendaftaran CLI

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

Pilih **VS Code · Copilot** di HighTex untuk [konfigurasi Copilot Global](https://code.visualstudio.com/docs/agents/reference/mcp-configuration). Buka `~/.copilot/mcp-config.json` atau `$COPILOT_HOME/mcp-config.json` jika kamu mengatur `COPILOT_HOME`. Pilih **Salin** di baris **Atur MCP**. Jika `mcpServers` sudah ada, gabungkan hanya entri `hightex` di dalamnya. Jika entri itu sudah ada, perbarui isinya.

```json
{
  "mcpServers": {
    "hightex": {
      "type": "http",
      "url": "http://127.0.0.1:23121/mcp",
      "headers": { "Authorization": "Bearer ${HIGHTEX_MCP_TOKEN}" },
      "tools": ["*"]
    }
  }
}
```

Pertahankan teks `${HIGHTEX_MCP_TOKEN}` di JSON. Jika token sebelumnya ditulis langsung di header, ganti nilainya dengan bentuk di atas. Copilot Global membaca variabel dari proses yang membuka VS Code. Format ini tidak mendukung `inputs` atau `${input:...}`.

1. Simpan pekerjaanmu dan keluar sepenuhnya dari VS Code. [Jendela baru mewarisi lingkungan dari proses VS Code yang sudah berjalan](https://code.visualstudio.com/docs/configure/command-line#_isolating-vs-code-instances).
2. Buka terminal di luar VS Code, masuk ke folder proyek, lalu jalankan perintah dari baris **Buka sesi** dari HighTex. Perintah ini memakai `code .`. Pastikan `code` tersedia di PATH.
3. Saat terminal meminta `HighTex token`, pilih **Salin token** di HighTex, tempel di terminal dan tekan Enter. Saat token berganti, ulangi langkah 1–3 tanpa mengubah JSON.
4. Pilih sesi Copilot lokal di VS Code dan gunakan **Prompt agen → Uji koneksi**. Server HighTex hanya tersedia di komputer yang menjalankan Desktop.

#### VS Code · Local (legacy)

Jika masih memakai mode Local lama dengan file profil `mcp.json` atau `.vscode/mcp.json`, pilih **VS Code · Local (legacy)**. Jalankan **MCP: Open User Configuration** untuk file profil. Gabungkan `servers.hightex` dan entri `inputs` dari **Salin** di baris **Atur MCP**. Jalankan server dan tempel token saat VS Code memintanya. Perbarui input tersimpan setiap kali token berganti. Format ini khusus untuk [konfigurasi yang dikelola editor](https://code.visualstudio.com/docs/agents/reference/mcp-configuration#_editormanaged-configuration-for-local-harness-compatibility).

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

Gunakan klien lokal yang mendukung **Streamable HTTP** dan header Bearer. Klik alamat server di bagian atas panel MCP untuk menyalin URL. Alamat bawaannya `http://127.0.0.1:23121/mcp`. Untuk kolom token Bearer, tempel nilai dari **Salin token**. Jika klien meminta pasangan nama dan nilai header, gunakan nama `Authorization` dengan nilai `Bearer <token>`. Ganti `<token>` dengan token sesi. Alamat loopback hanya menjangkau mesin tempat klien berjalan.

### Uji koneksi dan penulisan

Gunakan prompt ini untuk memeriksa akses baca terlebih dahulu.

> Gunakan server MCP hightex untuk memanggil get_document. Sebutkan bab aktif dan jumlah bab tanpa mengubah dokumen.

Setelah hasilnya sesuai, coba permintaan berikut.

> Panggil get_writing_guide dan baca bab aktif. Usulkan satu paragraf penutup yang menjawab tujuan bab berdasarkan hasil yang dilaporkan. Kirim bertahap dengan append_draft, jalankan evaluate_draft, lalu tunggu persetujuanku.

### Panduan menulis untuk agen

Saat klien terhubung, HighTex meminta agen membaca panduan sebelum menulis. Jika klien melewatkan instruksi awal, buka **MCP → Prompt agen** dan klik **Salin** di bagian **Panduan menulis untuk agen**. Tempel di chat agen, lalu tambahkan tugasmu. Instruksi ini tidak menyertakan token.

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
| `401 Unauthorized` | Salin token dari sesi yang sedang aktif. Buka ulang klien dengan perintah pembuka. Jangan tambahkan kata `Bearer` saat mengisi prompt terminal. |
| `Connection refused` | Pastikan dokumen terbuka, indikator MCP hijau, serta URL dan port sesuai panel. Terminal di mesin jarak jauh bisa mempunyai loopback sendiri. |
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
