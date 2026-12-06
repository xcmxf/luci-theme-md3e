# Development Guide

This guide covers the development workflow for the MD3E theme, from environment setup to package-ready build output.

## Prerequisites

- **Node.js 24+**
- [**pnpm 12**](https://pnpm.io/installation) (or `npm`), pinned by `packageManager` in `package.json`
- **CSS Cascade Layers (`@layer`) & Material 3 Expressive design tokens**
- **Network access** to an OpenWrt device when using the live proxy workflow

## Environment Setup

### 1. Clone and Install

```bash
git clone <your-fork-or-repo-url>
cd luci-theme-md3e/.dev/

pnpm install --frozen-lockfile
```

### 2. Configure Environment

```bash
cp .env.example .env
```

Set `VITE_OPENWRT_HOST` in `.env` to your router address, for example `http://192.168.1.1`.

## Development Workflow

### Start Development Server

```bash
cd luci-theme-md3e/.dev/
pnpm dev
```

The development server starts on `http://127.0.0.1:5173` by default and proxies requests to the configured OpenWrt host.

### Proxy Behavior

1. `/cgi-bin` and `/luci-static` requests are proxied to the OpenWrt device.
2. CSS requests to `/luci-static/md3e/main.css` are rewritten to `.dev/src/media/main.css`.
3. JS requests under `/luci-static/resources/md3e/` are bundled and served on demand from `.dev/src/resource/`. The test device needs the matching theme templates.
4. The dev server injects Vite HMR support into proxied HTML responses and watches partial files under `src/media/main/`, `src/public-md3e/components/`, `src/resource/`, and `src/shared/`.
5. `/` redirects to `/cgi-bin/luci`.

### Live Reload Behavior

- **CSS changes**: automatic re-assembly + reload
- **JS changes**: on-demand ESM bundle rebuild + reload
- **Template changes** (`.ut`): copy to the router and clear `/tmp/luci-indexcache*` + `/tmp/luci-modulecache/*`

### Device-First Visual Verification

For visual changes that target real LuCI pages, verify on the local OpenWrt
device before calling the task done. Use the live dev proxy to check local CSS and JavaScript changes on a configured test device.

Default flow:

1. Build and run checks so `htdocs/luci-static/` is current.
2. Copy the generated assets into the device `/www` tree (`htdocs/luci-static/md3e/*`
   and `htdocs/luci-static/resources/md3e/*.js`) and any modified templates into
   `/usr/share/ucode/luci/template/themes/md3e/`.
3. Clear LuCI runtime cache (`/tmp/luci-indexcache*` and `/tmp/luci-modulecache/*`)
   after template or JS changes.
4. For direct `/www` CSS replacement, ensure the served page uses a fresh
   asset cache key. The theme header appends `asset_cache_version` to
   `main.css`; bump the device-side UCI value for local visual checks when
   the package release version is unchanged.
5. Confirm deployed static assets with HTTP fetches and SHA-256 comparison
   from the workstation.
6. Open affected LuCI pages on the device and check desktop/mobile and
   light/dark rendering when the change can affect layout or contrast.

Keep local device addresses, credentials, temporary captures, and ad hoc logs out of the repository. README screenshots live under the root previews directory.

## Building for Production

### Build Command

```bash
cd luci-theme-md3e/.dev/
npm run build
```

Build output lands in `../htdocs/luci-static/`.

### Build Output

```text
htdocs/luci-static/
├── md3e/
│   ├── main.css
│   ├── fonts/
│   │   ├── geist-mono-400.woff2
│   │   └── geist-mono-500.woff2
│   └── images/
│       └── logo.svg
└── resources/md3e/
    ├── menu-md3e-v2.js
    ├── md3e-overview.js
    ├── md3e-processes.js
    ├── md3e-mgmt-firewall.js
    ├── md3e-mgmt-network.js
    ├── md3e-mgmt-software.js
    ├── md3e-mgmt-status.js
    └── md3e-mgmt-system.js
```

### Build Process

1. `scripts/generate-motion-tokens.mjs` deterministically solves the 6 Expressive and 6 Standard damped-spring physics curves into `src/media/main/02-tokens-motion.css` (with `@supports not (animation-timing-function: linear(0, 1))` cubic-bezier fallbacks and `prefers-reduced-motion: reduce` zeroing).
2. `scripts/assemble-sources.mjs` merges `src/media/main/*.css` and `src/public-md3e/components/*.css` into unified `src/media/main.css` using canonical CSS Cascade Layers (`reset, tokens, base, layout, components, pages, overrides, plugins, utilities`).
3. Vite 8 compiles and minifies `src/media/main.css` with Lightning CSS while preserving all `@layer` declarations (zero Tailwind runtime or PostCSS layer-stripping).
4. Static assets (`fonts/`, `images/`) are copied from `.dev/public/md3e/`.
5. `scripts/bundle-luci-js.mjs` discovers modular ESM entrypoints (`src/resource/menu-md3e-v2/index.js` and `src/resource/management/md3e-mgmt-*.js`) plus dedicated route scripts (`md3e-overview.js`, `md3e-processes.js`), bundles them via Vite/Rolldown + Terser, and preserves LuCI `'require ...'` directives for `L.require()`.

## Maintenance Checks

```bash
cd luci-theme-md3e/.dev/
npm run build
npm run assemble:check
npm run typecheck
npm run format:check
npm test
```

Review generated changes under `htdocs/luci-static/` alongside the source diff, then check affected pages on OpenWrt. Run `npm run report:asset-sizes` from `.dev` after building to record asset sizes, gzip sizes, and the largest source parts.

The shared mobile/desktop shell breakpoint is maintained in `src/shared/layout-breakpoints.js`. CSS part files and LuCI JS modules use the documented `__MD3E_MOBILE_LAYOUT_MAX_WIDTH__` / `__MD3E_DESKTOP_LAYOUT_MIN_WIDTH__` tokens, which `scripts/assemble-sources.mjs` and `scripts/bundle-luci-js.mjs` resolve at build time. The LuCI `header.ut` template keeps one server-side `mobile_layout_max_width` constant verified against `layout-breakpoints.js` by `npm test`.

## Split Source Entries & Modular ESM JS

CSS source parts are assembled into one intermediate entry (`src/media/main.css`) before Lightning CSS minification, while Git tracks the source parts and package-ready files under `htdocs/luci-static/`:

- `src/media/main.css` is assembled from `src/media/main/*.css` and `src/public-md3e/components/*.css` in explicit `@layer` order.
- `src/resource/menu-md3e-v2/index.js` (and `lib/*.js`) bundles as real ESM into `htdocs/luci-static/resources/md3e/menu-md3e-v2.js`.
- `src/resource/management/md3e-mgmt-*.js` (sharing `lib/*.js`) bundles into 5 route-scoped management bundles mapped in `ucode/template/themes/md3e/footer.ut`.

CSS source part files use two-digit numeric prefixes to make cascade order explicit. When adding or renaming a CSS part, update `scripts/source-assemblies.js` so it is included in the build.

After editing CSS source parts, run:

```bash
cd luci-theme-md3e/.dev/
npm run assemble
```

The dev and build scripts run assembly and motion token sync automatically. Run `npm run assemble` before `npm run assemble:check` in a fresh checkout.

## Package Compilation

### Local OpenWrt SDK

Download the SDK for the release and target shown by `ubus call system board` on the router. The `.apk` build was verified with the [OpenWrt 25.12.6 x86/64 SDK](https://downloads.openwrt.org/releases/25.12.6/targets/x86/64/). Verify the SDK archive against the published SHA-256, then extract it in a writable directory as a regular user.

On Ubuntu 24.04, install these build dependencies:

```bash
sudo apt-get update
sudo apt-get install --no-install-recommends build-essential bzip2 ca-certificates file flex gawk gettext git libncurses-dev libssl-dev patch perl python3 python3-setuptools rsync unzip wget xz-utils zstd
```

If you changed the frontend, run `npm run build && npm test` in `.dev/` and commit the updated `htdocs/luci-static/` before exporting the package source. From the theme repository root:

```bash
git archive --format=tar --output=../md3e-source.tar HEAD Makefile htdocs root ucode
```

Copy the archive to the SDK machine if needed. From the extracted SDK directory:

```bash
./scripts/feeds update luci
mkdir -p package/luci-theme-md3e
tar -xf /path/to/md3e-source.tar -C package/luci-theme-md3e
make FORCE=1 defconfig
make FORCE=1 CONFIG_PACKAGE_luci-theme-md3e=m package/luci-theme-md3e/compile V=s
find bin/packages -type f -name 'luci-theme-md3e*.apk'
```

The SDK pins feed revisions in `feeds.conf.default`. For feeds already populated at those revisions, use `./scripts/feeds update -i luci` to refresh the indexes. With a reused SDK, replace the theme staging directory with a fresh copy from the archive and run `make package/luci-theme-md3e/clean` before recompiling.

For x86/64 the package is under `bin/packages/x86_64/base/`. The local build produces an unsigned package. Use `staging_dir/host/bin/apk --allow-untrusted verify /path/to/package.apk` to check its integrity. Publishing release assets is a separate manual step.

## Directory Structure

```text
luci-theme-md3e/
├── .dev/
│   ├── docs/
│   │   └── DEVELOPMENT.md
│   ├── public/md3e/
│   ├── scripts/
│   │   ├── assemble-sources.mjs
│   │   ├── bundle-luci-js.mjs
│   │   ├── clean.js
│   │   ├── deploy-device-static.js
│   │   ├── generate-motion-tokens.mjs
│   │   ├── report-asset-sizes.js
│   │   └── source-assemblies.js
│   ├── src/
│   │   ├── assets/icons/
│   │   ├── media/main/
│   │   ├── public-md3e/components/
│   │   ├── resource/
│   │   └── shared/
│   ├── test/
│   │   └── contracts.test.mjs
│   ├── .env.example
│   ├── .prettierrc
│   ├── package.json
│   ├── pnpm-lock.yaml
│   ├── tsconfig.json
│   └── vite.config.ts
├── htdocs/luci-static/
│   ├── md3e/
│   └── resources/md3e/
├── previews/
├── root/etc/uci-defaults/30_luci-theme-md3e
├── ucode/template/themes/md3e/
├── Makefile
└── README.md
```

## Tools and Technologies

- **Vite 8 (Rolldown)**
- **Lightning CSS**
- **Terser**
- **Node.js `node:test`**
- **TypeScript (`tsc --noEmit`)**
- **Prettier**
- **pnpm**
