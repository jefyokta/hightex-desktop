// Shared audit helpers for editor/PDF pagination fixtures.

function cases(citeKey) {
  let serial = 0;
  const marker = () => `M${String(++serial).padStart(6, "0")}X`;
  const text = (count, prefix = "") =>
    Array.from(
      { length: count },
      () =>
        `${marker()} ${prefix}Penelitian mengukur kebutuhan pengguna serta ketepatan dan kestabilan hasil. `,
    ).join("");
  const p = (count, prefix) => ({
    type: "paragraph",
    content: [{ type: "text", text: text(count, prefix) }],
  });
  const caption = (label) => ({
    type: "figcaption",
    content: [{ type: "text", text: text(1, label) }],
  });
  const heading = {
    type: "heading",
    attrs: { level: 1, id: "comparison-heading" },
    content: [{ type: "text", text: "Introduction" }],
  };
  const doc = (content) => ({ type: "doc", content: [heading, ...content] });
  const cell = (count, attrs = {}) => ({
    type: "tableCell",
    attrs,
    content: [p(count)],
  });
  const header = (label, attrs = {}) => ({
    type: "tableHeader",
    attrs,
    content: [p(1, label)],
  });
  const table = (id, rows, longCell = false) => ({
    type: "figureTable",
    attrs: { id, figureId: id },
    content: [
      caption("Tabel pembanding. "),
      {
        type: "table",
        content: [
          {
            type: "tableRow",
            content: [
              header("Kelompok ", { rowspan: 2 }),
              header("Hasil ", { colspan: 2 }),
            ],
          },
          { type: "tableRow", content: [header("Awal "), header("Akhir ")] },
          ...Array.from({ length: rows }, (_, i) => ({
            type: "tableRow",
            content: [
              cell(longCell && i === 3 ? 65 : 1),
              cell(i % 5 === 0 ? 4 : 1),
              cell(1),
            ],
          })),
        ],
      },
    ],
  });
  const image = (id) => ({
    type: "imageFigure",
    attrs: { id, figureId: id },
    content: [
      { type: "image", attrs: { src: "fixture-image", width: 380 } },
      caption("Gambar pembanding. "),
    ],
  });
  const list = {
    type: "orderedList",
    attrs: { start: 7 },
    content: Array.from({ length: 12 }, (_, i) => ({
      type: "listItem",
      content: [
        p(3 + (i % 6)),
        {
          type: "orderedList",
          attrs: { start: 3 },
          content: [
            { type: "listItem", content: [p(2)] },
            { type: "listItem", content: [p(1)] },
          ],
        },
      ],
    })),
  };
  const code = () => ({
    type: "codeBlock",
    attrs: { language: "plaintext" },
    content: [
      {
        type: "text",
        text: Array.from(
          { length: 70 },
          (_, i) => `// ${marker()} baris_${i}`,
        ).join("\n"),
      },
    ],
  });
  const nested = table("nested-parent", 15);
  nested.content[1].content.push({
    type: "tableRow",
    content: [
      {
        type: "tableCell",
        attrs: { colspan: 3 },
        content: [
          p(14),
          {
            type: "table",
            content: Array.from({ length: 20 }, (_, i) => ({
              type: "tableRow",
              content: [i === 0 ? header("Bagian dalam ") : cell(3)],
            })),
          },
          p(3),
        ],
      },
    ],
  });
  const fixtures = [
    {
      name: "paragraphs-and-headings",
      doc: doc(
        Array.from({ length: 35 }, (_, i) => [
          ...(i % 5 === 0
            ? [
                {
                  type: "heading",
                  attrs: { level: 2, id: `section-${i}` },
                  content: [{ type: "text", text: text(1, "Bagian ") }],
                },
              ]
            : []),
          p(1 + (i % 7)),
        ]).flat(),
      ),
    },
    { name: "numbered-nested-lists", doc: doc([p(15), list, p(6)]) },
    {
      name: "merged-headers-and-long-cell",
      doc: doc([p(12), table("comparison-table", 35, true), p(16)]),
    },
    {
      name: "images-math-citations-references",
      doc: doc([
        p(10),
        image("comparison-image"),
        ...Array.from({ length: 12 }, (_, i) => [
          p(4),
          {
            type: "paragraph",
            content: [
              { type: "text", text: text(2) },
              {
                type: "mathInline",
                attrs: {
                  latex: "\\dfrac{\\sum_{i=1}^{100}x_i^2}{\\sqrt{1+x^2}}",
                },
              },
              { type: "cite", attrs: { cite: citeKey } },
              { type: "variable", attrs: { name: "title" } },
              {
                type: "refComponent",
                attrs: { ref: "imageFigure", link: "comparison-image" },
              },
              { type: "text", text: text(2) },
            ],
          },
        ]).flat(),
        {
          type: "blockMath",
          attrs: {
            id: "comparison-equation",
            latex: "\\sum_{i=1}^{100} x_i^2 = \\dfrac{a+b}{c+d}",
          },
        },
        p(4),
      ]),
    },
    {
      name: "code-and-forced-breaks",
      doc: doc([
        p(5),
        code(),
        p(4),
        { type: "horizontalRule" },
        p(3),
        {
          type: "orderedList",
          attrs: { start: 4 },
          content: [
            {
              type: "listItem",
              content: [p(2), { type: "horizontalRule" }, p(2)],
            },
          ],
        },
        p(3),
      ]),
    },
    {
      name: "nested-table-after-long-prelude",
      doc: doc([p(10), nested, p(12)]),
    },
  ];
  if (process.env.HIGHTEX_PAGINATION_COMPARE_EXTENDED === "1") {
    const h = (level) => ({
      type: "heading",
      attrs: { level },
      content: [{ type: "text", text: text(1, "Bagian ") }],
    });
    const figure = (id, rows) => ({
      type: "figureTable",
      attrs: { id, figureId: id },
      content: [caption("Tabel batas. "), { type: "table", content: rows }],
    });
    const row = (content) => ({ type: "tableRow", content });
    const grid = (rows) => ({
      type: "table",
      content: [
        row([header("Kolom satu "), header("Kolom dua ")]),
        ...Array.from({ length: rows }, () => row([cell(2), cell(1)])),
      ],
    });
    fixtures.push(
      {
        name: "headings-and-empty-paragraphs",
        doc: doc(
          Array.from({ length: 25 }, (_, i) => [
            p(2 + (i % 6)),
            { type: "paragraph" },
            h(2),
            h(3),
            p(1),
            { type: "paragraph" },
          ]).flat(),
        ),
      },
      {
        name: "standalone-without-table-header",
        doc: doc([
          p(7),
          {
            type: "table",
            content: Array.from({ length: 65 }, (_, i) =>
              row([
                i % 4
                  ? cell(2)
                  : { type: "tableCell", content: [{ type: "paragraph" }] },
                cell(1),
              ]),
            ),
          },
          p(5),
        ]),
      },
      { name: "standalone-table", doc: doc([p(8), grid(70), p(4)]) },
      {
        name: "rowspan-multiple-paragraphs",
        doc: doc([
          p(9),
          figure("multi-paragraph", [
            row([header("Satu "), header("Dua "), header("Tiga ")]),
            ...Array.from({ length: 6 }, () => [
              row([
                {
                  type: "tableCell",
                  attrs: { rowspan: 3 },
                  content: [p(6), p(5), p(4)],
                },
                cell(2),
                cell(1),
              ]),
              row([cell(4), cell(2)]),
              row([cell(1, { colspan: 2 })]),
            ]).flat(),
          ]),
          p(4),
        ]),
      },
      {
        name: "forced-breaks-in-table-cells",
        doc: doc([
          p(4),
          figure("cell-breaks", [
            row([header("Satu "), header("Dua ")]),
            ...Array.from({ length: 14 }, (_, i) =>
              row([
                {
                  type: "tableCell",
                  content:
                    i % 4 === 0
                      ? [p(2), { type: "horizontalRule" }, p(2)]
                      : [p(2)],
                },
                cell(4),
              ]),
            ),
          ]),
          p(4),
        ]),
      },
      {
        name: "list-table-code-nesting",
        doc: doc([
          p(8),
          {
            type: "orderedList",
            attrs: { start: 19 },
            content: Array.from({ length: 2 }, (_, i) => ({
              type: "listItem",
              content: [p(8), table(`list-table-${i}`, 12), code(), p(5)],
            })),
          },
          p(4),
        ]),
      },
      {
        name: "large-images-and-captions",
        doc: doc([
          p(12),
          ...Array.from({ length: 3 }, (_, i) => ({
            type: "imageFigure",
            attrs: { id: `large-${i}`, figureId: `large-${i}` },
            content: [
              {
                type: "image",
                attrs: { src: "fixture-image", width: 1200 + i * 200 },
              },
              caption(text(4)),
            ],
          })),
          p(8),
        ]),
      },
      {
        name: "unicode-marks-and-hard-breaks",
        doc: doc(
          Array.from({ length: 35 }, () => ({
            type: "paragraph",
            content: [
              {
                type: "text",
                text: text(2) + "ÅÉỆgyp e\u0301 👩🏽‍💻 ",
                marks: [{ type: "italic" }],
              },
              { type: "text", text: text(2), marks: [{ type: "bold" }] },
              { type: "hardBreak" },
              ...Array.from({ length: 3 }, () => [
                { type: "text", text: text(1) },
                { type: "hardBreak" },
              ]).flat(),
            ],
          })),
        ),
      },
      {
        name: "consecutive-and-edge-breaks",
        doc: doc([
          { type: "horizontalRule" },
          ...Array.from({ length: 7 }, () => [
            p(2),
            { type: "horizontalRule" },
            { type: "horizontalRule" },
            p(2),
          ]).flat(),
          { type: "horizontalRule" },
        ]),
      },
      {
        name: "multiple-nested-tables-in-cell",
        doc: doc([
          p(12),
          figure("parent-tables", [
            row([header("Gabungan ", { colspan: 2 })]),
            row([
              {
                type: "tableCell",
                attrs: { colspan: 2 },
                content: [p(12), grid(12), p(12), grid(9), p(4)],
              },
            ]),
          ]),
          p(4),
        ]),
      },
    );
    const { buildDocument } = require("./editor-pagination-stress.cjs");
    for (const seed of [13, 97, 509, 65537]) {
      const input = buildDocument(seed, 10, citeKey);
      const mark = (node) => {
        if (node.type === "text")
          node.text = node.text.replace(
            /[^\n]{1,80}/g,
            (part) => `${marker()} ${part}`,
          );
        for (const child of node.content ?? []) mark(child);
      };
      mark(input);
      fixtures.push({ name: `mixed-seed-${seed}`, doc: input });
    }
  }
  // Stable paragraph IDs let the audit reassemble split fragments and detect
  // ordinary text loss even when every coverage marker is still present.
  for (const fixture of fixtures) {
    let block = 0;
    const identify = (node) => {
      if (node.type === "paragraph" || node.type === "heading")
        node.attrs = { ...node.attrs, id: `comparison-block-${++block}` };
      for (const child of node.content ?? []) identify(child);
    };
    identify(fixture.doc);
  }
  return fixtures;
}

// Runs identically in each surface; expected content comes from the input JSON,
// not the compiler's post-processed HTML. No identical page-break requirement.
function auditSurface(kind, contract, surface) {
  const print = kind === "fragments";
  const roots = print
    ? (surface?.roots ?? [])
    : [
        surface?.root ?? window.editor.view.dom,
        ...(surface?.furniture ??
          document.querySelectorAll(".editor-pagination-furniture")),
      ];
  const paper = print
    ? null
    : (
        surface?.paper ?? document.querySelector(".page")
      ).getBoundingClientRect();
  const geometry = print
    ? null
    : (surface?.geometry ?? window.paginationGeometry());
  const scale = print ? 1 : paper.width / geometry.width;
  const pages = print
    ? roots.map((root, index) => ({
        page: index + 1,
        contentBounds: surface?.bounds?.[index] ?? root.getBoundingClientRect(),
      }))
    : Array.from(
        { length: surface?.layout.pages ?? window.layout().pages },
        (_, index) => ({
          page: index + 1,
          contentBounds: {
            top:
              paper.top +
              (index * geometry.stride + geometry.margins.top) * scale,
            bottom:
              paper.top +
              (index * geometry.stride +
                geometry.height -
                geometry.margins.bottom) *
                scale,
            left: paper.left + geometry.margins.left * scale,
            right: paper.right - geometry.margins.right * scale,
          },
        }),
      );
  const metrics = pages.map(({ page, contentBounds }) => ({
    page,
    height: contentBounds.bottom - contentBounds.top,
    lines: 0,
    minTop: Infinity,
    maxBottom: -Infinity,
  }));
  const boundsAt = (rect, index) =>
    print
      ? pages[index]
      : pages[
          Math.max(
            0,
            Math.floor((rect.top - paper.top) / scale / geometry.stride),
          )
        ];
  const clipping = [],
    atoms = [],
    markerPages = {},
    markerCounts = {};
  let wholeText = "";
  const token = /M\d{6}X/g;
  const compact = (value) => value.replace(/[\s\u2060\u00ad]/g, "");
  const outside = (rect, bounds) =>
    rect.top < bounds.top - 2 * scale ||
    rect.bottom > bounds.bottom + 2 * scale ||
    rect.left < bounds.left - 2 * scale ||
    rect.right > bounds.right + 2 * scale;
  for (let index = 0; index < roots.length; index++) {
    const root = roots[index],
      walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
    let node;
    while ((node = walker.nextNode())) {
      const parent = node.parentElement;
      if (
        parent.closest(".katex-mathml,[data-editor-page-break],script,style") ||
        (!print && parent.closest("button"))
      )
        continue;
      if (!node.textContent.trim()) continue;
      const range = document.createRange();
      range.selectNodeContents(node);
      const rects = Array.from(range.getClientRects()).filter(
        (rect) => rect.width && rect.height,
      );
      if (!rects.length) continue;
      wholeText += node.textContent;
      for (const match of node.textContent.matchAll(token)) {
        const markerRange = document.createRange();
        markerRange.setStart(node, match.index);
        markerRange.setEnd(node, match.index + match[0].length);
        const page = boundsAt(markerRange.getBoundingClientRect(), index);
        (markerPages[match[0]] ??= []).push(page?.page ?? 0);
      }
      let suspect = false;
      for (const rect of rects) {
        const page = boundsAt(rect, index);
        if (!page) {
          clipping.push({
            reason: "beyond last sheet",
            text: node.textContent.slice(0, 50),
          });
          continue;
        }
        const bounds = page.contentBounds,
          m = metrics[page.page - 1];
        if (
          rect.right > bounds.left &&
          rect.left < bounds.right &&
          rect.bottom > bounds.top &&
          rect.top < bounds.bottom
        ) {
          m.lines++;
          m.minTop = Math.min(m.minTop, Math.max(0, rect.top - bounds.top));
          m.maxBottom = Math.max(
            m.maxBottom,
            Math.min(bounds.bottom, rect.bottom) - bounds.top,
          );
        }
        if (outside(rect, bounds)) suspect = true;
      }
      // A Range can include a separate rectangle for a collapsed trailing
      // space outside the line. Confirm overflow with visible characters.
      if (suspect) {
        const seen = new Set();
        for (let offset = 0; offset < node.length; offset++) {
          if (/\s/.test(node.textContent[offset])) continue;
          const character = document.createRange();
          character.setStart(node, offset);
          character.setEnd(node, offset + 1);
          const rect = character.getBoundingClientRect();
          if (!rect.width || !rect.height) continue;
          const page = boundsAt(rect, index);
          if (!page) continue;
          const bounds = page.contentBounds;
          if (outside(rect, bounds) && !seen.has(page.page)) {
            seen.add(page.page);
            clipping.push({
              page: page.page,
              text: node.textContent.slice(
                Math.max(0, offset - 12),
                offset + 30,
              ),
              character: node.textContent[offset],
              top: (rect.top - bounds.top) / scale,
              bottom: (rect.bottom - bounds.top) / scale,
              left: (rect.left - bounds.left) / scale,
              right: (rect.right - bounds.left) / scale,
            });
          }
        }
      }
    }
    for (const element of root.querySelectorAll(
      print ? "img,.katex-display" : ".node-image img,.node-blockMath",
    )) {
      const rect = element.getBoundingClientRect();
      if (!rect.height || !rect.width) continue;
      const page = boundsAt(rect, index);
      const bounds = page?.contentBounds;
      if (
        !bounds ||
        rect.top < bounds.top - 2 * scale ||
        rect.bottom > bounds.bottom + 2 * scale ||
        rect.left < bounds.left - 2 * scale ||
        rect.right > bounds.right + 2 * scale
      )
        atoms.push({
          page: page?.page,
          type: element.tagName,
          top: rect.top - (bounds?.top ?? 0),
          bottom: rect.bottom - (bounds?.bottom ?? 0),
        });
    }
  }
  for (const match of compact(wholeText).matchAll(token))
    markerCounts[match[0]] = (markerCounts[match[0]] ?? 0) + 1;
  const literalFailures = [];
  for (const source of contract.literalBlocks) {
    const fragments = roots.flatMap((root) =>
      Array.from(
        root.querySelectorAll(
          `[id="${source.id}"],[data-id="${source.id}"],[data-fragment-source-id="${source.id}"]`,
        ),
      ),
    );
    const expected = compact(source.text);
    const values = fragments.map((element) => compact(element.textContent));
    const valid = source.repeatable
      ? values.length > 0 && values.every((value) => value === expected)
      : values.join("") === expected;
    if (!valid)
      literalFailures.push({
        id: source.id,
        expectedChars: expected.length,
        actualChars: values.join("").length,
        fragments: values.length,
      });
  }
  const missing = contract.markers.filter((id) => !markerCounts[id]);
  const duplicated = contract.markers.filter(
    (id) => markerCounts[id] > 1 && !contract.repeatable.includes(id),
  );
  const unknown = Object.keys(markerCounts).filter(
    (id) => !contract.markers.includes(id),
  );
  const order = [];
  for (const group of contract.groups) {
    // Check each paragraph's own stream. A multi-column table can legitimately
    // interleave different cells when read page by page.
    const actual = contract.markers.filter(
      (id) => group.markers.includes(id) && markerCounts[id],
    );
    if (actual.length !== group.markers.length) continue;
    let previous = -1;
    for (const id of group.markers) {
      const at = compact(wholeText).indexOf(id);
      if (at < previous) order.push({ block: group.id, marker: id });
      previous = at;
    }
  }
  const forcedBreaks = contract.forcedBreaks.map(({ before, after }) => {
    const a = markerPages[before]?.at(-1),
      b = markerPages[after]?.[0];
    return {
      before,
      after,
      beforePage: a,
      afterPage: b,
      valid: !!a && !!b && b > a,
    };
  });
  const headingFailures = contract.headingPairs.flatMap(
    ({ heading, following }) => {
      const headingPage = markerPages[heading]?.[0],
        followingPage = markerPages[following]?.[0];
      return headingPage && followingPage && headingPage === followingPage
        ? []
        : [{ heading, following, headingPage, followingPage }];
    },
  );
  const figureFailures = [];
  for (const source of contract.images) {
    const figures = roots
      .flatMap((root) =>
        Array.from(root.querySelectorAll('figure[data-type="imageFigure"]')),
      )
      .filter((figure) =>
        source.captionMarkers.some((id) =>
          compact(
            figure.querySelector("figcaption")?.textContent ?? "",
          ).includes(id),
        ),
      );
    const image = figures.flatMap((figure) =>
      Array.from(figure.querySelectorAll("img")),
    )[0];
    if (!image || !image.complete || !image.naturalWidth) {
      figureFailures.push({
        id: source.id,
        reason: "image missing or not loaded",
      });
      continue;
    }
    const index = print ? roots.findIndex((root) => root.contains(image)) : 0;
    const page = boundsAt(image.getBoundingClientRect(), index)?.page;
    if (
      !source.captionMarkers.every(
        (id) =>
          (markerPages[id] ?? []).length === 1 && markerPages[id][0] === page,
      )
    )
      figureFailures.push({
        id: source.id,
        reason: "image and caption are on different pages",
        page,
      });
  }
  const listLabels = [];
  for (const entry of contract.listItems) {
    let found = false;
    for (const root of roots) {
      const elements = Array.from(root.querySelectorAll("li"));
      const li = elements
        .filter((el) => compact(el.textContent).includes(entry.marker))
        .at(-1);
      if (!li) continue;
      const list = li.closest("ol");
      if (!list) continue;
      // React list node views add wrappers between OL and LI. Use ownership
      // by nearest OL on both surfaces, rather than assuming direct children.
      const siblings = Array.from(list.querySelectorAll("li")).filter(
        (el) => el.closest("ol") === list,
      );
      const value = li.hasAttribute("value")
        ? Number(li.getAttribute("value"))
        : Number(list.getAttribute("start") ?? 1) + siblings.indexOf(li);
      listLabels.push({
        marker: entry.marker,
        expected: entry.value,
        actual: value,
        valid: value === entry.value,
      });
      found = true;
      break;
    }
    if (!found)
      listLabels.push({
        marker: entry.marker,
        expected: entry.value,
        valid: false,
        reason: "list marker not found",
      });
  }
  const headers = [];
  if (print) {
    for (let index = 0; index < roots.length; index++)
      for (const figure of roots[index].querySelectorAll(
        'figure[data-type="figureTable"]',
      )) {
        const caption = figure.querySelector("figcaption"),
          table = figure.querySelector("table");
        const header =
          kind === "fragments"
            ? Array.from(table?.querySelectorAll("th") ?? [])
                .map((cell) => cell.textContent)
                .join("")
            : (table?.querySelector("thead")?.textContent ?? "");
        if (kind === "fragments" && !caption && !header) continue;
        headers.push({
          page: index + 1,
          id: figure.id || figure.getAttribute("data-id"),
          caption: caption?.textContent ?? "",
          number: caption?.getAttribute(
            kind === "fragments" ? "data-label" : "data-numbering",
          ),
          header,
        });
      }
    for (let index = 0; index < roots.length; index++)
      for (const table of roots[index].querySelectorAll("table")) {
        if (
          table
            .closest('figure[data-type="figureTable"]')
            ?.querySelector("table") === table
        )
          continue;
        const header = Array.from(table.querySelectorAll("th"))
          .filter((cell) => cell.closest("table") === table)
          .map((cell) => cell.textContent)
          .join("");
        if (header) headers.push({ page: index + 1, caption: "", header });
      }
  } else {
    for (const item of (surface?.layout ?? window.layout()).furniture ?? []) {
      const template = document.createElement("div");
      template.innerHTML = item.html;
      headers.push({
        page: Math.floor(item.top / geometry.stride) + 1,
        caption: template.querySelector("figcaption")?.textContent ?? "",
        number: template
          .querySelector("figcaption")
          ?.getAttribute("data-label"),
        header: Array.from(
          template.querySelectorAll("th"),
          (el) => el.textContent,
        ).join(""),
      });
    }
  }
  const tableFailures = [];
  const repeatHeader = print
    ? (surface?.geometry?.repeatTableHeader ?? true)
    : geometry.repeatTableHeader;
  const repeatCaption = print
    ? (surface?.geometry?.repeatTableCaption ?? true)
    : geometry.repeatTableCaption;
  for (const header of headers) {
    const captionMarkers = header.caption.match(token) ?? [];
    const source = contract.tables.find(
      (item) =>
        item.captionMarkers.some((id) => captionMarkers.includes(id)) ||
        (!repeatCaption &&
          item.headerMarkers.length &&
          item.headerMarkers.every((id) =>
            compact(header.header).includes(id),
          )),
    );
    if (!source) {
      const grid = contract.grids.find(
        (item) =>
          item.headerMarkers.length &&
          item.headerMarkers.every((id) => compact(header.header).includes(id)),
      );
      if (!header.caption && grid) continue;
      tableFailures.push({ reason: "unmatched caption", ...header });
      continue;
    }
    if (
      repeatHeader &&
      !source.headerMarkers.every((id) => compact(header.header).includes(id))
    )
      tableFailures.push({ reason: "missing original header", ...header });
    if (
      repeatCaption &&
      !source.captionMarkers.every((id) => compact(header.caption).includes(id))
    )
      tableFailures.push({ reason: "missing original caption", ...header });
    if (repeatCaption && !header.number)
      tableFailures.push({ reason: "missing table numbering", ...header });
    else if (
      repeatCaption &&
      header.number.match(/\d+\.\d+/)?.[0] !== source.number
    )
      tableFailures.push({ reason: "incorrect table numbering", ...header });
  }
  for (const table of contract.tables) {
    if (!repeatCaption && (!repeatHeader || !table.headerMarkers.length))
      continue;
    const bodyPages = Array.from(
      new Set(table.bodyMarkers.flatMap((id) => markerPages[id] ?? [])),
    )
      .filter(Boolean)
      .sort((a, b) => a - b);
    for (const page of bodyPages.slice(1)) {
      if (
        !headers.some(
          (item) =>
            item.page === page &&
            (!repeatCaption ||
              table.captionMarkers.every((id) =>
                compact(item.caption).includes(id),
              )) &&
            (!repeatHeader ||
              table.headerMarkers.every((id) =>
                compact(item.header).includes(id),
              )),
        )
      )
        tableFailures.push({
          reason: "body continuation without original caption/header",
          id: table.id,
          page,
        });
    }
  }
  for (const grid of contract.grids) {
    if (!repeatHeader) continue;
    if (!grid.headerMarkers.length) continue;
    const bodyPages = Array.from(
      new Set(grid.bodyMarkers.flatMap((id) => markerPages[id] ?? [])),
    )
      .filter(Boolean)
      .sort((a, b) => a - b);
    for (const page of bodyPages.slice(1))
      if (
        !headers.some(
          (item) =>
            item.page === page &&
            grid.headerMarkers.every((id) => compact(item.header).includes(id)),
        )
      )
        tableFailures.push({
          reason:
            "standalone/nested table continuation without original header",
          page,
          headerMarkers: grid.headerMarkers,
        });
  }
  const labels = Array.from(
    roots.flatMap((root) =>
      Array.from(
        root.querySelectorAll(
          '[data-type="ref-component"],a.imagefigure,a.figuretable,a.equation',
        ),
      ),
    ),
    (el) => el.textContent.replace(/\s+/g, " ").trim(),
  );
  const citations = roots.flatMap((root) =>
    Array.from(root.querySelectorAll(print ? "a[data-cite]" : "cite"), (el) =>
      el.textContent.replace(/\s+/g, " ").trim(),
    ),
  );
  const variables = roots.flatMap((root) =>
    Array.from(root.querySelectorAll("[data-variable]"), (el) =>
      el.textContent.replace(/\s+/g, " ").trim(),
    ),
  );
  for (const page of metrics) {
    page.usedFraction = Number.isFinite(page.maxBottom)
      ? Math.min(1, Math.max(0, page.maxBottom / page.height))
      : 0;
    page.blank = !page.lines;
    delete page.minTop;
    delete page.maxBottom;
    page.chapterMarkers = Object.values(markerPages).filter((values) =>
      values.includes(page.page),
    ).length;
    page.generatedOnly =
      print &&
      page.chapterMarkers === 0 &&
      !!roots[page.page - 1].querySelector(".static-chapter");
  }
  return {
    pages: pages.length,
    chapterPages: metrics.filter((page) => !page.generatedOnly).length,
    generatedPages: metrics.filter((page) => page.generatedOnly).length,
    metrics,
    markerCounts,
    markerPages,
    missing,
    duplicated,
    unknown,
    order,
    literalFailures,
    figureFailures,
    headingFailures,
    clipping,
    atoms,
    headers,
    tableFailures,
    forcedBreaks,
    listLabels,
    referenceLabels: labels,
    citations,
    variables,
  };
}

function contractFor(doc) {
  let serial = 0;
  const markers = [],
    repeatable = [],
    groups = [],
    forcedBreaks = [],
    tables = [],
    listItems = [],
    grids = [],
    literalBlocks = [],
    images = [],
    headingPairs = [];
  const inlineCounts = { references: 0, citations: 0, variables: 0 };
  const tokens = (node) => JSON.stringify(node).match(/M\d{6}X/g) ?? [];
  const walk = (node, repeat = false, parentType) => {
    if (node.type === "refComponent") inlineCounts.references++;
    if (node.type === "cite") inlineCounts.citations++;
    if (node.type === "variable") inlineCounts.variables++;
    if (node.type === "text") {
      const values = node.text.match(/M\d{6}X/g) ?? [];
      markers.push(...values);
      if (repeat) repeatable.push(...values);
      return;
    }
    if (["paragraph", "figcaption", "heading", "codeBlock"].includes(node.type))
      groups.push({ id: ++serial, markers: tokens(node) });
    if (
      ["paragraph", "heading"].includes(node.type) &&
      node.attrs?.id &&
      node.content?.length &&
      node.content.every(
        (child) => child.type === "text" || child.type === "hardBreak",
      )
    )
      literalBlocks.push({
        id: node.attrs.id,
        text: node.content.map((child) => child.text ?? "").join(""),
        repeatable: repeat,
      });
    if (node.type === "imageFigure")
      images.push({
        id: node.attrs.figureId ?? node.attrs.id,
        captionMarkers: tokens(
          node.content.find((child) => child.type === "figcaption"),
        ),
      });
    if (node.type === "figureTable") {
      const caption = node.content.find((child) => child.type === "figcaption"),
        table = node.content.find((child) => child.type === "table");
      const heads = table.content.filter((row) =>
        row.content.every((cell) => cell.type === "tableHeader"),
      );
      const headerMarkers = tokens(heads);
      tables.push({
        id: node.attrs.id,
        number: `1.${tables.length + 1}`,
        captionMarkers: tokens(caption),
        headerMarkers,
        bodyMarkers: tokens(table).filter((id) => !headerMarkers.includes(id)),
      });
    }
    if (node.type === "orderedList")
      node.content.forEach((child, index) => {
        const first = tokens(child.content[0])[0];
        if (first)
          listItems.push({
            marker: first,
            value: (node.attrs?.start ?? 1) + index,
          });
      });
    if (node.type === "table" && parentType !== "figureTable") {
      const headerMarkers = tokens(
        node.content.filter((row) =>
          row.content.every((cell) => cell.type === "tableHeader"),
        ),
      );
      grids.push({
        headerMarkers,
        bodyMarkers: tokens(node).filter((id) => !headerMarkers.includes(id)),
      });
    }
    const children = node.content ?? [];
    for (let i = 0; i < children.length; i++) {
      if (
        children[i].type === "heading" &&
        children[i + 1]?.type !== "horizontalRule"
      ) {
        const heading = tokens(children[i]).at(-1),
          following = children[i + 1] && tokens(children[i + 1])[0];
        if (heading && following) headingPairs.push({ heading, following });
      }
      if (children[i].type === "horizontalRule") {
        const before = children.slice(0, i).flatMap(tokens).at(-1),
          after = children.slice(i + 1).flatMap(tokens)[0];
        if (before && after) forcedBreaks.push({ before, after });
      }
      walk(
        children[i],
        repeat ||
          node.type === "tableHeader" ||
          (node.type === "figureTable" && children[i].type === "figcaption"),
        node.type,
      );
    }
  };
  const flows = [];
  const collectFlow = (node, flow) => {
    if (node.type === "text") {
      flow.push(...(node.text.match(/M\d{6}X/g) ?? []));
      return;
    }
    if (node.type === "figureTable" || node.type === "table") {
      const anchor = tokens(node)[0];
      if (anchor) flow.push(anchor);
      const table =
        node.type === "figureTable"
          ? node.content.find((child) => child.type === "table")
          : node;
      for (const row of table.content)
        for (const cell of row.content) {
          const child = [];
          flows.push(child);
          collectFlow(cell, child);
        }
      return;
    }
    for (const child of node.content ?? []) collectFlow(child, flow);
  };
  const main = [];
  flows.push(main);
  collectFlow(doc, main);
  walk(doc);
  for (const flow of flows)
    if (flow.length > 1) groups.push({ id: `flow-${++serial}`, markers: flow });
  return {
    markers,
    repeatable,
    groups,
    forcedBreaks,
    tables,
    listItems,
    grids,
    inlineCounts,
    literalBlocks,
    images,
    headingPairs,
  };
}

function verdict(result) {
  return {
    content:
      result.missing.length === 0 &&
      result.duplicated.length === 0 &&
      result.unknown.length === 0 &&
      result.order.length === 0 &&
      result.literalFailures.length === 0,
    figureCaptions: result.figureFailures.length === 0,
    headingKeep: result.headingFailures.length === 0,
    bounds: result.clipping.length === 0 && result.atoms.length === 0,
    forcedBreaks: result.forcedBreaks.every((item) => item.valid),
    tableContinuation: result.tableFailures.length === 0,
    listNumbering: result.listLabels.every((item) => item.valid),
  };
}

module.exports = {
  cases,
  contractFor,
  auditSurface,
  verdict,
};
