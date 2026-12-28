const assert = require("node:assert/strict");

// Interpose on ES module imports only in the table profiling fixture.
// The real modules still own the implementation and their original promises.
const modules = new Map([
  ["paginate-table", ["paginateTable"]],
  ["table-source", ["tableSource", "tableOpeningFlow", "collectTableFlow"]],
  ["table-furniture", ["tableFurniture"]],
  ["table-breaks", ["tableBreaks", "applyTableBreaks"]],
]);
const prefix = "\0profile-table:";

exports.plugin = {
  name: "profile-pagination-tables",
  enforce: "pre",
  resolveId(source, importer) {
    if (importer?.endsWith("/pagination-engine/measurement/measure-chapter.ts") &&
        source === "../tables/paginate-table") return prefix + "paginate-table";
    if (importer?.endsWith("/pagination-engine/tables/paginate-table.ts") &&
        source.startsWith("./") && modules.has(source.slice(2))) return prefix + source.slice(2);
  },
  load(id) {
    if (!id.startsWith(prefix)) return;
    const file = id.slice(prefix.length);
    return `
      import * as original from "/src/pagination-engine/tables/${file}.ts";
      ${modules.get(file).map(name => `
        export function ${name}(...args) {
          const profile = window.benchmark?.profile;
          if (!profile) return original.${name}(...args);
          return profile.time("${name}", original.${name}, undefined, args);
        }
      `).join("\n")}
    `;
  },
};

// Flat fixtures contain one table per pass. The opening applies all preceding
// paragraphs as well, so keep it separate from table-only observations.
exports.breakdown = (edit) => {
  const events = (name) => edit.phases.filter(event => event.phase === name);
  const sum = (entries) => entries.reduce((total, event) => total + event.ms, 0);
  const duration = (name) => sum(events(name));
  const tables = events("paginateTable");
  const cells = events("collectTableFlow");
  for (const name of ["paginateTable", "tableSource", "tableFurniture", "tableOpeningFlow", "collectTableFlow"])
    assert.equal(events(name).length, edit.passes, name);

  // One flush at the table opening and one at the end of each pass.
  const flushes = events("flow.apply");
  assert.equal(flushes.length, edit.passes * 2);
  const openings = tables.map((table, index) => {
    const opening = flushes[2 * index];
    assert.ok(table.start <= opening.start && opening.start + opening.ms <= cells[index].start);
    return opening;
  });
  const breakChecks = events("tableBreaks").length;
  assert.ok(breakChecks > 0, "Table must cross a page boundary");
  assert.equal(events("applyTableBreaks").length, breakChecks);
  assert.equal(events("rows.grow").length, breakChecks);

  // paginateTable reads the row bounds synchronously between freeze and
  // the first break check on each page. Include any browser layout it forces.
  let rowScan = 0;
  for (const [index, event] of edit.phases.entries()) {
    if (event.phase !== "rows.freeze") continue;
    const next = edit.phases[index + 1];
    assert.equal(next.phase, "tableBreaks");
    rowScan += next.start - (event.start + event.ms);
  }

  const parts = {
    grid: duration("tableSource"),
    repeats: duration("tableFurniture"),
    opening: duration("tableOpeningFlow"),
    precedingAndOpening: sum(openings),
    cells: sum(cells),
    rowScan,
    rowUpdates: duration("rows.freeze") + duration("rows.refresh") + duration("rows.grow"),
    chooseBreaks: duration("tableBreaks"),
    applyBreaks: duration("applyTableBreaks"),
  };
  const total = sum(tables);
  const remaining = total - Object.values(parts).reduce((a, b) => a + b, 0);
  assert.ok(remaining >= 0, "Overlapping table measurements");
  return { total, breakChecks, ...parts, remaining };
};
