export const navRenderMethods = {
  render(tree) {
    this.renderModeMenu(tree);
    this.syncMobilePageTitle(tree);
    this.initPageChrome();

    if (L.env.dispatchpath.length >= 3) {
      let node = tree;
      let url = "";

      for (let i = 0; i < 3 && node; i += 1) {
        const segment = L.env.dispatchpath[i];
        node = node.children?.[segment];
        url += (url ? "/" : "") + segment;
      }

      if (node) this.renderTabMenu(node, url);
    }
  },

  renderTabMenu(tree, url, level = 0) {
    const container = document.querySelector("#tabmenu");
    if (!container) return E([]);

    const ul = E("ul", { class: "tabs" });
    const children = ui.menu.getChildren(tree);
    let activeNode = null;

    children.forEach((child) => {
      const isActive = L.env.dispatchpath[3 + level] === child.name;

      ul.appendChild(
        E(
          "li",
          {
            class: `tabmenu-item-${child.name}${isActive ? " active" : ""}`,
          },
          [
            E(
              "a",
              {
                href: L.url(url, child.name),
                ...(isActive ? { "aria-current": "page" } : {}),
              },
              [_(child.title)],
            ),
          ],
        ),
      );

      if (isActive) activeNode = child;
    });

    if (!ul.children.length) return E([]);

    container.appendChild(ul);
    container.style.display = "";

    if (activeNode) {
      this.renderTabMenu(activeNode, `${url}/${activeNode.name}`, level + 1);
    }

    return ul;
  },

  renderMainMenu(tree, url) {
    const sidebar = document.querySelector("#sidebar-nav-host");
    const categories = this.getWorkspaceCategories(tree);

    if (!categories.length || !sidebar) return;

    const pageCategory =
      categories.find((category) => category.name === L.env.dispatchpath[1]) ||
      categories[0];

    const shell = E("div", { class: "md3e-nav-shell is-collapsed" });
    const rail = E("nav", {
      class: "md3e-mode-rail",
      "aria-label": _("Primary navigation"),
    });
    const railLogo = this.buildRailLogoButton();
    if (railLogo) rail.appendChild(railLogo);

    const panel = E("div", {
      class: "md3e-nav-panel",
      id: "md3e-section-nav",
      inert: "",
    });

    const updateButtons = (expandedMode) => {
      rail.querySelectorAll(".md3e-mode-link").forEach((button) => {
        const expanded = button.dataset.mode === expandedMode;
        button.setAttribute("aria-expanded", String(expanded));
      });
    };

    const collapse = (restoreFocus = false) => {
      if (restoreFocus && panel.contains(document.activeElement)) {
        rail.querySelector('[aria-expanded="true"]')?.focus();
      }
      shell.classList.add("is-collapsed");
      shell.classList.remove("is-expanded");
      panel.inert = true;
      updateButtons();
    };

    const expand = (category) => {
      panel.replaceChildren(this.buildNavPanel(category, url));
      shell.dataset.panelMode = category.name;
      shell.classList.remove("is-collapsed");
      shell.classList.add("is-expanded");
      panel.inert = false;
      updateButtons(category.name);
    };

    categories.forEach((category) => {
      const button = this.buildModeButton(
        category,
        category.name === pageCategory.name,
      );

      button.addEventListener("click", (event) => {
        const isCollapsed = shell.classList.contains("is-collapsed");
        const isSameMode = shell.dataset.panelMode === category.name;

        if (!isCollapsed && isSameMode) {
          collapse();
          return;
        }

        expand(category);
        if (event.detail === 0) {
          const link =
            panel.querySelector("[aria-current]") || panel.querySelector("a");
          link?.focus();
        }
      });

      rail.appendChild(button);
    });

    shell.append(rail, panel);
    sidebar.replaceChildren(shell);

    this.desktopShellElement = shell;
    this.collapseDesktopShell = collapse;
    this.syncLayoutMode();

    if (!this._desktopShellClickHandler) {
      this._desktopShellClickHandler = (event) => {
        const currentShell = this.desktopShellElement;
        if (!currentShell) return;
        if (this.isMobileViewport()) return;
        if (currentShell.classList.contains("is-collapsed")) return;
        if (currentShell.contains(event.target)) return;
        this.collapseDesktopShell?.();
      };
      document.addEventListener("click", this._desktopShellClickHandler);
    }

    if (!this._desktopShellEscHandler) {
      this._desktopShellEscHandler = (event) => {
        const currentShell = this.desktopShellElement;
        if (!currentShell) return;
        if (
          event.key === "Escape" &&
          !currentShell.classList.contains("is-collapsed")
        ) {
          this.collapseDesktopShell?.(true);
        }
      };
      document.addEventListener("keydown", this._desktopShellEscHandler);
    }
  },

  renderMobileMenu(tree, url) {
    const list = document.querySelector("#mobile-nav-list");
    const categories = this.getWorkspaceCategories(tree);
    if (!list || !categories.length) return;

    const nav = E("nav", {
      class: "md3e-mobile-primary-nav",
      "aria-label": _("Primary navigation"),
    });
    const primaryList = E("ul", { class: "md3e-mobile-primary-list" });
    const back = E(
      "button",
      {
        class: "md3e-mobile-main-menu",
        type: "button",
        hidden: "",
      },
      [
        E(
          "span",
          {
            class: "md3e-mobile-primary-link__icon",
            "aria-hidden": "true",
          },
          [this.createMobileDirectionIcon("back")],
        ),
        E("span", _("Main menu")),
      ],
    );

    let section;
    const showMainMenu = (restoreFocus = false) => {
      const previous = section;
      if (previous) {
        previous.panel.hidden = true;
        previous.toggle.setAttribute("aria-expanded", "false");
        section = null;
      }

      back.hidden = true;
      primaryList.hidden = false;
      list.scrollTop = 0;
      if (restoreFocus) previous?.toggle.focus();
    };

    back.addEventListener("click", () => showMainMenu(true));
    nav.append(primaryList, back);

    const searchPages = [];
    categories.forEach((category) => {
      const isActive = category.name === L.env.dispatchpath[1];
      const pages = ui.menu.getChildren(category);
      const panelId = pages.length
        ? `md3e-mobile-secondary-${category.name}`
        : null;
      const toggle = this.buildMobilePrimaryButton(category, isActive, panelId);
      primaryList.appendChild(E("li", {}, [toggle]));

      if (!panelId) return;

      const sectionName = _(category.title);
      for (const page of pages) {
        const label = _(page.title);
        searchPages.push({
          label,
          section: sectionName,
          href: L.url(url, category.name, page.name),
          key: `${sectionName} ${label} ${category.name} ${page.name}`.toLowerCase(),
        });
      }

      const panel = this.buildMobileSecondaryPanel(category, url, panelId);
      nav.appendChild(panel);
      toggle.addEventListener("click", () => {
        section = { panel, toggle };
        primaryList.hidden = true;
        back.hidden = false;
        panel.hidden = false;
        toggle.setAttribute("aria-expanded", "true");
        list.scrollTop = 0;
        back.focus({ preventScroll: true });
      });
    });

    list.replaceChildren(nav);
    this.resetMobileMenu = showMainMenu;
    this.mobileSearchPages = searchPages;
    this.refreshMobileSearch?.();
  },

  renderModeMenu(tree) {
    const ul = document.querySelector("#modemenu");
    const children = ui.menu.getChildren(tree);
    let activeChild = null;

    children.forEach((child, index) => {
      const isActive = L.env.requestpath.length
        ? child.name === L.env.requestpath[0]
        : index === 0;

      ul?.appendChild(
        E(
          "li",
          {
            class: isActive ? "active" : "",
          },
          [
            E(
              "a",
              {
                href: L.url(child.name),
                ...(isActive ? { "aria-current": "page" } : {}),
              },
              [_(child.title)],
            ),
          ],
        ),
      );

      if (isActive) activeChild = child;
    });

    if (activeChild) {
      this.renderMainMenu(activeChild, activeChild.name);
      this.renderMobileMenu(activeChild, activeChild.name);
    }

    if (ul && ul.children.length > 1) {
      ul.style.display = "";
    }
  },

  initNavHover() {
    if (
      !window.matchMedia("(hover: hover) and (pointer: fine)").matches ||
      !window.matchMedia("(prefers-reduced-motion: no-preference)").matches
    ) {
      return;
    }

    const nav = document.querySelector("#topmenu");
    if (!nav) return;

    const items = Array.from(nav.querySelectorAll(":scope > li"));
    if (!items.length) return;

    let hideTimer = null;
    let hasHovered = false;
    let hoverTarget = null;

    const show = (li) => {
      if (hideTimer) {
        clearTimeout(hideTimer);
        hideTimer = null;
      }

      hoverTarget = li;
      this.scheduleElementFrame(nav, "_md3eNavHoverFrame", () => {
        const current = hoverTarget;
        if (!current) return;

        const navRect = nav.getBoundingClientRect();
        const liRect = current.getBoundingClientRect();
        const needsJump = !hasHovered;

        this.scheduleElementFrame(nav, "_md3eNavHoverWriteFrame", () => {
          if (needsJump) nav.classList.add("nav-hover-jump");

          nav.style.setProperty(
            "--nav-hover-left",
            `${liRect.left - navRect.left}px`,
          );
          nav.style.setProperty("--nav-hover-width", `${liRect.width}px`);
          nav.classList.add("nav-hovering");

          if (needsJump) {
            hasHovered = true;
            this.scheduleElementFrame(nav, "_md3eNavHoverJumpFrame", () =>
              nav.classList.remove("nav-hover-jump"),
            );
          }
        });
      });
    };

    const hide = () => {
      hoverTarget = null;

      hideTimer = setTimeout(() => {
        nav.classList.remove("nav-hovering");
        hasHovered = false;
      }, 80);
    };

    items.forEach((li) => {
      li.addEventListener("mouseenter", () => show(li));
    });
    nav.addEventListener("mouseleave", hide);
  },
};
