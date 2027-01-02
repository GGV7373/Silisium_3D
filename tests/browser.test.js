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
    // the program itself, with a stand-in for its Rust code that has one file. See "a file that another program changes" in page.js
    "/program": (d) =>
      d.replace(
        "<head>",
        `<head><script>
          window.FILE = { text: "", stamp: 1, saved: 0 };
          const answers = {
            rendering: () => null, version: () => "9.9.9", can_update: () => false, recent: () => ["/scenes/a.json"], projects: () => [], project_home: () => "/",
            waiting: () => ["/scenes/a.json"],
            read: () => new TextEncoder().encode(FILE.text).buffer,
            stamp: () => String(FILE.stamp),
            save: (b) => { FILE.text = new TextDecoder().decode(b); FILE.stamp++; FILE.saved++; },
          };
          window.__TAURI__ = { core: { invoke: async (name, a) => answers[name](a) } };
          const web = window.fetch;
          window.fetch = (u, ...a) => (/^https:/.test(u) ? Promise.reject(Error("not in a test")) : web(u, ...a));
          window.setInterval = ((old) => (f, ms) => (f.name == "lookAtFile" ? 0 : old(f, ms)))(window.setInterval);
          FILE.text = JSON.stringify({ S: { name: "One", cam: { yaw: 10, pitch: 5, dist: 9, t: [0, 1, 0] }, o: [{ type: "box", p: [0, 1, 0] }] } });
        </script>`,
      ),
  },
  posted(url, b) {
    const { ok, text } = JSON.parse(b);
    end(ok ? 0 : 1, text);
  },
  failed: (t) => end(1, t),
});
if (close) timer = setTimeout(() => end(1, "The browser gave no answer in 90 seconds."), 90000);
else console.log("SKIPPED: no browser found, so the page and the preview are not tested.");
