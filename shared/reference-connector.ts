import {
  validateExternalReferenceInput,
  type ExternalReferenceInput,
} from "./external-reference";

export const REFERENCE_CONNECTOR_PORT = 23120;
export const REFERENCE_CONNECTOR_BIBTEX_LIMIT = 500000;
export const REFERENCE_CONNECTOR_URL = `http://127.0.0.1:${REFERENCE_CONNECTOR_PORT}`;

export interface ReferenceConnectorStatus {
  app: "hightex";
  version: 1;
  state: "ready" | "workspace-required" | "busy";
  workspace: { id: string; name: string } | null;
  token: string;
}

export interface ReferenceConnectorSave {
  id: string;
  workspaceId: string;
  reference: ExternalReferenceInput;
}

export interface ReferenceConnectorReceipt {
  state: "saved";
  id: string;
  workspaceId: string;
  workspaceName: string;
  key: string;
  savedAt: number;
}

export type ReferenceConnectorResult =
  | ReferenceConnectorReceipt
  | { state: "pending"; id: string }
  | { state: "error"; id: string; error: string; retryable: boolean };

export function validateConnectorSave(value: unknown): ReferenceConnectorSave {
  if (!value || typeof value !== "object")
    throw Error("Permintaan referensi tidak valid.");
  const input = value as Record<string, unknown>;
  if (typeof input.id !== "string" || !/^[a-zA-Z0-9_-]{1,100}$/.test(input.id))
    throw Error("ID pengiriman tidak valid.");
  if (
    typeof input.workspaceId !== "string" ||
    !input.workspaceId ||
    input.workspaceId.length > 100
  )
    throw Error("Workspace tujuan tidak valid.");
  return {
    id: input.id,
    workspaceId: input.workspaceId,
    reference: validateExternalReferenceInput(
      input.reference,
      REFERENCE_CONNECTOR_BIBTEX_LIMIT,
    ),
  };
}
