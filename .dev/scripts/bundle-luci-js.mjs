import fs from "node:fs";
import { readFile } from "node:fs/promises";
import path from "node:path";
import { minify as terserMinify } from "terser";
import { build as viteBuild } from "vite";
import {
  layoutBreakpoints,
  layoutBreakpointTokens,
} from "../src/shared/layout-breakpoints.js";

const LUCI_EXPORT_GLOBAL = "__md3eLuciExport";

/**
 * Extract LuCI `'require ...'` directives from an ESM entrypoint.
 * Supports both:
 *   // @luci-require baseclass
 *   // @luci-require md3e.menu-md3e-v2 as theme
 * and top-of-file string prologue directives:
 *   "require baseclass";
 */
export function extractLuciRequires(sourceCode) {
  const requires = [];
  const seen = new Set();

  const add = (spec) => {
    const cleaned = spec.trim().replace(/;$/, "").trim();
    if (!cleaned || seen.has(cleaned)) return;
    seen.add(cleaned);
    requires.push(cleaned);
  };

  for (const match of sourceCode.matchAll(
    /^\s*\/\/\s*@luci-require\s+(.+)$/gm,
  )) {
    add(match[1]);
  }

  for (const match of sourceCode.matchAll(
    /^\s*(["'])require\s+([^"']+)\1\s*;?\s*$/gm,
  )) {
    add(match[2]);
  }

  return requires;
}

function resolveBreakpointTokens(sourceCode) {
  return sourceCode
    .replaceAll(
      layoutBreakpointTokens.mobileMaxWidth,
      String(layoutBreakpoints.mobileMaxWidth),
    )
    .replaceAll(
      layoutBreakpointTokens.desktopMinWidth,
      String(layoutBreakpoints.desktopMinWidth),
    );
}

/**
 * Discover LuCI JS resource entrypoints under `<devRoot>/src/resource`.
 *
 * Conventions:
 * - `src/resource/menu-md3e-v2/index.js` -> ESM bundle `menu-md3e-v2.js`
 *   (when absent, falls back to assembled `src/resource/menu-md3e-v2.js`).
 * - `src/resource/management/index.js` -> ESM bundle `md3e-management.js`
 *   (replaces raw `src/resource/md3e-management.js`).
 * - `src/resource/management/<name>.js` (excluding `index.js` and `_*.js`)
 *   -> ESM bundle `<name>.js` (e.g. `md3e-mgmt-shared.js`, `md3e-mgmt-network.js`,
 *   `md3e-mgmt-firewall.js`, `md3e-mgmt-system.js`, `md3e-mgmt-status.js`).
 *   Shared non-entrypoint helpers live in `src/resource/management/lib/*.js`
 *   or `_*.js`.
 * - Any other `src/resource/<dir>/index.js` -> ESM bundle `<dir>.js`.
 * - Remaining top-level `src/resource/*.js` -> raw LuCI resource (Terser only).
 */
export function discoverLuciJsEntries(devRoot) {
  const resourceDir = path.join(devRoot, "src", "resource");
  if (!fs.existsSync(resourceDir)) return [];

  const entriesByOutput = new Map();
  const dirEntries = fs.readdirSync(resourceDir, { withFileTypes: true });

  // 1. Modular ESM directory entrypoints take precedence over raw files.
  for (const entry of dirEntries) {
    if (!entry.isDirectory()) continue;
    const dirPath = path.join(resourceDir, entry.name);

    if (entry.name === "management") {
      const mgmtIndex = path.join(dirPath, "index.js");
      if (fs.existsSync(mgmtIndex)) {
        entriesByOutput.set("md3e-management.js", {
          kind: "esm",
          outputName: "md3e-management.js",
          entryPath: mgmtIndex,
        });
      }
      for (const child of fs.readdirSync(dirPath, { withFileTypes: true })) {
        if (
          child.isFile() &&
          child.name.endsWith(".js") &&
          child.name !== "index.js" &&
          !child.name.startsWith("_")
        ) {
          entriesByOutput.set(child.name, {
            kind: "esm",
            outputName: child.name,
            entryPath: path.join(dirPath, child.name),
          });
        }
      }
      continue;
    }

    const indexPath = path.join(dirPath, "index.js");
    if (fs.existsSync(indexPath)) {
      const outputName = `${entry.name}.js`;
      entriesByOutput.set(outputName, {
        kind: "esm",
        outputName,
        entryPath: indexPath,
      });
    }
  }

  // 2. Top-level raw LuCI JS files (unless superseded by an ESM entrypoint).
  for (const entry of dirEntries) {
    if (!entry.isFile() || !entry.name.endsWith(".js")) continue;
    if (entriesByOutput.has(entry.name)) continue;
    entriesByOutput.set(entry.name, {
      kind: "raw",
      outputName: entry.name,
      entryPath: path.join(resourceDir, entry.name),
    });
  }

  return Array.from(entriesByOutput.values()).sort((a, b) =>
    a.outputName.localeCompare(b.outputName),
  );
}

export async function minifyLuciJs(sourceCode, label = "luci-js") {
  const compressed = await terserMinify(sourceCode, {
    parse: { bare_returns: true },
    compress: {
      defaults: true,
      directives: false,
      passes: 2,
      unsafe: false,
    },
    mangle: {
      keep_fnames: true,
    },
    format: { comments: false, beautify: false },
  });

  if (typeof compressed.code !== "string") {
    throw new Error(`JS compress produced no output: ${label}`);
  }

  return compressed.code;
}

/**
 * Bundle an ESM LuCI resource entrypoint into a LuCI-compatible script:
 *   "use strict";
 *   "require ...";
 *   var __md3eLuciExport = (function(){ ... return defaultExport; })();
 *   return __md3eLuciExport;
 */
export async function bundleEsmLuciEntry(entryPath, { minify = true } = {}) {
  const rawEntry = await readFile(entryPath, "utf-8");
  const requires = extractLuciRequires(rawEntry);
  const normalizedEntry = path.resolve(entryPath);

  const result = await viteBuild({
    configFile: false,
    logLevel: "silent",
    define: {
      [layoutBreakpointTokens.mobileMaxWidth]: String(
        layoutBreakpoints.mobileMaxWidth,
      ),
      [layoutBreakpointTokens.desktopMinWidth]: String(
        layoutBreakpoints.desktopMinWidth,
      ),
    },
    plugins: [
      {
        name: "strip-luci-require-prologues",
        transform(code, id) {
          if (path.resolve(id.split("?")[0]) !== normalizedEntry) return null;
          return code.replace(/^\s*(["'])require\s+[^"']+\1\s*;?\s*$/gm, "");
        },
      },
    ],
    build: {
      write: false,
      minify: false,
      sourcemap: false,
      target: "es2022",
      lib: {
        entry: normalizedEntry,
        formats: ["iife"],
        name: LUCI_EXPORT_GLOBAL,
        fileName: () => "luci-entry.js",
      },
      rolldownOptions: {
        output: {
          exports: "default",
        },
      },
    },
  });

  const outputs = Array.isArray(result) ? result : [result];
  const chunk = outputs
    .flatMap((out) => out.output || [])
    .find((item) => item.type === "chunk");

  if (!chunk || typeof chunk.code !== "string") {
    throw new Error(`ESM LuCI bundle produced no chunk: ${entryPath}`);
  }

  const prologue = [
    '"use strict";',
    ...requires.map((spec) => `"require ${spec}";`),
  ].join("\n");

  const wrapped = `${prologue}\n${chunk.code.trim()}\nreturn ${LUCI_EXPORT_GLOBAL};\n`;
  return minify ? minifyLuciJs(wrapped, entryPath) : wrapped;
}

export async function buildLuciJsEntry(entry, { minify = true } = {}) {
  if (entry.kind === "esm") {
    return bundleEsmLuciEntry(entry.entryPath, { minify });
  }
  const raw = resolveBreakpointTokens(await readFile(entry.entryPath, "utf-8"));
  return minify ? minifyLuciJs(raw, entry.entryPath) : raw;
}
