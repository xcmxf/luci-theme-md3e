const MOBILE_PACKAGE_QUERY = "(max-width: 600px)";
const PACKAGE_DESC_CELL_SELECTOR =
  "tr:not(.placeholder):not(.table-titles):not(.cbi-section-table-titles) > td:nth-child(4)";

function syncPackageDescCell(td, isMobile) {
  if (!(td instanceof HTMLTableCellElement)) return;

  // Never turn structural <td> into role="button"; keep table semantics intact.
  if (td.hasAttribute("role")) td.removeAttribute("role");
  if (td.hasAttribute("tabindex")) td.removeAttribute("tabindex");
  if (td.hasAttribute("aria-expanded")) td.removeAttribute("aria-expanded");
  if (td.hasAttribute("aria-label")) td.removeAttribute("aria-label");

  const text = td.textContent.trim();
  if (!td.hasAttribute("title") && text) {
    td.setAttribute("title", text);
  }

  const existingToggle = td.querySelector(":scope > button.md3e-pkg-desc-toggle");

  if (isMobile && text) {
    const isExpanded = td.classList.contains("is-expanded");
    if (existingToggle instanceof HTMLButtonElement) {
      existingToggle.setAttribute("aria-expanded", String(isExpanded));
      return;
    }

    const button = document.createElement("button");
    button.type = "button";
    button.className = "md3e-pkg-desc-toggle";
    button.setAttribute("aria-expanded", String(isExpanded));
    button.append(...Array.from(td.childNodes));
    td.replaceChildren(button);
    return;
  }

  if (existingToggle instanceof HTMLButtonElement) {
    td.replaceChildren(...Array.from(existingToggle.childNodes));
  }
  td.classList.remove("is-expanded");
}

function syncAllPackageDescCells(table, isMobile) {
  table
    .querySelectorAll(PACKAGE_DESC_CELL_SELECTOR)
    .forEach((td) => syncPackageDescCell(td, isMobile));
}

function layerUpstreamPackageStyles(view) {
  for (const style of view.querySelectorAll(":scope > style")) {
    if (style.dataset.md3eLayered === "1") continue;
    const css = style.textContent || "";
    if (!css.includes(".controls") || /@(?:import|layer|charset)\b/i.test(css)) {
      continue;
    }
    style.textContent = `@layer base {\n${css}\n}`;
    style.dataset.md3eLayered = "1";
  }
}

export function styleSoftware(view) {
  layerUpstreamPackageStyles(view);

  // 1. Hide duplicate h2 and description copy
  const h2 = view.querySelector(":scope > h2");
  if (h2) {
    h2.classList.add("md3e-view-copy");
    h2.hidden = true;
  }
  const descr = view.querySelector(":scope > .cbi-map-descr");
  if (descr) {
    descr.classList.add("md3e-view-copy");
    descr.hidden = true;
  }

  // 2. Toolbar Section
  const firstSection = view.querySelector(":scope > .cbi-section");
  if (!firstSection) return;

  firstSection.classList.add("md3e-software-toolbar-section");
  const toolbar = firstSection.querySelector(":scope > .controls");
  if (!toolbar) return;
  toolbar.classList.add("md3e-software-toolbar");

  // 3. Disk Space Card
  const diskSpaceDiv =
    toolbar.querySelector("#disk-space-label")?.closest(".controls > div") ||
    toolbar.querySelector(".cbi-progressbar")?.closest(".controls > div");

  if (diskSpaceDiv) {
    let diskCard = view.querySelector(".md3e-software-disk-card");
    if (!diskCard) {
      diskCard = E(
        "div",
        {
          class: "md3e-software-disk-card",
          role: "region",
          "aria-label": _("Disk space"),
        },
        [
          E("div", { class: "md3e-disk-info" }, [
            E("span", { class: "md3e-disk-label" }, [_("Disk space") + ": "]),
            E("span", { class: "md3e-disk-free" }, ["…"]),
            E("span", { class: "md3e-disk-secondary" }, ["…"]),
          ]),
          E("div", { class: "md3e-disk-progress-wrap" }, [
            E("span", { class: "md3e-disk-badge" }, ["…"]),
          ]),
        ],
      );
      firstSection.before(diskCard);
    }

    const pg = diskSpaceDiv.querySelector(".cbi-progressbar");
    const progressWrap = diskCard.querySelector(".md3e-disk-progress-wrap");
    if (pg && progressWrap && pg.parentElement !== progressWrap) {
      pg.querySelectorAll(".md3e-progress-ring").forEach((r) => r.remove());
      pg.classList.add("md3e-linear-progress");
      // The adjacent text already exposes the same usage value.
      pg.setAttribute("aria-hidden", "true");
      progressWrap.appendChild(pg);
      diskSpaceDiv.style.display = "none";
    }

    if (pg) {
      const fill = pg.firstElementChild;
      const updateStats = () => {
        const title = pg.getAttribute("title") || "";
        const freeEl = diskCard.querySelector(".md3e-disk-free");
        const secEl = diskCard.querySelector(".md3e-disk-secondary");
        const badgeEl = diskCard.querySelector(".md3e-disk-badge");
        if (!freeEl || !secEl || !badgeEl) return;

        const details = title.match(
          /^(\d+(?:\.\d+)?)%\s*used\s*\(([^)]+?)\s*(?:used\s+of|\/)\s*([^,]+?),\s*([^)]+?)\s*free\)$/i,
        );
        const inlinePct = fill?.style.width.match(/^(\d+(?:\.\d+)?)%$/)?.[1];
        const pct = Number(inlinePct ?? details?.[1]);
        const amounts = title.match(/\d+(?:[.,]\d+)?\s*(?:[KMGTPEZY]i?)?B\b/gi);
        const hasDetails = amounts?.length === 3;
        // LuCI reports 100% with three zero amounts if it cannot find a mount.
        const noCapacity =
          hasDetails &&
          amounts.every((amount) => /^0+(?:[.,]0+)?\s*[a-z]+$/i.test(amount));
        const known =
          Number.isFinite(pct) && pct >= 0 && pct <= 100 && !noCapacity;

        freeEl.textContent = !known
          ? _("Usage unavailable")
          : details
            ? _("%s free").format(details[4].trim())
            : "";
        secEl.textContent = !known
          ? ""
          : details
            ? _("(%s / %s used)").format(details[2].trim(), details[3].trim())
            : hasDetails
              ? title
              : "";
        // Keep a complete localized summary intact if its fields cannot be
        // split safely. Its own percentage already labels the bar.
        badgeEl.textContent =
          known && (details || !hasDetails)
            ? _("%s used").format(pct + "%")
            : "";
        pg.hidden = !known || inlinePct == null;

        theme.ensureLinearProgressStop?.(pg, known ? pct : 0);

        const critical = known && pct >= 90;
        const warning = known && pct >= 80 && pct < 90;
        for (const el of [diskCard, pg]) {
          el.classList.toggle("is-critical", critical);
          el.classList.toggle("is-warning", warning);
        }
      };

      updateStats();

      if (!pg._md3eDiskDisconnect) {
        pg._md3eDiskDisconnect = theme.observeDomMutations(
          pg,
          "software-disk-stats",
          () => {
            if (!pg.isConnected) {
              pg._md3eDiskDisconnect?.();
              pg._md3eDiskDisconnect = null;
              return;
            }
            theme.scheduleElementFrame(pg, "_md3eDiskFrame", updateStats);
          },
          {
            attributes: true,
            attributeFilter: ["title", "style"],
            subtree: true,
          },
        );
      }
    }
  }

  // 4. Toolbar Controls
  const filterDiv = toolbar
    .querySelector("#filter-label")
    ?.closest(".controls > div");
  if (filterDiv) filterDiv.classList.add("md3e-tool-item", "md3e-tool-filter");

  const installDiv = toolbar
    .querySelector("#download-label")
    ?.closest(".controls > div");
  if (installDiv)
    installDiv.classList.add("md3e-tool-item", "md3e-tool-install");

  const actionsDiv = toolbar
    .querySelector("#action-label")
    ?.closest(".controls > div");
  if (actionsDiv)
    actionsDiv.classList.add("md3e-tool-item", "md3e-tool-actions");

  const i18nDiv = toolbar
    .querySelector("input[name='filter_i18n']")
    ?.closest(".controls > div");
  if (i18nDiv) {
    i18nDiv.classList.add("md3e-tool-item", "md3e-tool-i18n");
    const i18nWrap = i18nDiv.querySelector(":scope > div");
    if (i18nWrap && !i18nWrap.classList.contains("md3e-i18n-segmented")) {
      i18nWrap.classList.add("md3e-i18n-segmented");
      i18nWrap.querySelectorAll("label").forEach((lbl) => {
        lbl.classList.add("md3e-i18n-pill");
        const radio = lbl.querySelector("input[type='radio']");
        if (radio) {
          lbl.classList.toggle("is-checked", radio.checked);
          if (!radio._md3eChangeHooked) {
            radio._md3eChangeHooked = true;
            radio.addEventListener("change", () => {
              i18nWrap.querySelectorAll(".md3e-i18n-pill").forEach((l) => {
                const r = l.querySelector("input[type='radio']");
                l.classList.toggle("is-checked", !!r?.checked);
              });
            });
          }
        }
      });
    }
  }

  // 5. Table and Empty State / Pager Handling
  const secondSection = view.querySelectorAll(":scope > .cbi-section")[1];
  if (!secondSection) return;

  secondSection.classList.add("md3e-software-table-section", "md3e-tonal-data");

  const table = secondSection.querySelector("table#packages");
  const mobileMq = window.matchMedia(MOBILE_PACKAGE_QUERY);

  if (table) {
    table.classList.add("md3e-software-table");

    if (!table.parentElement.classList.contains("md3e-data-scroll")) {
      const scrollWrap = E("div", {
        class: "md3e-data-scroll",
        role: "region",
        tabindex: "0",
        "aria-label": _("Software packages"),
      });
      table.before(scrollWrap);
      scrollWrap.append(table);
    }

    const placeholderTr = table.querySelector("tr.placeholder");
    table.classList.toggle("has-placeholder", !!placeholderTr);
    secondSection.classList.toggle("has-placeholder", !!placeholderTr);

    const spinning = table.querySelector(".spinning");
    const isSpinning = !!spinning;
    const filterInput = toolbar.querySelector("input[name='filter']");
    const filterVal = filterInput?.value?.trim() || "";

    const activeTab = view.querySelector(".cbi-tabmenu.mode > li.cbi-tab");
    const activeMode = activeTab?.getAttribute("data-mode") || "available";

    if (
      !window._md3eCbiTableHooked &&
      typeof window.cbi_update_table === "function"
    ) {
      window._md3eCbiTableHooked = true;
      const origCbiUpdateTable = window.cbi_update_table;
      window.cbi_update_table = function (target, rows) {
        try {
          const curTab = document.querySelector(
            ".cbi-tabmenu.mode > li.cbi-tab",
          );
          const curMode = curTab?.getAttribute("data-mode") || "available";
          const curFilter =
            document.querySelector("input[name='filter']")?.value?.trim() || "";
          if (curMode === "available" && !curFilter) {
            window._md3eAvailablePackagesLoaded =
              Array.isArray(rows) && rows.length > 0;
          }
        } catch (_) {}
        const res = origCbiUpdateTable.apply(this, arguments);
        try {
          const tbl =
            typeof target === "string"
              ? document.querySelector(target)
              : target;
          if (tbl && tbl.id === "packages") {
            syncAllPackageDescCells(tbl, mobileMq.matches);
          }
        } catch (_) {}
        return res;
      };
    }

    if (
      window._md3eAvailablePackagesLoaded === undefined &&
      activeMode === "available" &&
      !filterVal
    ) {
      if (placeholderTr) {
        window._md3eAvailablePackagesLoaded = false;
      } else if (
        table.querySelectorAll(
          "tr:not(.placeholder):not(.table-titles):not(.cbi-section-table-titles)",
        ).length > 0
      ) {
        window._md3eAvailablePackagesLoaded = true;
      }
    }

    if (placeholderTr) {
      const td = placeholderTr.querySelector("td");
      if (td) {
        td.colSpan = 5;

        if (isSpinning) {
          td.className = "md3e-table-loading";
          if (!td.querySelector(".md3e-loading-state")) {
            const loadingWrapper = E("div", { class: "md3e-loading-state" }, [
              E("div", {
                class: "md3e-loading-spinner",
                "aria-hidden": "true",
              }),
              E("div", { class: "md3e-loading-text" }, [
                _("Loading package information…"),
              ]),
            ]);
            td.replaceChildren(loadingWrapper);
          }
        } else if (filterVal) {
          // FILTERED EMPTY STATE (Baseline)
          td.className = "md3e-table-empty";
          if (!td.querySelector(".md3e-empty-state.is-filtered")) {
            const emptyWrapper = E(
              "div",
              { class: "md3e-empty-state is-filtered" },
              [
                E("div", { class: "md3e-empty-content" }, [
                  E("h3", { class: "md3e-empty-title" }, [
                    document.createTextNode(_("No packages matching") + " "),
                    E("strong", {}, [`"${filterVal}"`]),
                  ]),
                  E("p", { class: "md3e-empty-subtitle" }, [
                    _("Check for typos or try clearing your search filter."),
                  ]),
                ]),
                E(
                  "button",
                  {
                    type: "button",
                    class: "btn cbi-button md3e-empty-action",
                    click: () => {
                      if (filterInput) {
                        filterInput.value = "";
                        filterInput.dispatchEvent(
                          new Event("input", { bubbles: true }),
                        );
                      }
                      const clearBtn = toolbar.querySelector(
                        ".md3e-tool-filter button",
                      );
                      if (clearBtn) clearBtn.click();
                    },
                  },
                  [E("span", {}, [_("Clear filter")])],
                ),
              ],
            );
            td.replaceChildren(emptyWrapper);
          }
        } else {
          // TAB EMPTY STATE (Baseline: No filter, 0 packages)
          td.className = "md3e-table-empty";
          if (!td.querySelector(".md3e-empty-state:not(.is-filtered)")) {
            let titleText;
            let subtitleText;

            if (activeMode === "updates") {
              if (window._md3eAvailablePackagesLoaded) {
                titleText = _("All packages are up to date");
                subtitleText = _(
                  "Your system has the latest available package versions.",
                );
              } else {
                titleText = _("No update information available");
                subtitleText = _(
                  "Package lists may be empty or not yet downloaded.",
                );
              }
            } else if (activeMode === "available") {
              titleText = _("No packages available");
              subtitleText = _(
                "Package lists may be empty or not yet downloaded.",
              );
            } else {
              titleText = _("No packages found");
              subtitleText = _("No packages match current configuration.");
            }

            const emptyWrapper = E("div", { class: "md3e-empty-state" }, [
              E("div", { class: "md3e-empty-content" }, [
                E("h3", { class: "md3e-empty-title" }, [titleText]),
                E("p", { class: "md3e-empty-subtitle" }, [subtitleText]),
              ]),
            ]);
            td.replaceChildren(emptyWrapper);
          }
        }
      }
    }

    if (!table._md3eDescExpandHooked) {
      table._md3eDescExpandHooked = true;
      table.addEventListener("click", (event) => {
        if (!mobileMq.matches) return;
        const toggle = event.target.closest("button.md3e-pkg-desc-toggle");
        if (!toggle || !table.contains(toggle)) return;
        const descTd = toggle.closest("td");
        if (!descTd) return;
        const isExpanded = descTd.classList.toggle("is-expanded");
        toggle.setAttribute("aria-expanded", String(isExpanded));
      });
    }

    syncAllPackageDescCells(table, mobileMq.matches);

    if (!table._md3eDescMediaHooked) {
      table._md3eDescMediaHooked = true;
      mobileMq.addEventListener("change", (event) => {
        if (!table.isConnected) return;
        syncAllPackageDescCells(table, event.matches);
      });
    }
  }

  // Pagers handling
  const pagers = secondSection.querySelectorAll(".controls");
  const hasPlaceholder = !!table?.querySelector("tr.placeholder");
  const isSpinning = !!table?.querySelector(".spinning");

  pagers.forEach((pagerWrap) => {
    pagerWrap.classList.add("md3e-pager-container");
    const pager = pagerWrap.querySelector(".pager");
    const text = pager?.querySelector(".text")?.textContent.trim() || "";
    const isEmpty =
      text === _("No packages") || text === "No packages" || hasPlaceholder;

    pagerWrap.classList.toggle("is-empty", isEmpty);
    pagerWrap.classList.toggle("is-loading", isSpinning);

    if (isEmpty || isSpinning) {
      pagerWrap.hidden = true;
      pagerWrap.style.setProperty("display", "none", "important");
    } else {
      pagerWrap.hidden = false;
      pagerWrap.style.removeProperty("display");
    }
  });
}
