"use strict";
// Opens the real page in a browser without a window, and runs page.js in it: the preview
// against the ray tracer, and the buttons, panel, mouse and keyboard.
// Run with: node tests/browser.test.js. It is skipped if there is no browser. Another one
// can be chosen with BROWSER=/path/to/firefox-or-chrome
const fs = require("fs"),
  http = require("http"),
  os = require("os"),
  path = require("path"),
  { spawn, spawnSync } = require("child_process");
const root = path.join(__dirname, ".."),
  dir = fs.mkdtempSync(path.join(os.tmpdir(), "silisium-")), // a profile of its own
  works = (c, ...a) => spawnSync(c, a, { stdio: "ignore" }).status === 0,
  firefox = ["--headless", "--no-remote", "--profile", dir],
  chrome = ["--headless=new", "--no-first-run", "--enable-unsafe-swiftshader", "--user-data-dir=" + dir];
function find() {
  const own = process.env.BROWSER;
  if (own) return [own, /firefox/i.test(own) ? firefox : chrome];
  if (works("firefox", "--version")) return ["firefox", firefox];
  if (works("flatpak", "info", "org.mozilla.firefox"))
    return ["flatpak", ["run", "--filesystem=" + dir, "org.mozilla.firefox", ...firefox]];
  for (const c of ["google-chrome", "chromium", "chromium-browser"]) if (works(c, "--version")) return [c, chrome];
}
const found = find();
if (!found) {
  fs.rmSync(dir, { recursive: true });
  console.log("SKIPPED: no browser found, so the page and the preview are not tested.");
  process.exit();
}
fs.writeFileSync(
  path.join(dir, "user.js"),
  'user_pref("webgl.force-enabled", true);\nuser_pref("browser.shell.checkDefaultBrowser", false);\nuser_pref("datareporting.policy.dataSubmissionEnabled", false);\n',
);
const types = { ".html": "text/html", ".js": "text/javascript", ".css": "text/css", ".svg": "image/svg+xml", ".md": "text/plain" };
let browser, timer;
function end(code, text) {
  clearTimeout(timer);
  console.log(text);
  server.close();
  server.closeAllConnections();
  const bye = () => {
    // the browser may still be writing
    fs.rmSync(dir, { recursive: true, force: true, maxRetries: 10, retryDelay: 200 });
    process.exit(code);
  };
  if (browser.exitCode != null || browser.signalCode) return bye();
  browser.once("exit", bye);
  try {
    process.kill(-browser.pid);
  } catch {
    bye();
  }
}
const server = http.createServer((q, r) => {
  const url = new URL(q.url, "http://x").pathname;
  if (q.method == "POST") {
    let b = "";
    q.on("data", (d) => (b += d));
    q.on("end", () => {
      r.end();
      const { ok, text } = JSON.parse(b);
      end(ok ? 0 : 1, text);
    });
    return;
  }
  const f = path.join(root, url == "/" || url == "/web" || url == "/app" ? "demo.html" : url);
  if (!f.startsWith(root + path.sep) || !types[path.extname(f)] || !fs.existsSync(f)) {
    r.statusCode = 404;
    return r.end();
  }
  let d = fs.readFileSync(f);
  // page.js shares the scope of the other scripts, so it can look inside
  if (url == "/")
    d = String(d)
      .replace("<head>", '<head><script>localStorage.setItem("silisium-t", 1); window.errors = []; window.EVERYTHING = true; addEventListener("error", (e) => errors.push(e.message));</script>')
      .replace("</body>", '<script src="tests/page.js"></script></body>');
  // the buttons of the program
  if (url == "/app") d = String(d).replace("<head>", "<head><script>window.AS_APP = true;</script>");
  r.setHeader("content-type", types[path.extname(f)]);
  r.end(d);
});
server.listen(0, "127.0.0.1", () => {
  const [cmd, args] = found;
  browser = spawn(cmd, [...args, `http://127.0.0.1:${server.address().port}/`], { stdio: "ignore", detached: true });
  browser.on("error", (e) => end(1, "The browser did not start. " + e.message));
  timer = setTimeout(() => end(1, "The browser gave no answer in 90 seconds."), 90000);
});
