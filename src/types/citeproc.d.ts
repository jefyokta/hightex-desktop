declare module "citeproc" {
  export default class CSL {
    static Engine: new (
      system: {
        retrieveLocale(language: string): string;
        retrieveItem(id: string): Record<string, unknown>;
      },
      style: string,
      language: string,
      forceLanguage: boolean,
    ) => {
      rebuildProcessorState(
        citations: { citationID: string; citationItems: { id: string }[]; properties: { noteIndex: number; mode?: "composite" } }[],
        format: "text" | "html",
        uncited: string[],
      ): [string, number, string][];
      setOutputFormat(format: "text" | "html"): void;
      makeCitationCluster(items: { id: string }[]): string;
      makeBibliography(): false | [{ entry_ids: string[][]; bibstart: string; bibend: string }, string[]];
    };
  }
}
