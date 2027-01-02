import { expect, test } from "bun:test";
import { renderToStaticMarkup } from "react-dom/server";
import { NoticeMarkdown } from "../src/components/inbox/notice-markdown";

test("notices render Markdown and keep external navigation out of the Electron window", () => {
  const body = [
    "**Jadwal**", "", "- Senin", "- Selasa", "",
    "[Panduan](https://example.org/docs) [lokal](file:///tmp/x) [relatif](/admin)",
    "[akun](https://name@example.org) ![foto](https://example.org/track.png)",
    "", "<script>bad()</script>",
  ].join("\n");
  const html = renderToStaticMarkup(<NoticeMarkdown body={body} openLink={() => {}} />);
  expect(html).toContain("<strong>Jadwal</strong>");
  expect(html).toContain("<li>Senin</li>");
  expect(html.match(/<button/g)).toHaveLength(1);
  expect(html).toContain('title="https://example.org/docs"');
  expect(html).not.toMatch(/<a\b|<img|<script|file:|track.png|bad\(/);
});
