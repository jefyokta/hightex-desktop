export class TOABuilder {
  createAliasList(alias: Omit<Alias, "documentId">): HTMLElement {
    const parent = document.createElement("div");

    parent.className = "hxc-abbreviation-row";

    const key = document.createElement("div");
    key.textContent = alias.key;

    const separator = document.createElement("div");
    separator.textContent = ":";

    const value = document.createElement("div");
    value.textContent = alias.value;

    parent.append(key, separator, value);

    return parent;
  }
}
