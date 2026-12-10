import { version } from "../../../package.json";
import { CategoryDesktopUpdateRequired } from "../../exception/category-package-error";

export class CategoryDesktopVersion {
  static readonly current = version;

  static isMinimum(value: unknown): value is string {
    return typeof value === "string" && value.length <= 64 && value === value.trim() &&
      /^(0|[1-9][0-9]*)\.(0|[1-9][0-9]*)\.(0|[1-9][0-9]*)$/.test(value);
  }

  static supports(minimum: string, installed = this.current) {
    const [release, prerelease] = installed.split("+", 1)[0].split("-", 2);
    const order = release.localeCompare(minimum, "en", { numeric: true });
    return order > 0 || (order === 0 && prerelease === undefined);
  }

  static assert(identity: CategoryPackageIdentity, minimum?: string) {
    if (minimum && !this.supports(minimum))
      throw new CategoryDesktopUpdateRequired(identity, minimum);
  }
}
