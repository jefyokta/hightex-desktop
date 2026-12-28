import { expect, test } from "bun:test";
import { Client } from "@modelcontextprotocol/client";
import { InMemoryTransport } from "@modelcontextprotocol/server";
import { writingRegistry } from "../electron/server/writing-tools";
import { writingTools, type WritingCall } from "../shared/writing";
import { chapterGuide, sectionGuide } from "../src/mcp/chapter-guide";
import { writingWarnings } from "../src/mcp/warnings";
import { patchedMetadata, metadataRevision } from "../src/mcp/metadata";

const before = { title: "Awal", altTitle: "Original", keywords: { indonesian: ["awal"], english: ["original"] } };
const proposal = { draftId: "details", metadataRevision: "opaque", patch: {
  title: "  Baru ", keywords: { indonesian: ["Antrean", "Pencarian"] },
} };

for (const mode of ["interactive", "workspace", "readOnly"] as const) {
  test("MCP metadata permissions and input validation in " + mode, async () => {
    const calls: WritingCall[] = [];
    const server = writingRegistry(async call => {
      calls.push(call);
      return { result: { status: "review" } };
    }, mode);
    const client = new Client({ name: "metadata", version: "1" });
    const [a,b] = InMemoryTransport.createLinkedPair();
    try {
      await Promise.all([server.connect(a),client.connect(b)]);
      const tools = (await client.listTools()).tools.map(item => item.name);
      expect(tools.includes("update_metadata")).toBe(mode !== "readOnly");
      if (mode !== "readOnly") {
        const guide = await client.callTool({ name: "get_writing_guide", arguments: {} });
        expect(JSON.stringify(guide.content)).toContain("metadataRevision");
        expect(JSON.stringify(guide.content)).toContain("section");
      }
      for (const patch of [{}, {title:" "}, {profile:{}}, {keywords:{}}, {keywords:{english:["x"," X "]}},
        {keywords:{indonesian:["1","2","3","4","5","6"]}}, {keywords:{english:["a,b"]}}])
        await client.callTool({name:"update_metadata", arguments:{...proposal,patch}}).catch(() => undefined);
      expect(calls).toHaveLength(0);
      await client.callTool({name:"update_metadata",arguments:proposal}).catch(() => undefined);
      expect(calls).toHaveLength(mode === "readOnly" ? 0 : 1);
      if (calls.length) expect(calls[0].args).toMatchObject({ patch: { title:"Baru" } });
    } finally {
      await client.close();
      await server.close();
    }
  });
}

test("patches preserve the other language, support explicit clearing and bind revisions to one document", async () => {
  const patch = writingTools.update_metadata[1].parse(proposal).patch;
  const after = patchedMetadata(before, patch);
  expect(after).toEqual({ title:"Baru", altTitle:"Original", keywords:{indonesian:["Antrean","Pencarian"],english:["original"]} });
  expect(patchedMetadata(after, {keywords:{english:[]}}).keywords).toEqual({indonesian:["Antrean","Pencarian"],english:[]});
  expect(await metadataRevision("main", before)).not.toBe(await metadataRevision("main",after));
  expect(await metadataRevision("main", before)).not.toBe(await metadataRevision("version",before));
});

test("use actual category titles, distinguish abstract language and delimit nested sections", () => {
  const chapter = (key:string,title:string,front=false) => chapterGuide({
    title, getChapter:()=>key,
    query: {isAttachmentChapter:()=>key==="attachment", isStaticChapter:()=>front},
  });
  expect(chapter("3","PENUTUP").purpose).toContain("Jawab");
  expect(chapter("3","METODOLOGI PENELITIAN").purpose).toContain("sampel");
  expect(chapter("3","JADWAL").purpose).not.toContain("sampel");
  expect(chapter("abstract","ABSTRAK",true).keywordField).toBe("keywords.indonesian");
  expect(chapter("abstract-en","ABSTRACT",true).keywordField).toBe("keywords.english");
  expect(chapter("attachment","Lampiran").kind).toBe("appendix");
  const h = (level:number,text:string) => ({type:"heading",attrs:{level},content:[{type:"text",text}]});
  const sections = sectionGuide([h(2,"Latar Belakang"),{},h(3,"Contoh"),{},h(3,"Bukti"),h(2,"Rumusan Masalah"),{}]);
  expect(sections.map(s=>[s.start,s.end])).toEqual([[0,5],[2,4],[4,5],[5,7]]);
  expect(sections.map(s=>[s.bodyStart,s.introEnd])).toEqual([[1,2],[3,4],[5,5],[6,7]]);
  expect(sections[3].purpose).toContain("pertanyaan");
});

test("detect existing literal keyword rows specifically in abstracts, including marks and hard breaks", () => {
  const row = (text:string) => [{type:"paragraph",content:[{type:"text",text:"Isi."},{type:"hardBreak"},
    {type:"text",text,marks:[{type:"bold"}]}, {type:"text",text:" — A∗, BFS"}]}];
  for (const label of ["Kata kunci","Keywords","Key words"]) {
    expect(writingWarnings(row(label),true)).toEqual(["literalKeywords"]);
    expect(writingWarnings(row(label))).toEqual([]);
  }
  expect(writingWarnings(row("Kata kunci digunakan untuk pencarian"),true)).toEqual([]);
});
