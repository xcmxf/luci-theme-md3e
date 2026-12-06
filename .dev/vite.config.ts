/**
 * Copyright (C) 2025 eamonxg
 * Licensed under the Apache License, Version 2.0.
 */

import { copyFile, mkdir, readdir, readFile, writeFile } from "fs/promises";
import { dirname, join, relative, resolve } from "path";
import { defineConfig, loadEnv, type Plugin, type ResolvedConfig } from "vite";
import { runAssemble } from "./scripts/assemble-sources.mjs";
import {
  buildLuciJsEntry,
  discoverLuciJsEntries,
} from "./scripts/bundle-luci-js.mjs";

type LuciJsEntry = ReturnType<typeof discoverLuciJsEntries>[number];

const CURRENT_DIR = process.cwd();
const PROJECT_ROOT = resolve(CURRENT_DIR, "..");
const BUILD_OUTPUT = resolve(PROJECT_ROOT, "htdocs/luci-static");

const PARTIAL_WATCH_DIRS = [
  resolve(CURRENT_DIR, "src/media/main"),
  resolve(CURRENT_DIR, "src/public-md3e/components"),
  resolve(CURRENT_DIR, "src/resource"),
  resolve(CURRENT_DIR, "src/shared"),
].map((dir) => `${dir.replace(/\\/g, "/")}/`);

const GENERATED_ASSEMBLED_FILES = new Set(
  [
    resolve(CURRENT_DIR, "src/media/main.css"),
    resolve(CURRENT_DIR, "src/resource/menu-md3e-v2.js"),
    resolve(CURRENT_DIR, "public/md3e/components.css"),
  ].map((file) => file.replace(/\\/g, "/")),
);

async function scanFiles(
  dir: string,
  extensions: string[] = [],
): Promise<string[]> {
  const entries = await readdir(dir, { withFileTypes: true });
  const files: string[] = [];

  for (const entry of entries) {
    const fullPath = join(dir, entry.name);
    if (entry.isDirectory()) {
      files.push(...(await scanFiles(fullPath, extensions)));
    } else if (
      entry.isFile() &&
      (!extensions.length || extensions.some((ext) => fullPath.endsWith(ext)))
    ) {
      files.push(fullPath);
    }
  }
  return files;
}

function createLuciJsBundlePlugin(): Plugin {
  let outDir: string;
  let jsEntries: LuciJsEntry[] = [];

  return {
    name: "luci-js-bundle",
    apply: "build",

    configResolved(config: ResolvedConfig) {
      outDir = config.build.outDir;
    },

    buildStart() {
      jsEntries = discoverLuciJsEntries(CURRENT_DIR);
    },

    async closeBundle() {
      for (const entry of jsEntries) {
        const code = await buildLuciJsEntry(entry, { minify: true });
        const outputPath = join(outDir, "resources", "md3e", entry.outputName);
        await mkdir(dirname(outputPath), { recursive: true });
        await writeFile(outputPath, code, "utf-8");
      }
    },
  };
}

function createPublicAssetCopyPlugin(): Plugin {
  let outDir: string;

  return {
    name: "copy-md3e-public-assets",
    apply: "build",

    configResolved(config: ResolvedConfig) {
      outDir = config.build.outDir;
    },

    async closeBundle() {
      const publicDir = resolve(CURRENT_DIR, "public", "md3e");
      const files = await scanFiles(publicDir);

      for (const filePath of files) {
        const relativePath = relative(publicDir, filePath).replace(/\\/g, "/");
        // components.css is unified and minified into main.css; never copy raw.
        if (relativePath === "components.css") continue;
        const outputPath = join(outDir, "md3e", relativePath);
        await mkdir(dirname(outputPath), { recursive: true });
        await copyFile(filePath, outputPath);
      }
    },
  };
}

function isWatchedPartial(normalizedFile: string): boolean {
  if (GENERATED_ASSEMBLED_FILES.has(normalizedFile)) return false;
  return PARTIAL_WATCH_DIRS.some((prefix) => normalizedFile.startsWith(prefix));
}

function createLocalServePlugin(): Plugin {
  const mimeTypes: Record<string, string> = {
    css: "text/css; charset=utf-8",
    otf: "font/otf",
    woff2: "font/woff2",
    woff: "font/woff",
    ttf: "font/ttf",
    svg: "image/svg+xml",
    png: "image/png",
    jpg: "image/jpeg",
    jpeg: "image/jpeg",
    webp: "image/webp",
    ico: "image/x-icon",
    gif: "image/gif",
  };

  return {
    name: "local-serve-plugin",
    apply: "serve",
    enforce: "pre",

    configureServer(server) {
      for (const dir of [
        resolve(CURRENT_DIR, "src/media/main"),
        resolve(CURRENT_DIR, "src/public-md3e/components"),
        resolve(CURRENT_DIR, "src/resource"),
        resolve(CURRENT_DIR, "src/shared"),
      ]) {
        server.watcher.add(dir);
      }

      const handlePartialChange = (changedFile: string) => {
        const normalized = changedFile.replace(/\\/g, "/");
        if (!isWatchedPartial(normalized)) return;

        try {
          runAssemble({ quiet: true });
          console.log(
            `[HMR] Re-assembled after partial change: ${relative(CURRENT_DIR, changedFile)}`,
          );
          server.ws.send({ type: "full-reload", path: "*" });
        } catch (err) {
          console.error(
            `[HMR] Failed to re-assemble after ${changedFile}:`,
            err,
          );
        }
      };

      server.watcher.on("change", handlePartialChange);
      server.watcher.on("add", handlePartialChange);
      server.watcher.on("unlink", handlePartialChange);

      server.middlewares.use(async (req, res, next) => {
        if (!req.url) return next();

        const [pathname, search] = req.url.split("?");

        // components.css is merged into main.css; avoid proxying stale router copy.
        if (pathname === "/luci-static/md3e/components.css") {
          res.setHeader("Content-Type", "text/css; charset=utf-8");
          res.setHeader("Cache-Control", "no-store");
          res.statusCode = 200;
          res.end("/* Unified into /luci-static/md3e/main.css */\n");
          return;
        }

        if (pathname === "/luci-static/md3e/main.css") {
          req.url = "/src/media/main.css" + (search ? `?${search}` : "");
          return next();
        }

        // Serve static assets from public/md3e without Vite transforms.
        if (pathname.startsWith("/luci-static/md3e/")) {
          const subPath = pathname.replace("/luci-static/md3e/", "");
          const ext = subPath.split(".").pop()?.toLowerCase() || "";

          if (mimeTypes[ext]) {
            try {
              const filePath = resolve(CURRENT_DIR, "public/md3e", subPath);
              const data = await readFile(filePath);
              res.setHeader("Content-Type", mimeTypes[ext]);
              res.setHeader("Cache-Control", "no-store");
              res.statusCode = 200;
              res.end(data);
              return;
            } catch {
              // Fall through to proxy
            }
          }
        }

        // Dynamically serve raw or ESM-bundled LuCI JS resources.
        if (pathname.startsWith("/luci-static/resources/md3e/")) {
          const name = pathname.replace("/luci-static/resources/md3e/", "");
          const entry = discoverLuciJsEntries(CURRENT_DIR).find(
            (item) => item.outputName === name,
          );
          if (entry) {
            try {
              const code = await buildLuciJsEntry(entry, { minify: false });
              res.setHeader("Content-Type", "text/javascript; charset=utf-8");
              res.setHeader("Cache-Control", "no-store");
              res.statusCode = 200;
              res.end(code);
              return;
            } catch (err) {
              console.error(`[JS Error] Failed to serve ${name}:`, err);
            }
          }
        }

        next();
      });
    },

    handleHotUpdate({ file, server }) {
      const normalized = file.replace(/\\/g, "/");
      if (isWatchedPartial(normalized)) {
        runAssemble({ quiet: true });
        server.ws.send({ type: "full-reload", path: "*" });
        return [];
      }
      if (GENERATED_ASSEMBLED_FILES.has(normalized)) {
        server.ws.send({ type: "full-reload", path: "*" });
        return [];
      }
    },
  };
}

function createRedirectPlugin(): Plugin {
  return {
    name: "redirect-plugin",
    apply: "serve",

    configureServer(server) {
      server.middlewares.use((req, res, next) => {
        if (req.url === "/" || req.url === "/index.html") {
          res.writeHead(302, { Location: "/cgi-bin/luci" });
          res.end();
          return;
        }
        next();
      });
    },
  };
}

export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, CURRENT_DIR, "");
  const OPENWRT_HOST = env.VITE_OPENWRT_HOST || "http://192.168.1.1:80";
  const DEV_HOST = env.VITE_DEV_HOST || "127.0.0.1";
  const DEV_PORT = Number(env.VITE_DEV_PORT) || 5173;

  const proxyConfig = {
    "/luci-static": {
      target: OPENWRT_HOST,
      changeOrigin: true,
      secure: false,
    },
    "/cgi-bin": {
      target: OPENWRT_HOST,
      changeOrigin: true,
      secure: false,
    },
  } as const;

  const aliasConfig = {
    "@": resolve(CURRENT_DIR, "src"),
    "@assets": resolve(CURRENT_DIR, "src/assets"),
  } as const;

  return {
    plugins: [
      createRedirectPlugin(),
      createLocalServePlugin(),
      createPublicAssetCopyPlugin(),
      createLuciJsBundlePlugin(),
    ],

    build: {
      outDir: BUILD_OUTPUT,
      emptyOutDir: false,
      cssMinify: "lightningcss",
      rollupOptions: {
        input: {
          main: resolve(CURRENT_DIR, "src/media/main.css"),
        },
        output: {
          assetFileNames: "md3e/[name].[ext]",
        },
      },
    },

    server: {
      host: DEV_HOST,
      port: DEV_PORT,
      proxy: proxyConfig,
      headers: {
        "Cache-Control": "no-store",
      },
    },

    resolve: {
      alias: aliasConfig,
    },
  };
});
