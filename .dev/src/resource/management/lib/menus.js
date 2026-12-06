import { editorMapId, styleTonalSettingsTabs } from "./tables.js";

function positionPopoverMenu(menu, trigger) {
  if (!menu || !trigger) return;
  const {
    top,
    right,
    bottom,
    left: triggerLeft,
  } = trigger.getBoundingClientRect();
  const { offsetWidth: width, offsetHeight: height } = menu;
  const vv = window.visualViewport;
  const vpLeft = vv?.offsetLeft ?? 0;
  const vpTop = vv?.offsetTop ?? 0;
  const vpWidth = vv?.width ?? window.innerWidth;
  const vpHeight = vv?.height ?? window.innerHeight;
  const gap = 8;

  const preferredLeft =
    right - width >= vpLeft + gap ? right - width : triggerLeft;
  const left = Math.max(
    vpLeft + gap,
    Math.min(preferredLeft, vpLeft + vpWidth - width - gap),
  );
  const y =
    bottom + height + gap <= vpTop + vpHeight
      ? bottom + gap
      : Math.max(vpTop + gap, top - height - gap);

  Object.assign(menu.style, {
    left: `${Math.round(left)}px`,
    top: `${Math.round(y)}px`,
    right: "auto",
    bottom: "auto",
  });
}

export const rowMenuMethods = {
  addMenuTrigger(row) {
    const cluster = row.querySelector(
      ".cbi-section-actions .cbi-button-edit",
    )?.parentElement;
    if (!cluster || cluster.querySelector(".md3e-row-menu-trigger")) return;

    const actions = this.actions.map(({ selector }) =>
      cluster.querySelector(selector),
    );
    if (actions.some((action) => !action)) return;
    const name =
      row.querySelector(".cbi-section-table-titles")?.textContent.trim() ||
      row.dataset.sid;
    const trigger = E(
      "button",
      {
        type: "button",
        class: "md3e-row-menu-trigger",
        "aria-label": _("Actions for %s").format(name),
        "aria-controls": this.menu.id,
        "aria-expanded": "false",
        click: () => this.openMenu({ trigger, actions, name }),
      },
      [E("span", { "aria-hidden": "true" }, ["⋯"])],
    );
    cluster.append(trigger);
    for (const action of actions) {
      action.classList.add("md3e-native-row-action");
    }
  },

  buildMenu() {
    this.buttons = this.actions.map(({ danger }, index) =>
      E("button", {
        type: "button",
        class: danger ? "md3e-row-menu-danger" : "",
        click: () => this.runAction(index),
      }),
    );
    this.menu = E(
      "div",
      {
        id: "md3e-interface-actions",
        class: "md3e-row-menu",
        role: "group",
        popover: "auto",
      },
      this.buttons,
    );
    document.body.append(this.menu);
    this.menu.addEventListener("beforetoggle", (event) => {
      if (event.newState !== "closed") return;
      this.current?.trigger.setAttribute("aria-expanded", "false");
      this.current = null;
    });
    this.menu.addEventListener("keydown", (event) => {
      if (event.key !== "Escape") return;
      event.preventDefault();
      const trigger = this.current?.trigger;
      this.menu.hidePopover();
      trigger?.focus({ preventScroll: true });
    });
    document.addEventListener("focusin", (event) => {
      if (
        this.current &&
        event.target !== this.current.trigger &&
        !this.menu.contains(event.target)
      ) {
        this.menu.hidePopover();
      }
    });
    const scheduleReposition = () => {
      if (!this.current) return;
      theme.scheduleFrame("_md3eRowMenuPosFrame", () => this.positionMenu());
    };
    window.addEventListener("scroll", scheduleReposition, {
      capture: true,
      passive: true,
    });
    window.addEventListener("resize", scheduleReposition, { passive: true });
    window.visualViewport?.addEventListener("resize", scheduleReposition, {
      passive: true,
    });
    window.visualViewport?.addEventListener("scroll", scheduleReposition, {
      passive: true,
    });
  },

  openMenu(entry) {
    const same = this.current?.trigger === entry.trigger;
    if (this.current) this.menu.hidePopover();
    if (same) return;
    this.current = entry;
    this.updateMenu();
    this.menu.setAttribute(
      "aria-label",
      entry.trigger.getAttribute("aria-label"),
    );
    this.menu.showPopover({ source: entry.trigger });
    entry.trigger.setAttribute("aria-expanded", "true");
    this.positionMenu();
    this.buttons
      .find((button) => !button.disabled)
      ?.focus({ preventScroll: true });
  },

  updateMenu() {
    this.current.actions.forEach((source, index) => {
      const button = this.buttons[index];
      if (button.textContent !== source.textContent) {
        button.textContent = source.textContent;
      }
      if (button.disabled !== source.disabled) {
        button.disabled = source.disabled;
      }
    });
  },

  positionMenu() {
    if (!this.current) return;
    positionPopoverMenu(this.menu, this.current.trigger);
  },

  runAction(index) {
    const entry = this.current;
    if (!entry) return;
    const source = entry.actions[index];
    if (source.disabled || !source.isConnected) return;
    this.menu.hidePopover();
    entry.trigger.focus({ preventScroll: true });
    const execute = () => {
      if (source.isConnected && !source.disabled) source.click();
    };

    const action = this.actions[index];
    if (!action.title) {
      execute();
      return;
    }
    const cancel = E(
      "button",
      { class: "btn", type: "button", click: () => ui.hideModal() },
      [_("Cancel")],
    );
    ui.showModal(
      action.title.format(entry.name),
      [
        E("p", {}, [action.message]),
        E("div", { class: "button-row" }, [
          cancel,
          E(
            "button",
            {
              type: "button",
              class: !action.danger
                ? "btn cbi-button-action important"
                : "btn cbi-button-negative important",
              click: () => {
                ui.hideModal();
                execute();
              },
            },
            [source.textContent],
          ),
        ]),
      ],
      "md3e-danger-confirm",
    );
    cancel.focus({ preventScroll: true });
  },
};

export const nativeEditorMethods = {
  // Apply the page's settings surface only to its own native CBI editor.
  // Other dialogs on the same route retain their existing layout.
  styleNativeEditor() {
    if (this.nativeEditorHook) return;
    this.nativeEditorHook = true;
    const show = ui.showModal;
    ui.showModal = function (...args) {
      const dialog = show.apply(this, args);
      dialog.classList.remove("md3e-native-editor", "md3e-interface-editor");
      if (
        dialog.getAttribute("aria-labelledby") === "md3e-interface-editor-title"
      ) {
        dialog.removeAttribute("aria-labelledby");
      }

      const page = document.body.dataset.page || "";
      const map = dialog.querySelector(":scope > .cbi-map");
      if (!map || map.id !== editorMapId(page)) return dialog;

      dialog.classList.add("md3e-native-editor");
      styleTonalSettingsTabs(dialog, ".cbi-map .cbi-section-node-tabbed", true);
      if (!map.querySelector(".cbi-section-node-tabbed")) {
        for (const node of map.querySelectorAll(
          ":scope > .cbi-section > .cbi-section-node",
        )) {
          if (node.querySelector(":scope > .cbi-value > .cbi-value-field")) {
            node.classList.add("md3e-tonal-settings");
          }
        }
      }

      const status = dialog.querySelector(
        '[data-name="_ifacestat_modal"] [id$="-ifc-status"]',
      );
      const title = dialog.querySelector(":scope > h4");
      if (!status || !title) return dialog;

      dialog.classList.add("md3e-interface-editor");
      title.id = "md3e-interface-editor-title";
      title.textContent = _("Edit interface %s").format(
        status.id.slice(0, -"-ifc-status".length),
      );
      dialog.setAttribute("aria-labelledby", title.id);
      return dialog;
    };
  },
};

export const startupMenuMethods = {
  buildStartupMenu() {
    this.startupMenuActions = [
      { text: _("Start"), action: "start" },
      { text: _("Restart"), action: "restart" },
      { text: _("Reload"), action: "reload" },
      { text: _("Stop"), danger: true, action: "stop" },
    ];
    this.startupButtons = this.startupMenuActions.map(
      ({ text, danger }, index) =>
        E(
          "button",
          {
            type: "button",
            class: danger ? "md3e-row-menu-danger" : "",
            click: () => this.runStartupAction(index),
          },
          [text],
        ),
    );
    this.startupMenu = E(
      "div",
      {
        id: "md3e-startup-actions",
        class: "md3e-row-menu",
        role: "group",
        popover: "auto",
      },
      this.startupButtons,
    );
    document.body.append(this.startupMenu);

    this.startupMenu.addEventListener("beforetoggle", (event) => {
      if (event.newState !== "closed") return;
      this.currentStartup?.trigger.setAttribute("aria-expanded", "false");
      this.currentStartup = null;
    });
    this.startupMenu.addEventListener("keydown", (event) => {
      if (event.key !== "Escape") return;
      event.preventDefault();
      const trigger = this.currentStartup?.trigger;
      this.startupMenu.hidePopover();
      trigger?.focus({ preventScroll: true });
    });
    document.addEventListener("focusin", (event) => {
      if (
        this.currentStartup &&
        event.target !== this.currentStartup.trigger &&
        !this.startupMenu.contains(event.target)
      ) {
        this.startupMenu.hidePopover();
      }
    });
    const scheduleReposition = () => {
      if (!this.currentStartup) return;
      theme.scheduleFrame("_md3eStartupMenuPosFrame", () =>
        this.positionStartupMenu(),
      );
    };
    window.addEventListener("scroll", scheduleReposition, {
      capture: true,
      passive: true,
    });
    window.addEventListener("resize", scheduleReposition, { passive: true });
    window.visualViewport?.addEventListener("resize", scheduleReposition, {
      passive: true,
    });
    window.visualViewport?.addEventListener("scroll", scheduleReposition, {
      passive: true,
    });
  },

  positionStartupMenu() {
    if (!this.currentStartup) return;
    positionPopoverMenu(this.startupMenu, this.currentStartup.trigger);
  },

  openStartupMenu(entry) {
    const same = this.currentStartup?.trigger === entry.trigger;
    if (this.currentStartup) this.startupMenu.hidePopover();
    if (same) return;
    this.currentStartup = entry;
    this.updateStartupMenu();
    this.startupMenu.setAttribute(
      "aria-label",
      entry.trigger.getAttribute("aria-label"),
    );
    this.startupMenu.showPopover({ source: entry.trigger });
    entry.trigger.setAttribute("aria-expanded", "true");
    this.positionStartupMenu();
    this.startupButtons
      .find((b) => !b.disabled)
      ?.focus({ preventScroll: true });
  },

  updateStartupMenu() {
    if (!this.currentStartup) return;
    const { actionMap } = this.currentStartup;
    this.startupMenuActions.forEach((item, index) => {
      const btn = this.startupButtons[index];
      const source = actionMap[item.action];
      if (source) {
        btn.style.display = "";
        btn.disabled = source.disabled;
        if (source.textContent) btn.textContent = source.textContent;
      } else {
        btn.style.display = "none";
      }
    });
  },

  runStartupAction(index) {
    const entry = this.currentStartup;
    if (!entry) return;
    const item = this.startupMenuActions[index];
    const source = entry.actionMap[item.action];
    if (!source || source.disabled || !source.isConnected) return;
    this.startupMenu.hidePopover();
    entry.trigger.focus({ preventScroll: true });

    if (item.danger) {
      const cancel = E(
        "button",
        { class: "btn", type: "button", click: () => ui.hideModal() },
        [_("Cancel")],
      );
      ui.showModal(
        _("Stop service %s?").format(entry.name),
        [
          E("p", {}, [
            _(
              "Stopping this service may disrupt network connectivity or background functions.",
            ),
          ]),
          E("div", { class: "button-row" }, [
            cancel,
            E(
              "button",
              {
                type: "button",
                class: "btn cbi-button-negative important",
                click: () => {
                  ui.hideModal();
                  if (source.isConnected && !source.disabled) source.click();
                },
              },
              [source.textContent || _("Stop")],
            ),
          ]),
        ],
        "md3e-danger-confirm",
      );
      cancel.focus({ preventScroll: true });
    } else {
      source.click();
    }
  },
};
