import type { JSONContent } from "@tiptap/core";
import type { Chapter } from "@/editor/chapter/chapter";
import { textOf } from "@/utils/text-of";

// Match actual category titles. A proposal, internship report and thesis can use
// the same numeric key for entirely different chapters.
const purposes = new Map<string, string>([
  ["pendahuluan", "Jelaskan masalah, bukti kesenjangan, pertanyaan, tujuan, batasan, manfaat dan susunan laporan. Simpan hasil pengujian untuk bab hasil."],
  ["landasan teori", "Jelaskan konsep, studi terdahulu, perbedaan penelitian dan dasar pemilihan metode. Pisahkan prediksi teoretis dari hasil percobaan."],
  ["tinjauan pustaka", "Bandingkan penelitian terdahulu dan tunjukkan celah yang dijawab penelitian ini dengan sumber terverifikasi."],
  ["metodologi penelitian", "Uraikan tahapan, sumber data, sampel, variabel, prosedur, ukuran dan cara analisis agar pengujian dapat diulang."],
  ["analisis dan perancangan", "Hubungkan masalah dengan kebutuhan, model, aliran data, rancangan algoritma dan kriteria penerimaan. Tempatkan hasil aktual di bab pengujian."],
  ["implementasi dan pengujian", "Tunjukkan realisasi rancangan, skenario, hasil aktual dibandingkan harapan, kegagalan, pembahasan dan keterbatasan."],
  ["hasil dan pembahasan", "Jawab pertanyaan dengan data, tafsirkan perbedaan dan bahas keterbatasan serta kaitannya dengan studi terdahulu."],
  ["penutup", "Jawab setiap rumusan masalah berdasarkan hasil terdahulu. Turunkan saran dari keterbatasan tanpa menambah bukti baru."],
  ["latar belakang", "Bangun alasan penelitian dari bukti masalah, kesenjangan, dampak dan pendekatan yang dipilih."],
  ["rumusan masalah", "Rumuskan pertanyaan spesifik yang dapat dijawab dengan data dan metode penelitian."],
  ["tujuan penelitian", "Nyatakan hasil yang hendak dicapai untuk setiap pertanyaan penelitian."],
  ["batasan masalah", "Tentukan cakupan objek, data, asumsi dan hal yang dikecualikan."],
  ["manfaat penelitian", "Jelaskan penerima manfaat dan bagaimana hasil dapat digunakan."],
  ["sistematika penulisan", "Ringkas isi setiap bab sesuai urutan dan judul dalam kategori aktif."],
  ["penelitian terdahulu", "Bandingkan metode, temuan dan keterbatasan sumber yang dibaca dengan penelitian ini."],
  ["rancangan eksperimen", "Tetapkan unit pengamatan, kelompok pembanding, perlakuan dan variabel kontrol."],
  ["prosedur pengujian", "Jelaskan langkah pengujian dan aturan pengukuran sebelum melaporkan hasil."],
  ["pengukuran dan analisis", "Definisikan ukuran, satuan, penyebut, dan cara menggabungkan data."],
  ["keterbatasan", "Sebutkan batas bukti dan dampaknya terhadap penafsiran atau generalisasi."],
  ["pengumpulan data", "Sebutkan sumber, kriteria pemilihan, instrumen dan langkah pengumpulan data."],
  ["analisis kebutuhan", "Turunkan kebutuhan dan kriteria keberhasilan dari masalah yang ditemukan."],
  ["perancangan", "Jelaskan komponen, antarmuka dan alasan pemilihan rancangan sebelum implementasi."],
  ["implementasi", "Jelaskan realisasi rancangan dan lingkungan yang digunakan."],
  ["pengujian", "Bandingkan harapan dan hasil aktual tiap skenario dengan bukti yang dapat diperiksa."],
  ["pembahasan", "Tafsirkan hasil terhadap pertanyaan, teori, studi terdahulu dan keterbatasan."],
  ["kesimpulan", "Jawab pertanyaan penelitian dengan temuan yang sudah dilaporkan."],
  ["saran", "Usulkan tindakan atau penelitian lanjutan yang berangkat dari keterbatasan atau temuan."],
]);

function purpose(title: string) {
  const key = title.trim().toLowerCase().replace(/\s+/g, " ").replace(/^analisa\b/, "analisis")
    .replace(/^metode penelitian$/, "metodologi penelitian").replace(/^kesimpulan dan saran$/, "penutup");
  const known = purposes.get(key);
  if (known) return known;
  // Only generalize headings whose leading words identify the section's function.
  for (const prefix of ["analisis kebutuhan", "perancangan", "implementasi", "pengujian", "pembahasan", "saran"]) {
    if (key.startsWith(prefix + " ")) return purposes.get(prefix);
  }
}

export function chapterGuide(owner: Pick<Chapter, "title" | "getChapter"> & {
  query: Pick<Chapter["query"], "isStaticChapter" | "isAttachmentChapter">;
}) {
  const chapter = owner.getChapter();
  const title = owner.title;
  if (owner.query.isAttachmentChapter()) return { chapter, title, kind: "appendix",
    purpose: "Sertakan bukti pendukung yang dirujuk isi utama. Gunakan judul # dan gambar dengan keterangan saja." };
  if (owner.query.isStaticChapter()) {
    const kind = "front-matter";
    if (chapter === "abstract" || chapter === "abstract-id" || chapter === "abstract-en") {
      const en = chapter === "abstract-en";
      return { chapter, title, kind, keywordField: en ? "keywords.english" : "keywords.indonesian",
        purpose: en
          ? "Summarize the problem, objective, method, key results and conclusion in English. Match the Indonesian abstract. Put keywords in metadata only."
          : "Ringkas masalah, tujuan, metode, hasil utama dan simpulan dalam bahasa Indonesia. Samakan angka dengan abstrak Inggris. Simpan kata kunci hanya di metadata." };
    }
    const description = chapter === "foreword"
      ? "Tulis pengantar dan ucapan terima kasih berdasarkan informasi penulis. Jangan mengarang nama atau bantuan."
      : chapter === "presentation"
        ? "Lembar persembahan pribadi dari penulis. Gunakan penerima dan pesan yang diberikan penulis."
        : "Ikuti fungsi dan bahasa bagian awal sesuai judul dan templat kategori.";
    return { chapter, title, kind, purpose: description };
  }
  return { chapter, title, kind: "chapter", purpose: purpose(title) ??
    "Ikuti judul bab, kerangka penulis dan kategori aktif. Periksa subbab dan bab terkait sebelum menulis." };
}

export function sectionGuide(blocks: JSONContent[]) {
  const sections: {
    title: string; level: number; start: number; bodyStart: number; introEnd: number; end: number; purpose?: string;
  }[] = [];
  const open: typeof sections = [];
  blocks.forEach((node, start) => {
    if (node.type !== "heading") return;
    const level = Number(node.attrs?.level);
    while (open.length && open[open.length - 1].level >= level) {
      const previous = open.pop()!;
      previous.end = start;
      previous.introEnd = Math.min(previous.introEnd, start);
    }
    const parent = open[open.length - 1];
    if (parent) parent.introEnd = Math.min(parent.introEnd, start);
    const title = textOf(node);
    const section = { title, level, start, bodyStart: start + 1, introEnd: blocks.length, end: blocks.length, purpose: purpose(title) };
    sections.push(section);
    open.push(section);
  });
  return sections;
}
