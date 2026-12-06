export const mobileMenuMethods = {
  initMobileMenu() {
    const overlay = document.querySelector("#mobile-menu-overlay");
    const menuToggle = document.querySelector("#mobile-menu-btn");
    const searchToggle = document.querySelector("#mobile-search-btn");
    if (!overlay || !menuToggle || overlay.dataset.md3eMobileInit === "true") {
      return;
    }
    overlay.dataset.md3eMobileInit = "true";

    if (!overlay.hasAttribute("closedby")) {
      overlay.setAttribute("closedby", "any");
    }

    const closeBtn = overlay.querySelector("#mobile-nav-close");
    const input = overlay.querySelector("#mobile-page-search");
    const navigationLabel = overlay.getAttribute("aria-label");
    const supportsOverlay =
      typeof CSS !== "undefined" &&
      typeof CSS.supports === "function" &&
      CSS.supports("overlay", "auto");
    let openerButton = null;
    let lastDismissByPointer = false;
    let isClosing = false;
    let closeGeneration = 0;

    const blurTopbarTrigger = () => {
      const active = document.activeElement;
      if (active === menuToggle || active === searchToggle) {
        active.blur();
      }
    };

    const syncTriggers = () => {
      for (const button of [menuToggle, searchToggle]) {
        button?.setAttribute(
          "aria-expanded",
          String(
            overlay.open &&
              button.dataset.md3eOpen === overlay.dataset.mobileView,
          ),
        );
      }
    };

    const show = (view, trigger = null) => {
      if (!this.isMobileViewport()) return;
      if (trigger === menuToggle || trigger === searchToggle) {
        openerButton = trigger;
      }
      closeGeneration += 1;
      delete overlay.dataset.closing;
      isClosing = false;
      lastDismissByPointer = false;
      const searching = view === "search";
      overlay.dataset.mobileView = view;
      overlay.setAttribute(
        "aria-label",
        searching
          ? searchToggle?.getAttribute("aria-label") || navigationLabel
          : navigationLabel,
      );
      if (!overlay.open) {
        overlay.showModal();
      }
      syncTriggers();

      if (searching) {
        this.refreshMobileSearch?.();
        input?.focus({ preventScroll: true });
      } else {
        closeBtn?.focus({ preventScroll: true });
      }
    };

    const finishClose = () => {
      delete overlay.dataset.closing;
      isClosing = false;
      if (overlay.open) {
        overlay.close();
      }
    };

    const close = (byPointer = false, immediate = false) => {
      if (!overlay.open) return;
      lastDismissByPointer = byPointer;

      if (
        immediate ||
        supportsOverlay ||
        window.matchMedia?.("(prefers-reduced-motion: reduce)")?.matches ||
        typeof overlay.getAnimations !== "function"
      ) {
        finishClose();
        return;
      }

      if (isClosing) return;
      isClosing = true;
      const generation = ++closeGeneration;
      overlay.dataset.closing = "true";
      void overlay.offsetWidth;

      const animations = overlay.getAnimations({ subtree: true });
      if (!animations.length) {
        finishClose();
        return;
      }

      let timeoutId = null;
      const done = () => {
        if (timeoutId) {
          clearTimeout(timeoutId);
          timeoutId = null;
        }
        if (generation !== closeGeneration) return;
        finishClose();
      };

      timeoutId = setTimeout(done, 800);
      Promise.allSettled(animations.map((anim) => anim.finished)).then(done);
    };

    // Track dismissal modality so pointer/backdrop light-dismiss never leaves
    // a sticky :focus-visible ring on #mobile-menu-btn, while keyboard dismiss
    // (Escape / Enter / Space) restores focus cleanly to the opener button.
    overlay.addEventListener("pointerdown", () => {
      if (overlay.open) {
        lastDismissByPointer = true;
      }
    });
    document.addEventListener("keydown", () => {
      if (overlay.open) {
        lastDismissByPointer = false;
      }
    });

    if (!supportsOverlay) {
      overlay.addEventListener("cancel", (event) => {
        if (!overlay.open || isClosing) return;
        event.preventDefault();
        close(lastDismissByPointer);
      });
    }

    // Native <dialog> close event handles cleanup for Esc, closedby="any",
    // explicit close button, navigation links, and fallback backdrop dismiss.
    overlay.addEventListener("close", () => {
      const dismissedByPointer = lastDismissByPointer;
      lastDismissByPointer = false;
      delete overlay.dataset.closing;
      isClosing = false;
      document.body.classList.remove("mobile-menu-open");
      this.resetMobileMenu?.();
      if (input) input.value = "";
      syncTriggers();

      if (dismissedByPointer) {
        blurTopbarTrigger();
        queueMicrotask(blurTopbarTrigger);
      } else if (openerButton?.isConnected) {
        openerButton.focus({ preventScroll: true });
      }
    });

    this.setMobileMenuOpen = (open) =>
      open ? show("menu") : close(true, true);

    const openButtons = [
      menuToggle,
      searchToggle,
      ...overlay.querySelectorAll("[data-md3e-open]"),
    ];
    openButtons.forEach((button) =>
      button?.addEventListener("click", () =>
        show(button.dataset.md3eOpen, button),
      ),
    );

    overlay.addEventListener("click", (event) => {
      if (
        event.target.closest(
          "[data-md3e-close], .md3e-mobile-secondary-link, .mobile-nav-footer-btn--logout",
        )
      ) {
        close(event.detail > 0);
      }
    });

    // Progressive enhancement fallback for browsers without <dialog closedby="any">
    // (e.g. Safari): test pointer coordinates on press+release outside dialog box.
    if (
      typeof HTMLDialogElement !== "undefined" &&
      !("closedBy" in HTMLDialogElement.prototype)
    ) {
      const isOutside = (event) => {
        const rect = overlay.getBoundingClientRect();
        return (
          event.clientX < rect.left ||
          event.clientX > rect.right ||
          event.clientY < rect.top ||
          event.clientY > rect.bottom
        );
      };
      let pressedOutside = false;
      overlay.addEventListener("pointerdown", (event) => {
        pressedOutside = overlay.open && isOutside(event);
      });
      overlay.addEventListener("pointerup", (event) => {
        if (pressedOutside && overlay.open && isOutside(event)) {
          close(true);
        }
        pressedOutside = false;
      });
    }

    if (input) this.initMobileSearch(overlay, input);
  },

  initMobileSearch(overlay, input) {
    const panel = input.closest(".md3e-mobile-page-search");
    const status = panel?.querySelector(".md3e-mobile-search-status");
    const results = panel?.querySelector(".md3e-mobile-search-results");
    if (!panel || !status || !results) return;

    const refresh = () => {
      if (!overlay.open || overlay.dataset.mobileView !== "search") return;
      const terms = input.value
        .trim()
        .toLowerCase()
        .split(/\s+/)
        .filter(Boolean);
      const matches = terms.length
        ? (this.mobileSearchPages || []).filter(({ key }) =>
            terms.every((term) => key.includes(term)),
          )
        : [];
      status.textContent = !terms.length
        ? _("Find a LuCI page by name or section.")
        : matches.length
          ? _("Matching pages: %d").format(matches.length)
          : _("No matching pages.");
      results.replaceChildren(
        ...matches.map(({ label, section, href }) =>
          E("li", {}, [
            E("a", { class: "md3e-mobile-secondary-link", href }, [
              E("span", label),
              E("span", { class: "md3e-mobile-search-section" }, section),
            ]),
          ]),
        ),
      );
      panel.scrollTop = 0;
    };

    this.refreshMobileSearch = refresh;
    input.addEventListener("input", refresh);
    input.form?.addEventListener("submit", (event) => {
      event.preventDefault();
      results.querySelector("a")?.click();
    });
  },
};
