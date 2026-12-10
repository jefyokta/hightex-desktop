import { Engine } from "@/compiler/engine";
import { useEffect, useRef } from "react";
import { usePrintable } from "@/hooks/use-printable";
import { reportPrintError } from "@/utils/print-request";
import { useOutletContext, useParams } from "react-router-dom";
import { StaticPages } from "@/compiler/static-pages";
import { CVPageBuilder } from "@/compiler/builder/cv-builder";
import { t } from "@/utils/lang";
import type { CategoryTemplates } from "@/document-engine/category";

export const FullDocument = () => {
  const sourceRef = useRef<HTMLDivElement | null>(null);
  const renderRef = useRef<HTMLDivElement | null>(null);
  const parserRef = useRef<HTMLDivElement | null>(null);

  const { document, profile, ready } = usePrintable();
  const { waterMark = false } = useParams();
  const category = useOutletContext<CategoryTemplates | undefined>();
  useEffect(() => {
    if (
      !ready ||
      !document ||
      !profile ||
      !sourceRef.current ||
      !renderRef.current ||
      !parserRef.current ||
      !document.ready
    ) {
      return;
    }
    let active = true;
    let front: ReturnType<CategoryTemplates["front"]> | undefined;
    try {
      front = category?.front(sourceRef.current, parserRef.current);
    } catch (error) {
      reportPrintError(document.id, error);
      return;
    }
    const engine = Engine.getInstance()
      .mount(parserRef.current)
      .withConfig({
        parser: {
          mode: "full",
          document,
        },
        paged: {
          renderTo: renderRef.current!,
          content: sourceRef.current,
        },
        profile,
        category,
        categorySlots: front?.slots,
        categoryFrontNodes: front?.nodes,
        waterMark: Boolean(waterMark),
      })
      .interactable()
      .whenPagesCreated(async (e) => {
        await CVPageBuilder.create(e).then((_) => {
          window.dispatchEvent(new CustomEvent("document:rendered"));
          if (e.error) {
            throw e.error;
          }
        });
      });
    engine
      .run()
      .then(async () => {
        if (active) await engine.createPaged();
      })
      .catch((e) => {
        if (active) reportPrintError(document.id, e);
      });
    return () => {
      active = false;
      engine.destroy();
      front?.dispose();
    };
  }, [document, profile, ready, category, waterMark]);

  if (!document) {
    return null;
  }
  const categoryVariant: CategoryVariant =
    document.category?.variant ?? "thesis";

  const FrontPages = StaticPages.create(categoryVariant);

  return (
    <>
      <div ref={sourceRef} style={{ display: "none" }}>
        {profile?.incomplete && <p>{t("document_profile.print_missing")}</p>}
        {!category && <FrontPages />}

        <div className="content" ref={parserRef}></div>
      </div>
      <div ref={renderRef}></div>
    </>
  );
};
