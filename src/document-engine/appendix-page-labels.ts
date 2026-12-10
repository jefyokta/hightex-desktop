import { formatPageNumber } from "@/utils/page-number";
import type { PageNumberFormat } from "@/types/pagination/section-options";

/** A completed layout supplies the starts it placed on each page, including split headings. */
export class AppendixPageLabels {
  private readonly seen = new Set<string>();
  private section = 0;
  private page = 0;
  private consecutive = 0;

  constructor(
    private readonly policy: AppendixPagePolicy,
    private readonly precedingNumber: number,
    private readonly format: PageNumberFormat = "decimal",
  ) {}

  next(headings: Iterable<string>) {
    let opening = false;
    for (const id of headings) {
      if (!id || this.seen.has(id)) continue;
      this.seen.add(id);
      opening = true;
    }
    if (opening) {
      this.section++;
      this.page = 0;
    }
    this.consecutive++;
    this.page++;
    const label = this.policy.sequence === "per-appendix" && this.section
      ? `${formatPageNumber(this.section, "alpha-upper")} - ${formatPageNumber(this.page, this.format)}`
      : formatPageNumber(this.precedingNumber + this.consecutive, this.format);
    return { label, footer: opening && !this.policy.numberOnOpeningPage ? "" : label };
  }
}
