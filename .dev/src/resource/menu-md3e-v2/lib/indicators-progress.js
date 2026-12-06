const SVG_NS = "http://www.w3.org/2000/svg";
const RING_RADIUS = 14;
const RING_CIRCUMFERENCE = 2 * Math.PI * RING_RADIUS;

export const indicatorsProgressMethods = {
  initUciIndicator() {
    const original = ui.changes?.setIndicator;
    if (!original || original._uciKeyboard) return;

    const selector = 'span[data-indicator="uci-changes"][data-clickable]';
    const enhanced = new WeakSet();

    const enhance = (el) => {
      if (!el) return;
      el.setAttribute("role", "button");
      el.setAttribute("tabindex", "0");
      el.setAttribute("aria-haspopup", "dialog");
      const label = (el.textContent || "").trim();
      if (label) el.setAttribute("aria-label", label);
      if (enhanced.has(el)) return;
      enhanced.add(el);
      el.addEventListener("keydown", (ev) => {
        if (ev.defaultPrevented) return;
        if (ev.key !== "Enter" && ev.key !== " ") return;
        ev.preventDefault();
        if (ev.repeat) return;
        el.click();
      });
    };

    document.querySelectorAll(selector).forEach(enhance);

    const wrapped = function (n) {
      const result = original.call(this, n);
      const el = document.querySelector(selector);
      if (el) {
        el.setAttribute("data-count", n || 0);
        enhance(el);
      }
      return result;
    };
    wrapped._uciKeyboard = true;
    ui.changes.setIndicator = wrapped;
  },

  initProgressRings() {
    if (this._progressRingsInitialized) return;

    const target = document.getElementById("maincontent") || document.body;
    if (!target.querySelector(".cbi-progressbar")) {
      this.watchForAddedElement(
        "_progressRingBootstrapObserver",
        target,
        ".cbi-progressbar",
        () => this.initProgressRings(),
      );
      return;
    }

    this._progressRingsInitialized = true;

    const isLinearBar = (bar) =>
      bar.classList.contains("md3e-linear-progress") ||
      document.body?.dataset.page === "admin-system-package-manager";

    const syncBar = (bar) => {
      if (!(bar instanceof HTMLElement)) return;

      const source = bar.querySelector(":scope > div");
      if (!(source instanceof HTMLElement)) return;

      const percent = Math.max(
        0,
        Math.min(100, Number.parseFloat(source.style.width) || 0),
      );
      bar.style.setProperty("--progress", `${percent}%`);
      bar.dataset.md3eComplete = String(percent >= 100);

      if (isLinearBar(bar)) {
        bar.querySelector(":scope > .md3e-progress-ring")?.remove();
        this.ensureLinearProgressStop(bar, percent);
      } else {
        const ring = this.ensureProgressRing(bar);
        this.syncProgressRing(bar, source, ring);
      }

      if (!source._md3eProgressDisconnect) {
        source._md3eProgressDisconnect = this.observeDomMutations(
          source,
          "progress-bar-fill",
          () => {
            if (!bar.isConnected || !source.isConnected) {
              source._md3eProgressDisconnect?.();
              source._md3eProgressDisconnect = null;
              return;
            }
            const nextPercent = Math.max(
              0,
              Math.min(100, Number.parseFloat(source.style.width) || 0),
            );
            bar.style.setProperty("--progress", `${nextPercent}%`);
            bar.dataset.md3eComplete = String(nextPercent >= 100);
            if (isLinearBar(bar)) {
              this.ensureLinearProgressStop(bar, nextPercent);
            } else {
              const currentRing = this.ensureProgressRing(bar);
              this.syncProgressRing(bar, source, currentRing);
            }
          },
          { attributes: true, attributeFilter: ["style"] },
        );
      }
    };

    const syncAll = (scope = document) => {
      this.forEachElementMatch(scope, ".cbi-progressbar", syncBar);
    };

    syncAll(document);

    // Theme changes update ring colors natively via CSS custom properties,
    // and we also keep linear/ring attributes cleanly synced on mutations.
    this.observeDomMutations(
      target,
      "progress-rings",
      (mutations) => {
        for (const mutation of mutations) {
          for (const node of mutation.addedNodes) {
            if (node.nodeType !== 1) continue;
            syncAll(node);
          }
        }
      },
      {
        childList: true,
        subtree: true,
      },
    );
  },

  ensureLinearProgressStop(bar, percent = 0) {
    if (!(bar instanceof HTMLElement)) return null;
    let stop = bar.querySelector(":scope > .md3e-progress-stop");
    if (!(stop instanceof HTMLElement)) {
      stop = document.createElement("span");
      stop.className = "md3e-progress-stop";
      stop.setAttribute("aria-hidden", "true");
      bar.appendChild(stop);
    }
    stop.classList.toggle("is-complete", percent >= 100);
    return stop;
  },

  ensureProgressRing(bar) {
    let ring = bar.querySelector(":scope > .md3e-progress-ring");

    if (!(ring instanceof HTMLElement)) {
      ring = document.createElement("span");
      ring.className = "md3e-progress-ring";
      ring.setAttribute("aria-hidden", "true");
      bar.insertBefore(ring, bar.firstChild);
    }

    if (!ring._md3eProgressArc) {
      const svg = document.createElementNS(SVG_NS, "svg");
      const track = document.createElementNS(SVG_NS, "circle");
      const arc = document.createElementNS(SVG_NS, "circle");

      svg.setAttribute("viewBox", "0 0 40 40");
      svg.setAttribute("aria-hidden", "true");
      svg.setAttribute("focusable", "false");

      // Use CSS classes + CSS custom-property presentation fallbacks (0 specificity)
      // so Dark/Light theme toggles repaint immediately with zero hardcoded hex.
      track.setAttribute("class", "md3e-ring-track");
      track.setAttribute("cx", "20");
      track.setAttribute("cy", "20");
      track.setAttribute("r", String(RING_RADIUS));
      track.setAttribute("fill", "none");
      track.setAttribute(
        "stroke",
        "var(--md-sys-color-secondary-container, currentColor)",
      );
      track.setAttribute("stroke-width", "4");

      arc.setAttribute("class", "md3e-ring-arc");
      arc.setAttribute("cx", "20");
      arc.setAttribute("cy", "20");
      arc.setAttribute("r", String(RING_RADIUS));
      arc.setAttribute("fill", "none");
      arc.setAttribute("stroke", "var(--md-sys-color-primary, currentColor)");
      arc.setAttribute("stroke-width", "4");
      arc.setAttribute("stroke-linecap", "round");
      arc.setAttribute("transform", "rotate(-90 20 20)");
      arc.setAttribute("stroke-dasharray", RING_CIRCUMFERENCE.toFixed(2));

      svg.append(track, arc);
      ring.replaceChildren(svg);
      ring._md3eProgressTrack = track;
      ring._md3eProgressArc = arc;
      ring._md3eProgressCircumference = RING_CIRCUMFERENCE;
    }

    return ring;
  },

  syncProgressRing(bar, source, ring) {
    if (!ring?._md3eProgressArc) return;

    const percent = Math.max(
      0,
      Math.min(100, Number.parseFloat(source.style.width) || 0),
    );
    const clamped = percent / 100;
    const circumference = ring._md3eProgressCircumference || RING_CIRCUMFERENCE;
    const dashOffset = circumference * (1 - clamped);

    bar.style.setProperty("--progress", `${percent}%`);
    ring._md3eProgressArc.setAttribute("stroke-dashoffset", dashOffset.toFixed(2));
  },
};
