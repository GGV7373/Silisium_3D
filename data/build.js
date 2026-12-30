"use strict";
// Turns data/library.json into js/library.js, since a page opened from a folder cannot read a JSON
// file. Run after every change in library.json:
//   node data/build.js
const fs = require("fs"),
  path = require("path");
const make = () => {
  const s = fs.readFileSync(path.join(__dirname, "library.json"), "utf8").replace(/\r\n/g, "\n");
  JSON.parse(s); // stops here, and says where, if something is written wrong
  return `"use strict";\n// Made from data/library.json by data/build.js. Do not change it by hand.\nconst LIBRARY = ${s.trim()};\n`;
};
module.exports = make;
if (require.main === module) {
  fs.writeFileSync(path.join(__dirname, "../js/library.js"), make());
  console.log("js/library.js is made.");
}
