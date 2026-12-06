import {
  precedingHeadingLabel,
  styleCbiDataTables,
  styleNativeTable,
  styleTonalSettingsTabs,
} from "./tables.js";

const SVG_NS = "http://www.w3.org/2000/svg";
const EYE_PATH =
  "M12 4.5C7 4.5 2.73 7.61 1 12c1.73 4.39 6 7.5 11 7.5s9.27-3.11 11-7.5c-1.73-4.39-6-7.5-11-7.5zM12 17c-2.76 0-5-2.24-5-5s2.24-5 5-5 5 2.24 5 5-2.24 5-5 5zm0-8c-1.66 0-3 1.34-3 3s1.34 3 3 3 3-1.34 3-3-1.34-3-3-3z";
const EYE_OFF_PATH =
  "M12 7c2.76 0 5 2.24 5 5 0 .65-.13 1.26-.36 1.83l2.92 2.92c1.51-1.26 2.7-2.89 3.44-4.75-1.73-4.39-6-7.5-11-7.5-1.4 0-2.74.25-3.98.7l2.16 2.16C10.74 7.13 11.35 7 12 7zM2 4.27l2.28 2.28.46.46C3.08 8.3 1.78 10.02 1 12c1.73 4.39 6 7.5 11 7.5 1.55 0 3.03-.3 4.38-.84l.42.42L19.73 22 21 20.73 3.27 3 2 4.27zM7.53 9.8l1.55 1.55c-.05.21-.08.43-.08.65 0 1.66 1.34 3 3 3 .22 0 .44-.03.65-.08l1.55 1.55c-.67.33-1.41.53-2.2.53-2.76 0-5-2.24-5-5 0-.79.2-1.53.53-2.2zm4.31-.78l3.15 3.15.02-.16c0-1.66-1.34-3-3-3l-.17.01z";

function createEyeIcon(hidden) {
  const svg = document.createElementNS(SVG_NS, "svg");
  svg.setAttribute("viewBox", "0 0 24 24");
  svg.setAttribute("width", "20");
  svg.setAttribute("height", "20");
  svg.setAttribute("fill", "currentColor");
  svg.setAttribute("aria-hidden", "true");
  svg.setAttribute("focusable", "false");

  const path = document.createElementNS(SVG_NS, "path");
  path.setAttribute("d", hidden ? EYE_OFF_PATH : EYE_PATH);
  svg.appendChild(path);
  return svg;
}

export function styleMounts(view) {
  const mounted = view.querySelector('#cbi-fstab [id$="-_mtab"] table.table');
  if (mounted) {
    styleNativeTable(
      mounted,
      precedingHeadingLabel(mounted) || _("Mounted file systems"),
    );
  }
  for (const section of view.querySelectorAll(
    "#cbi-fstab-mount, #cbi-fstab-swap",
  )) {
    section.classList.add("md3e-tonal-data");
  }
  mounted?.closest(".cbi-section")?.classList.add("md3e-tonal-data");
  styleCbiDataTables(view, "#cbi-fstab-mount", _("Mount Points"));
  styleCbiDataTables(view, "#cbi-fstab-swap", _("SWAP"));
}

export function styleLeds(view) {
  view.querySelector("#cbi-system-led")?.classList.add("md3e-tonal-data");
  styleCbiDataTables(view, "#cbi-system-led", _("LED Configuration"));
}

export function styleSystem(view) {
  styleTonalSettingsTabs(view, "#cbi-system .cbi-section-node-tabbed");

  const clock = view.querySelector(
    '#cbi-system [data-name="_systime"] button',
  );
  clock?.parentElement.classList.add("md3e-clock-actions");
}

export function styleStartup(view) {
  const rcTab = view.querySelector(".cbi-section[data-tab='rc']");
  const rcTextarea = rcTab?.querySelector("textarea");
  if (rcTextarea) rcTab.classList.add("md3e-tonal-data");
  if (rcTextarea && !rcTextarea.classList.contains("md3e-code-editor")) {
    rcTextarea.classList.add("md3e-code-editor");
    rcTextarea.spellcheck = false;
    rcTextarea.setAttribute("wrap", "off");
  }

  if (
    !this.startupMenu &&
    HTMLElement.prototype.showPopover &&
    L.hasViewPermission() !== false
  ) {
    this.buildStartupMenu();
  }

  const initTab = view.querySelector("div[data-tab='init']");
  if (!initTab) return;
  const table = initTab.querySelector("table");
  if (table) {
    initTab.classList.add("md3e-tonal-data");
    table.classList.add("md3e-startup-table");
    styleNativeTable(table, _("Initscripts"));
  }

  const rows = initTab.querySelectorAll(
    "table tr.md3e-table-data-title-row, table tr:not(.table-titles)",
  );
  rows.forEach((row) => {
    const actionsCell = row.querySelector(
      ".cbi-section-actions, .md3e-row-actions",
    );
    if (!actionsCell) return;

    const cluster =
      actionsCell.querySelector(".md3e-row-action-cluster") || actionsCell;
    const allButtons = Array.from(
      cluster.querySelectorAll("button:not(.md3e-row-menu-trigger)"),
    );
    if (allButtons.length < 2) return;

    const nameCell = row.querySelector(
      "[data-title='Initscript'], td:nth-child(2)",
    );
    const name = nameCell?.textContent.trim() || row.dataset.sid || "service";

    const actionMap = {};
    const matchLabel = (txt, keys) =>
      keys.some((k) => k && txt === k.toLowerCase());
    const startKeys = [_("Start"), "Start"];
    const restartKeys = [_("Restart"), "Restart"];
    const reloadKeys = [_("Reload"), "Reload"];
    const stopKeys = [_("Stop"), "Stop"];
    const enableKeys = [_("Enabled"), _("Disabled"), "Enabled", "Disabled"];
    const rowActionBtns = [];

    allButtons.forEach((btn) => {
      const txt = btn.textContent.trim().toLowerCase();
      if (
        matchLabel(txt, enableKeys) ||
        btn.classList.contains("cbi-button-positive") ||
        btn.classList.contains("cbi-button-neutral")
      ) {
        btn.classList.remove("md3e-native-row-action");
      } else {
        btn.classList.add("md3e-native-row-action");
        rowActionBtns.push(btn);
        if (matchLabel(txt, startKeys)) actionMap.start = btn;
        else if (matchLabel(txt, restartKeys)) actionMap.restart = btn;
        else if (matchLabel(txt, reloadKeys)) actionMap.reload = btn;
        else if (matchLabel(txt, stopKeys)) actionMap.stop = btn;
      }
    });

    if (
      !actionMap.start &&
      !actionMap.restart &&
      !actionMap.reload &&
      !actionMap.stop &&
      rowActionBtns.length === 4
    ) {
      [actionMap.start, actionMap.restart, actionMap.reload, actionMap.stop] =
        rowActionBtns;
    }

    let trigger = cluster.querySelector(".md3e-row-menu-trigger");
    if (!trigger && this.startupMenu) {
      trigger = E(
        "button",
        {
          type: "button",
          class: "md3e-row-menu-trigger",
          "aria-label": _("Actions for %s").format(name),
          "aria-controls": this.startupMenu.id,
          "aria-expanded": "false",
          click: () => this.openStartupMenu(trigger._md3eStartupEntry),
        },
        [E("span", { "aria-hidden": "true" }, ["⋮"])],
      );
      trigger._md3eStartupEntry = { trigger, name, actionMap, row };
      cluster.append(trigger);
    } else if (trigger) {
      trigger._md3eStartupEntry = { trigger, name, actionMap, row };
      if (this.currentStartup?.trigger === trigger) {
        this.currentStartup.actionMap = actionMap;
        this.updateStartupMenu();
      }
    }
  });
}

export function stylePassword(view) {
  const pwInputs = view.querySelectorAll(
    'input.cbi-input-password, input[type="password"], input[name$="pw1"], input[name$="pw2"], input[id$="password.pw1"], input[id$="password.pw2"]',
  );
  pwInputs.forEach((input) => {
    const group = input.closest(".control-group") || input.parentElement;
    const revealLabel = _("Reveal/hide password");
    const nativeToggle = Array.from(group?.querySelectorAll("button") || []).find(
      (b) => {
        if (b.classList.contains("md3e-password-toggle")) return false;
        const t =
          (b.getAttribute("title") || "") +
          " " +
          (b.getAttribute("aria-label") || "");
        return (
          t.includes("Reveal/hide") || (revealLabel && t.includes(revealLabel))
        );
      },
    );
    if (nativeToggle) nativeToggle.style.display = "none";

    if (input.closest(".md3e-password-wrap")) return;

    input.type = "password";
    input.setAttribute("type", "password");

    const wrap = E("div", { class: "md3e-password-wrap" });
    input.parentNode.insertBefore(wrap, input);
    wrap.appendChild(input);

    const toggle = E("button", {
      type: "button",
      class: "md3e-password-toggle",
      "aria-label": _("Show password"),
      "aria-pressed": "false",
      title: _("Show password"),
      click: (e) => {
        e.preventDefault();
        const isPass = input.type === "password";
        input.type = isPass ? "text" : "password";
        input.setAttribute("type", input.type);
        toggle.replaceChildren(createEyeIcon(isPass));
        const label = isPass ? _("Hide password") : _("Show password");
        toggle.setAttribute("aria-pressed", String(isPass));
        toggle.setAttribute("title", label);
        input.focus({ preventScroll: true });
      },
    });
    toggle.replaceChildren(createEyeIcon(false));
    wrap.appendChild(toggle);
  });
}

export function styleReboot(view) {
  const btn = view.querySelector(
    "button.cbi-button-action, button.cbi-button-negative, .cbi-map button",
  );
  if (!btn || btn.__rebootModalHooked) return;
  btn.__rebootModalHooked = true;

  btn.addEventListener(
    "click",
    (event) => {
      if (btn.__rebootConfirmed) {
        btn.__rebootConfirmed = false;
        return;
      }
      event.stopImmediatePropagation();
      event.preventDefault();

      const cancel = E(
        "button",
        {
          type: "button",
          class: "btn",
          click: () => ui.hideModal(),
        },
        [_("Cancel")],
      );

      const confirm = E(
        "button",
        {
          type: "button",
          class: "btn cbi-button-negative important",
          click: () => {
            ui.hideModal();
            btn.__rebootConfirmed = true;
            btn.click();
          },
        },
        [_("Reboot")],
      );

      ui.showModal(
        _("Reboot device?"),
        [
          E("p", {}, [
            _(
              "Rebooting will disconnect all active sessions and interrupt network traffic. Do you want to continue?",
            ),
          ]),
          E("div", { class: "button-row" }, [cancel, confirm]),
        ],
        "md3e-danger-confirm",
      );
      cancel.focus({ preventScroll: true });
    },
    true,
  );
}

export function styleCrontab(view) {
  const ta = view.querySelector("textarea");
  if (!ta) return;
  view.classList.add("md3e-code-group", "md3e-tonal-data");
  const heading = view.querySelector(":scope > h2");
  if (
    heading &&
    !ta.labels?.length &&
    !ta.hasAttribute("aria-labelledby") &&
    !ta.hasAttribute("aria-label")
  ) {
    heading.id ||= "md3e-crontab-title";
    ta.setAttribute("aria-labelledby", heading.id);
  }
  if (!ta.classList.contains("md3e-code-editor")) {
    ta.classList.add("md3e-code-editor");
    ta.spellcheck = false;
    ta.setAttribute("wrap", "off");
  }
}

export function styleFlash(view) {
  for (const section of view.querySelectorAll(
    ".cbi-map-tabbed > .cbi-section > .cbi-section-node > .cbi-value > .cbi-section",
  )) {
    section.classList.add("md3e-tonal-settings");
    section.parentElement.classList.add("md3e-tonal-shell");
    section.parentElement
      .closest(".cbi-section-node")
      ?.classList.add("md3e-tonal-shell");
  }
  view
    .querySelector("#cbi-json-config.cbi-section-node")
    ?.closest(".cbi-section")
    ?.classList.add("md3e-tonal-settings");

  view.querySelectorAll("textarea").forEach((ta) => {
    if (!ta.classList.contains("md3e-code-editor")) {
      ta.classList.add("md3e-code-editor");
      ta.spellcheck = false;
      ta.setAttribute("wrap", "off");
    }
  });
}

export function styleRepoKeys(view) {
  view
    .querySelector("#cbi-json-keys")
    ?.classList.add("md3e-tonal-data", "md3e-record-list");
  styleCbiDataTables(view, "#cbi-json-keys", _("Repo Public Keys"));
  view
    .querySelector("#cbi-json-fup")
    ?.closest(".cbi-section")
    ?.classList.add("md3e-tonal-settings");

  view.querySelectorAll("textarea").forEach((ta) => {
    if (!ta.classList.contains("md3e-code-editor")) {
      ta.classList.add("md3e-code-editor");
      ta.spellcheck = false;
      ta.setAttribute("wrap", "off");
    }
  });
}
