import { createHash, randomUUID } from "node:crypto";
import {
  validateExternalReferenceInput,
  type ExternalReferenceInput,
  type ExternalReferenceRequest,
} from "../../shared/external-reference";
import {
  REFERENCE_CONNECTOR_BIBTEX_LIMIT,
  type ReferenceConnectorReceipt,
  type ReferenceConnectorResult,
} from "../../shared/reference-connector";

export interface SavedReceipt extends ReferenceConnectorReceipt {
  fingerprint: string;
}

interface InboxStorage {
  get(): ExternalReferenceRequest[];
  set(pending: ExternalReferenceRequest[]): void;
  receipts?(): SavedReceipt[];
  saveReceipts?(receipts: SavedReceipt[]): void;
}

/** Main-process inbox retains deliveries until confirmed or dismissed, including across renderer reloads/restarts. */
export class ExternalReferenceInbox {
  private receipts: SavedReceipt[] = [];
  private readonly failures = new Map<
    string,
    Extract<ReferenceConnectorResult, { state: "error" }>
  >();
  private readonly listeners = new Set<() => void>();
  constructor(private readonly storage: InboxStorage) {}

  private all() {
    const pending = this.storage.get();
    if (!Array.isArray(pending) || pending.length > 20)
      throw Error("Invalid external-reference inbox");
    return pending.map((request) => {
      if (
        !request ||
        typeof request.id !== "string" ||
        typeof request.workspaceId !== "string" ||
        (request.save !== undefined && typeof request.save !== "boolean")
      )
        throw Error("Invalid external-reference request");
      return {
        ...request,
        reference: validateExternalReferenceInput(
          request.reference,
          request.save ? REFERENCE_CONNECTOR_BIBTEX_LIMIT : undefined,
        ),
      };
    });
  }

  enqueue(
    workspaceId: string,
    reference: ExternalReferenceInput,
    delivery?: { id: string; save: true },
  ) {
    const pending = this.all();
    const validated = validateExternalReferenceInput(
      reference,
      delivery?.save ? REFERENCE_CONNECTOR_BIBTEX_LIMIT : undefined,
    );
    const existing = pending.find(
      (request) =>
        request.workspaceId === workspaceId &&
        (delivery
          ? request.id === delivery.id
          : !request.save &&
            JSON.stringify(request.reference) === JSON.stringify(validated)),
    );
    if (existing) {
      if (JSON.stringify(existing.reference) !== JSON.stringify(validated))
        throw Error("ID pengiriman sudah digunakan untuk referensi lain.");
      this.failures.delete(`${workspaceId}:${existing.id}`);
      return existing;
    }
    if (pending.length >= 20)
      throw Error(
        "Review pending references in HighTex before sending more (maximum 20).",
      );
    const request = {
      id: delivery?.id ?? randomUUID(),
      workspaceId,
      reference: validated,
      ...(delivery ? { save: true } : {}),
    };
    this.storage.set([...pending, request]);
    return request;
  }

  pending(workspaceId: string) {
    const pending = this.all().filter(
      (request) =>
        request.workspaceId === workspaceId &&
        !this.failures.has(`${workspaceId}:${request.id}`) &&
        !this.saved(workspaceId, request.id),
    );
    return pending.find((request) => request.save) ?? pending[0] ?? null;
  }

  dismiss(workspaceId: string, id: unknown) {
    if (typeof id !== "string" || !id || id.length > 100)
      throw Error("id: expected a reference request ID");
    this.storage.set(
      this.all().filter(
        (request) => request.workspaceId !== workspaceId || request.id !== id,
      ),
    );
  }

  saved(
    workspaceId: string,
    id: string,
    reference?: ExternalReferenceInput,
  ): ReferenceConnectorReceipt | null {
    const receipt = (this.storage.receipts?.() ?? this.receipts).find(
      (item) => item.workspaceId === workspaceId && item.id === id,
    );
    if (!receipt) return null;
    if (reference && receipt.fingerprint !== this.fingerprint(reference))
      throw Error("ID pengiriman sudah digunakan untuk referensi lain.");
    const { fingerprint: _, ...result } = receipt;
    return result;
  }

  complete(
    workspaceId: string,
    workspaceName: string,
    id: string,
    result: { key: string } | { error: string; retryable: boolean },
  ) {
    const request = this.all().find(
      (item) => item.workspaceId === workspaceId && item.id === id && item.save,
    );
    if (!request) {
      if (this.saved(workspaceId, id)) return;
      throw Error("Pengiriman referensi tidak ditemukan.");
    }
    if ("key" in result) {
      if (
        typeof result.key !== "string" ||
        !result.key ||
        result.key.length > 1000
      )
        throw Error("Kunci referensi tidak valid.");
      const receipts = this.storage.receipts?.() ?? this.receipts;
      const receipt: SavedReceipt = {
        state: "saved",
        id,
        workspaceId,
        workspaceName,
        key: result.key,
        savedAt: Date.now(),
        fingerprint: this.fingerprint(request.reference),
      };
      const next = [
        ...receipts.filter(
          (item) => item.workspaceId !== workspaceId || item.id !== id,
        ),
        receipt,
      ].slice(-200);
      this.storage.saveReceipts?.(next);
      this.receipts = next;
      this.dismiss(workspaceId, id);
      this.failures.delete(`${workspaceId}:${id}`);
    } else {
      if (
        typeof result.error !== "string" ||
        !result.error ||
        result.error.length > 3000 ||
        typeof result.retryable !== "boolean"
      )
        throw Error("Hasil penyimpanan tidak valid.");
      this.failures.set(`${workspaceId}:${id}`, {
        state: "error",
        id,
        error: result.error,
        retryable: result.retryable,
      });
      if (!result.retryable) this.dismiss(workspaceId, id);
    }
    this.listeners.forEach((listener) => listener());
  }

  wait(
    workspaceId: string,
    id: string,
    timeoutMs = 15000,
  ): Promise<ReferenceConnectorResult> {
    const current = () =>
      this.saved(workspaceId, id) ?? this.failures.get(`${workspaceId}:${id}`);
    const ready = current();
    if (ready) return Promise.resolve(ready);
    return new Promise((resolve) => {
      const finish = (result: ReferenceConnectorResult) => {
        clearTimeout(timer);
        this.listeners.delete(changed);
        resolve(result);
      };
      const changed = () => {
        const result = current();
        if (result) finish(result);
      };
      const timer = setTimeout(
        () => finish({ state: "pending", id }),
        timeoutMs,
      );
      this.listeners.add(changed);
    });
  }

  private fingerprint(reference: ExternalReferenceInput): string {
    return createHash("sha256")
      .update(
        JSON.stringify(
          validateExternalReferenceInput(
            reference,
            REFERENCE_CONNECTOR_BIBTEX_LIMIT,
          ),
        ),
      )
      .digest("hex");
  }
}
