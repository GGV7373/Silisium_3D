"use strict";
// Reads a JavaScript file of the page by its name, such as code("comp"), from whichever folder in js/ it is in.
// So a file can be moved without changing the tests. No two files have the same name.
const fs = require("fs"),
  path = require("path");
const root = path.join(__dirname, ".."),
  files = { body: path.join(root, "models/people/body.js") };
(function find(dir) {
  for (const f of fs.readdirSync(dir, { withFileTypes: true })) {
    const at = path.join(dir, f.name),
      name = f.name.replace(/\.js$/, "");
    if (f.isDirectory()) find(at);
    else if (name != f.name) {
      if (files[name]) throw Error(`Two files are called ${f.name}: ${files[name]} and ${at}`);
      files[name] = at;
    }
  }
})(path.join(root, "js"));
module.exports = (name) => {
  if (!files[name]) throw Error(`${name}.js is not in js/`);
  return fs.readFileSync(files[name], "utf8");
};
