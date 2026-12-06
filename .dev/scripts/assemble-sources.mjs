#!/usr/bin/env node

import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import {
  layoutBreakpoints,
  layoutBreakpointTokens,
} from "../src/shared/layout-breakpoints.js";
import { syncMotionTokens } from "./generate-motion-tokens.mjs";
import { getPartPath, sourceAssemblies } from "./source-assemblies.js";

const scriptDir = path.dirname(fileURLToPath(import.meta.url));
const devRoot = path.resolve(scriptDir, "..");
const LEGACY_PUBLIC_COMPONENTS = path.join(
  devRoot,
  "public",
  "md3e",
  "components.css",
);

const tokenReplacements = new Map([
  [
    layoutBreakpointTokens.mobileMaxWidth,
    String(layoutBreakpoints.mobileMaxWidth),
  ],
  [
    layoutBreakpointTokens.desktopMinWidth,
    String(layoutBreakpoints.desktopMinWidth),
  ],
]);

function resolveSourceTokens(content) {
  let nextContent = content;
  for (const [token, replacement] of tokenReplacements) {
    nextContent = nextContent.replaceAll(token, replacement);
  }
  return nextContent;
}

function readPart(part) {
  const relativePath = getPartPath(part);
  const fullPath = path.join(devRoot, relativePath);
  const content = fs.readFileSync(fullPath, "utf-8");
  const normalized = content.endsWith("\n") ? content : `${content}\n`;
  const resolved = resolveSourceTokens(normalized);

  if (
    typeof part === "object" &&
    part.defaultLayer &&
    !/^\s*@layer\b/m.test(resolved)
  ) {
    return `@layer ${part.defaultLayer} {\n${resolved}}\n`;
  }

  return resolved;
}

function assemble(assembly) {
  const header =
    Array.isArray(assembly.layerOrder) && assembly.layerOrder.length
      ? `@layer ${assembly.layerOrder.join(", ")};\n`
      : "";
  return header + assembly.parts.map(readPart).join("");
}

export function runAssemble({ checkOnly = false, quiet = false } = {}) {
  let failed = false;

  const motionResult = syncMotionTokens({ checkOnly });
  if (checkOnly && !motionResult.ok) {
    console.error(
      `${motionResult.path} is out of date; run npm run generate:motion`,
    );
    failed = true;
  } else if (!checkOnly && motionResult.changed && !quiet) {
    console.log(`generated ${motionResult.path}`);
  }

  for (const assembly of sourceAssemblies) {
    if (assembly.skipIfEntryExists) {
      const esmEntry = path.join(devRoot, assembly.skipIfEntryExists);
      if (fs.existsSync(esmEntry)) {
        if (!quiet && !checkOnly) {
          console.log(
            `skipped ${assembly.label} (ESM entry ${assembly.skipIfEntryExists} present)`,
          );
        }
        continue;
      }
    }

    const outputPath = path.join(devRoot, assembly.output);
    const nextContent = assemble(assembly);
    const currentContent = fs.existsSync(outputPath)
      ? fs.readFileSync(outputPath, "utf-8")
      : "";

    if (checkOnly) {
      if (currentContent !== nextContent) {
        console.error(`${assembly.label} is not assembled from its parts`);
        failed = true;
      }
      continue;
    }

    if (currentContent !== nextContent) {
      fs.writeFileSync(outputPath, nextContent, "utf-8");
      if (!quiet) {
        console.log(`assembled ${path.relative(devRoot, outputPath)}`);
      }
    }
  }

  if (!checkOnly && fs.existsSync(LEGACY_PUBLIC_COMPONENTS)) {
    fs.rmSync(LEGACY_PUBLIC_COMPONENTS, { force: true });
    if (!quiet) {
      console.log("removed legacy public/md3e/components.css");
    }
  }

  return { ok: !failed };
}

const isCli =
  process.argv[1] &&
  path.resolve(process.argv[1]) === fileURLToPath(import.meta.url);

if (isCli) {
  const checkOnly = process.argv.includes("--check");
  const result = runAssemble({ checkOnly });
  if (!result.ok) {
    process.exitCode = 1;
  } else if (checkOnly) {
    console.log("source assembly ok");
  }
}
