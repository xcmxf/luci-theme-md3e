#!/usr/bin/env node
import { runAssemble } from "./assemble-sources.mjs";

const checkOnly = process.argv.includes("--check");
const result = runAssemble({ checkOnly });
if (!result.ok) {
  process.exitCode = 1;
} else if (checkOnly) {
  console.log("source assembly ok");
}
