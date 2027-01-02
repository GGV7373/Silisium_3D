"use strict";
// Opens the page of Silisium 3D in a browser without a window, with an empty profile of its own. render.js and
// tests/browser.test.js use it. Another browser can be chosen with BROWSER=/path/to/firefox-or-chrome
const fs = require("fs"),
  http = require("http"),
  os = require("os"),
  path = require("path"),
  { spawn, spawnSync } = require("child_process");
const root = path.join(__dirname, ".."),
  works = (c, ...a) => spawnSync(c, a, { stdio: "ignore" }).status === 0,
  types = { ".html": "text/html", ".js": "text/javascript", ".css": "text/css", ".svg": "image/svg+xml", ".md": "text/plain" };
// what starts the browser with its profile in the folder dir, or nothing if there is none
function find(dir) {
  const firefox = ["--headless", "--no-remote", "--profile", dir],
    chrome = ["--headless=new", "--no-first-run", "--enable-unsafe-swiftshader", "--user-data-dir=" + dir],
    own = process.env.BROWSER;
  if (own) return [own, /firefox/i.test(own) ? firefox : chrome];
  if (works("firefox", "--version")) return ["firefox", firefox];
  if (works("flatpak", "info", "org.mozilla.firefox")) return ["flatpak", ["run", "--filesystem=" + dir, "org.mozilla.firefox", ...firefox]];
  for (const c of ["google-chrome", "chromium", "chromium-browser"]) if (works(c, "--version")) return [c, chrome];
}
// Opens the page, and gives a function that closes it again, or nothing if there is no browser.
//   pages   the addresses that show the page, each with a function that can change its HTML
//   posted  gets the address and the bytes of what the page sends
//   failed  gets a text if the browser does not start, or closes by itself
function open({ pages, posted, failed }) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "silisium-")),
    found = find(dir);
  if (!found) return void fs.rmSync(dir, { recursive: true });
  fs.writeFileSync(
    path.join(dir, "user.js"),
    'user_pref("webgl.force-enabled", true);\nuser_pref("browser.shell.checkDefaultBrowser", false);\nuser_pref("datareporting.policy.dataSubmissionEnabled", false);\n',
  );
  let browser,
    closing = null;
  const server = http.createServer((q, r) => {
    const url = new URL(q.url, "http://x").pathname;
    if (q.method == "POST") {
      // other pages in another browser cannot send anything here
      if (q.headers.origin != `http://${q.headers.host}`) return r.writeHead(403).end();
      const parts = [];
      q.on("data", (d) => parts.push(d));
      q.on("end", () => {
        r.end();
        if (!closing) posted(url, Buffer.concat(parts));
      });
      return;
    }
    const page = Object.hasOwn(pages, url),
      f = path.join(root, page ? "demo.html" : url);
    if (!f.startsWith(root + path.sep) || !types[path.extname(f)] || !fs.existsSync(f)) return r.writeHead(404).end();
    const d = fs.readFileSync(f);
    r.setHeader("content-type", types[path.extname(f)]);
    r.end(page ? pages[url](String(d)) : d);
  });
  const stop = () => close().then(() => process.exit(1));
  const close = () =>
    (closing ||= new Promise((done) => {
      for (const s of ["SIGINT", "SIGTERM"]) process.off(s, stop);
      server.close();
      server.closeAllConnections();
      const bye = () => {
        // the browser may still be writing
        fs.rmSync(dir, { recursive: true, force: true, maxRetries: 10, retryDelay: 200 });
        done();
      };
      if (!browser?.pid || browser.exitCode != null || browser.signalCode) return bye();
      browser.once("exit", bye);
      try {
        process.kill(-browser.pid);
      } catch {
        bye();
      }
    }));
  for (const s of ["SIGINT", "SIGTERM"]) process.on(s, stop);
  server.listen(0, "127.0.0.1", () => {
    const [cmd, args] = found;
    browser = spawn(cmd, [...args, `http://127.0.0.1:${server.address().port}/`], { stdio: "ignore", detached: true });
    browser.on("error", (e) => closing || failed("The browser did not start. " + e.message));
    browser.on("exit", () => closing || failed("The browser closed by itself."));
  });
  return close;
}
module.exports = open;
