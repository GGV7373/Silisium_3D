"use strict";
// Checks that docs.html can show every file in docs/, and that all links and pictures in them lead somewhere.
// Run with: node tests/docs.test.js
const fs = require("fs"),
  path = require("path"),
  assert = require("assert");
const root = path.join(__dirname, ".."),
  read = (f) => fs.readFileSync(path.join(root, f), "utf8"),
  { markdown, slug } = new Function(read("docs/markdown.js") + "\nreturn { markdown, slug };")();
const files = fs.readdirSync(path.join(root, "docs")).filter((f) => f.endsWith(".md")),
  shown = read("docs.html").match(/PAGES = \{(.*?)\}/s)[1],
  heads = {};
for (const f of files) {
  // ai.md is only for an AI, which reads the file itself
  assert(f == "ai.md" || new RegExp(`\\b${f.slice(0, -3)}"?:`).test(shown), `${f} is not in PAGES in docs.html`);
  heads[f] = markdown(read("docs/" + f)).heads.map((h) => h.id);
}
for (const f of files) {
  const { html } = markdown(read("docs/" + f), (a) => {
    if (/^https?:/.test(a)) return a;
    const [to, at] = a.split("#");
    assert(!to || fs.existsSync(path.join(root, "docs", to)), `${f}: ${a} is not there`);
    if (at && (!to || heads[to])) assert(heads[to || f].includes(at), `${f}: there is no heading for ${a}`);
    return a;
  });
  const text = html.replace(/<(pre|code)\b.*?<\/\1>/gs, "");
  assert(!/\*\*|\]\(|`|\0|^\s*[|#>]/m.test(text), `${f}: some Markdown was not understood: ${text.match(/.{0,40}(\*\*|\]\(|`|\0).{0,40}/)?.[0]}`);
  for (const t of ["ul", "ol", "li", "table", "p", "b", "a", "code"])
    assert.equal(html.split(`<${t}>`).length + html.split(`<${t} `).length, html.split(`</${t}>`).length + 1, `${f}: <${t}> is not closed`);
}
// the Help window leads to these pages too
for (const [, k] of read("demo.html").matchAll(/docs\.html\?([\w-]+)/g)) assert(files.includes(k + ".md"), `Help in demo.html leads to ${k}, which is not there`);
assert.equal(slug("Bend, twist and terrain"), "bend-twist-and-terrain");
const { html } = markdown("1. a\n   - b `<i>`\n\n   ```\n   c\n   ```\n\n2. <script>");
assert.equal(html, "<ol><li>a<ul><li>b <code>&lt;i&gt;</code></li></ul><pre tabindex=\"0\"><code>c</code></pre></li><li>&lt;script&gt;</li></ol>");
console.log("The documentation is OK.");
