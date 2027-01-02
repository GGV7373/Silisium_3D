"use strict";
// Turns the Rust code into js/made/wasm.js, which the page and the workers use. Run with:
//   node rust/build.js
// It needs Rust from https://rustup.rs and: rustup target add wasm32-unknown-unknown
// js/made/wasm.js is in the project, so nobody else needs Rust, and the page still opens from a folder.
const fs = require("fs"),
  os = require("os"),
  path = require("path"),
  crypto = require("crypto"),
  { execFileSync } = require("child_process");
// the same for the same code, also if Git has changed the line endings
function stamp() {
  const h = crypto.createHash("sha256");
  const all = fs
    .readdirSync(path.join(__dirname, "src"), { recursive: true })
    .filter((f) => f.endsWith(".rs"))
    .map((f) => "src/" + f.replaceAll("\\", "/"))
    .sort();
  for (const f of ["Cargo.toml", "Cargo.lock", ...all])
    h.update(fs.readFileSync(path.join(__dirname, f), "utf8").replace(/\r\n/g, "\n"));
  return h.digest("hex").slice(0, 16);
}
module.exports = stamp;
if (require.main === module) {
  // outside the project, which can be in a folder that is copied to the cloud
  const target = path.join(os.tmpdir(), "silisium-rust"),
    kind = "wasm32-unknown-unknown";
  execFileSync("cargo", ["build", "--release", "--target", kind, "--target-dir", target], { cwd: __dirname, stdio: "inherit" });
  const b = fs.readFileSync(path.join(target, kind, "release/silisium.wasm"));
  fs.writeFileSync(
    path.join(__dirname, "../js/made/wasm.js"),
    `"use strict";\n// Made from rust/ by rust/build.js. Do not change it by hand.\nconst WASM_OF = "${stamp()}",\n  WASM = "${b.toString("base64")}";\n`,
  );
  console.log(`js/made/wasm.js is made: ${(b.length / 1024).toFixed(0)} kB of WebAssembly.`);
}
