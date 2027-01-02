import { JSONContent } from "@tiptap/core";
export {};

declare global {
  type CategoryVariant = "thesis" | "proposal" | "intern";
  interface HighTexFileMeta {
    filePath: string;
    lastUpdated: number;
  }
  interface Keywords {
    indonesian: string[];
    english: string[];
  }
  type Role = "student" | "advisor";
  interface RawRole {
    id: number;
    name: Role;
  }
  type RawRoles = RawRole[];

  type User<TRole extends Role = Role> = RawUser & {
    role: TRole | null;
  } & RoleSpecificProps<TRole>;

  type RoleSpecificProps<TRole extends Role> = TRole extends "advisor"
    ? { students?: User<"student">[] }
    : TRole extends "student"
      ? { advisors?: User<"advisor">[] }
      : {};

  interface AcademicAppointment {
    starts_at: string;
    timezone: string;
    location: string | null;
  }

  interface AcademicProgress {
    status: "completed" | "in_progress";
    active_phases: {
      phase_id: number;
      name: string;
      status: string;
      attempt: {
        number: number | null;
        status: string | null;
        schedule: AcademicAppointment | null;
      } | null;
    }[];
  }

  interface RawUser {
    academic_progress?: AcademicProgress | null;
    academicProgressStale?: boolean;
    id: string;
    name: string;
    email: string;
    advisors: Mentor[];
    identity_number: string;
    roles: RawRoles;
  }

  interface Variable {
    documentId: string;
    name: string;
    value: string;
  }

  interface Alias {
    documentId: string;
    key: string;
    value: string;
  }

  interface RawCategory extends Category {
    chapters: string;
  }
  interface Category extends CategoryFormatMetadata {
    name: string;
    chapters: {
      chapter: string;
      title: string;
    }[];
    id: number;
    variant: CategoryVariant;
    min?: boolean;
    created_at?: string | null;
    updated_at?: string | null;
  }
  interface Mentor extends User {
    role: "primary" | "secondary";
  }
  interface HighTexChapter {
    id: string;
    content: JSONContent[];
  }
  interface HighTexConfig {
    consentDate?: Date;
    defenseDate?: Date | null;
    validityDate?: Date;
    categoryFields?: Record<string, Record<string, string>>;
    statementDate?: Date;
    intern?: {
      onsite_at?: string;
      advisor?: {
        name?: string;
        nip?: string;
      };
      validity?: Date;
    };
    kaprodi?: {
      name?: string;
      nip?: string;
    };
    dekan?: {
      name?: string;
      nip?: string;
    };
  }
  interface DocumentCategoryFormatIdentity extends CategoryPackageIdentity {
    /** The portable archive records this revision when the document is saved. */
    readonly archiveSchemaVersion?: 3;
  }
  interface HighTexDocument {
    id: string;
    /** Main documents have no parent. A parent ID identifies a local branch. */
    parentId?: string | null;
    branchName?: string;
    agentWorkspace?: boolean;
    /** Parent revision at branch creation or merge. Legacy branches use the archive hash. */
    parentRevision?: string;
    category: string;
    categoryFormat?: DocumentCategoryFormatIdentity;
    title: string;
    altTitle: string;
    keywords: Keywords;
    config: HighTexConfig;
    profile?: AuthorProfile;
    /** Whether author details follow the workspace default or belong to this document. */
    authorProfileMode?: "workspace" | "document";
    // Cloud policy and cached academic data stay local to the workspace.
    cloudAcademic?: CloudAcademicSource;
    updatedAt?: Date;
    file?: string;
    /** Portable archives omit the local recovery history. */
    recovery?: {
      sourceDocumentId: string;
      sourceTitle: string;
      sourceFile?: string;
      createdAt: number;
      revision: string;
      /** Revision after asset/reference remapping, used to detect edits before reuse. */
      preservedRevision?: string;
    };
    min?: boolean;
  }

  interface CiteRecord {
    key: string;
    bib: string;
    documentId?: string;
  }

  interface ChapterGraph {
    id: string;
    data: ChapterGraphData;
  }

  type DiagramSource = import("@hightex/importer").DiagramSource;
  interface ImageRecord {
    source?: DiagramSource;
    /** A source survived import without its WebP. Never export the empty placeholder. */
    missingVisual?: boolean;
    id: string;
    blob: Blob;
    documentId: string;
    createdAt: number;
  }

  type SerialableImageRecord = Pick<ImageRecord, "id"> & {
    buffer: Uint8Array;
  };
}
