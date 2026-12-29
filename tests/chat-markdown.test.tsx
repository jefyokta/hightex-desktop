import { expect, test } from "bun:test";
import { renderToStaticMarkup } from "react-dom/server";
import { ChatMarkdown } from "@/mcp/chat-markdown";
import { appendReply, type ChatMessage } from "@/mcp/chat-thread";

const render = (text: string) => renderToStaticMarkup(<ChatMarkdown text={text}/>);

test("partial replies stay readable and complete in the same message", () => {
  const first: ChatMessage[] = [{ role: "agent", text: "## Results\n\n**inco" }];
  expect(render(first[0].text)).toContain("**inco");
  const complete = appendReply(first, { role: "agent", text: "ming**" }, true);
  expect(complete).toHaveLength(1);
  expect(render(complete[0].text)).toContain("<strong>incoming</strong>");
  expect(first[0].text).toEndWith("inco");
});

test("chat supports code, math and tables with copy controls", () => {
  const html = render("|A|B|\n|-|-|\n|1|2|\n\n~~~ts\nconst a = 4\n~~~\n\n$x^2$\n\n$$\nx+y\n$$");
  expect(html).toContain("<table>");
  expect(html).toContain("language-ts");
  expect(html).toContain("katex-display");
  expect(html.match(/class="chat-copy"/g)).toHaveLength(4);
});

test("untrusted markdown has no embedded resources, executable markup or internal links", () => {
  const html = render("![alt](https://example.org/image) [local](file:///tmp/example) [bad](javascript:alert) [ok](https://example.org)\n\n<script>unsafe()</script>\n\n$\\includegraphics{https://example.org/image}$");
  expect(html).not.toMatch(/<img|<script|file:|javascript:/);
  expect(html).toContain('href="https://example.org"');
});

test("incomplete formulas and invalid LaTeX fall back to readable source", () => {
  expect(render("Still typing $x^")).toContain("Still typing $x^");
  const invalid = render("$\\notACommand{a}$");
  expect(invalid).toContain("notACommand");
  expect(invalid).not.toContain('class="katex-error"');
});
