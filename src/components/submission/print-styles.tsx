import { useAppLanguage } from "@/hooks/use-app-language";
import { useEffect, useState, type ReactNode } from "react";
import css from "@/css/document.css?url";
import tocCss from "@/css/toc.css?url";
import fontCss from "@/assets/fonts/style.css?url";
import katexCss from "katex/dist/katex.min.css?url";
import codeCss from "highlight.js/styles/github-dark.css?url";
import { createElementFromUrl } from "@/utils/create-element-from-url";
import { t } from "@/utils/lang";
import type { CategoryTemplates } from "@/document-engine/category";

export const PrintStyles = ({
  children,
  onError,
  category,
  portableAssets,
}: {
  children: ReactNode;
  onError?(error: unknown): void;
  category?: CategoryTemplates;
  portableAssets?: boolean;
}) => {
  useAppLanguage();
  const [ready, setReady] = useState(false);
  const [error, setError] = useState(false);
  useEffect(() => {
    let active = true;
    setReady(false);
    setError(false);
    const elements: HTMLElement[] = [];
    document
      .querySelectorAll('style, link[rel="stylesheet"]')
      .forEach((element) => element.remove());
    void (async () => {
      if (category) {
        if (portableAssets) await category.embedAssets();
        if (!active) return;
        elements.push(...category.styles());
        document.head.append(...elements);
      } else for (const url of [fontCss, katexCss, css, tocCss, codeCss]) {
        // Fetch raw CSS in development, using the existing print utility.
        const element = await createElementFromUrl(
          `${url}${url.includes("?") ? "&" : "?"}direct`,
        );
        if (!active) return;
        if (!element) throw new Error("Print stylesheet unavailable");
        elements.push(element);
        document.head.append(element);
      }
      await document.fonts.ready;
      if (active) setReady(true);
    })().catch((error) => {
      if (active) {
        setError(true);
        onError?.(error);
      }
    });
    return () => {
      active = false;
      elements.forEach((element) => element.remove());
    };
  }, [onError, category, portableAssets]);
  if (error)
    return <p role="alert">{t("submission_review.errors.preview_failed")}</p>;
  return ready ? children : null;
};
