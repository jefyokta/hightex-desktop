import type { CardRow } from "./guidance";

/** Measure with the actual B2 columns at print scale, independent of preview zoom. */
export function guidancePages(paper: HTMLElement, rows: CardRow[]) {
  const table = paper.querySelector<HTMLTableElement>(".form-guidance")!.cloneNode(true) as HTMLTableElement;
  const body = table.tBodies[0];
  const probe = body.rows[0];
  body.replaceChildren(probe);
  const host = document.createElement("div");
  host.className = paper.className;
  host.style.cssText = "position:fixed;visibility:hidden;left:0;top:0;width:" + paper.style.width;
  host.append(table);
  document.body.append(host);
  try {
    const unit = probe.getBoundingClientRect().height;
    const measure = (row: CardRow) => {
      probe.cells[0].textContent = row.chapters;
      probe.cells[1].textContent = String(row.number);
      probe.cells[2].textContent = row.summary;
      probe.cells[3].textContent = row.date.split("-").reverse().join("/");
      return probe.getBoundingClientRect().height;
    };
    const pages: CardRow[][] = [];
    let page: CardRow[] = [];
    let remaining = unit * 6;
    const finish = () => {
      while (remaining >= unit && page.length < 6) {
        page.length++;
        remaining -= unit;
      }
      pages.push(page);
      page = [];
      remaining = unit * 6;
    };
    for (const row of rows) {
      let next = row;
      while (measure(next) > unit * 6) {
        const chars = Array.from(next.summary);
        let low = 0, high = chars.length;
        while (low + 1 < high) {
          const mid = Math.floor((low + high) / 2);
          if (measure({ ...next, summary: chars.slice(0, mid).join("") }) <= unit * 6)
            low = mid;
          else high = mid;
        }
        if (!low) throw Error("Isian bab B2 melebihi ruang cetak.");
        if (page.length) finish();
        page.push({ ...next, summary: chars.slice(0, low).join("") });
        remaining = 0;
        finish();
        next = { ...next, summary: chars.slice(low).join("") };
      }
      const height = measure(next);
      if (height > remaining) finish();
      page.push(next);
      remaining -= height;
    }
    if (page.length || !pages.length) finish();
    return pages;
  } finally {
    host.remove();
  }
}
