export {};

declare global {
  interface CategoryPackageIdentity {
    readonly categoryId: number;
    readonly resourceVersion: string;
    readonly digest: string;
  }

  interface CategoryPackageArchive {
    readonly identity: CategoryPackageIdentity;
    readonly bytes: Uint8Array;
    readonly legacyLayout?: boolean;
  }

  interface CategoryPackageProgress {
    identity: CategoryPackageIdentity;
    percent?: number;
    verifying?: boolean;
  }
}
