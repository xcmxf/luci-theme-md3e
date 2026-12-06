const PAGE_CHROME_SELECTOR =
  ".cbi-map, .cbi-section, .cbi-section-node, .cbi-section-table, .cbi-value, .alert-message";

const OUTLINE_IGNORE_SELECTOR = [
  ".cbi-title",
  ".md3e-on-this-page",
  "script",
  "style",
  "template",
].join(", ");

const OUTLINE_CONTENT_SELECTOR = [
  "table",
  "svg",
  "canvas",
  "img",
  "input",
  "select",
  "textarea",
  ".ifacebox",
  ".ifacebadge",
  ".cbi-section-node",
  ".cbi-value",
  ".cbi-map-descr",
  ".alert-message",
].join(", ");

export const pageOutlineMethods = {
  slugifyText(value, fallback = "section") {
    return (
      String(value || "")
        .trim()
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, "-")
        .replace(/^-+|-+$/g, "") || fallback
    );
  },

  getPageOutlineSections(map) {
    if (!(map instanceof HTMLElement)) return [];

    const usedIds = new Set();

    return Array.from(map.children)
      .filter((node) => node.classList?.contains("cbi-section"))
      .map((section, index) => {
        const titleNode = section.querySelector(
          ":scope > .cbi-title h3, :scope > .cbi-title h2, :scope > h3, :scope > h2",
        );
        const label = this.getPageOutlineLabel(titleNode);
        if (!label || label === "-") return null;
        if (!this.hasPageOutlineBodyContent(section, titleNode)) return null;

        if (!section.id || usedIds.has(section.id)) {
          const slug = this.slugifyText(label, `section-${index + 1}`);
          section.id = `md3e-${index + 1}-${slug}`;
        }

        if (!section.hasAttribute("tabindex")) {
          section.tabIndex = -1;
        }

        usedIds.add(section.id);

        return { id: section.id, label, element: section };
      })
      .filter(Boolean);
  },

  isPageOutlineOmittedNode(node) {
    if (!(node instanceof HTMLElement)) return false;
    if (node.hidden || node.getAttribute("aria-hidden") === "true") {
      return true;
    }

    const style = window.getComputedStyle?.(node);
    return Boolean(
      style &&
        (style.display === "none" ||
          style.visibility === "hidden" ||
          style.visibility === "collapse"),
    );
  },

  hasPageOutlineBodyContent(section, titleNode) {
    if (!(section instanceof HTMLElement)) return false;
    if (this.isPageOutlineOmittedNode(section)) return false;

    return Array.from(section.children).some((child) => {
      if (!(child instanceof HTMLElement)) return false;
      if (titleNode && (child === titleNode || child.contains(titleNode))) {
        return false;
      }
      if (child.matches(OUTLINE_IGNORE_SELECTOR)) return false;
      if (this.isPageOutlineOmittedNode(child)) return false;
      if (
        child.matches(OUTLINE_CONTENT_SELECTOR) ||
        child.querySelector(OUTLINE_CONTENT_SELECTOR)
      ) {
        return true;
      }

      const text = child.textContent?.replace(/\s+/g, " ").trim();
      return Boolean(text);
    });
  },

  getPageOutlineLabel(titleNode) {
    if (!(titleNode instanceof HTMLElement)) return "";

    const clone = titleNode.cloneNode(true);
    clone
      .querySelectorAll(
        'button, [role="button"], [data-clickable], [data-indicator], .cbi-section-hide, .cbi-button, .sr-only, [aria-hidden="true"]',
      )
      .forEach((node) => node.remove());

    return (clone.textContent || "").replace(/\s+/g, " ").trim();
  },

  teardownPageChrome() {
    const main = document.querySelector("#maincontent");
    const content = document.querySelector(".docs-content");

    if (this._pageOutlineObserver) {
      this._pageOutlineObserver.disconnect();
      this._pageOutlineObserver = null;
    }

    if (this._pageOutlineScrollEndHandler) {
      document.removeEventListener(
        "scrollend",
        this._pageOutlineScrollEndHandler,
      );
      this._pageOutlineScrollEndHandler = null;
    }

    if (this._pageChromeMutationDisconnect) {
      this._pageChromeMutationDisconnect();
      this._pageChromeMutationDisconnect = null;
    }

    main?.querySelector(":scope > .md3e-on-this-page")?.remove();
    document.body?.classList.remove("md3e-has-page-outline");

    if (content instanceof HTMLElement) {
      content._md3ePageChromeInit = false;
    }
  },

  syncPageOutline(sections) {
    const main = document.querySelector("#maincontent");
    const content = document.querySelector(".docs-content");
    if (!main || !content) return;

    let outline = main.querySelector(":scope > .md3e-on-this-page");
    if (!sections || sections.length < 2) {
      if (this._pageOutlineObserver) {
        this._pageOutlineObserver.disconnect();
        this._pageOutlineObserver = null;
      }
      if (this._pageOutlineScrollEndHandler) {
        document.removeEventListener(
          "scrollend",
          this._pageOutlineScrollEndHandler,
        );
        this._pageOutlineScrollEndHandler = null;
      }

      outline?.remove();
      document.body?.classList.remove("md3e-has-page-outline");
      return;
    }

    const visibleSections = sections.slice(0, 8);
    const visibleSectionIds = new Set(
      visibleSections.map((section) => section.id),
    );

    if (!(outline instanceof HTMLElement)) {
      outline = E("aside", {
        class: "md3e-on-this-page",
        "aria-label": _("On this page"),
      });
      main.insertBefore(outline, content.nextSibling);
    }

    const outlineKey = visibleSections
      .map((section) => `${section.id}:${section.label}`)
      .join("|");
    const sameElements =
      Array.isArray(outline._md3eOutlineElements) &&
      outline._md3eOutlineElements.length === visibleSections.length &&
      visibleSections.every(
        (section, index) =>
          outline._md3eOutlineElements[index] === section.element,
      );
    if (outline.dataset.md3eOutlineKey === outlineKey && sameElements) {
      document.body?.classList.add("md3e-has-page-outline");
      return;
    }

    document.body?.classList.add("md3e-has-page-outline");
    outline.dataset.md3eOutlineKey = outlineKey;
    outline._md3eOutlineElements = visibleSections.map(
      (section) => section.element,
    );

    const nav = E("nav", {
      class: "md3e-on-this-page__nav",
      "aria-label": _("On this page"),
    });
    nav.appendChild(
      E("div", { class: "md3e-on-this-page__title" }, [_("On this page")]),
    );

    const list = E("ol", { class: "md3e-on-this-page__list" });
    visibleSections.forEach((section) => {
      list.appendChild(
        E("li", { class: "md3e-on-this-page__item" }, [
          E(
            "a",
            {
              class: "md3e-on-this-page__link",
              href: "#" + section.id,
            },
            [section.label],
          ),
        ]),
      );
    });

    nav.appendChild(list);
    outline.replaceChildren(nav);

    if (this._pageOutlineObserver) {
      this._pageOutlineObserver.disconnect();
      this._pageOutlineObserver = null;
    }
    if (this._pageOutlineScrollEndHandler) {
      document.removeEventListener(
        "scrollend",
        this._pageOutlineScrollEndHandler,
      );
      this._pageOutlineScrollEndHandler = null;
    }

    const links = Array.from(
      outline.querySelectorAll(".md3e-on-this-page__link"),
    );
    const applyActive = () => {
      const activeId = outline.dataset.md3eActiveSectionId;
      links.forEach((link) => {
        const isActive = link.getAttribute("href") === "#" + activeId;
        link.classList.toggle("active", isActive);
        if (isActive) {
          link.setAttribute("aria-current", "location");
        } else {
          link.removeAttribute("aria-current");
        }
      });
    };
    const setActive = (id, immediate = false) => {
      if (!visibleSectionIds.has(id)) return false;
      if (outline.dataset.md3eActiveSectionId === id && !immediate) return true;

      outline.dataset.md3eActiveSectionId = id;
      if (immediate) {
        applyActive();
      } else {
        this.scheduleFrame("_pageOutlineActiveFrame", applyActive);
      }

      return true;
    };
    const initialActiveId = location.hash?.slice(1);
    setActive(
      visibleSectionIds.has(initialActiveId)
        ? initialActiveId
        : visibleSections[0].id,
      true,
    );

    links.forEach((link) => {
      link.addEventListener("click", (event) => {
        const targetId = link.getAttribute("href")?.slice(1);
        if (!targetId || !visibleSectionIds.has(targetId)) return;

        const target = document.getElementById(targetId);
        if (!(target instanceof HTMLElement)) return;

        event.preventDefault();
        this._pageOutlineManualActiveUntil = Date.now() + 1400;
        setActive(targetId);
        history.replaceState(null, "", "#" + targetId);
        target.scrollIntoView({
          block: "start",
          behavior: matchMedia("(prefers-reduced-motion: reduce)").matches
            ? "instant"
            : "smooth",
        });
        target.classList.add("md3e-outline-target-focus");

        if (target._md3eOutlineFocusTimer) {
          clearTimeout(target._md3eOutlineFocusTimer);
        }

        target._md3eOutlineFocusTimer = setTimeout(() => {
          target.classList.remove("md3e-outline-target-focus");
          delete target._md3eOutlineFocusTimer;
        }, 1400);
      });
    });

    // Progressive enhancement: mirror native :target-current into aria-current
    // on scrollend where scroll-target-group is supported, and keep
    // IntersectionObserver active as the cross-browser & L.poll-resilient engine.
    if (window.CSS?.supports?.("scroll-target-group: auto")) {
      this._pageOutlineScrollEndHandler = () => {
        const nativeCurrent = nav.querySelector("a:target-current");
        const id = nativeCurrent?.getAttribute("href")?.slice(1);
        if (id && visibleSectionIds.has(id)) {
          setActive(id);
        }
      };
      document.addEventListener(
        "scrollend",
        this._pageOutlineScrollEndHandler,
        { passive: true },
      );
    }

    this._pageOutlineObserver = new IntersectionObserver(
      (entries) => {
        if (Date.now() < (this._pageOutlineManualActiveUntil || 0)) return;

        const visible = entries
          .filter((entry) => entry.isIntersecting)
          .sort(
            (a, b) => a.boundingClientRect.top - b.boundingClientRect.top,
          )[0];

        if (visible?.target?.id) {
          setActive(visible.target.id);
        }
      },
      {
        rootMargin: "-18% 0px -64% 0px",
        threshold: [0, 0.1, 0.4],
      },
    );

    visibleSections.forEach((section) =>
      this._pageOutlineObserver.observe(section.element),
    );
  },

  initPageChrome() {
    const content = document.querySelector(".docs-content");
    if (!content || content._md3ePageChromeInit) return;
    if (this.isMobileViewport?.()) {
      this.teardownPageChrome();
      return;
    }

    const getMap = () => {
      const view = content.querySelector("#view");
      return view?.querySelector(".cbi-map") || view;
    };

    const hasOutlineCandidate = () => {
      const map = getMap();
      return this.getPageOutlineSections(map).length >= 2;
    };

    if (!hasOutlineCandidate()) {
      this.watchForAddedElement(
        "_pageChromeBootstrapObserver",
        content,
        PAGE_CHROME_SELECTOR,
        () => this.initPageChrome(),
      );
      return;
    }

    const decorate = () => {
      const map = getMap();
      if (!map) return;

      const sections = this.getPageOutlineSections(map);
      this.syncPageOutline(sections);
    };

    decorate();

    const isPageChromeMutation = (mutation) => {
      if (mutation.target instanceof HTMLElement) {
        if (
          mutation.target.matches(PAGE_CHROME_SELECTOR) ||
          mutation.target.closest(".cbi-title, h2, h3")
        ) {
          return true;
        }
      }

      return [...mutation.addedNodes, ...mutation.removedNodes].some((node) => {
        if (node.nodeType !== 1) return false;
        return (
          node.matches?.(PAGE_CHROME_SELECTOR) ||
          node.querySelector?.(PAGE_CHROME_SELECTOR)
        );
      });
    };

    this._pageChromeMutationDisconnect = this.observeDomMutations(
      content,
      "page-chrome",
      (mutations) => {
        if (this.isMobileViewport?.()) {
          this.teardownPageChrome();
          return;
        }
        if (!mutations.some(isPageChromeMutation)) return;
        this.scheduleFrame("_pageChromeDecorateFrame", decorate);
      },
      {
        childList: true,
        attributes: true,
        attributeFilter: ["hidden", "style", "class", "aria-hidden"],
        subtree: true,
      },
    );

    content._md3ePageChromeInit = true;
  },
};
