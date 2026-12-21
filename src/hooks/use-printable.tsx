import { getStrictContext } from "@/lib/get-strict-context";
import type { Document } from "@/editor/document";

type PrintableContextType = {
  document: Document | null;
  profile: DocumentProfile | null;
};
const [PrintableContextProvider, usePrintable] =
  getStrictContext<PrintableContextType>("PrintableContext");

export { usePrintable, PrintableContextProvider };
