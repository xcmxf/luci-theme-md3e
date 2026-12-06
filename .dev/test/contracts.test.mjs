import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import test from "node:test";
import { fileURLToPath } from "node:url";
import { gzipSync } from "node:zlib";
import { runAssemble } from "../scripts/assemble-sources.mjs";
import {
  bundleEsmLuciEntry,
  discoverLuciJsEntries,
  extractLuciRequires,
} from "../scripts/bundle-luci-js.mjs";
import {
  MOTION_ROLES,
  MOTION_TOKENS_ABS_PATH,
  solveDampedSpring,
  syncMotionTokens,
} from "../scripts/generate-motion-tokens.mjs";
import {
  CSS_LAYER_ORDER,
  getPartPath,
  sourceAssemblies,
} from "../scripts/source-assemblies.js";
import { layoutBreakpoints } from "../src/shared/layout-breakpoints.js";

const testDir = path.dirname(fileURLToPath(import.meta.url));
const devRoot = path.resolve(testDir, "..");
const repoRoot = path.resolve(devRoot, "..");
const htdocsRoot = path.join(repoRoot, "htdocs", "luci-static");
const builtMainCssPath = path.join(htdocsRoot, "md3e", "main.css");
const builtResourcesDir = path.join(htdocsRoot, "resources", "md3e");
const MAX_IMPORTANT_BUDGET = 55;
const EXPECTED_ROUTE_MGMT_MODULES = [
  "md3e-mgmt-firewall",
  "md3e-mgmt-network",
  "md3e-mgmt-software",
  "md3e-mgmt-status",
  "md3e-mgmt-system",
];
const EXPECTED_BUILT_JS_FILES = [
  ...EXPECTED_ROUTE_MGMT_MODULES.map((name) => `${name}.js`),
  "md3e-overview.js",
  "md3e-processes.js",
  "menu-md3e-v2.js",
].sort();

function walkFiles(dir, exts) {
  if (!fs.existsSync(dir)) return [];
  const results = [];
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      results.push(...walkFiles(full, exts));
    } else if (!exts || exts.some((ext) => full.endsWith(ext))) {
      results.push(full);
    }
  }
  return results.sort();
}

function findCyclicCustomProperties(cssFiles) {
  const cycles = [];
  for (const file of cssFiles) {
    const raw = fs.readFileSync(file, "utf-8");
    const lines = raw.split("\n");
    for (let i = 0; i < lines.length; i++) {
      const line = lines[i];
      const match = line.match(/^\s*(--[a-zA-Z0-9_-]+)\s*:(.*)$/);
      if (match && match[2].includes(`var(${match[1]}`)) {
        cycles.push({
          file: path.relative(repoRoot, file),
          line: i + 1,
          token: match[1],
          snippet: line.trim(),
        });
      }
    }
  }
  return cycles;
}

test("source assembly & generated 02-tokens-motion.css are up to date", () => {
  const motion = syncMotionTokens({ checkOnly: true });
  assert.equal(motion.ok, true, "02-tokens-motion.css is out of date");

  const assembled = runAssemble({ checkOnly: true, quiet: true });
  assert.equal(
    assembled.ok,
    true,
    "assembled inputs are out of sync with parts",
  );
});

test("damped-spring solver hits exact M3 Expressive & Standard durations", () => {
  assert.equal(solveDampedSpring(0.6, 800).durationMs, 417);
  assert.equal(solveDampedSpring(0.8, 380).durationMs, 533);
  assert.equal(solveDampedSpring(0.8, 200).durationMs, 725);
  assert.equal(solveDampedSpring(1.0, 3800).durationMs, 225);
  assert.equal(solveDampedSpring(1.0, 1600).durationMs, 333);
  assert.equal(solveDampedSpring(1.0, 800).durationMs, 458);
  assert.equal(solveDampedSpring(0.9, 1400).durationMs, 333);
  assert.equal(solveDampedSpring(0.9, 700).durationMs, 458);
  assert.equal(solveDampedSpring(0.9, 300).durationMs, 675);
});

test("built main.css preserves @layer order, unifies components.css, and has zero Tailwind bloat", () => {
  assert.equal(
    fs.existsSync(builtMainCssPath),
    true,
    "htdocs/luci-static/md3e/main.css missing; run npm run build",
  );
  assert.equal(
    fs.existsSync(path.join(htdocsRoot, "md3e", "components.css")),
    false,
    "legacy unminified htdocs/luci-static/md3e/components.css must not be emitted",
  );

  const css = fs.readFileSync(builtMainCssPath, "utf-8");
  assert.equal(
    css.includes("--tw-"),
    false,
    "built main.css must not contain residual Tailwind --tw-* variables",
  );

  let lastIndex = -1;
  for (const name of CSS_LAYER_ORDER) {
    const match = new RegExp(`@layer\\s+${name}[;{]`).exec(css);
    assert.ok(match, `missing @layer ${name} in built main.css`);
    assert.ok(
      match.index > lastIndex,
      `@layer ${name} appeared out of canonical order`,
    );
    lastIndex = match.index;
  }
  assert.match(
    css,
    /@layer reset\{\*,:before,:after/,
    "reset layer must preserve ::before/::after box-sizing",
  );
});

test("all 6 Expressive + 6 Standard motion tokens, fallbacks, and reduced-motion rules exist", () => {
  const sourceMotion = fs.readFileSync(MOTION_TOKENS_ABS_PATH, "utf-8");
  const builtCss = fs.readFileSync(builtMainCssPath, "utf-8");

  for (const role of MOTION_ROLES) {
    for (const token of [
      `--md-sys-motion-expressive-${role}-duration:`,
      `--md-sys-motion-expressive-${role}:`,
      `--md-sys-motion-standard-${role}-duration:`,
      `--md-sys-motion-standard-${role}:`,
      `--md-sys-motion-spring-${role}-duration:`,
      `--md-sys-motion-spring-${role}:`,
    ]) {
      assert.ok(
        sourceMotion.includes(token),
        `missing ${token} in 02-tokens-motion.css`,
      );
      assert.ok(builtCss.includes(token), `missing ${token} in built main.css`);
    }
  }

  assert.match(
    builtCss,
    /@supports not \(animation-timing-function:\s*linear\(0,\s*1\)\)/,
    "missing @supports not linear() fallback in built main.css",
  );
  assert.match(
    builtCss,
    /cubic-bezier\(\.?42,\s*1\.67,\s*\.?21,\s*\.?90?\)/,
    "missing official m3.material.io expressive-fast-spatial cubic-bezier fallback",
  );
  assert.match(
    builtCss,
    /\[data-motion-scheme="?standard"?\]/,
    'missing [data-motion-scheme="standard"] block in built main.css',
  );
  assert.match(
    builtCss,
    /@media\s*\(prefers-reduced-motion:\s*reduce\)/,
    "missing prefers-reduced-motion: reduce block in built main.css",
  );
});

test("zero dead inter-*.woff2 font files remain in public/ or htdocs/", () => {
  const publicFonts = walkFiles(path.join(devRoot, "public", "md3e", "fonts"));
  const htdocsFonts = walkFiles(path.join(htdocsRoot, "md3e", "fonts"));
  const deadPublic = publicFonts.filter((f) => /inter-\d+\.woff2$/.test(f));
  const deadHtdocs = htdocsFonts.filter((f) => /inter-\d+\.woff2$/.test(f));

  assert.deepEqual(deadPublic, [], "found dead inter-*.woff2 in .dev/public");
  assert.deepEqual(deadHtdocs, [], "found dead inter-*.woff2 in htdocs");
  assert.ok(
    htdocsFonts.some((f) => f.endsWith("geist-mono-400.woff2")),
    "expected geist-mono-400.woff2 in htdocs",
  );
  assert.ok(
    htdocsFonts.some((f) => f.endsWith("geist-mono-500.woff2")),
    "expected geist-mono-500.woff2 in htdocs",
  );
});

test("shell layout breakpoint matches header.ut constant", () => {
  const headerPath = path.join(
    repoRoot,
    "ucode",
    "template",
    "themes",
    "md3e",
    "header.ut",
  );
  const header = fs.readFileSync(headerPath, "utf-8");
  const match = header.match(/mobile_layout_max_width\s*=\s*(\d+)/);
  assert.ok(match, "missing mobile_layout_max_width in header.ut");
  assert.equal(
    Number(match[1]),
    layoutBreakpoints.mobileMaxWidth,
    "header.ut mobile_layout_max_width drifted from src/shared/layout-breakpoints.js",
  );
});

test("footer.ut routes map all 5 split management modules with zero legacy md3e-management refs", () => {
  const footerPath = path.join(
    repoRoot,
    "ucode",
    "template",
    "themes",
    "md3e",
    "footer.ut",
  );
  const footer = fs.readFileSync(footerPath, "utf-8");

  assert.equal(
    footer.includes("md3e-management"),
    false,
    "footer.ut must not reference obsolete md3e-management bundle",
  );

  for (const mod of [
    "menu-md3e-v2",
    "md3e-overview",
    "md3e-processes",
    ...EXPECTED_ROUTE_MGMT_MODULES,
  ]) {
    assert.ok(
      footer.includes(`md3e.${mod}`),
      `footer.ut missing L.require reference to md3e.${mod}`,
    );
  }
});

test("all 8 built LuCI JS bundles exist, pass syntax validation, and preserve LuCI directives", () => {
  const builtJsFiles = walkFiles(builtResourcesDir, [".js"]);
  const builtNames = builtJsFiles.map((file) => path.basename(file)).sort();

  assert.equal(
    builtNames.includes("md3e-management.js"),
    false,
    "obsolete monolithic md3e-management.js must not be present in htdocs/",
  );
  assert.deepEqual(
    builtNames,
    EXPECTED_BUILT_JS_FILES,
    `expected exact 8 built LuCI JS bundles, got: ${builtNames.join(", ")}`,
  );

  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "md3e-js-check-"));
  try {
    for (const file of builtJsFiles) {
      const code = fs.readFileSync(file, "utf-8");
      const name = path.basename(file);

      assert.match(
        code,
        /^["']use strict["'];/,
        `${name} must start with "use strict";`,
      );
      assert.match(
        code,
        /["']require\s+baseclass["'];/,
        `${name} must preserve "require baseclass"; directive`,
      );

      assert.doesNotThrow(
        () => new Function(code),
        `${name} failed Function syntax check`,
      );

      const wrappedPath = path.join(tmpDir, name);
      fs.writeFileSync(wrappedPath, `(function(){\n${code}\n});\n`, "utf-8");
      const check = spawnSync(process.execPath, ["--check", wrappedPath], {
        encoding: "utf-8",
      });
      assert.equal(
        check.status,
        0,
        `${name} failed node --check: ${check.stderr}`,
      );
    }
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
});

test("tooling scripts and ESM resource modules pass node --check and JS hygiene", () => {
  const scripts = [
    ...walkFiles(path.join(devRoot, "scripts"), [".js", ".mjs"]),
    ...walkFiles(path.join(devRoot, "src", "shared"), [".js"]),
    ...walkFiles(path.join(devRoot, "src", "resource", "menu-md3e-v2"), [
      ".js",
    ]),
    ...walkFiles(path.join(devRoot, "src", "resource", "management"), [".js"]),
  ];
  for (const script of scripts) {
    const check = spawnSync(process.execPath, ["--check", script], {
      encoding: "utf-8",
    });
    assert.equal(
      check.status,
      0,
      `${path.relative(devRoot, script)} failed node --check: ${check.stderr}`,
    );
  }

  const allResourceJs = walkFiles(path.join(devRoot, "src", "resource"), [
    ".js",
  ]);
  let mutationObservers = 0;
  let innerHtmlAssignments = 0;
  let ensureSoftwareStylesRefs = 0;
  let runtimeStyleInjections = 0;
  for (const file of allResourceJs) {
    const text = fs.readFileSync(file, "utf-8");
    mutationObservers += (text.match(/new\s+MutationObserver\b/g) || []).length;
    innerHtmlAssignments += (text.match(/\.innerHTML\s*=/g) || []).length;
    ensureSoftwareStylesRefs += (text.match(/\bensureSoftwareStyles\b/g) || [])
      .length;
    runtimeStyleInjections += (
      text.match(/createElement\(\s*["']style["']\s*\)/g) || []
    ).length;
  }
  assert.ok(
    mutationObservers <= 1,
    `expected <= 1 MutationObserver hub in src/resource/, found ${mutationObservers}`,
  );
  assert.equal(
    innerHtmlAssignments,
    0,
    `expected 0 .innerHTML assignments in src/resource/, found ${innerHtmlAssignments}`,
  );
  assert.equal(
    ensureSoftwareStylesRefs,
    0,
    `expected 0 ensureSoftwareStyles references in src/resource/, found ${ensureSoftwareStylesRefs}`,
  );
  assert.equal(
    runtimeStyleInjections,
    0,
    `expected 0 runtime <style> injections in src/resource/, found ${runtimeStyleInjections}`,
  );
});

test("ESM LuCI JS bundler compiles real ESM modules with LuCI require prologues", async () => {
  const tmpDev = fs.mkdtempSync(path.join(os.tmpdir(), "md3e-esm-contract-"));
  try {
    const mgmtDir = path.join(tmpDev, "src", "resource", "management");
    const libDir = path.join(mgmtDir, "lib");
    fs.mkdirSync(libDir, { recursive: true });
    fs.writeFileSync(
      path.join(libDir, "fmt.js"),
      "export const tag = (s) => `${s}@${__MD3E_MOBILE_LAYOUT_MAX_WIDTH__}`;\n",
    );
    const entry = path.join(mgmtDir, "md3e-mgmt-sample.js");
    fs.writeFileSync(
      entry,
      [
        "// @luci-require baseclass",
        "// @luci-require md3e.menu-md3e-v2 as theme",
        'import { tag } from "./lib/fmt.js";',
        "export default baseclass.extend({ label: () => tag(theme.id) });",
        "",
      ].join("\n"),
    );

    const discovered = discoverLuciJsEntries(tmpDev);
    assert.equal(discovered.length, 1);
    assert.equal(discovered[0].kind, "esm");
    assert.equal(discovered[0].outputName, "md3e-mgmt-sample.js");
    assert.deepEqual(extractLuciRequires(fs.readFileSync(entry, "utf-8")), [
      "baseclass",
      "md3e.menu-md3e-v2 as theme",
    ]);

    const bundled = await bundleEsmLuciEntry(entry, { minify: true });
    assert.match(
      bundled,
      /^"use strict";"require baseclass";"require md3e\.menu-md3e-v2 as theme";/,
    );
    const exported = new Function("baseclass", "theme", bundled)(
      { extend: (proto) => proto },
      { id: "ok" },
    );
    assert.equal(exported.label(), `ok@${layoutBreakpoints.mobileMaxWidth}`);
  } finally {
    fs.rmSync(tmpDev, { recursive: true, force: true });
  }
});

test("strict Wave 4 budgets: 0 cyclic vars, 0 @apply, <= 55 !important", () => {
  const cssPartFiles = sourceAssemblies
    .filter((a) => a.output.endsWith(".css"))
    .flatMap((a) => a.parts.map((p) => path.join(devRoot, getPartPath(p))));

  const builtCss = fs.readFileSync(builtMainCssPath, "utf-8");
  const builtCssBytes = Buffer.byteLength(builtCss);
  const builtCssGz = gzipSync(builtCss, { level: 9 }).length;

  let sourceImportant = 0;
  let sourceApply = 0;
  for (const file of cssPartFiles) {
    const txt = fs.readFileSync(file, "utf-8");
    sourceImportant += (txt.match(/!important/g) || []).length;
    sourceApply += (txt.match(/@apply\b/g) || []).length;
  }
  const builtImportant = (builtCss.match(/!important/g) || []).length;

  const builtJsFiles = walkFiles(builtResourcesDir, [".js"]);
  let totalJsBytes = 0;
  let totalJsGz = 0;
  const jsBreakdown = [];
  for (const file of builtJsFiles) {
    const buf = fs.readFileSync(file);
    const gz = gzipSync(buf, { level: 9 }).length;
    totalJsBytes += buf.length;
    totalJsGz += gz;
    jsBreakdown.push(`${path.basename(file)}=${buf.length}B(${gz}B gz)`);
  }

  const cycles = findCyclicCustomProperties(cssPartFiles);

  console.log("\n[md3e Wave 4 strict contract metrics]");
  console.log(
    `  main.css: ${builtCssBytes} B (gzip ${builtCssGz} B), !important=${builtImportant} (source=${sourceImportant}, budget<=${MAX_IMPORTANT_BUDGET}), @apply=${sourceApply}`,
  );
  console.log(
    `  JS (${builtJsFiles.length} files): ${totalJsBytes} B (gzip ${totalJsGz} B)`,
  );
  console.log(`    ${jsBreakdown.join(", ")}`);
  console.log(`  cyclic CSS custom properties: ${cycles.length}`);

  assert.deepEqual(
    cycles,
    [],
    `found ${cycles.length} cyclic CSS custom properties: ${cycles.map((c) => `${c.file}:${c.line} ${c.token}`).join(", ")}`,
  );
  assert.equal(sourceApply, 0, `expected 0 @apply rules, found ${sourceApply}`);
  assert.ok(
    builtImportant <= MAX_IMPORTANT_BUDGET,
    `built !important count ${builtImportant} exceeds budget ${MAX_IMPORTANT_BUDGET}`,
  );
  assert.ok(
    sourceImportant <= MAX_IMPORTANT_BUDGET,
    `source !important count ${sourceImportant} exceeds budget ${MAX_IMPORTANT_BUDGET}`,
  );
});
