import Markdown from "react-markdown";
import remarkGfm from "remark-gfm";
import { referenceSourceUrl } from "@/utils/reference-details";

export function NoticeMarkdown({ body, openLink }: { body: string; openLink(url: string): void }) {
  return (
    <div className="space-y-2 text-sm leading-relaxed [overflow-wrap:anywhere] [&_p]:whitespace-pre-wrap
      [&_ul]:list-disc [&_ol]:list-decimal [&_ul]:pl-5 [&_ol]:pl-5 [&_pre]:overflow-auto
      [&_blockquote]:border-l-2 [&_blockquote]:pl-3 [&_strong]:font-semibold
      [&_:is(h1,h2,h3,h4,h5,h6)]:font-semibold [&_table]:block [&_table]:overflow-auto [&_td]:px-2">
      <Markdown skipHtml remarkPlugins={[remarkGfm]} components={{
        img: ({ alt }) => <>{alt}</>,
        a: ({ href, children }) => {
          const url = href && /^https:\/\//i.test(href) && referenceSourceUrl(href);
          if (!url) return <>{children}</>;
          return <button type="button" title={url} className="text-left text-primary underline underline-offset-2"
            onClick={() => openLink(url)}>{children}</button>;
        },
      }}>{body}</Markdown>
    </div>
  );
}
