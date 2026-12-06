import { MOBILE_LAYOUT_QUERY } from "./constants.js";

function syncColorSchemeMeta(isDark, mode = "device") {
  const scheme = mode === "dark" || mode === "light" ? mode : "light dark";
  let meta = document.querySelector('meta[name="color-scheme"]');
  if (meta instanceof HTMLMetaElement) {
    if (meta.getAttribute("content") !== scheme) {
      meta.setAttribute("content", scheme);
    }
  } else if (document.head) {
    meta = document.createElement("meta");
    meta.name = "color-scheme";
    meta.content = scheme;
    document.head.appendChild(meta);
  }

  document.documentElement.setAttribute("data-darkmode", String(isDark));
  document.body?.setAttribute("data-darkmode", String(isDark));
}

function resolveActivePageTitle(tree) {
  const path = Array.isArray(L?.env?.dispatchpath) ? L.env.dispatchpath : [];
  let node = tree;
  let matchedTitle = "";

  for (let i = 0; i < path.length && node; i += 1) {
    const next = node.children?.[path[i]];
    if (!next) break;
    node = next;
    if (node.title) {
      matchedTitle = _(node.title);
    }
  }

  if (matchedTitle) return matchedTitle;

  const heading = document
    .querySelector("#md3e-workspace > h1")
    ?.textContent?.trim();
  if (heading) return heading;

  const docTitle = document.title || "";
  const separatorIndex = docTitle.indexOf(" - ");
  return (
    separatorIndex > 0 ? docTitle.slice(0, separatorIndex) : docTitle
  ).trim();
}

export const layoutThemeMethods = {
  isMobileViewport() {
    return window.matchMedia(MOBILE_LAYOUT_QUERY).matches;
  },

  initThemeSync() {
    if (this._themeSyncInitialized) return;
    this._themeSyncInitialized = true;

    const readCurrentDark = () =>
      document.documentElement.getAttribute("data-darkmode") === "true";
    const readCurrentMode = () => {
      const mode = document.documentElement.getAttribute("data-theme-mode");
      return mode === "dark" || mode === "light" ? mode : "device";
    };

    // Boot sync: ensure <meta name="color-scheme"> matches active theme mode
    // ("light dark" in device mode, explicit "dark"/"light" on override) and
    // never leave a stray initial-load .theme-transition class active.
    document.documentElement.classList.remove("theme-transition");
    syncColorSchemeMeta(readCurrentDark(), readCurrentMode());

    const applyToggleTransition = () => {
      if (
        window.matchMedia?.("(prefers-reduced-motion: reduce)")?.matches
      ) {
        document.documentElement.classList.remove("theme-transition");
        return;
      }

      document.documentElement.classList.add("theme-transition");
      if (this._themeTransitionTimer) {
        clearTimeout(this._themeTransitionTimer);
      }
      this._themeTransitionTimer = setTimeout(() => {
        this._themeTransitionTimer = null;
        document.documentElement.classList.remove("theme-transition");
      }, 360);
    };

    window.addEventListener("md3e:themechange", (event) => {
      const isDark =
        typeof event?.detail?.isDark === "boolean"
          ? event.detail.isDark
          : readCurrentDark();
      const rawMode = event?.detail?.theme;
      const mode =
        rawMode === "dark" || rawMode === "light" || rawMode === "device"
          ? rawMode
          : readCurrentMode();
      if (
        event?.detail?.animate === true &&
        !document.documentElement.classList.contains("theme-transition")
      ) {
        applyToggleTransition();
      }
      syncColorSchemeMeta(isDark, mode);
    });

    window.addEventListener("storage", (event) => {
      if (event.key !== "md3e.theme" && event.key !== "md3e.theme.source") {
        return;
      }
      let stored = null;
      let source = null;
      try {
        stored = localStorage.getItem("md3e.theme");
        source = localStorage.getItem("md3e.theme.source");
      } catch {
        return;
      }
      const mode =
        (stored === "light" || stored === "dark") && source === "manual"
          ? stored
          : "device";
      const isDark =
        mode === "dark" ||
        (mode === "device" &&
          window.matchMedia("(prefers-color-scheme: dark)").matches);
      document.documentElement.setAttribute("data-theme-mode", mode);
      document.body?.setAttribute("data-theme-mode", mode);
      applyToggleTransition();
      syncColorSchemeMeta(isDark, mode);
      document.querySelectorAll(".theme-toggle").forEach((btn) => {
        btn.classList.toggle("is-dark", isDark);
      });
    });
  },

  syncMobilePageTitle(tree) {
    const title = resolveActivePageTitle(tree);
    if (!title) return;

    let titleEl = document.getElementById("md3e-mobile-page-title");
    if (!(titleEl instanceof HTMLElement)) {
      const topbar = document.querySelector(
        ".md3e-mobile-topbar:not(.md3e-mobile-topbar--dialog)",
      );
      if (!(topbar instanceof HTMLElement)) return;

      titleEl = topbar.querySelector(".md3e-mobile-page-title");
      if (!(titleEl instanceof HTMLElement)) {
        titleEl = document.createElement("span");
        titleEl.id = "md3e-mobile-page-title";
        titleEl.className = "md3e-mobile-page-title";
        const brand = topbar.querySelector(".mobile-header-brand");
        const trailing = topbar.querySelector(".md3e-mobile-topbar-trailing");
        if (brand?.nextSibling) {
          topbar.insertBefore(titleEl, brand.nextSibling);
        } else if (trailing) {
          topbar.insertBefore(titleEl, trailing);
        } else {
          topbar.appendChild(titleEl);
        }
      }
    }

    if (titleEl.textContent !== title) {
      titleEl.textContent = title;
      titleEl.setAttribute("title", title);
    }
  },

  syncLayoutMode() {
    const mode = this.isMobileViewport() ? "mobile" : "desktop";
    document.documentElement.setAttribute("data-layout-mode", mode);
    document.body?.setAttribute("data-layout-mode", mode);

    if (mode === "desktop") {
      this.setMobileMenuOpen?.(false);
      this.scheduleFrame("_pageChromeViewportFrame", () =>
        this.initPageChrome?.(),
      );
    } else {
      this.collapseDesktopShell?.();
      this.teardownPageChrome?.();
    }

    this.syncIndicatorHost();
  },

  syncIndicatorHost() {
    const indicators = document.getElementById("indicators");
    const desktopHost = document.getElementById("sidebar-indicators-slot");
    const mobileHost = document.getElementById("mobile-indicators-slot");
    if (!indicators || !desktopHost || !mobileHost) return;

    const mobile = this.isMobileViewport();
    const targetHost = mobile ? mobileHost : desktopHost;

    if (indicators.parentElement !== targetHost) {
      targetHost.appendChild(indicators);
    }

    indicators.classList.toggle("sidebar-indicators", !mobile);
    indicators.classList.toggle("mobile-nav-footer-indicators", mobile);
  },

  initResponsiveLayout() {
    if (this._responsiveLayoutInitialized) return;
    this._responsiveLayoutInitialized = true;

    const media = window.matchMedia(MOBILE_LAYOUT_QUERY);
    const apply = () => this.syncLayoutMode();

    apply();
    media.addEventListener("change", apply);
  },
};
