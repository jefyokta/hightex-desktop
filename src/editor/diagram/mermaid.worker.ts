import "mermaid/dist/mermaid.min.js";

Object.defineProperty(self, "fetch", {
  value: async () => { 
    throw new Error("External resources are disabled"); 
  },
});
const engine = (globalThis as unknown as { mermaid: typeof import("mermaid").default }).mermaid;
engine.initialize({ startOnLoad: false, securityLevel: "strict", fontFamily: "Geist" });
self.onmessage = async ({ data }: MessageEvent<string>) => {
  try {
    const { svg } = await engine.render("diagram", data);
    self.postMessage({ svg });
  } catch (error) {
    self.postMessage({ error: error instanceof Error ? error.message : String(error) });
  }
};
