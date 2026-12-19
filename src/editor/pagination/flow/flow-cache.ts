import type { Node as ModelNode } from "@tiptap/pm/model";
import type { LineMetric } from "./text-lines";

interface CachedFlow {
  width: number;
  style: string;
  lines: LineMetric[];
}

/** Reuse immutable source measurements after schema round-trips, with bounded ownership. */
class SourceMeasurements<T> {
  private weak = new WeakMap<ModelNode, T>();
  private stable = new Map<
    string,
    { node: ModelNode; value: T; bytes: number }
  >();
  private bytes = 0;
  private readonly budget = 4 * 1024 * 1024;
  private key(node: ModelNode) {
    return node.attrs.id ? `${node.type.name}\0${node.attrs.id}` : undefined;
  }
  get(node: ModelNode) {
    const direct = this.weak.get(node);
    if (direct) return direct;
    const key = this.key(node),
      entry = key && this.stable.get(key);
    if (!entry || !entry.node.eq(node)) return;
    this.stable.delete(key!);
    this.stable.set(key!, entry);
    this.weak.set(node, entry.value);
    return entry.value;
  }
  set(node: ModelNode, value: T) {
    this.weak.set(node, value);
    const key = this.key(node);
    if (!key) return;
    const bytes =
      2 * (JSON.stringify(node.toJSON()).length + JSON.stringify(value).length);
    const previous = this.stable.get(key);
    if (previous) {
      this.bytes -= previous.bytes;
      this.stable.delete(key);
    }
    if (bytes > this.budget) return;
    while (this.stable.size && this.bytes + bytes > this.budget) {
      const oldest = this.stable.keys().next().value!;
      this.bytes -= this.stable.get(oldest)!.bytes;
      this.stable.delete(oldest);
    }
    this.stable.set(key, { node, value, bytes });
    this.bytes += bytes;
  }
  delete(node: ModelNode) {
    this.weak.delete(node);
    const key = this.key(node),
      entry = key && this.stable.get(key);
    if (entry) {
      this.bytes -= entry.bytes;
      this.stable.delete(key!);
    }
  }
  clear() {
    this.weak = new WeakMap();
    this.stable.clear();
    this.bytes = 0;
  }
}

export interface FurnitureMeasurement {
  height: number;
  html: string;
  compact: boolean;
}

/** Model nodes are immutable: unchanged paragraphs can reuse line measurements. */
export class FlowCache {
  private entries = new SourceMeasurements<CachedFlow>();
  private furniture = new SourceMeasurements<{
    key: string;
    value: FurnitureMeasurement;
  }>();
  measured = 0;
  reused = 0;
  get(node: ModelNode, width: number, style: string) {
    const entry = this.entries.get(node);
    // Even a fractional width change can move the last word to the next line.
    if (entry && entry.width === width && entry.style === style) {
      this.reused++;
      return entry.lines;
    }
    return undefined;
  }
  set(node: ModelNode, width: number, style: string, lines: LineMetric[]) {
    this.measured++;
    this.entries.set(node, { width, style, lines });
  }
  invalidate(node: ModelNode) {
    this.entries.delete(node);
    this.furniture.delete(node);
    node.descendants((child) => {
      this.entries.delete(child);
      this.furniture.delete(child);
    });
  }
  clear() {
    this.entries.clear();
    this.furniture.clear();
  }
  getFurniture(node: ModelNode, key: string) {
    const entry = this.furniture.get(node);
    return entry?.key === key ? entry.value : undefined;
  }
  setFurniture(node: ModelNode, key: string, value: FurnitureMeasurement) {
    this.furniture.set(node, { key, value });
  }
}
