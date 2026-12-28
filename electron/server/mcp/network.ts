import { networkInterfaces } from "node:os";
import { privateIPv4, type McpSettings } from "../../../shared/mcp";

export class McpNetwork {
  constructor(private list = networkInterfaces) {}
  interfaces() {
    return Object.entries(this.list()).flatMap(([name, addresses]) =>
      (addresses ?? []).filter(a => !a.internal && a.family === "IPv4" && privateIPv4(a.address))
        .map(a => ({ name, ip: a.address })));
  }

  matches(lan: McpSettings["lan"]) {
    if (!lan) return true;
    const matches = this.interfaces().filter(a => a.ip === lan.ip);
    return matches.length === 1 && matches[0].name === lan.name;
  }

  watch(lan: McpSettings["lan"], changed: () => void) {
    if (!lan) return () => {};
    const timer = setInterval(() => {
      if (!this.matches(lan)) changed();
    }, 2000);
    timer.unref();
    return () => clearInterval(timer);
  }
}
