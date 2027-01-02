export const templates = {
  flowchart: "flowchart TD\n  A[Mulai] --> B{Valid?}\n  B -->|Ya| C[Selesai]\n  B -->|Tidak| A",
  sequence: "sequenceDiagram\n  Mahasiswa->>Sistem: Kirim dokumen\n  Sistem-->>Mahasiswa: Konfirmasi",
  er: "erDiagram\n  MAHASISWA ||--o{ DOKUMEN : menulis\n  DOKUMEN {\n    int id PK\n    string judul\n  }",
  class: "classDiagram\n  class Dokumen {\n    +String judul\n    +simpan()\n  }\n  Mahasiswa --> Dokumen",
};

export const maxSourceBytes = 256 * 1024;

export function sourceIssue(content: string) {
  if (!content.trim()) return "diagram.empty";
  if (new TextEncoder().encode(content).length > maxSourceBytes) return "diagram.large";
  if (/%%\s*\{|^\s*---|^\s*(?:click|link|links|callback)\s|<\s*(?:script|iframe|img|image|object)\b|\b(?:javascript|file):|\bdata:(?:image|text|application)\/|https?:\/\/|@import\b|url\s*\(/im.test(content))
    return "diagram.unsafe";
}

export function downloadSource(content: string) {
  const url = URL.createObjectURL(new Blob([content], { type: "text/plain;charset=utf-8" }));
  const link = document.createElement("a");
  link.href = url;
  link.download = "diagram.mmd";
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
