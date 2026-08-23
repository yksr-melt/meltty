const fs = require("node:fs");
const path = require("node:path");

const binPath = path.join(__dirname, "..", "dist", "index.js");
const shebang = "#!/usr/bin/env node\n";

let content = fs.readFileSync(binPath, "utf8");

content = content.replace(/^#!.*\n/, "");

fs.writeFileSync(binPath, shebang + content, {
  mode: 0o755,
});
fs.chmodSync(binPath, 0o755);
