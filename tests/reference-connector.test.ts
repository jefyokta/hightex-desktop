import { expect, test } from "bun:test";
import { ReferenceConnectorServer } from "../electron/server/reference-connector-server";
import {
  ExternalReferenceInbox,
  type SavedReceipt,
} from "../electron/service/external-reference-inbox";
import {
  validateExternalReference,
  type ExternalReferenceRequest,
} from "../shared/external-reference";
import { saveExternalReference } from "../src/utils/external-reference";
import { validateConnectorSave } from "../shared/reference-connector";
import { externalReferenceLink } from "../shared/external-reference";

const source = () =>
  validateExternalReference({
    title: "研究 from browser",
    url: "https://example.org",
    authors: ["Research Group"],
    year: "2026",
  });
function fixture() {
  let pending: ExternalReferenceRequest[] = [],
    receipts: SavedReceipt[] = [];
  const storage = {
    get: () => structuredClone(pending),
    set: (value: ExternalReferenceRequest[]) => {
      pending = structuredClone(value);
    },
    receipts: () => structuredClone(receipts),
    saveReceipts: (value: SavedReceipt[]) => {
      receipts = structuredClone(value);
    },
  };
  return { storage, inbox: new ExternalReferenceInbox(storage) };
}

test("connector receipts acknowledge a committed reference, survive restart and reject changed replay data", async () => {
  const { inbox, storage } = fixture();
  const request = inbox.enqueue("one", source(), {
    id: "save-one",
    save: true,
  });
  const waiting = inbox.wait("one", request.id, 100);
  expect(inbox.saved("one", request.id)).toBeNull();
  inbox.complete("one", "Workspace One", request.id, { key: "stored-key" });
  expect(await waiting).toMatchObject({
    state: "saved",
    key: "stored-key",
    workspaceId: "one",
  });
  expect(inbox.pending("one")).toBeNull();
  const restarted = new ExternalReferenceInbox(storage);
  expect(restarted.saved("one", request.id, source())?.key).toBe("stored-key");
  expect(restarted.saved("two", request.id)).toBeNull();
  expect(() =>
    restarted.saved("one", request.id, {
      ...source(),
      title: "Different publication",
    }),
  ).toThrow("referensi lain");
});

test("failed deliveries never become saved and retries retain the same source without blocking other requests", async () => {
  const { inbox } = fixture();
  inbox.enqueue("one", source(), { id: "retry", save: true });
  inbox.complete("one", "One", "retry", {
    error: "Storage unavailable",
    retryable: true,
  });
  expect(await inbox.wait("one", "retry", 10)).toMatchObject({
    state: "error",
    retryable: true,
  });
  expect(inbox.pending("one")).toBeNull();
  inbox.enqueue("one", source(), { id: "next", save: true });
  expect(inbox.pending("one")?.id).toBe("next");
  inbox.enqueue("one", source(), { id: "retry", save: true });
  expect(inbox.pending("one")?.id).toBe("retry");
  expect(await inbox.wait("one", "retry", 1)).toEqual({
    state: "pending",
    id: "retry",
  });
  inbox.complete("one", "One", "retry", {
    error: "Missing fields",
    retryable: false,
  });
  expect(inbox.pending("one")?.id).toBe("next");
  expect(inbox.saved("one", "retry")).toBeNull();
});

test("automatic import uses Desktop validation, preserves incomplete metadata and reports persistence failure", async () => {
  const request: ExternalReferenceRequest = {
    id: "save",
    workspaceId: "one",
    reference: source(),
    save: true,
  };
  const imports: string[] = [];
  const saved = await saveExternalReference(request, {
    importBibtex: async (content) => {
      imports.push(content);
      return {
        records: [{ key: "stored", bib: content }],
        added: 1,
        reused: 0,
        skipped: 0,
        errors: [],
      };
    },
  });
  expect(saved).toEqual({ key: "stored" });
  expect(imports[0]).toContain("研究");
  const incomplete = await saveExternalReference(
    {
      ...request,
      reference: validateExternalReference({
        title: "Title only",
        url: "https://example.org",
      }),
    },
    {
      importBibtex: async () => {
        throw Error("Must not persist incomplete reference");
      },
    },
  );
  expect(incomplete).toMatchObject({ retryable: false });
  expect(incomplete).not.toHaveProperty("key");
  const failure = await saveExternalReference(request, {
    importBibtex: async () => {
      throw Error("Disk full");
    },
  });
  expect(failure).toEqual({ error: "Disk full", retryable: true });
});

test("direct saves retain long bibliography fields without inheriting the legacy OS URL limit", async () => {
  const note = "Research note ".repeat(600);
  const reference = {
    format: "bibtex" as const,
    bibtex: `@article{long,title={Long reference},author={Writer},year={2026},note={${note}}}`,
  };
  expect(() => externalReferenceLink(reference)).toThrow("6000");
  const request = validateConnectorSave({
    id: "long-reference",
    workspaceId: "one",
    reference,
  });
  expect(request.reference).toEqual(reference);
  const { inbox } = fixture();
  const pending = inbox.enqueue("one", request.reference, {
    id: request.id,
    save: true,
  });
  expect(inbox.pending("one")?.reference).toEqual(reference);
  const result = await saveExternalReference(pending, {
    importBibtex: async (content) => {
      expect(content).toContain(note.trim());
      return {
        records: [{ key: "long", bib: content }],
        added: 1,
        reused: 0,
        skipped: 0,
        errors: [],
      };
    },
  });
  expect(result).toEqual({ key: "long" });
});

test("loopback transport rejects web origins, missing identity/token, rebinding and changed workspace", async () => {
  let workspace = { id: "one", name: "Workspace One" },
    saves = 0;
  const server = new ReferenceConnectorServer({
    status: () => ({ state: "ready", workspace }),
    save: async (request) => {
      saves++;
      return {
        state: "saved",
        id: request.id,
        workspaceId: request.workspaceId,
        workspaceName: workspace.name,
        key: "stored",
        savedAt: Date.now(),
      };
    },
  });
  const port = await server.start(0),
    base = `http://127.0.0.1:${port}`;
  const id = "a".repeat(32),
    origin = `chrome-extension://${id}`;
  const headers = { Origin: origin, "X-HighTex-Connector": id };
  try {
    expect((await fetch(`${base}/v1/status`)).status).toBe(403);
    expect(
      (
        await fetch(`${base}/v1/status`, {
          headers: { ...headers, Origin: "https://attacker.example" },
        })
      ).status,
    ).toBe(403);
    expect(
      (
        await fetch(`${base}/v1/status`, {
          headers: { ...headers, Host: `attacker.example:${port}` },
        })
      ).status,
    ).toBe(403);
    const status = await fetch(`${base}/v1/status`, { headers });
    const data = await status.json();
    expect(data).toMatchObject({
      app: "hightex",
      version: 1,
      state: "ready",
      workspace,
    });
    expect(status.headers.get("access-control-allow-origin")).toBe(origin);
    const preflight = await fetch(`${base}/v1/references`, {
      method: "OPTIONS",
      headers: { Origin: origin },
    });
    expect(preflight.status).toBe(204);
    const body = JSON.stringify({
      id: "save-one",
      workspaceId: "one",
      reference: source(),
    });
    expect(
      (
        await fetch(`${base}/v1/references`, {
          method: "POST",
          headers: { ...headers, "Content-Type": "application/json" },
          body,
        })
      ).status,
    ).toBe(401);
    const authenticated = {
      ...headers,
      "Content-Type": "application/json",
      Authorization: `Bearer ${data.token}`,
    };
    const response = await fetch(`${base}/v1/references`, {
      method: "POST",
      headers: authenticated,
      body,
    });
    expect(await response.json()).toMatchObject({
      state: "saved",
      key: "stored",
    });
    const longReference = {
      format: "bibtex",
      bibtex: `@article{long,title={Large reference},author={Writer},year={2026},note={${"note ".repeat(1500)}}}`,
    };
    const longResponse = await fetch(`${base}/v1/references`, {
      method: "POST",
      headers: authenticated,
      body: JSON.stringify({
        id: "long",
        workspaceId: "one",
        reference: longReference,
      }),
    });
    expect(longResponse.status).toBe(200);
    workspace = { id: "two", name: "Workspace Two" };
    expect(
      (
        await fetch(`${base}/v1/references`, {
          method: "POST",
          headers: authenticated,
          body,
        })
      ).status,
    ).toBe(409);
    expect(saves).toBe(2);
  } finally {
    await server.stop();
  }
});
