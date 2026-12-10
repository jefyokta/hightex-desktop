import { t } from "@/utils/lang";

/** A validation failure at a package file or archive boundary. */
export class CategoryPackageError extends Error {
  constructor(
    readonly path: string,
    readonly reason: string,
    cause?: unknown,
  ) {
    super(`HXC ${path}: ${reason}`, { cause });
    this.name = "CategoryPackageError";
  }
}

export class CategoryPackageUnavailable extends Error {
  constructor(
    readonly identity: CategoryPackageIdentity,
    cause?: unknown,
    readonly reason: "download" | "conflict" | "older" = "download",
  ) {
    super("Category package is unavailable", { cause });
    this.name = "CategoryPackageUnavailable";
  }

  static fromResolution(result: Extract<CategoryFormatResolution, { status: "blocked" }>) {
    return result.reason === "desktop-version"
      ? new CategoryDesktopUpdateRequired(result.identity, result.minDesktopVersion)
      : new CategoryPackageUnavailable(result.identity, undefined, result.reason);
  }

  get description() {
    const messages = {
      download: "category_page.open_failed_description",
      older: "category_page.format_older",
      conflict: "category_page.format_conflict",
    } as const;
    return t(messages[this.reason], { version: this.identity.resourceVersion });
  }
}

export class CategoryDesktopUpdateRequired extends CategoryPackageUnavailable {
  constructor(identity: CategoryPackageIdentity, readonly minDesktopVersion: string) {
    super(identity);
    this.name = "CategoryDesktopUpdateRequired";
    this.message = this.description;
  }

  override get description() {
    return t("category_page.desktop_update_required", { version: this.minDesktopVersion });
  }
}
