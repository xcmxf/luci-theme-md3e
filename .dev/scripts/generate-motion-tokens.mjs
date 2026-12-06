#!/usr/bin/env node

/**
 * Deterministic Material 3 Expressive & Standard damped-spring token generator.
 * Solves the unit-mass damped harmonic oscillator (m = 1, x(0) = -1, v(0) = 0)
 * on a 120Hz frame grid (dt = 1/120s) to emit CSS linear() spring curves,
 * official m3.material.io cubic-bezier() fallbacks, and reduced-motion rules.
 */

import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const scriptDir = path.dirname(fileURLToPath(import.meta.url));
const devRoot = path.resolve(scriptDir, "..");
export const MOTION_TOKENS_REL_PATH = "src/media/main/02-tokens-motion.css";
export const MOTION_TOKENS_ABS_PATH = path.join(
  devRoot,
  MOTION_TOKENS_REL_PATH,
);

const SAMPLE_HZ = 120;
const DT = 1 / SAMPLE_HZ;
const POS_EPS = 0.001;
const VEL_EPS = 0.001;
const SETTLE_LOOKAHEAD_STEPS = 12;
const MAX_STEPS = 600;

export const MOTION_ROLES = Object.freeze([
  "spatial-fast",
  "spatial-default",
  "spatial-slow",
  "effects-fast",
  "effects-default",
  "effects-slow",
]);

export const MOTION_SCHEMES = Object.freeze({
  expressive: Object.freeze({
    "spatial-fast": {
      damping: 0.6,
      stiffness: 800,
      fallbackDurationMs: 350,
      fallbackEasing: "cubic-bezier(0.42, 1.67, 0.21, 0.90)",
    },
    "spatial-default": {
      damping: 0.8,
      stiffness: 380,
      fallbackDurationMs: 500,
      fallbackEasing: "cubic-bezier(0.38, 1.21, 0.22, 1.00)",
    },
    "spatial-slow": {
      damping: 0.8,
      stiffness: 200,
      fallbackDurationMs: 650,
      fallbackEasing: "cubic-bezier(0.39, 1.29, 0.35, 0.98)",
    },
    "effects-fast": {
      damping: 1.0,
      stiffness: 3800,
      fallbackDurationMs: 150,
      fallbackEasing: "cubic-bezier(0.31, 0.94, 0.34, 1.00)",
    },
    "effects-default": {
      damping: 1.0,
      stiffness: 1600,
      fallbackDurationMs: 200,
      fallbackEasing: "cubic-bezier(0.34, 0.80, 0.34, 1.00)",
    },
    "effects-slow": {
      damping: 1.0,
      stiffness: 800,
      fallbackDurationMs: 300,
      fallbackEasing: "cubic-bezier(0.34, 0.88, 0.34, 1.00)",
    },
  }),
  standard: Object.freeze({
    "spatial-fast": {
      damping: 0.9,
      stiffness: 1400,
      fallbackDurationMs: 250,
      fallbackEasing: "cubic-bezier(0.27, 1.06, 0.18, 1.00)",
    },
    "spatial-default": {
      damping: 0.9,
      stiffness: 700,
      fallbackDurationMs: 350,
      fallbackEasing: "cubic-bezier(0.27, 1.06, 0.18, 1.00)",
    },
    "spatial-slow": {
      damping: 0.9,
      stiffness: 300,
      fallbackDurationMs: 500,
      fallbackEasing: "cubic-bezier(0.27, 1.06, 0.18, 1.00)",
    },
    "effects-fast": {
      damping: 1.0,
      stiffness: 3800,
      fallbackDurationMs: 150,
      fallbackEasing: "cubic-bezier(0.31, 0.94, 0.34, 1.00)",
      aliasExpressive: true,
    },
    "effects-default": {
      damping: 1.0,
      stiffness: 1600,
      fallbackDurationMs: 200,
      fallbackEasing: "cubic-bezier(0.34, 0.80, 0.34, 1.00)",
      aliasExpressive: true,
    },
    "effects-slow": {
      damping: 1.0,
      stiffness: 800,
      fallbackDurationMs: 300,
      fallbackEasing: "cubic-bezier(0.34, 0.88, 0.34, 1.00)",
      aliasExpressive: true,
    },
  }),
});

export function solveDampedSpring(damping, stiffness) {
  const w0 = Math.sqrt(stiffness);

  const position = (t) => {
    if (damping < 1) {
      const root = Math.sqrt(1 - damping * damping);
      const wd = w0 * root;
      const decay = Math.exp(-damping * w0 * t);
      return (
        1 - decay * (Math.cos(wd * t) + (damping / root) * Math.sin(wd * t))
      );
    }
    if (damping > 1) {
      const root = Math.sqrt(damping * damping - 1);
      const r1 = -w0 * (damping - root);
      const r2 = -w0 * (damping + root);
      const c1 = r2 / (r2 - r1);
      const c2 = -r1 / (r2 - r1);
      return 1 - (c1 * Math.exp(r1 * t) + c2 * Math.exp(r2 * t));
    }
    const decay = Math.exp(-w0 * t);
    return 1 - decay * (1 + w0 * t);
  };

  const velocity = (t) => {
    if (damping < 1) {
      const root = Math.sqrt(1 - damping * damping);
      const wd = w0 * root;
      return (w0 / root) * Math.exp(-damping * w0 * t) * Math.sin(wd * t);
    }
    if (damping > 1) {
      const root = Math.sqrt(damping * damping - 1);
      const r1 = -w0 * (damping - root);
      const r2 = -w0 * (damping + root);
      const c1 = r2 / (r2 - r1);
      const c2 = -r1 / (r2 - r1);
      return -(c1 * r1 * Math.exp(r1 * t) + c2 * r2 * Math.exp(r2 * t));
    }
    return w0 * w0 * t * Math.exp(-w0 * t);
  };

  const samples = [0];
  for (let step = 1; step <= MAX_STEPS; step++) {
    const t = step * DT;
    const p = position(t);
    const v = velocity(t);
    if (Math.abs(1 - p) < POS_EPS && Math.abs(v) < VEL_EPS) {
      let staysSettled = true;
      for (let k = 1; k <= SETTLE_LOOKAHEAD_STEPS; k++) {
        if (Math.abs(1 - position((step + k) * DT)) >= POS_EPS) {
          staysSettled = false;
          break;
        }
      }
      if (staysSettled) {
        samples.push(1);
        return {
          durationMs: Math.round(t * 1000),
          samples,
        };
      }
    }
    samples.push(p);
  }

  samples.push(1);
  return {
    durationMs: Math.round(MAX_STEPS * DT * 1000),
    samples,
  };
}

function formatLinear(samples) {
  const formatted = samples.map((value, idx) => {
    if (idx === 0) return "0";
    if (idx === samples.length - 1) return "1";
    return String(Number(value.toFixed(5)));
  });
  return `linear(${formatted.join(", ")})`;
}

function activeRoleBindings(indent, scheme) {
  const out = [];
  for (const role of MOTION_ROLES) {
    out.push(
      `${indent}--md-sys-motion-spring-${role}-duration: var(--md-sys-motion-${scheme}-${role}-duration);`,
      `${indent}--md-sys-motion-spring-${role}: var(--md-sys-motion-${scheme}-${role});`,
      `${indent}--md-sys-motion-${role}-duration: var(--md-sys-motion-${scheme}-${role}-duration);`,
      `${indent}--md-sys-motion-${role}-easing: var(--md-sys-motion-${scheme}-${role});`,
      `${indent}--md-sys-motion-${role}: var(--md-sys-motion-${scheme}-${role}-duration) var(--md-sys-motion-${scheme}-${role});`,
    );
  }
  out.push(
    `${indent}--md-sys-motion-spatial-medium-duration: var(--md-sys-motion-${scheme}-spatial-default-duration);`,
    `${indent}--md-sys-motion-spatial-medium-easing: var(--md-sys-motion-${scheme}-spatial-default);`,
    `${indent}--md-sys-motion-spatial-medium: var(--md-sys-motion-${scheme}-spatial-default-duration) var(--md-sys-motion-${scheme}-spatial-default);`,
    `${indent}--md-sys-motion-effects-medium-duration: var(--md-sys-motion-${scheme}-effects-default-duration);`,
    `${indent}--md-sys-motion-effects-medium-easing: var(--md-sys-motion-${scheme}-effects-default);`,
    `${indent}--md-sys-motion-effects-medium: var(--md-sys-motion-${scheme}-effects-default-duration) var(--md-sys-motion-${scheme}-effects-default);`,
    `${indent}--md-sys-motion-effect-fast-duration: var(--md-sys-motion-${scheme}-effects-fast-duration);`,
    `${indent}--md-sys-motion-effect-fast-easing: var(--md-sys-motion-${scheme}-effects-fast);`,
    `${indent}--md-sys-motion-effect-default-duration: var(--md-sys-motion-${scheme}-effects-default-duration);`,
    `${indent}--md-sys-motion-effect-default-easing: var(--md-sys-motion-${scheme}-effects-default);`,
    `${indent}--md-sys-motion-effect-medium-duration: var(--md-sys-motion-${scheme}-effects-default-duration);`,
    `${indent}--md-sys-motion-effect-medium-easing: var(--md-sys-motion-${scheme}-effects-default);`,
    `${indent}--md-sys-motion-effect-slow-duration: var(--md-sys-motion-${scheme}-effects-slow-duration);`,
    `${indent}--md-sys-motion-effect-slow-easing: var(--md-sys-motion-${scheme}-effects-slow);`,
  );
  return out;
}

export function generateMotionTokensCss() {
  const solved = {
    expressive: {},
    standard: {},
  };

  for (const scheme of ["expressive", "standard"]) {
    for (const role of MOTION_ROLES) {
      const spec = MOTION_SCHEMES[scheme][role];
      const result = solveDampedSpring(spec.damping, spec.stiffness);
      solved[scheme][role] = {
        ...spec,
        durationMs: result.durationMs,
        linear: formatLinear(result.samples),
      };
    }
  }

  const lines = [
    "/* Generated by scripts/generate-motion-tokens.mjs — do not hand-edit.",
    " * Material 3 Expressive & Standard damped-spring MotionScheme tokens (120Hz).",
    " */",
    "",
    "@layer tokens {",
    "  :root,",
    '  [data-motion-scheme="expressive"] {',
    "    --md-sys-motion-scheme: expressive;",
    "",
    "    /* Expressive spring scheme (canonical) */",
  ];

  for (const role of MOTION_ROLES) {
    const s = solved.expressive[role];
    lines.push(
      `    --md-sys-motion-expressive-${role}-damping: ${s.damping};`,
      `    --md-sys-motion-expressive-${role}-stiffness: ${s.stiffness};`,
      `    --md-sys-motion-expressive-${role}-duration: ${s.durationMs}ms;`,
      `    --md-sys-motion-expressive-${role}: ${s.linear};`,
    );
  }

  lines.push("", "    /* Standard spring scheme (canonical) */");
  for (const role of MOTION_ROLES) {
    const s = solved.standard[role];
    lines.push(
      `    --md-sys-motion-standard-${role}-damping: ${s.damping};`,
      `    --md-sys-motion-standard-${role}-stiffness: ${s.stiffness};`,
      `    --md-sys-motion-standard-${role}-duration: ${
        s.aliasExpressive
          ? `var(--md-sys-motion-expressive-${role}-duration)`
          : `${s.durationMs}ms`
      };`,
      `    --md-sys-motion-standard-${role}: ${
        s.aliasExpressive ? `var(--md-sys-motion-expressive-${role})` : s.linear
      };`,
    );
  }

  lines.push(
    "",
    "    /* Official m3.material.io expressive token-order aliases */",
    "    --md-sys-motion-expressive-fast-spatial-duration: var(--md-sys-motion-expressive-spatial-fast-duration);",
    "    --md-sys-motion-expressive-fast-spatial: var(--md-sys-motion-expressive-spatial-fast);",
    "    --md-sys-motion-expressive-default-spatial-duration: var(--md-sys-motion-expressive-spatial-default-duration);",
    "    --md-sys-motion-expressive-default-spatial: var(--md-sys-motion-expressive-spatial-default);",
    "    --md-sys-motion-expressive-slow-spatial-duration: var(--md-sys-motion-expressive-spatial-slow-duration);",
    "    --md-sys-motion-expressive-slow-spatial: var(--md-sys-motion-expressive-spatial-slow);",
    "    --md-sys-motion-expressive-fast-effects-duration: var(--md-sys-motion-expressive-effects-fast-duration);",
    "    --md-sys-motion-expressive-fast-effects: var(--md-sys-motion-expressive-effects-fast);",
    "    --md-sys-motion-expressive-default-effects-duration: var(--md-sys-motion-expressive-effects-default-duration);",
    "    --md-sys-motion-expressive-default-effects: var(--md-sys-motion-expressive-effects-default);",
    "    --md-sys-motion-expressive-slow-effects-duration: var(--md-sys-motion-expressive-effects-slow-duration);",
    "    --md-sys-motion-expressive-slow-effects: var(--md-sys-motion-expressive-effects-slow);",
    "",
    "    /* Active scheme tokens (defaults to Expressive) */",
    ...activeRoleBindings("    ", "expressive"),
    "  }",
    "",
    '  [data-motion-scheme="standard"] {',
    "    --md-sys-motion-scheme: standard;",
    ...activeRoleBindings("    ", "standard"),
    "  }",
    "",
    "  /* Official m3.material.io cubic-bezier() fallbacks when linear() is unsupported */",
    "  @supports not (animation-timing-function: linear(0, 1)) {",
    "    :root,",
    '    [data-motion-scheme="expressive"],',
    '    [data-motion-scheme="standard"] {',
  );

  for (const role of MOTION_ROLES) {
    const s = solved.expressive[role];
    lines.push(
      `      --md-sys-motion-expressive-${role}-duration: ${s.fallbackDurationMs}ms;`,
      `      --md-sys-motion-expressive-${role}: ${s.fallbackEasing};`,
    );
  }
  for (const role of MOTION_ROLES) {
    const s = solved.standard[role];
    if (s.aliasExpressive) continue;
    lines.push(
      `      --md-sys-motion-standard-${role}-duration: ${s.fallbackDurationMs}ms;`,
      `      --md-sys-motion-standard-${role}: ${s.fallbackEasing};`,
    );
  }

  lines.push(
    "    }",
    "  }",
    "",
    "  /* Zero all spring durations cleanly under reduced motion */",
    "  @media (prefers-reduced-motion: reduce) {",
    "    :root,",
    '    [data-motion-scheme="expressive"],',
    '    [data-motion-scheme="standard"] {',
  );

  for (const role of MOTION_ROLES) {
    lines.push(
      `      --md-sys-motion-expressive-${role}-duration: 0ms;`,
      `      --md-sys-motion-expressive-${role}: linear;`,
      `      --md-sys-motion-standard-${role}-duration: 0ms;`,
      `      --md-sys-motion-standard-${role}: linear;`,
      `      --md-sys-motion-spring-${role}-duration: 0ms;`,
      `      --md-sys-motion-spring-${role}: linear;`,
      `      --md-sys-motion-${role}-duration: 0ms;`,
      `      --md-sys-motion-${role}-easing: linear;`,
      `      --md-sys-motion-${role}: 0ms linear;`,
    );
  }

  lines.push(
    "      --md-sys-motion-spatial-medium-duration: 0ms;",
    "      --md-sys-motion-spatial-medium-easing: linear;",
    "      --md-sys-motion-spatial-medium: 0ms linear;",
    "      --md-sys-motion-effects-medium-duration: 0ms;",
    "      --md-sys-motion-effects-medium-easing: linear;",
    "      --md-sys-motion-effects-medium: 0ms linear;",
    "    }",
    "  }",
    "}",
    "",
  );

  return lines.join("\n");
}

export function syncMotionTokens({ checkOnly = false } = {}) {
  const nextContent = generateMotionTokensCss();
  const currentContent = fs.existsSync(MOTION_TOKENS_ABS_PATH)
    ? fs.readFileSync(MOTION_TOKENS_ABS_PATH, "utf-8")
    : "";

  if (checkOnly) {
    return {
      ok: currentContent === nextContent,
      changed: false,
      path: MOTION_TOKENS_REL_PATH,
    };
  }

  if (currentContent !== nextContent) {
    fs.mkdirSync(path.dirname(MOTION_TOKENS_ABS_PATH), { recursive: true });
    fs.writeFileSync(MOTION_TOKENS_ABS_PATH, nextContent, "utf-8");
    return { ok: true, changed: true, path: MOTION_TOKENS_REL_PATH };
  }

  return { ok: true, changed: false, path: MOTION_TOKENS_REL_PATH };
}

const isCli =
  process.argv[1] &&
  path.resolve(process.argv[1]) === fileURLToPath(import.meta.url);

if (isCli) {
  const checkOnly = process.argv.includes("--check");
  const result = syncMotionTokens({ checkOnly });
  if (checkOnly) {
    if (!result.ok) {
      console.error(
        `${result.path} is out of date; run npm run generate:motion`,
      );
      process.exitCode = 1;
    } else {
      console.log("motion tokens ok");
    }
  } else if (result.changed) {
    console.log(`generated ${result.path}`);
  } else {
    console.log(`${result.path} up to date`);
  }
}
