export const customSelectMethods = {
  positionSelectPanel(anchor, panel) {
    if (!(anchor instanceof HTMLElement) || !(panel instanceof HTMLElement)) {
      return;
    }

    this.scheduleElementFrame(panel, "_md3ePositionFrame", () => {
      this.positionDropdownPanel(anchor, panel);
      panel
        .querySelector(":scope > .outline-select-option.selected")
        ?.scrollIntoView({ block: "nearest" });
    });
  },

  syncCbiDropdownPanel(dropdown) {
    if (!(dropdown instanceof HTMLElement)) return;
    const panel = this.getCbiDropdownPanel(dropdown);
    const toggle = dropdown.querySelector(":scope > .open");
    const isOpen = dropdown.hasAttribute("open");
    if (toggle instanceof HTMLElement) {
      toggle.setAttribute("aria-expanded", String(isOpen));
    }
    if (!(panel instanceof HTMLElement)) return;

    if (isOpen) {
      this._openCbiDropdowns.add(dropdown);
      this._activeCbiDropdown = dropdown;
      this.positionSelectPanel(dropdown, panel);
    } else {
      this._openCbiDropdowns.delete(dropdown);
      if (this._activeCbiDropdown === dropdown) this._activeCbiDropdown = null;
      this.resetDropdownPanel(panel);
    }
    this._syncDropdownViewportListeners?.();
  },

  cleanupSelect(select) {
    select?._md3eOptionDisconnect?.();
    if (select) select._md3eOptionDisconnect = null;
  },

  replaceSelect(sel) {
    if (!(sel instanceof HTMLSelectElement) || sel.closest("#content_syslog")) {
      return;
    }
    if (
      window.matchMedia("(pointer: coarse)").matches ||
      window.innerWidth < 768
    ) {
      return;
    }
    // Preserve native grouping and validation where the proxy cannot reproduce them.
    if (
      sel.multiple ||
      sel.size > 1 ||
      sel.required ||
      sel.querySelector("optgroup")
    ) {
      return;
    }
    if (sel._outlineReplaced || sel.closest(".outline-select")) return;
    if (!sel.options.length) return;

    sel._outlineReplaced = true;

    const wrap = document.createElement("div");
    wrap.className = "outline-select";
    wrap.setAttribute("role", "combobox");
    wrap.setAttribute("aria-haspopup", "listbox");
    wrap.setAttribute("aria-expanded", "false");
    wrap._md3eNativeSelect = sel;

    const selectId = (this._md3eSelectId || 0) + 1;
    this._md3eSelectId = selectId;
    const labelledBy = sel.getAttribute("aria-labelledby");
    const ariaLabel = sel.getAttribute("aria-label");
    const labels = Array.from(sel.labels ?? []);
    if (labelledBy) {
      wrap.setAttribute("aria-labelledby", labelledBy);
    } else if (ariaLabel) {
      wrap.setAttribute("aria-label", ariaLabel);
    } else if (labels.length) {
      const ids = labels.map((label, index) => {
        if (!label.id) label.id = `md3e-select-label-${selectId}-${index}`;
        return label.id;
      });
      wrap.setAttribute("aria-labelledby", ids.join(" "));
    }

    const trigger = document.createElement("div");
    trigger.className = "outline-select-trigger";
    trigger.setAttribute("aria-expanded", "false");
    trigger.setAttribute("aria-haspopup", "listbox");

    const value = document.createElement("span");
    value.className = "outline-select-value";
    value.textContent = sel.options[sel.selectedIndex]?.text || "";

    const chevron = document.createElement("span");
    chevron.className = "outline-select-chevron";
    chevron.setAttribute("aria-hidden", "true");
    trigger.append(value, chevron);

    const panel = document.createElement("div");
    panel.className = "outline-select-panel";
    panel.id = `md3e-select-options-${selectId}`;
    panel.setAttribute("role", "listbox");
    wrap.setAttribute("aria-controls", panel.id);
    trigger.setAttribute("aria-controls", panel.id);
    for (const name of ["aria-label", "aria-labelledby"]) {
      const label = wrap.getAttribute(name);
      if (label) panel.setAttribute(name, label);
    }

    const syncExpanded = (expanded) => {
      const state = String(Boolean(expanded));
      wrap.setAttribute("aria-expanded", state);
      trigger.setAttribute("aria-expanded", state);
    };

    const close = () => {
      if (!wrap.classList.contains("open")) {
        syncExpanded(false);
        return;
      }
      this._openOutlineSelects.delete(wrap);
      if (this._activeOutlineSelect === wrap) this._activeOutlineSelect = null;
      this.resetDropdownPanel(panel);
      wrap.classList.remove("open");
      syncExpanded(false);
      this._syncDropdownViewportListeners?.();
    };

    const isDisabled = () => sel.matches(":disabled");
    const syncDisabledState = () => {
      const disabled = isDisabled();
      wrap.tabIndex = disabled ? -1 : 0;
      wrap.classList.toggle("disabled", disabled);
      wrap.setAttribute("aria-disabled", String(disabled));
      if (disabled) close();
    };
    const syncSelection = () => {
      value.textContent = sel.options[sel.selectedIndex]?.text || "";
      for (const item of panel.children) {
        const selected = Number(item.dataset.index) === sel.selectedIndex;
        item.classList.toggle("selected", selected);
        item.setAttribute("aria-selected", String(selected));
      }
    };

    const buildOptions = () => {
      const items = [];
      Array.from(sel.options).forEach((opt) => {
        if (opt.hidden) return;
        const item = document.createElement("div");
        item.className = "outline-select-option";
        item.setAttribute("role", "option");
        if (opt.matches(":disabled")) {
          item.setAttribute("aria-disabled", "true");
        }
        item.dataset.value = opt.value;
        item.dataset.index = String(opt.index);
        item.textContent = opt.text;
        item.addEventListener("click", (event) => {
          // Prevent ancestor <label> (e.g. LuCI Wireless Operating frequency
          // mode/band/channel/htmode) from forwarding a synthetic click to `sel`.
          event.preventDefault();
          event.stopPropagation();
          if (isDisabled() || opt.matches(":disabled")) return;
          close();
          if (sel.selectedIndex === opt.index) return;
          sel.selectedIndex = opt.index;
          sel.dispatchEvent(new Event("input", { bubbles: true }));
          sel.dispatchEvent(new Event("change", { bubbles: true }));
        });
        items.push(item);
      });
      panel.replaceChildren(...items);
      syncSelection();
    };

    const open = () => {
      if (wrap.classList.contains("open") || isDisabled()) return;
      this.closeAllDropdowns(wrap);
      this._openOutlineSelects.add(wrap);
      this._activeOutlineSelect = wrap;
      wrap.classList.add("open");
      syncExpanded(true);
      this.positionSelectPanel(wrap, panel);
      this._syncDropdownViewportListeners?.();
    };

    buildOptions();
    wrap.append(trigger, panel);
    sel.style.display = "none";
    sel.insertAdjacentElement("afterend", wrap);
    wrap._md3eCloseOutlineSelect = close;
    syncDisabledState();
    sel.addEventListener("change", syncSelection);
    sel.addEventListener("click", (event) => {
      // Stop synthetic <label>-forwarded clicks on the hidden native <select>
      // from bubbling to document and dismissing the newly opened dropdown.
      event.stopPropagation();
      if (!isDisabled()) wrap.focus();
    });

    trigger.addEventListener("click", (event) => {
      // Critical for LuCI <label><select>...</label> widgets (e.g. Wireless
      // 160 MHz htmode): preventDefault cancels <label>'s activation click on
      // the hidden sibling <select> that would otherwise immediately close it.
      event.preventDefault();
      event.stopPropagation();
      wrap.classList.contains("open") ? close() : open();
    });

    wrap.addEventListener("keydown", (event) => {
      if (isDisabled()) return;
      if (event.key === "Enter" || event.key === " ") {
        event.preventDefault();
        wrap.classList.contains("open") ? close() : open();
        return;
      }

      if (event.key === "Escape") {
        if (wrap.classList.contains("open")) {
          event.stopPropagation();
          close();
        }
        return;
      }

      if (event.key !== "ArrowDown" && event.key !== "ArrowUp") return;

      event.preventDefault();
      const options = Array.from(
        panel.querySelectorAll(
          '.outline-select-option:not([aria-disabled="true"])',
        ),
      );
      const currentIndex = sel.selectedIndex;
      const next =
        event.key === "ArrowDown"
          ? options.find((option) => Number(option.dataset.index) > currentIndex)
          : options.findLast(
              (option) => Number(option.dataset.index) < currentIndex,
            );
      next?.click();
    });

    sel._md3eOptionDisconnect = this.observeDomMutations(
      sel,
      "custom-select-options",
      () => {
        if (!sel.isConnected || !wrap.isConnected) {
          this.cleanupSelect(sel);
          this._openOutlineSelects.delete(wrap);
          if (this._activeOutlineSelect === wrap) {
            this._activeOutlineSelect = null;
          }
          this._syncDropdownViewportListeners?.();
          return;
        }

        syncDisabledState();
        buildOptions();
      },
      {
        attributes: true,
        childList: true,
        subtree: true,
      },
    );
  },

  initCustomSelects() {
    if (this._customSelectsInitialized) return;

    const target = document.getElementById("maincontent") || document.body;
    this._customSelectsInitialized = true;
    this._openOutlineSelects = this._openOutlineSelects || new Set();
    this._openCbiDropdowns = this._openCbiDropdowns || new Set();
    this._activeOutlineSelect = this._activeOutlineSelect || null;
    this._activeCbiDropdown = this._activeCbiDropdown || null;
    this._pendingAddedSelects = this._pendingAddedSelects || new Set();
    this._pendingDropdowns = this._pendingDropdowns || new Set();

    const syncContainer = (container) => {
      if (!(container instanceof HTMLElement)) return;
      this.forEachElementMatch(container, "select", (select) =>
        this.replaceSelect(select),
      );
      container.querySelectorAll?.(".cbi-dropdown").forEach((dropdown) => {
        const toggle = dropdown.querySelector(":scope > .open");
        if (toggle instanceof HTMLElement) {
          toggle.setAttribute(
            "aria-expanded",
            String(dropdown.hasAttribute("open")),
          );
        }
        if (dropdown.hasAttribute("open")) {
          this.syncCbiDropdownPanel(dropdown);
        }
      });
    };

    syncContainer(target);

    if (!this._customSelectClickHandler) {
      this._customSelectClickHandler = (event) => {
        const activeOutline = this._activeOutlineSelect;
        const isActiveNativeSelect =
          activeOutline?._md3eNativeSelect &&
          event.target === activeOutline._md3eNativeSelect;

        if (activeOutline && !activeOutline.isConnected) {
          this._openOutlineSelects.delete(activeOutline);
          this._activeOutlineSelect = null;
          this._syncDropdownViewportListeners?.();
        } else if (
          activeOutline &&
          !activeOutline.contains(event.target) &&
          !isActiveNativeSelect
        ) {
          activeOutline._md3eCloseOutlineSelect?.();
        }

        const openButton = event.target.closest(".cbi-dropdown > .open");
        if (!openButton) return;

        const dropdown = openButton.closest(".cbi-dropdown");
        if (!dropdown) return;
        this.closeAllDropdowns(dropdown);
        this._activeCbiDropdown = dropdown;
        this.scheduleFrame("_customSelectClickFrame", () =>
          this.syncCbiDropdownPanel(dropdown),
        );
      };
      document.addEventListener("click", this._customSelectClickHandler);
    }

    this.observeCustomSelectMutations(target);

    if (target !== document.body) {
      this.observeModalOverlay("custom-selects", (overlay) => {
        if (overlay._md3eSelectsObserved) return;
        overlay._md3eSelectsObserved = true;
        syncContainer(overlay);
        this.observeCustomSelectMutations(overlay);
      });
    }

    this.initSelectViewportListeners();
  },

  observeCustomSelectMutations(target) {
    this.observeDomMutations(
      target,
      "custom-selects",
      (mutations) => {
        let removedOutlineSelect = false;

        mutations.forEach((mutation) => {
          if (mutation.type === "childList") {
            if (
              mutation.target instanceof HTMLSelectElement &&
              !mutation.target._outlineReplaced
            ) {
              this._pendingAddedSelects.add(mutation.target);
            }
            mutation.addedNodes.forEach((node) => {
              if (node.nodeType !== 1) return;
              this.forEachElementMatch(node, "select", (select) => {
                this._pendingAddedSelects.add(select);
              });
              this.forEachElementMatch(node, ".cbi-dropdown", (dropdown) => {
                const toggle = dropdown.querySelector(":scope > .open");
                if (toggle instanceof HTMLElement) {
                  toggle.setAttribute(
                    "aria-expanded",
                    String(dropdown.hasAttribute("open")),
                  );
                }
                if (dropdown.hasAttribute("open")) {
                  this._pendingDropdowns.add(dropdown);
                }
              });
            });
            mutation.removedNodes.forEach((node) => {
              if (node.nodeType !== 1) return;
              removedOutlineSelect =
                removedOutlineSelect ||
                Boolean(
                  node.matches?.(".outline-select") ||
                    node.querySelector?.(".outline-select"),
                );
              this.forEachElementMatch(node, "select", (select) =>
                this.cleanupSelect(select),
              );
            });
            return;
          }

          if (
            mutation.type === "attributes" &&
            mutation.target instanceof HTMLElement &&
            mutation.target.matches(".cbi-dropdown")
          ) {
            this._pendingDropdowns.add(mutation.target);
          }
        });

        if (this._pendingAddedSelects.size) {
          this.scheduleFrame("_customSelectAddedFrame", () => {
            const batch = Array.from(this._pendingAddedSelects);
            this._pendingAddedSelects.clear();
            batch.forEach((select) => {
              if (select.isConnected) this.replaceSelect(select);
            });
          });
        }

        if (removedOutlineSelect) {
          this._openOutlineSelects.forEach((wrap) => {
            if (!wrap.isConnected) this._openOutlineSelects.delete(wrap);
          });
          if (
            this._activeOutlineSelect &&
            !this._activeOutlineSelect.isConnected
          ) {
            this._activeOutlineSelect = null;
          }
          this._syncDropdownViewportListeners?.();
        }

        if (!this._pendingDropdowns.size) return;

        this.scheduleFrame("_customSelectDropdownFrame", () => {
          const batch = Array.from(this._pendingDropdowns);
          this._pendingDropdowns.clear();
          batch.forEach((dropdown) => {
            if (dropdown.isConnected) this.syncCbiDropdownPanel(dropdown);
          });
        });
      },
      {
        childList: true,
        attributes: true,
        attributeFilter: ["open"],
        subtree: true,
      },
    );
  },

  initSelectViewportListeners() {
    const syncViewportListeners = () => {
      const hasOpen =
        Array.from(this._openOutlineSelects || []).some(
          (wrap) => wrap.isConnected,
        ) ||
        Array.from(this._openCbiDropdowns || []).some(
          (dropdown) => dropdown.isConnected && dropdown.hasAttribute("open"),
        );

      if (hasOpen === this._dropdownViewportListening) return;
      this._dropdownViewportListening = hasOpen;

      const method = hasOpen ? "addEventListener" : "removeEventListener";
      window[method]("resize", this._dropdownViewportHandler);
      window[method]("scroll", this._dropdownViewportHandler, true);
      window.visualViewport?.[method]("resize", this._dropdownViewportHandler);
      window.visualViewport?.[method]("scroll", this._dropdownViewportHandler);
    };

    if (!this._dropdownViewportHandler) {
      this._dropdownViewportHandler = () => {
        this.scheduleFrame("_customSelectViewportFrame", () => {
          const openSelects = Array.from(this._openOutlineSelects || []).filter(
            (wrap) => wrap.isConnected,
          );
          const openDropdowns = Array.from(
            this._openCbiDropdowns || [],
          ).filter(
            (dropdown) =>
              dropdown.isConnected && dropdown.hasAttribute("open"),
          );
          if (!openSelects.length && !openDropdowns.length) return;

          openSelects.forEach((wrap) => {
            this.positionSelectPanel(
              wrap,
              wrap.querySelector(":scope > .outline-select-panel"),
            );
          });
          openDropdowns.forEach((dropdown) =>
            this.syncCbiDropdownPanel(dropdown),
          );
        });
      };
    }

    this._syncDropdownViewportListeners = syncViewportListeners;
    syncViewportListeners();
  },
};
