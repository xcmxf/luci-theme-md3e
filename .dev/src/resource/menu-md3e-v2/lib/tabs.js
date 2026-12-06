import { TAB_CONTAINER_SELECTOR, TAB_PANEL_SELECTOR } from "./constants.js";

const TAB_SELECTOR = ".cbi-tabmenu, #tabmenu > .tabs, #tabmenu .tabs";

export const tabMethods = {
  initVercelTabs() {
    if (this._vercelTabsInitialized) return;

    const target = document.getElementById("maincontent") || document.body;
    if (!target.querySelector(TAB_SELECTOR)) {
      this.watchForAddedElement(
        "_vercelTabsBootstrapObserver",
        target,
        TAB_SELECTOR,
        () => this.initVercelTabs(),
      );
      return;
    }

    this._vercelTabsInitialized = true;
    this._vercelTabMenus = this._vercelTabMenus || new Set();

    const scheduleResizeSync = () => {
      clearTimeout(this._vercelTabsResizeTimer);
      this._vercelTabsResizeTimer = setTimeout(() => {
        this._vercelTabMenus?.forEach((menu) => {
          if (!menu.isConnected) {
            menu._md3eCleanupTabMenu?.();
            return;
          }
          menu._md3eUpdateActiveIndicator?.();
        });
      }, 100);
    };

    if (!this._vercelTabsResizeHandler) {
      this._vercelTabsResizeHandler = scheduleResizeSync;
      window.addEventListener("resize", this._vercelTabsResizeHandler);
      window.addEventListener(
        "cbi-tab-active",
        () => {
          this._vercelTabMenus?.forEach((menu) => {
            if (!menu.isConnected) {
              menu._md3eCleanupTabMenu?.();
              return;
            }
            menu._md3eUpdateActiveIndicator?.();
          });
        },
        true,
      );
    }

    const bindTabMenu = (tabMenu) => {
      if (tabMenu.dataset.vercelInit) return;
      tabMenu.dataset.vercelInit = "1";

      let activeReady = false;
      let lastReveal;
      const updateActiveIndicator = () => {
        this.scheduleElementFrame(tabMenu, "_md3eTabActiveFrame", () => {
          const active =
            tabMenu.querySelector(
              'li:is(.cbi-tab, .active, [aria-selected="true"], [data-tab-active="true"])',
            ) ||
            tabMenu
              .querySelector(
                'li > :is(a[aria-current]:not([aria-current="false"]), a[aria-selected="true"], a.active, button[aria-selected="true"])',
              )
              ?.closest("li");

          if (!active) return;

          const menuRect = tabMenu.getBoundingClientRect();
          const activeRect = active.getBoundingClientRect();
          if (activeRect.width === 0 && activeRect.height === 0) return;

          const needsJump = !activeReady;
          // Page navigation scrolls its outer nav. In-page menus scroll themselves.
          const scrollport =
            tabMenu.scrollWidth > tabMenu.clientWidth + 1
              ? tabMenu
              : tabMenu.closest("#tabmenu");
          const width = scrollport?.clientWidth || 0;
          const extent = scrollport?.scrollWidth || 0;
          const reveal =
            lastReveal?.active !== active ||
            lastReveal?.scrollport !== scrollport ||
            lastReveal?.width !== width ||
            lastReveal?.extent !== extent;
          let offset = 0;
          if (reveal && width && extent > width + 1) {
            const fadeSize =
              parseFloat(
                getComputedStyle(scrollport).getPropertyValue(
                  "--md3e-tab-fade-size",
                ),
              ) || 28;
            const clearance = Math.min(
              Math.max(36, Math.ceil(fadeSize) + 8),
              Math.max(4, Math.floor((width - activeRect.width) / 2)),
            );
            const left =
              scrollport.getBoundingClientRect().left + scrollport.clientLeft;
            const right = left + width;
            if (activeRect.left < left + clearance) {
              offset = activeRect.left - (left + clearance);
            } else if (activeRect.right > right - clearance) {
              offset = activeRect.right - (right - clearance);
            }
          }

          const targetLeft =
            activeRect.left -
            menuRect.left -
            tabMenu.clientLeft +
            tabMenu.scrollLeft;
          const targetTop =
            activeRect.top -
            menuRect.top -
            tabMenu.clientTop +
            tabMenu.scrollTop;

          this.scheduleElementFrame(tabMenu, "_md3eTabActiveWriteFrame", () => {
            if (needsJump) tabMenu.classList.add("tab-active-jump");

            // A user's own scroll never changes the selection or reveal key.
            if (reveal) {
              lastReveal = { active, scrollport, width, extent };
              if (offset) scrollport.scrollLeft += offset;
            }

            tabMenu.style.setProperty("--tab-active-left", `${targetLeft}px`);
            tabMenu.style.setProperty(
              "--tab-active-width",
              `${activeRect.width}px`,
            );
            tabMenu.style.setProperty("--tab-active-top", `${targetTop}px`);
            tabMenu.style.setProperty(
              "--tab-active-height",
              `${activeRect.height}px`,
            );

            if (needsJump) {
              activeReady = true;
              this.scheduleElementFrame(
                tabMenu,
                "_md3eTabActiveJumpFrame",
                () => tabMenu.classList.remove("tab-active-jump"),
              );
            }
          });
        });
      };

      tabMenu._md3eUpdateActiveIndicator = updateActiveIndicator;
      this._vercelTabMenus.add(tabMenu);

      const onScroll = () => updateActiveIndicator();
      tabMenu.addEventListener("scroll", onScroll, { passive: true });
      const onClick = () => queueMicrotask(updateActiveIndicator);
      tabMenu.addEventListener("click", onClick);

      let resizeObserver = null;
      if (typeof ResizeObserver !== "undefined") {
        resizeObserver = new ResizeObserver(() => updateActiveIndicator());
        resizeObserver.observe(tabMenu);
      }

      const disconnectMutation = this.observeDomMutations(
        tabMenu,
        "vercel-tab-active",
        updateActiveIndicator,
        {
          childList: true,
          subtree: true,
          attributes: true,
          attributeFilter: [
            "class",
            "aria-current",
            "aria-selected",
            "data-tab-active",
          ],
        },
      );

      tabMenu._md3eCleanupTabMenu = () => {
        [
          "_md3eTabInitialActiveFrame",
          "_md3eTabActiveFrame",
          "_md3eTabActiveWriteFrame",
          "_md3eTabActiveJumpFrame",
        ].forEach((frameKey) => {
          if (tabMenu[frameKey]) cancelAnimationFrame(tabMenu[frameKey]);
          delete tabMenu[frameKey];
        });
        disconnectMutation?.();
        if (resizeObserver) resizeObserver.disconnect();
        tabMenu.removeEventListener("scroll", onScroll);
        tabMenu.removeEventListener("click", onClick);
        this._vercelTabMenus?.delete(tabMenu);
        delete tabMenu.dataset.vercelInit;
        delete tabMenu._md3eCleanupTabMenu;
        delete tabMenu._md3eUpdateActiveIndicator;
      };

      this.scheduleElementFrame(
        tabMenu,
        "_md3eTabInitialActiveFrame",
        updateActiveIndicator,
      );
    };

    const bindExistingTabs = (scope = document) => {
      this.forEachElementMatch(scope, TAB_SELECTOR, bindTabMenu);
    };

    bindExistingTabs(document);

    const handleTabMutations = (mutations) => {
      for (const mutation of mutations) {
        for (const node of mutation.removedNodes) {
          if (node.nodeType !== 1) continue;
          if (node.matches?.(TAB_SELECTOR)) node._md3eCleanupTabMenu?.();
          node
            .querySelectorAll?.(TAB_SELECTOR)
            .forEach((menu) => menu._md3eCleanupTabMenu?.());
        }
        for (const node of mutation.addedNodes) {
          if (node.nodeType !== 1) continue;
          bindExistingTabs(node);
        }
      }
    };

    this.observeDomMutations(target, "vercel-tabs", handleTabMutations, {
      childList: true,
      subtree: true,
    });

    if (target !== document.body) {
      this.observeModalOverlay("vercel-tabs", (overlay) => {
        if (overlay._md3eTabsObserved) return;
        overlay._md3eTabsObserved = true;
        bindExistingTabs(overlay);
        this.observeDomMutations(overlay, "vercel-tabs", handleTabMutations, {
          childList: true,
          subtree: true,
        });
      });
    }
  },

  initTabContentAnimation() {
    const target = document.getElementById("maincontent") || document.body;
    if (this._tabContentAnimationInitialized) return;

    if (!target.querySelector(`.cbi-tabmenu, ${TAB_CONTAINER_SELECTOR}`)) {
      this.watchForAddedElement(
        "_tabContentBootstrapObserver",
        target,
        `.cbi-tabmenu, ${TAB_CONTAINER_SELECTOR}`,
        () => this.initTabContentAnimation(),
      );
      return;
    }

    this._tabContentAnimationInitialized = true;
    let animating = false;
    const isReducedMotion = () =>
      Boolean(
        window.matchMedia?.("(prefers-reduced-motion: reduce)")?.matches,
      );

    /* Content fade animation on desktop tab switch */
    target.addEventListener(
      "click",
      (e) => {
        const link = e.target.closest(".cbi-tabmenu li a");
        if (!link || animating || e._tabAnimBypass) return;
        if (isReducedMotion() || this.isMobileViewport()) return;

        const clickedLi = link.closest("li");
        if (clickedLi?.classList.contains("cbi-tab")) return;

        const tabMenu = link.closest(".cbi-tabmenu");
        const section = tabMenu?.closest(".cbi-section, .cbi-map");
        const activePanel = section?.querySelector(
          "[data-tab-active='true'][data-tab-title]",
        );

        if (!activePanel) return;

        e.stopPropagation();
        e.preventDefault();
        animating = true;

        activePanel.classList.add("tab-content-exit");
        const finishExit = () => {
          if (!animating) return;
          activePanel.classList.remove("tab-content-exit");
          animating = false;

          const bypass = new MouseEvent("click", { bubbles: true });
          bypass._tabAnimBypass = true;
          link.dispatchEvent(bypass);
        };

        activePanel.addEventListener("animationend", finishExit, {
          once: true,
        });
        setTimeout(finishExit, 260);
      },
      true,
    );

    this.initTabContentHeightAnimation(target);
    this.initTabContentViewAnimation(target);
    this.initTabContentPanelState(target);
  },

  initTabContentHeightAnimation(target) {
    if (!target) return;

    const shouldAnimateHeight = () =>
      !this.isMobileViewport() &&
      window.matchMedia?.("(hover: hover) and (pointer: fine)")?.matches &&
      !window.matchMedia?.("(prefers-reduced-motion: reduce)")?.matches;
    const maxAnimatedHeight = 720;
    const maxAnimatedDelta = 360;

    const ro = new ResizeObserver((entries) => {
      for (const entry of entries) {
        const el = entry.target;
        if (el._htLock) continue;

        const newH = Math.round(entry.borderBoxSize[0].blockSize);
        const oldH = el._htPrev;
        el._htPrev = newH;

        if (oldH === undefined || oldH === newH) continue;
        if (
          !shouldAnimateHeight() ||
          oldH < 24 ||
          newH < 24 ||
          Math.max(oldH, newH) > maxAnimatedHeight ||
          Math.abs(newH - oldH) > maxAnimatedDelta
        ) {
          continue;
        }

        el._htLock = true;
        el.classList.add("tab-height-anim");
        el.style.height = oldH + "px";
        this.scheduleElementFrame(el, "_md3eHeightWriteFrame", () => {
          const targetH = Math.max(newH, el.scrollHeight || 0);
          el.style.height = targetH + "px";
        });

        const done = () => {
          el.classList.remove("tab-height-anim");
          el.style.height = "";
          el._htLock = false;
        };

        const onEnd = (e) => {
          if (e.propertyName !== "height") return;
          el.removeEventListener("transitionend", onEnd);
          clearTimeout(tid);
          done();
        };

        el.addEventListener("transitionend", onEnd);
        const tid = setTimeout(() => {
          el.removeEventListener("transitionend", onEnd);
          done();
        }, 500);
      }
    });

    const watch = (c) => {
      if (c._htWatched) return;
      c._htWatched = true;
      ro.observe(c);
    };
    this.watchTabContentHeight = watch;

    this.forEachElementMatch(target, TAB_CONTAINER_SELECTOR, watch);
  },

  initTabContentViewAnimation(target) {
    if (!target) return;

    const replayAnimation = (el, className) => {
      if (!(el instanceof HTMLElement)) return;

      el.classList.remove(className);
      this.scheduleElementFrame(el, "_md3eReplayFrame", () => {
        this.scheduleElementFrame(el, "_md3eReplayWriteFrame", () => {
          el.classList.add(className);
          el.addEventListener(
            "animationend",
            () => el.classList.remove(className),
            { once: true },
          );
        });
      });
    };

    const watchView = (v) => {
      if (v._viewWatched) return;
      v._viewWatched = true;

      this.observeDomMutations(
        v,
        "tab-content-view-enter",
        (muts) => {
          for (const m of muts) {
            for (const n of m.removedNodes) {
              if (!n.classList?.contains("spinning")) continue;
              replayAnimation(v, "tab-content-enter");
              return;
            }
          }
        },
        { childList: true },
      );
    };

    const view = target.querySelector("#view");
    if (view) watchView(view);

    this._watchTabContentView = watchView;
    this._replayTabContentAnimation = replayAnimation;
  },

  initTabContentPanelState(target) {
    if (!target) return;

    const syncTabPanelState = (scope = target) => {
      this.forEachElementMatch(scope, TAB_PANEL_SELECTOR, (panel) => {
        const active = panel.getAttribute("data-tab-active") === "true";
        panel.classList.toggle("md3e-tab-panel-active", active);
        panel.classList.toggle("md3e-tab-panel-hidden", !active);
      });
    };

    syncTabPanelState();

    const isTabContentMutation = (mutation) => {
      if (
        mutation.type === "attributes" &&
        mutation.attributeName === "data-tab-active"
      ) {
        return true;
      }

      if (mutation.type !== "childList") return false;

      return Array.from(mutation.addedNodes).some(
        (node) =>
          node.nodeType === 1 &&
          (node.id === "view" ||
            node.matches?.(TAB_CONTAINER_SELECTOR) ||
            node.querySelector?.(`${TAB_CONTAINER_SELECTOR}, #view`)),
      );
    };

    this.observeDomMutations(
      target,
      "tab-content-animation",
      (muts) => {
        if (!muts.some(isTabContentMutation)) return;
        this.scheduleFrame("_tabPanelStateFrame", () => syncTabPanelState());

        for (const m of muts) {
          if (
            m.type === "attributes" &&
            m.attributeName === "data-tab-active" &&
            m.target.getAttribute("data-tab-active") === "true" &&
            m.target.hasAttribute("data-tab-title")
          ) {
            this._replayTabContentAnimation?.(m.target, "tab-content-enter");
            continue;
          }

          if (m.type !== "childList") continue;

          for (const n of m.addedNodes) {
            if (n.nodeType !== 1) continue;
            this.forEachElementMatch(n, TAB_CONTAINER_SELECTOR, (container) =>
              this.watchTabContentHeight?.(container),
            );
            if (n.id === "view") this._watchTabContentView?.(n);
          }
        }
      },
      {
        childList: true,
        subtree: true,
        attributes: true,
        attributeFilter: ["data-tab-active"],
      },
    );
  },
};
