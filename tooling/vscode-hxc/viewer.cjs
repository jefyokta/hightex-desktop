"use strict";

const { randomBytes } = require("node:crypto");
const { readFileSync } = require("node:fs");
const { join } = require("node:path");

// Only the bundled controller runs in the outer document. Document data is
// transferred by postMessage or escaped JSON, never interpolated into markup.
function previewHtml(frame) {
  const nonce = randomBytes(24).toString("base64");
  const initial = frame ? JSON.stringify(frame).replace(/</g, "\\u003c") : "null";
  const load = (file) => readFileSync(join(__dirname, file), "utf8");
  return `<!doctype html><html lang="en"><head>
<meta charset="utf-8">
<meta http-equiv="Content-Security-Policy" content="default-src 'none'; script-src 'nonce-${nonce}'; style-src 'unsafe-inline'; img-src data:; font-src data:; frame-src 'self'; base-uri 'none'; form-action 'none'">
<title>HXC Preview</title><style>${load("viewer.css")}</style>
</head><body>
<header>
  <select aria-label="Document section" disabled></select>
  <div class="group">
    <button id="prev" disabled title="Previous page" aria-label="Previous page">‹</button>
    <span id="page">– / –</span>
    <button id="next" disabled title="Next page" aria-label="Next page">›</button>
  </div>
  <div class="group">
    <button id="minus" disabled aria-label="Zoom out">−</button>
    <button id="zoom" disabled title="Fit width">Fit</button>
    <button id="plus" disabled aria-label="Zoom in">+</button>
  </div>
  <button id="pdf" ${frame ? "hidden" : ""} disabled>Generate PDF</button>
</header>
<div id="bar"><i></i><span role="status" id="status">Connecting to Desktop…</span>
  <button id="refresh" ${frame ? "hidden" : ""} title="Refresh preview">Refresh</button></div>
<pre hidden role="alert"></pre>
<main><div id="canvas"></div></main>
<script nonce="${nonce}">const initialFrame = ${initial};\n${load("viewer.js")}</script></body></html>`;
}

module.exports = { previewHtml };
