"use strict";
// Opens the real page in a browser without a window, and runs page.js in it: the preview
// against the ray tracer, and the buttons, panel, mouse and keyboard.
// Run with: node tests/browser.test.js. It is skipped if there is no browser. Another one
// can be chosen with BROWSER=/path/to/firefox-or-chrome
const open = require("../tools/browser.js");
let timer;
async function end(code, text) {
  clearTimeout(timer);
  console.log(text);
  await close();
  process.exit(code);
}
const close = open({
  pages: {
    // page.js shares the scope of the other scripts, so it can look inside
    "/": (d) =>
      d
        .replace("<head>", '<head><script>localStorage.setItem("silisium-t", 1); window.errors = []; window.EVERYTHING = true; addEventListener("error", (e) => errors.push(e.message));</script>')
        .replace("</body>", '<script src="tests/page.js"></script></body>'),
    "/web": (d) => d,
    // the buttons of the program
    "/app": (d) => d.replace("<head>", "<head><script>window.AS_APP = true;</script>"),
  },
  posted(url, b) {
    const { ok, text } = JSON.parse(b);
    end(ok ? 0 : 1, text);
  },
  failed: (t) => end(1, t),
});
if (close) timer = setTimeout(() => end(1, "The browser gave no answer in 90 seconds."), 90000);
else console.log("SKIPPED: no browser found, so the page and the preview are not tested.");
