"use strict";
// Runs the tests that fit the files you have changed since the last push, several at a time.
//   node tests/run.js          only what fits
//   node tests/run.js --all    all of them
// One line for each that passes, and the end of what it said for one that fails.
const fs = require("fs"),
  path = require("path"),
  { spawn, spawnSync } = require("child_process");
const root = path.join(__dirname, ".."),
  TESTS = ["data", "glb", "workers", "rope", "docs", "cargo", "render", "browser"],
  ALONE = ["render", "browser"],
  LINES = 40; // of a test that fails
// The tests that read a JavaScript file by its name, as in code("comp")
const readBy = (name) => ["data", "glb", "workers", "rope", "render"].filter((t) => fs.readFileSync(path.join(__dirname, t + ".test.js"), "utf8").includes(`"${name}"`));
// The first line that fits a file decides which tests it needs
const RULES = [
  [/^tests\/(\w+)\.test\.js$/, (m) => [m[1]]],
  [/^tests\/page\.js$/, () => ["browser"]],
  [/^tests\/pictures\.json$/, () => ["workers"]],
  [/^tests\/png\.js$/, () => ["render"]],
  [/^tools\//, () => ["render", "browser"]],
  [/^tests\/code\.js$/, () => readBy("utils")],
  [/^(js\/.*|models\/people)\/(\w+)\.js$|^js\/(\w+)\.js$/, (m) => [...readBy(m[2] || m[3]), "render", "browser"]],
  [/^(data|models)\//, () => ["data"]],
  [/^rust\//, () => ["cargo", "workers", "browser"]],
  [/^docs(\/|\.html$)/, () => ["docs"]],
  [/^demo\.html$/, () => ["docs", "render", "browser"]],
  [/^css\//, () => ["browser"]],
];
function fits(file) {
  for (const [re, tests] of RULES) {
    const m = file.match(re);
    if (m) return tests(m);
  }
  return [];
}
function git(...a) {
  const r = spawnSync("git", a, { cwd: root, encoding: "utf8" });
  return r.status === 0 ? r.stdout : null;
}
function changed() {
  const from = git("merge-base", "HEAD", "@{upstream}")?.trim() || "HEAD",
    lists = [git("diff", "--name-only", "--no-renames", "-z", from), git("ls-files", "--others", "--exclude-standard", "-z")];
  if (lists.includes(null)) {
    console.log("Git cannot tell what is changed. Run all of them: node tests/run.js --all");
    process.exit(1);
  }
  return lists.join("").split("\0").filter(Boolean);
}
// Runs one test, and gives true if it passes
const run = (name) =>
  new Promise((done) => {
    const [cmd, ...args] = name == "cargo" ? ["cargo", "test", "--manifest-path", "rust/Cargo.toml"] : [process.execPath, `tests/${name}.test.js`],
      start = Date.now(),
      p = spawn(cmd, args, { cwd: root, stdio: ["ignore", "pipe", "pipe"] });
    let text = "";
    for (const s of [p.stdout, p.stderr]) s.setEncoding("utf8").on("data", (d) => (text += d));
    p.on("error", (e) => (text += e.message));
    p.on("close", (code) => {
      const lines = text.trimEnd().split("\n"),
        took = `${name}, ${Math.round((Date.now() - start) / 1000)} s`;
      if (code !== 0) console.log(`FAILED: ${took}\n${lines.slice(-LINES).join("\n")}\n`);
      else console.log(lines.find((l) => l.startsWith("SKIPPED")) || `OK: ${took}`);
      done(code === 0);
    });
  });
(async () => {
  const all = process.argv.includes("--all"),
    files = all ? [] : changed(),
    need = new Set(files.flatMap(fits)),
    some = TESTS.filter((t) => all || need.has(t));
  if (files.some((f) => f.startsWith("app/"))) console.log("The program is not tested here. Build it, and run: node tests/program.test.js");
  if (!some.length) return console.log("No test fits what is changed. Run all of them with --all");
  const good = await Promise.all(some.filter((t) => !ALONE.includes(t)).map(run));
  // after the others, since they give up if the computer is too busy
  for (const t of ALONE) if (some.includes(t)) good.push(await run(t));
  process.exitCode = good.every(Boolean) ? 0 : 1;
})();
