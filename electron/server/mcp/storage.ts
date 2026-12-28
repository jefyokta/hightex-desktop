import { mkdirSync, readFileSync, renameSync, unlinkSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { randomUUID } from "node:crypto";
import type { Access } from "../../../shared/mcp";

export class McpStorage {
  constructor(private directory: string) {}

  read(name: string) {
    try { return JSON.parse(readFileSync(join(this.directory, name), "utf8")) as unknown; }
    catch (error) {
      if ((error as NodeJS.ErrnoException).code !== "ENOENT") throw error;
    }
  }

  remove(name: string) {
    try { unlinkSync(join(this.directory, name)); }
    catch (error) {
      if ((error as NodeJS.ErrnoException).code !== "ENOENT") throw error;
    }
  }

  save(name: string, data: unknown) {
    mkdirSync(this.directory, { recursive: true, mode: 0o700 });
    const temp = join(this.directory, randomUUID());
    writeFileSync(temp, JSON.stringify(data), { mode: 0o600, flag: "wx" });
    renameSync(temp, join(this.directory, name));
  }
}

export class McpAccessHistory {
  constructor(private store: McpStorage) {}
  entries() {
    const saved = (this.store.read("history.json") ?? []) as Access[];
    const recent = saved.filter(e => e.at > Date.now() - 30 * 86400000).slice(0, 100);
    if (saved.length !== recent.length) this.store.save("history.json", recent);
    return recent;
  }
  record({ name, os, ip, kind, result, mode, url, at }: Access) {
    this.store.save("history.json", [{ name, os, ip, kind, result, mode, url, at }, ...this.entries()].slice(0, 100));
  }
  clear() { this.store.save("history.json", []); }
}
