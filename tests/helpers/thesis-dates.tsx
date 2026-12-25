import { renderToStaticMarkup } from "react-dom/server";
import { PrintableContextProvider } from "../../src/hooks/use-printable";
import { AbstractEnglish, AbstractIndonesian } from "../../src/compiler/sheets/abstracts";
import { Statement } from "../../src/compiler/sheets/statement";
import { Constent } from "../../src/compiler/sheets/consent";
import { Validity } from "../../src/compiler/sheets/validity";

export const dates = {
  consentDate: new Date(2026, 0, 1),
  defenseDate: new Date(2026, 0, 3),
  validityDate: new Date(2026, 0, 5),
  statementDate: new Date(2026, 0, 7),
};

export function sheets(config: HighTexConfig) {
  const value = {
    document: { getDocument: () => ({
      title: "TA", altTitle: "Thesis", config, keywords: { english: [], indonesian: [] },
    }) },
    profile: { name: "Student", nim: "123", advisorName: "Advisor", advisorNip: "456" },
  } as unknown as React.ComponentProps<typeof PrintableContextProvider>["value"];
  return renderToStaticMarkup(
    <PrintableContextProvider value={value}>
      <Constent />
      <Validity />
      <AbstractIndonesian />
      <AbstractEnglish />
      <Statement config={config} />
    </PrintableContextProvider>,
  );
}
