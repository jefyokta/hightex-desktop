import { createContext, memo, useContext } from "react";
import Markdown, { type Components } from "react-markdown";
import remarkGfm from "remark-gfm";
import remarkMath from "remark-math";
import rehypeKatex from "rehype-katex";
import type { Element, ElementContent } from "hast";
import { Copy, ExternalLink } from "lucide-react";
import { toast } from "sonner";
import { editorReferences } from "@/workspaces/editor/references";
import { referenceSourceUrl } from "@/utils/reference-details";
import { t } from "@/utils/lang";
import { copy } from "./copy-action";
import "katex/dist/katex.css";

function source(node: ElementContent): string {
  if (node.type === "text") return node.value;
  return node.type === "element" ? node.children.map(source).join("") : "";
}

function annotation(node: Element): string | undefined {
  if (node.tagName === "annotation") return source(node);
  for (const child of node.children) {
    if (child.type !== "element") continue;
    const match = annotation(child);
    if (match) return match;
  }
}

const InsideSource = createContext(false);

function CopyButton({ value, label }: { value: string; label: string }) {
  if (useContext(InsideSource)) return null;
  return <button type="button" className="chat-copy" aria-label={label} title={label}
    onClick={() => void copy(value)}><Copy size={13} aria-hidden /></button>;
}

const components: Components = {
  img: ({ alt }) => <>{alt}</>,
  a: ({ href, children }) => {
    const url = href && /^https:\/\//i.test(href) && referenceSourceUrl(href);
    if (!url) return <>{children}</>;
    return <button type="button" className="chat-source" title={url} onClick={async () => {
      try {
        await editorReferences.openSource(url);
      } catch {
        toast.error(t("citation.viewer.open_failed"), { id: "chat-source-error" });
      }
    }}><InsideSource.Provider value>{children}</InsideSource.Provider><ExternalLink size={12} aria-hidden /></button>;
  },
  table: ({ children }) => <div className="chat-overflow"><table>{children}</table></div>,
  pre: ({ node, children }) => {
    const code = node?.children[0];
    if (code?.type !== "element") return <pre>{children}</pre>;
    const language = String(code.properties.className ?? "").match(/language-([^, ]+)/)?.[1];
    return <div className="chat-code">
      <div><span>{language || t("writing.chatCode")}</span>
        <CopyButton value={source(code).replace(/\n$/, "")} label={t("writing.copyCode")} />
      </div>
      <pre>{children}</pre>
    </div>;
  },
  span: ({ node, children, ...props }) => {
    if (props.className === "katex-error") return <code>{children}</code>;
    const latex = node && props.className === "katex" ? annotation(node) : undefined;
    const content = <span {...props}>{children}</span>;
    return latex ? <span className="chat-math">{content}
      <CopyButton value={latex} label={t("writing.copyFormula")} /></span> : content;
  },
};

export const ChatMarkdown = memo(function ChatMarkdown({ text }: { text: string }) {
  return <div className="chat-markdown">
    <Markdown skipHtml remarkPlugins={[remarkGfm, remarkMath]}
      rehypePlugins={[[rehypeKatex, { trust: false, maxSize: 20, maxExpand: 500, errorColor: "currentColor" }]]}
      components={components}>{text}</Markdown>
    <button type="button" className="chat-copy" onClick={() => void copy(text)}>
      <Copy size={13} aria-hidden />{t("writing.copyAnswer")}
    </button>
  </div>;
});
