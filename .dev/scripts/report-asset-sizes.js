#!/usr/bin/env node

import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { gzipSync } from "node:zlib";
import { getPartPath, sourceAssemblies } from "./source-assemblies.js";

const devRoot = fileURLToPath(new URL("../", import.meta.url));
const assetRoot = path.resolve(devRoot, "../htdocs/luci-static");

function listRelativeFiles(subDir, ext) {
  const dir = path.join(assetRoot, subDir);
  if (!fs.existsSync(dir)) return [];
  return fs
    .readdirSync(dir, { withFileTypes: true })
    .filter((entry) => entry.isFile() && (!ext || entry.name.endsWith(ext)))
    .map((entry) => path.posix.join(subDir, entry.name))
    .sort();
}

function walkJs(dir) {
  if (!fs.existsSync(dir)) return [];
  const out = [];
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) out.push(...walkJs(full));
    else if (entry.isFile() && entry.name.endsWith(".js")) out.push(full);
  }
  return out;
}

const builtAssets = [
  "md3e/main.css",
  ...listRelativeFiles("md3e/fonts", ".woff2"),
  ...listRelativeFiles("resources/md3e", ".js"),
];

console.log("Built theme assets");
let totalRaw = 0;
let totalGz = 0;
for (const asset of builtAssets) {
  const file = path.join(assetRoot, asset);
  if (!fs.existsSync(file)) {
    console.log(`${asset}: missing, run npm run build`);
    continue;
  }

  const bytes = fs.readFileSync(file);
  const gz = gzipSync(bytes, { level: 9 }).length;
  totalRaw += bytes.length;
  totalGz += gz;
  console.log(`${asset}: ${bytes.length} B, gzip ${gz} B`);
}
console.log(`TOTAL: ${totalRaw} B, gzip ${totalGz} B`);

for (const { label, parts } of sourceAssemblies) {
  const sizes = parts.map((part) => {
    const partPath = getPartPath(part);
    return {
      part: partPath,
      bytes: fs.statSync(path.join(devRoot, partPath)).size,
    };
  });
  sizes.sort((a, b) => b.bytes - a.bytes);
  const total = sizes.reduce((sum, item) => sum + item.bytes, 0);
  console.log(`\n${label}: ${total} B across ${sizes.length} parts`);
  for (const { part, bytes } of sizes.slice(0, 5)) {
    console.log(`  ${part}: ${bytes} B`);
  }
}

for (const [label, subDir] of [
  ["LuCI menu ESM modules", "src/resource/menu-md3e-v2"],
  ["LuCI management ESM modules", "src/resource/management"],
]) {
  const files = walkJs(path.join(devRoot, subDir));
  if (!files.length) continue;
  const sizes = files.map((file) => ({
    part: path.relative(devRoot, file),
    bytes: fs.statSync(file).size,
  }));
  sizes.sort((a, b) => b.bytes - a.bytes);
  const total = sizes.reduce((sum, item) => sum + item.bytes, 0);
  console.log(`\n${label}: ${total} B across ${sizes.length} files`);
  for (const { part, bytes } of sizes.slice(0, 5)) {
    console.log(`  ${part}: ${bytes} B`);
  }
}
