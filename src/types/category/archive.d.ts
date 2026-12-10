import type { CategoryArchive } from "@/document-engine/category/archive";

export {};

declare global {
  type CategoryPackage = CategoryArchive;

  interface CategoryPackageManifest {
    readonly categoryId: number;
    readonly resourceVersion: string;
    readonly minDesktopVersion?: string;
    readonly entrypoint: string;
    readonly assets: readonly string[];
  }
}
