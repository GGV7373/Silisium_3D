"use strict";
// Turns the Markdown used in this folder into HTML, for docs.html. Only what the pages here need: headings, lists,
// tables, code, quotes, links and pictures. tests/docs.test.js checks that nothing is left over.
const safe = (t) => t.replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]);
// the same names as on GitHub, so links work in both places
const slug = (t) => t.toLowerCase().replace(/[^\p{L}\p{N}\s_-]/gu, "").trim().replace(/\s/g, "-");
// `link` changes the address of links and pictures
function markdown(text, link = (a) => a) {
  const lines = text.replace(/\r/g, "").split("\n"),
    heads = [];
  const inline = (t) => {
    const code = [];
    const put = (h) => `\0${code.push(h) - 1}\0`;
    return safe(t.replace(/`([^`]+)`/g, (_, c) => put(`<code>${safe(c)}</code>`)))
      .replace(/&lt;br&gt;/g, "<br>")
      .replace(/&lt;(https:[^\s&]+)&gt;/g, (_, a) => put(`<a href="${a}">${a}</a>`))
      .replace(/!\[([^\]]*)\]\(([^)]+)\)/g, (_, alt, a) => put(`<img src="${link(a)}" alt="${alt}" loading="lazy">`))
      .replace(/\[([^\]]+)\]\(([^)]+)\)/g, (_, t, a) => put(`<a href="${link(a)}">`) + t + "</a>")
      .replace(/\*\*(.+?)\*\*/g, "<b>$1</b>")
      .replace(/\*([^*]+)\*/g, "<i>$1</i>")
      .replace(/\0(\d+)\0/g, (_, i) => code[i]);
  };
  // some lines without what is around them: a quote, or what belongs to one point in a list
  function blocks(a) {
    let out = "";
    for (let i = 0; i < a.length; ) {
      const l = a[i];
      const take = (ok) => {
        const from = i;
        while (i < a.length && ok(a[i], i)) i++;
        return a.slice(from, i);
      };
      let m;
      if (!l.trim()) i++;
      else if (l.startsWith("```")) {
        i++;
        out += `<pre tabindex="0"><code>${safe(take((q) => !q.startsWith("```")).join("\n"))}</code></pre>`;
        i++;
      } else if ((m = l.match(/^(#+) (.+)/))) {
        const id = slug(m[2].replace(/`/g, ""));
        heads.push({ n: m[1].length, id, text: m[2].replace(/[`*]/g, "") });
        out += `<h${m[1].length} id="${id}">${inline(m[2])}</h${m[1].length}>`;
        i++;
      } else if (l.startsWith(">")) out += `<blockquote>${blocks(take((q) => q.startsWith(">")).map((q) => q.replace(/^> ?/, "")))}</blockquote>`;
      else if (l.startsWith("|")) {
        const row = (q) => q.trim().replace(/^\||\|$/g, "").split("|").map((c) => inline(c.trim()));
        const [head, , ...rest] = take((q) => q.startsWith("|")).map(row);
        const top = head.some(Boolean) ? `<thead><tr>${head.map((c) => `<th scope="col">${c}</th>`).join("")}</tr></thead>` : "";
        const body = rest.map((r) => `<tr>${r.map((c) => `<td>${c}</td>`).join("")}</tr>`).join("");
        // it can be scrolled sideways on a phone, also with the keyboard
        out += `<div class="wide" tabindex="0" role="region" aria-label="${safe((heads.at(-1)?.text || "") + ", table")}"><table>${top}<tbody>${body}</tbody></table></div>`;
      } else if ((m = l.match(/^([-*]|\d+\.) /))) {
        const kind = /\d/.test(m[1]) ? "ol" : "ul",
          from = kind == "ol" ? parseInt(m[1]) : 1,
          starts = kind == "ol" ? /^\d+\. / : /^[-*] /;
        out += `<${kind}${from > 1 ? ` start="${from}"` : ""}>`;
        while (i < a.length && starts.test(a[i])) {
          const first = a[i++].replace(starts, "");
          // the rest of the point is moved in, and there can be empty lines in it
          const more = take((q, k) => /^\s+\S/.test(q.trim() ? q : a.slice(k).find((l) => l.trim()) || ""));
          const by = Math.min(...more.filter((q) => q.trim()).map((q) => q.search(/\S/)));
          out += `<li>${blocks([first, ...more.map((q) => q.slice(by))]).replace(/^<p>(.*?)<\/p>/s, "$1")}</li>`;
          if (!a[i]?.trim() && starts.test(a[i + 1] || "")) i++;
        }
        out += `</${kind}>`;
      } else
        out += `<p>${inline(
          [a[i++], ...take((q) => q.trim() && !/^(#+ |>|\||```|[-*] |\d+\. )/.test(q))].join("\n"),
        )}</p>`;
    }
    return out;
  }
  return { html: blocks(lines), heads };
}
