export const modalToastMethods = {
  initModalFocus(overlay, modalIsOpen) {
    let lastControl = null;
    const focusableSelector =
      "a[href], button, input, select, textarea, [tabindex]";

    const rememberControl = (event) => {
      if (modalIsOpen()) return;
      const control = event.target.closest?.(focusableSelector);
      if (control?.getClientRects().length) lastControl = control;
    };

    // LuCI disables the triggering button while loading a form, which blurs it.
    document.addEventListener("focusin", rememberControl);
    document.addEventListener("click", rememberControl, true);

    const bindOverlayKeydown = (targetOverlay) => {
      if (!(targetOverlay instanceof HTMLElement) || targetOverlay._md3eFocusTrapBound) {
        return;
      }
      targetOverlay._md3eFocusTrapBound = true;

      targetOverlay.addEventListener("keydown", (event) => {
        if (event.key !== "Tab" || event.defaultPrevented) return;
        const dialog = targetOverlay.firstElementChild;
        if (!dialog || !modalIsOpen()) return;

        const tabbable = Array.from(dialog.querySelectorAll(focusableSelector))
          .filter(
            (element) =>
              element.tabIndex >= 0 &&
              !element.matches(":disabled") &&
              !element.closest("[inert]") &&
              element.getClientRects().length > 0 &&
              getComputedStyle(element).visibility === "visible",
          )
          .sort(
            (a, b) =>
              (a.tabIndex || Number.MAX_SAFE_INTEGER) -
              (b.tabIndex || Number.MAX_SAFE_INTEGER),
          );
        const first = tabbable[0];
        const last = tabbable.at(-1);
        const fromDialog =
          event.target === dialog || event.target === targetOverlay;
        const boundary = event.shiftKey ? first : last;
        if (!first || fromDialog || event.target === boundary) {
          event.preventDefault();
          const next = (event.shiftKey ? last : first) || dialog;
          next.focus();
        }
      });
    };

    if (overlay instanceof HTMLElement) {
      bindOverlayKeydown(overlay);
    } else {
      this.observeModalOverlay("modal-focus-trap", bindOverlayKeydown);
    }

    return () =>
      lastControl?.isConnected ? lastControl : document.activeElement;
  },

  initModalOverride() {
    const origShow = ui.showModal;
    const origHide = ui.hideModal;
    if (!origShow || !origHide) return;

    let hideTimer = null;
    let opener = null;
    const getOverlay = () => document.getElementById("modal_overlay");
    const modalIsOpen = () =>
      document.body.classList.contains("modal-overlay-active");
    const findOpener = this.initModalFocus(getOverlay(), modalIsOpen);

    ui.showModal = function (title, children, ...classes) {
      if (!modalIsOpen()) opener = findOpener();
      if (hideTimer) {
        clearTimeout(hideTimer);
        hideTimer = null;
      }
      document.body.classList.remove("modal-overlay-exit");
      const dlg = origShow.call(this, title, children, ...classes);
      dlg.classList.remove("modal-exit");
      dlg.tabIndex = -1;
      dlg.focus({ preventScroll: true });
      return dlg;
    };

    ui.hideModal = function () {
      const overlay = getOverlay();
      const dlg = overlay?.firstElementChild;
      if (!dlg || !modalIsOpen()) {
        origHide.call(this);
        return;
      }
      if (hideTimer !== null) return;

      dlg.classList.add("modal-exit");
      document.body.classList.add("modal-overlay-exit");

      const finish = () => {
        hideTimer = null;
        dlg.classList.remove("modal-exit");
        document.body.classList.remove("modal-overlay-exit");
        origHide.call(this);
        const trigger = opener;
        opener = null;
        if (trigger) {
          const destination = trigger.isConnected
            ? trigger
            : document.getElementById("md3e-workspace");
          destination?.focus({ preventScroll: true });
        }
      };

      const reduceMotion = window.matchMedia?.(
        "(prefers-reduced-motion: reduce)",
      )?.matches;
      hideTimer = setTimeout(finish, reduceMotion ? 0 : 180);
    };

    /* Override displayStatus to use toast instead of modal */
    const origDisplayStatus = ui.changes?.displayStatus;
    if (origDisplayStatus) {
      let statusToast = null;

      const interactive = ".btn, a[href], button, input, select, textarea";
      const hasControls = (content) =>
        content?.matches?.(interactive) || content?.querySelector?.(interactive);

      const dismissStatusToast = () => {
        const toast = statusToast;
        if (!toast) return;
        statusToast = null;
        toast.classList.add("toast-exit");
        toast.addEventListener("animationend", () => toast.remove(), {
          once: true,
        });
        setTimeout(() => toast.remove(), 400);
      };

      ui.changes.displayStatus = function (type, content) {
        const overlay = getOverlay();

        /* Interactive content (connectivity warning) -> keep as modal */
        if (type && [content].flat().some(hasControls)) {
          dismissStatusToast();
          origDisplayStatus.call(this, type, content);
          overlay?.firstElementChild?.classList.add("md3e-status-dialog");
          return;
        }

        if (
          modalIsOpen() &&
          overlay?.firstElementChild?.classList.contains("md3e-status-dialog")
        ) {
          ui.hideModal();
        }

        /* Hide -> dismiss toast */
        if (!type) {
          dismissStatusToast();
          if (this.was_polling) request.poll.start();
          return;
        }

        /* Show/update status toast */
        const container = document.getElementById("maincontent");
        if (!container) {
          origDisplayStatus.call(this, type, content);
          return;
        }

        if (!statusToast || !statusToast.parentNode) {
          statusToast = E("div", { class: "alert-message" });
          statusToast._toastInit = true;
          container.insertBefore(statusToast, container.firstChild);
        }

        /* Strip 'notice' so it renders as neutral toast, not warning */
        const classes = type
          .split(/\s+/)
          .filter((c) => c && c !== "notice");
        statusToast.className = "alert-message";
        if (classes.length) {
          DOMTokenList.prototype.add.apply(statusToast.classList, classes);
        }

        const isWarning = /warning|error|danger/.test(type);
        statusToast.setAttribute("role", isWarning ? "alert" : "status");
        L.dom.content(statusToast, content);

        if (!this.was_polling) {
          this.was_polling = request.poll.active();
          request.poll.stop();
        }
      };
    }
  },

  initToastAutoDismiss() {
    const DISMISS_DELAY = 30000;
    const container = document.getElementById("maincontent");
    if (!container) return;

    const updateIndices = () => {
      const toasts = container.querySelectorAll(
        ":scope > .alert-message:not(.toast-exit)",
      );
      toasts.forEach((toast, index) => {
        toast.style.setProperty("--toast-index", String(index));
      });
    };

    const dismissToast = (toast) => {
      if (toast._toastDismissing) return;
      toast._toastDismissing = true;
      if (toast._toastTimer) clearTimeout(toast._toastTimer);

      toast.classList.add("toast-exit");
      toast.addEventListener(
        "animationend",
        () => {
          toast.remove();
          updateIndices();
        },
        { once: true },
      );

      /* Fallback removal if animation doesn't fire */
      setTimeout(() => {
        if (toast.parentNode) {
          toast.remove();
          updateIndices();
        }
      }, 400);
    };

    const setupToast = (toast) => {
      if (toast._toastInit) return;
      toast._toastInit = true;

      updateIndices();
      toast._toastTimer = setTimeout(() => dismissToast(toast), DISMISS_DELAY);

      const btn = toast.querySelector(".btn");
      if (btn) {
        toast.classList.add("md3e-toast-has-close");
        btn.parentElement?.classList.add("md3e-toast-close-wrap");
        btn.addEventListener("click", (e) => {
          e.preventDefault();
          e.stopPropagation();
          dismissToast(toast);
        });
      }

      toast
        .querySelectorAll("div:not(.cbi-checkbox) > input[type='checkbox']")
        .forEach((checkbox) => {
          checkbox.parentElement?.classList.add("md3e-alert-checkbox-wrap");
        });
    };

    this.observeDomMutations(
      container,
      "toast-auto-dismiss",
      (mutations) => {
        for (const mutation of mutations) {
          for (const node of mutation.addedNodes) {
            if (
              node.nodeType === 1 &&
              node.classList?.contains("alert-message") &&
              node.parentNode === container
            ) {
              setupToast(node);
            }
          }
        }
      },
      { childList: true },
    );

    container
      .querySelectorAll(":scope > .alert-message")
      .forEach(setupToast);
  },
};
