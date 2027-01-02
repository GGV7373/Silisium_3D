"use strict";
// Turns data/library.json and the folder models/ into js/made/library.js, since a page opened from a folder cannot read a
// JSON file. Run after every change there:
//   node data/build.js
const fs = require("fs"),
  path = require("path");
const ICON = '<path d="M14 3l10 6v11l-10 6L4 20V9zM4 9l10 6 10-6M14 15v11"/>'; // for a model that has none
// The files in a folder of models/ by their names, each through f, in the order they give. Others come last
function models(dir, f) {
  const at = path.join(__dirname, "../models", dir);
  return fs
    .readdirSync(at)
    .filter((n) => n.endsWith(".json"))
    .sort()
    .map((n) => {
      try {
        const q = JSON.parse(fs.readFileSync(path.join(at, n), "utf8"));
        if (!q.who && !Array.isArray(q.S?.o)) throw Error("It has no shapes.");
        return [n.replace(/(\.silisium)?\.json$/, ""), f(q), q.order ?? Infinity];
      } catch (e) {
        throw Error(`models/${dir}/${n}: ${e.message}`);
      }
    })
    .sort((a, b) => a[2] - b[2] || 0);
}
// A file with `button` is ready-made. One that was saved in the program, or has models or paint of its own, is used as it is
const saved = ({ S, mesh, paint }) => ({ icon: ICON, saved: { S, mesh, paint } }),
  // `colors` has names for the pieces that have none, so a scene file can give them other colors
  object = (more) => (q) => ({ ...more, ...(q.colors && { colors: q.colors }), ...(q.button && !q.mesh ? { ...q.button, o: q.S.o } : { ...saved(q), ...q.button }) });
const lines = (a) => `{\n${a.map(([n, q]) => `    ${JSON.stringify(n)}: ${JSON.stringify(q)},\n`).join("")}  }`;
const make = () => {
  const s = fs.readFileSync(path.join(__dirname, "library.json"), "utf8").replace(/\r\n/g, "\n");
  JSON.parse(s); // stops here, and says where, if something is written wrong
  return `"use strict";
// Made from data/library.json and models/ by data/build.js. Do not change it by hand.
const LIBRARY = ${s.trim()};
const MODELS = {
  people: ${lines(models("people", (q) => q.who || saved(q)))},
  objects: ${lines([...models("objects", object({})), ...models("small-world", object({ small: true })), ...models("machines", object({ page: "Machines" })), ...models("office", object({ page: "Office" })), ...models("deco", object({ page: "Deco" }))])},
  scenes: ${lines(models("scenes", (q) => (q.mesh || q.paint ? saved(q) : q.S)))},
};
`;
};
module.exports = make;
if (require.main === module) {
  fs.writeFileSync(path.join(__dirname, "../js/made/library.js"), make());
  console.log("js/made/library.js is made.");
}
