import { sourceIssue } from "./source";

export type DiagramTemplate = { name: string; code: string };
const prefix = "hightex:mermaid:v1:";

// Electron assigns each workspace its own origin. Keep a separate key per
// template so saving in another window cannot replace the whole collection.
export class DiagramTemplates {
  constructor(private readonly storage: () => Storage) {}

  list(): DiagramTemplate[] {
    const store = this.storage();
    const items: DiagramTemplate[] = [];
    for (let index = 0; index < store.length; index++) {
      const key = store.key(index);
      if (!key?.startsWith(prefix)) continue;
      const name = key.slice(prefix.length);
      const code = store.getItem(key);
      if (name && code && !sourceIssue(code)) items.push({ name, code });
    }
    return items.sort((a, b) => a.name.localeCompare(b.name));
  }

  save(name: string, code: string) {
    const store = this.storage();
    const key = prefix + name.trim();
    if (key === prefix || sourceIssue(code)) return false;
    if (store.getItem(key) !== null) return false;
    store.setItem(key, code);
    return true;
  }

  remove(template: DiagramTemplate) {
    const store = this.storage();
    const key = prefix + template.name;
    if (store.getItem(key) === template.code) store.removeItem(key);
  }
}

export const workspaceTemplates = new DiagramTemplates(() => window.localStorage);
