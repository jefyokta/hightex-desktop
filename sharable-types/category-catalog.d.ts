export {};

declare global {
  type CategoryFormatSummary = Pick<Category, "id" | "name" | "variant" | "description" | "academicScope">;

  interface CategoryFormatListItem {
    category: CategoryFormatSummary;
    createdAt?: string;
    directoryUpdatedAt?: string;
    current?: {
      identity: CategoryPackageIdentity;
      bundled: boolean;
      publishedAt?: string;
      downloadedAt?: string;
    };
    update?: CategoryCatalogRevision;
  }

  interface CategoryRefreshResult {
    directory: boolean;
    formats: boolean;
  }

  interface HxcPreviewJob {
    revision: number;
    section?: string;
    archive?: CategoryPackageArchive;
  }

  interface HxcPreviewFrame {
    revision: number;
    documentId: string;
    digest: string;
    partial: boolean;
    html: string;
    sections: (EditorPDFSection & { title: string })[];
    projection: Pick<EditorPDFProjection, "contexts" | "views" | "targets">;
    watermark?: string;
    timings: Record<string, number>;
  }

  type HxcPreviewReply = HxcPreviewFrame | {
    revision: number;
    error: { message: string; path?: string; causes?: string[] };
  };

  interface HighTexCategoryAPI {
    onHxcPreview(token: string, callback: (job: HxcPreviewJob) => void): () => void;
    sendHxcPreview(token: string, result: HxcPreviewReply): Promise<void>;
    categories(): Promise<Category[]>;
    category(id: string): Promise<Category | undefined>;
    refreshCategories(): Promise<CategoryRefreshResult>;
    onCategoriesChanged(callback: () => void): () => void;
    onCategoryPackageProgress?(callback: (progress: CategoryPackageProgress) => void): () => void;
    categoryFormats(): Promise<CategoryFormatListItem[]>;
    updateCategoryFormat(categoryId: number, digest: string): Promise<void>;
    latestCategoryFormat?(categoryId: number, previous?: CategoryPackageIdentity): Promise<CategoryFormatResolution>;
    holdCategoryFormat?(pin?: CategoryPackageIdentity): Promise<void>;
    onCategoryFormatChanged?(callback: () => void): () => void;
    pendingCategoryFormat?(categoryId: number, previous?: CategoryPackageIdentity): Promise<CategoryCatalogRevision | undefined>;
    baselineCategoryFormat(categoryId: number): Promise<CategoryPackageArchive | undefined>;
    previewCategoryFormat(request: string, category: string): Promise<CategoryPackageArchive>;
    categoryPackage(digest: string, identity: CategoryPackageIdentity): Promise<CategoryPackageArchive | { minDesktopVersion: string }>;
  }

  interface CategoryCatalogRevision extends CategoryPackageIdentity {
    readonly publishedAt?: string;
    readonly minDesktopVersion?: string;
  }

  interface CategoryFormatRelease extends CategoryCatalogRevision {
    readonly size: number;
  }

  interface CategoryCatalogState {
    releases: CategoryFormatRelease[];
    applied: CategoryCatalogRevision[];
    latestOnly?: boolean;
    layoutBaselines?: CategoryPackageIdentity[];
  }

  type CategoryFormatResolution =
    | { status: "legacy" }
    | { status: "ready"; identity?: CategoryPackageIdentity }
    | { status: "blocked"; identity: CategoryPackageIdentity; reason: "download" | "conflict" | "older" }
    | { status: "blocked"; identity: CategoryPackageIdentity; reason: "desktop-version"; minDesktopVersion: string };

  interface CategoryCatalogCache {
    load(): unknown;
    save(state: CategoryCatalogState): void;
  }
}
