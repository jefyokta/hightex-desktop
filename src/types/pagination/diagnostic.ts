import type { ChapterRenderIssue } from "../chapter-content";
import type {
  EngineDiagnostic,
  EngineIssueCode,
  EngineIssueLevel,
} from "../document-engine";

export interface PaginationDiagnostic extends Partial<EngineDiagnostic> {
  contentKind?: ChapterRenderIssue["kind"];
  message: string;
  code: EngineIssueCode;
  level: EngineIssueLevel;
}
