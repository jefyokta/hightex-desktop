import { expect, test } from "bun:test";
import { loadSource } from "./helpers/load-source";

test("a warmed/frozen PDF context resolves its category from the captured document revision", async () => {
  const categories: Category[] = [
    {
      id: 1,
      name: "Thesis",
      variant: "thesis",
      chapters: [{ chapter: "1", title: "Thesis chapter" }],
    },
    {
      id: 2,
      name: "Internship",
      variant: "intern",
      chapters: [{ chapter: "1", title: "Internship chapter" }],
    },
  ];
  const source = {
    id: "doc",
    category: categories[0],
    getVersion: () => undefined,
  };
  const resolved: string[] = [];
  const snapshot = {
    data: { id: "doc", category: "2" },
    model: {},
    sourceHash: "fresh",
  };
  const { prepareDocumentExport } = loadSource<
    typeof import("../src/document-export/source/prepare-document")
  >(
    new URL(
      "../src/document-export/source/prepare-document.ts",
      import.meta.url,
    ),
    {
      "../../editor/pagination/options": { paginationGeometry: () => ({}) },
      "./document-snapshot": { readExportDocument: async () => snapshot },
      "../../document-engine/resources/document-resources": {
        DocumentResources: class {},
      },
      "../../editor/document": {
        Document: {
          resolveCategory: async (id: string) => {
            resolved.push(id);
            return categories.find((category) => String(category.id) === id);
          },
          fromSnapshot: (data: unknown, category: Category) => ({
            data,
            category,
          }),
        },
      },
      "../../editor/document/snapshot-model": {
        documentSnapshotModel: (context: unknown) => context,
      },
      "../../editor/storage/document-category-format": {
        DocumentCategoryFormat: { readCustom: async () => undefined },
      },
      "@/hooks/use-ipc": { useIPC: () => ({}) },
      "../../editor/storage/hightex-db": {},
    },
    { document: { documentElement: { className: "light" } } },
  );
  const input = await prepareDocumentExport(
    source as unknown as import("../src/editor/document").Document,
    new AbortController().signal,
  );
  expect(resolved).toEqual(["2"]);
  expect(input.category.variant).toBe("intern");
  expect(source.category.variant).toBe("thesis");
  expect(input.sourceHash).toBe("fresh");
});
