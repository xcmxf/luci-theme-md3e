export const splitButtonMethods = {
  getCbiDropdownPanel(dropdown) {
    if (!(dropdown instanceof HTMLElement)) return null;
    return (
      dropdown.querySelector(":scope > ul.dropdown") ||
      dropdown.querySelector(":scope > ul:not(.preview)")
    );
  },

  syncSplitButtonLabel(splitButton) {
    if (!(splitButton instanceof HTMLElement)) return;
    const menu = this.getCbiDropdownPanel(splitButton);
    if (!(menu instanceof HTMLElement)) return;

    const current =
      menu.querySelector(":scope > li[display]") ||
      menu.querySelector(":scope > li[selected]") ||
      menu.querySelector(":scope > li");
    const label = current?.textContent?.trim() || _("Save & Apply");

    splitButton.dataset.md3eSplitLabel = label;
    splitButton.setAttribute("aria-label", label);

    let labelNode = splitButton.querySelector(
      ":scope > .md3e-split-button__label",
    );
    if (!(labelNode instanceof HTMLElement)) {
      labelNode = document.createElement("span");
      labelNode.className = "md3e-split-button__label";
      labelNode.setAttribute("aria-hidden", "true");
      splitButton.insertBefore(labelNode, splitButton.firstElementChild);
    }
    labelNode.textContent = label;

    const more = splitButton.querySelector(":scope > .more");
    if (more instanceof HTMLElement) {
      more.textContent = "";
      more.setAttribute("aria-hidden", "true");
    }

    splitButton.querySelectorAll(":scope > ul.preview").forEach((preview) => {
      preview.hidden = true;
      preview.setAttribute("aria-hidden", "true");
    });

    const toggle = splitButton.querySelector(":scope > .open");
    if (toggle instanceof HTMLElement) {
      toggle.textContent = "";
      toggle.setAttribute("role", "button");
      toggle.setAttribute("aria-label", _("Show more apply options"));
      toggle.setAttribute(
        "aria-expanded",
        String(splitButton.hasAttribute("open")),
      );
    }
  },

  initSplitButton(splitButton) {
    if (!(splitButton instanceof HTMLElement)) return;
    if (this.initApplySplitButton(splitButton)) return;

    splitButton.classList.add("md3e-split-button");
    splitButton.dataset.md3eSplitButton = "true";
    this.syncSplitButtonLabel(splitButton);

    if (splitButton.dataset.md3eSplitButtonInit === "true") return;
    splitButton.dataset.md3eSplitButtonInit = "true";

    const menu = this.getCbiDropdownPanel(splitButton);
    if (menu instanceof HTMLElement) {
      this.observeDomMutations(
        menu,
        "split-button-label",
        () => this.syncSplitButtonLabel(splitButton),
        {
          attributes: true,
          childList: true,
          subtree: true,
        },
      );
    }
  },

  initApplySplitButton(original) {
    if (!original.matches(".cbi-button-apply.important")) return false;
    const widget = L.dom.findClassInstance(original);
    if (
      !ui.ComboButton ||
      !(widget instanceof ui.ComboButton) ||
      typeof widget.options.click !== "function"
    ) {
      return false;
    }

    const choices = Array.from(
      original.querySelectorAll(
        ":scope > ul > li[data-value]:not([unselectable])",
      ),
    );
    const defaultChoice = choices.find(
      (choice) => choice.dataset.value === "0",
    );
    const alternatives = choices.filter((choice) => choice !== defaultChoice);
    if (!defaultChoice || !alternatives.length) return false;

    const menuId = `md3e-apply-menu-${original.dataset.idref}`;
    const label = defaultChoice.textContent.trim();
    const primary = E(
      "button",
      {
        type: "button",
        class: "md3e-apply-primary cbi-button-apply",
      },
      label,
    );
    const toggle = E("button", {
      type: "button",
      class: "md3e-apply-toggle",
      "aria-label": _("Show more apply options"),
      "aria-haspopup": "menu",
      "aria-expanded": "false",
      "aria-controls": menuId,
    });
    const options = alternatives.map((choice) =>
      E(
        "button",
        {
          type: "button",
          role: "menuitem",
          tabindex: "-1",
          class: "cbi-button-apply",
        },
        choice.textContent.trim(),
      ),
    );
    const menu = E(
      "div",
      {
        id: menuId,
        class: "md3e-apply-menu",
        role: "menu",
        "aria-label": toggle.getAttribute("aria-label"),
        hidden: "",
      },
      options,
    );
    const group = E(
      "fieldset",
      {
        class: "md3e-apply-split",
        "aria-label": label,
      },
      [primary, toggle, menu],
    );

    const close = () => {
      menu.hidden = true;
      toggle.setAttribute("aria-expanded", "false");
    };
    const open = (item = options[0]) => {
      if (group.disabled) return;
      this.closeAllDropdowns();
      menu.hidden = false;
      toggle.setAttribute("aria-expanded", "true");
      this.positionDropdownPanel(group, menu);
      item.focus({ preventScroll: true });
    };
    const actionButtons = [primary, ...options];
    let runningButton = null;
    const syncDisabled = () => {
      const busy = actionButtons.some((button) => button.disabled);
      const disabled = busy || original.hasAttribute("disabled");
      if (group.disabled !== disabled) group.disabled = disabled;
      if (disabled) close();
      if (!busy && runningButton) {
        if (!disabled && document.activeElement === document.body) {
          runningButton.focus({ preventScroll: true });
        }
        runningButton = null;
      }
    };
    const bindAction = (button, choice) => {
      button.addEventListener("click", (event) => {
        if (group.disabled || actionButtons.some((action) => action.disabled)) {
          return;
        }
        runningButton = button === primary ? primary : toggle;
        close();
        widget.options.click.call(original, event, choice.dataset.value);
        syncDisabled();
      });
    };
    bindAction(primary, defaultChoice);
    options.forEach((button, index) => bindAction(button, alternatives[index]));

    toggle.addEventListener("click", () => {
      if (menu.hidden) open();
      else {
        close();
        toggle.focus();
      }
    });
    toggle.addEventListener("keydown", (event) => {
      if (event.key !== "ArrowDown" && event.key !== "ArrowUp") return;
      event.preventDefault();
      open(event.key === "ArrowUp" ? options.at(-1) : options[0]);
    });
    menu.addEventListener("keydown", (event) => {
      const index = options.indexOf(document.activeElement);
      switch (event.key) {
        case "Escape":
          event.stopPropagation();
          event.preventDefault();
          close();
          toggle.focus();
          break;
        case "Tab":
          close();
          toggle.focus();
          break;
        case "ArrowDown":
        case "ArrowUp": {
          event.preventDefault();
          const offset = event.key === "ArrowDown" ? 1 : -1;
          options[(index + offset + options.length) % options.length].focus();
          break;
        }
        case "Home":
        case "End":
          event.preventDefault();
          (event.key === "Home" ? options[0] : options.at(-1)).focus();
          break;
      }
    });
    group.addEventListener("focusout", (event) => {
      if (!group.contains(event.relatedTarget)) close();
    });

    original.replaceWith(group);
    original.hidden = true;
    group.appendChild(original);
    this.observeDomMutations(group, "apply-split-disabled", syncDisabled, {
      attributes: true,
      attributeFilter: ["disabled"],
      subtree: true,
    });
    syncDisabled();
    return true;
  },

  closeAllDropdowns(except) {
    // Close all outline-selects
    const outlineSelects = new Set([
      ...(this._openOutlineSelects || []),
      ...document.querySelectorAll(".outline-select.open"),
    ]);
    outlineSelects.forEach((s) => {
      if (!s.isConnected) {
        this._openOutlineSelects?.delete(s);
        if (this._activeOutlineSelect === s) this._activeOutlineSelect = null;
        return;
      }
      if (s === except) return;
      if (s._md3eCloseOutlineSelect) {
        s._md3eCloseOutlineSelect();
        return;
      }
      this.resetDropdownPanel(s.querySelector(":scope > .outline-select-panel"));
      s.classList.remove("open");
      s.setAttribute("aria-expanded", "false");
      s.querySelector(":scope > .outline-select-trigger")?.setAttribute(
        "aria-expanded",
        "false",
      );
    });

    // Close all cbi-dropdowns
    const cbiDropdowns = new Set([
      ...(this._openCbiDropdowns || []),
      ...document.querySelectorAll(".cbi-dropdown[open]"),
    ]);
    cbiDropdowns.forEach((d) => {
      if (!d.isConnected) {
        this._openCbiDropdowns?.delete(d);
        if (this._activeCbiDropdown === d) this._activeCbiDropdown = null;
        return;
      }
      if (d === except) return;
      const panel = this.getCbiDropdownPanel(d);
      d.dispatchEvent(new CustomEvent("cbi-dropdown-close", {}));
      d.querySelector(":scope > .open")?.setAttribute("aria-expanded", "false");
      this.resetDropdownPanel(panel);
    });
  },
};
