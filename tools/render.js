"use strict";
// Renders a scene file from the terminal, through a browser without a window. It needs Node.js, and Firefox, Chrome or
// Chromium, but not the program and no desktop.
//   node tools/render.js scene.json picture.png           with the settings in the scene. Also .jpg, or .webm for a video
//   node tools/render.js --draft scene.json picture.png   small and quick, to see if it is right
//   node tools/render.js --sheet scene.json sheet.png     12 small pictures of its animation in one
// What is wrong in the scene is told too, but the picture is still made.
const fs = require("fs"),
  path = require("path"),
  open = require("./browser.js");
const SILENT = 180; // seconds without a sign of life, and then it has stopped
const args = process.argv.slice(2),
  how = ["--render", "--draft", "--sheet"].includes(args[0]) ? args.shift() : "--render",
  [from, to] = args;
function fail(text, code = 1) {
  console.error(text);
  process.exitCode = code;
}
// runs in the page, after all its scripts
async function inPage({ text, name, to, how }) {
  const send = (url, body) => fetch(url, { method: "POST", body });
  setInterval(() => send("/alive").catch(() => {}), 5000);
  try {
    const wrong = await openScene(JSON.parse(text), name);
    if (wrong.length) await send("/wrong", wrong.join("\n"));
    await send("/done", await renderAs(to, how));
  } catch (e) {
    await send("/error", String(e?.message || e));
  }
}
function main() {
  if (args.length != 2 || !/\.(png|jpe?g|webm)$/i.test(to) || (how == "--sheet" && /\.webm$/i.test(to))) return fail("Write: node tools/render.js [--draft or --sheet] scene.json picture.png", 2);
  if (!fs.existsSync(path.dirname(path.resolve(to)))) return fail(`The folder for ${to} is not there.`, 2);
  let text;
  try {
    text = fs.readFileSync(from, "utf8").replace(/^\uFEFF/, "");
    JSON.parse(text);
  } catch (e) {
    return fail(`${from} cannot be opened. ${e.message}`);
  }
  let timer;
  const end = async (say) => {
      clearTimeout(timer);
      await close();
      say();
    },
    alive = () => {
      clearTimeout(timer);
      timer = setTimeout(() => end(() => fail("The browser does not answer.")), SILENT * 1000);
    },
    job = JSON.stringify({ text, name: path.basename(from), to, how }).replaceAll("<", "\\u003c");
  const close = open({
    pages: {
      // all worlds and settings, as in the program
      "/": (html) =>
        html
          .replace("<head>", () => '<head><script>localStorage.setItem("silisium-t", 1); window.EVERYTHING = true;</script>')
          .replace("</body>", () => `<script>(${inPage})(${job});</script></body>`),
    },
    posted(url, body) {
      alive();
      if (url == "/wrong") console.error("Wrong in the scene:\n" + String(body).replace(/^/gm, "- "));
      if (url == "/error") end(() => fail(String(body)));
      if (url == "/done")
        end(() => {
          try {
            fs.writeFileSync(to, body);
            console.log(`${to} is made.`);
          } catch (e) {
            fail(e.message);
          }
        });
    },
    failed: (t) => end(() => fail(t)),
  });
  if (!close) return fail("No browser was found. Install Firefox or Chrome, or tell where it is with BROWSER=/path/to/it");
  alive();
}
main();
