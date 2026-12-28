import type { DocumentStorage } from ".";

/** Hints and abbreviation sheets share the aliases of one loaded document. */
export class DocumentAliases {
  private readonly entries = new Map<string, string>();
  private revision = 0;

  constructor(
    private readonly id: string,
    private readonly assets: DocumentStorage["assets"],
  ) {}

  get hints(): ReadonlyMap<string, string> {
    return this.entries;
  }

  async load() {
    const revision = ++this.revision;
    const rows = await this.assets.aliases(this.id);
    if (revision === this.revision) {
      this.entries.clear();
      for (const { key, value } of rows) this.entries.set(key, value);
    }
  }

  async set(key: string, value: string) {
    await this.assets.setAlias(key, value, this.id);
    this.revision++;
    this.entries.set(key, value);
  }

  async remove(key: string) {
    await this.assets.removeAlias(this.id, key);
    this.revision++;
    this.entries.delete(key);
  }
}
