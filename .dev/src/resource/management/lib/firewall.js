import {
  styleCbiDataTables,
  styleDataTable,
  styleNativeTable,
} from "./tables.js";

export function getFirewallActions() {
  return [
    { selector: "button.cbi-button-neutral[title]" },
    {
      selector: ".cbi-button-remove",
      danger: true,
      title: _("Delete firewall entry %s?"),
      message: _(
        "This removes the entry from the pending firewall configuration. Use Save & Apply to apply the removal.",
      ),
    },
  ];
}

export function styleFirewallGrids(view) {
  const sections = [
    ["#cbi-firewall-zone", _("Zones")],
    ["#cbi-firewall-redirect", _("Port Forwards"), true],
    ["#cbi-firewall-rule", _("Traffic Rules"), true],
    ["#cbi-firewall-nat", _("NAT Rules"), true],
    ["#cbi-firewall-ipset", _("IP Sets")],
  ];
  for (const [selector, label, rules] of sections) {
    const section = view.querySelector(selector);
    if (!section) continue;
    section.classList.add("md3e-tonal-data");
    if (rules) section.classList.add("md3e-record-list");
    styleCbiDataTables(view, selector, label);
  }
}

export function styleFirewallCustom(view) {
  const editor = view.querySelector(":scope > p > textarea");
  if (!editor) return;

  editor.classList.add("md3e-code-editor");
  if (
    !editor.hasAttribute("aria-label") &&
    !editor.hasAttribute("aria-labelledby")
  ) {
    editor.setAttribute(
      "aria-label",
      view.querySelector(":scope > h2")?.textContent.trim() ||
        _("Custom Rules"),
    );
  }
  const description = editor.parentElement.previousElementSibling;
  if (description?.matches("p") && !editor.hasAttribute("aria-describedby")) {
    if (!description.id) description.id = "md3e-firewall-custom-help";
    editor.setAttribute("aria-describedby", description.id);
  }
}

export function styleNftables(view) {
  for (const chain of view.querySelectorAll(".nft-chain")) {
    chain.classList.add(
      "md3e-parameter-group",
      "md3e-data-group",
      "md3e-nft-chain",
    );
    const table = chain.querySelector(".nft-rules");
    if (table) {
      styleDataTable(
        table,
        chain.querySelector("h4")?.textContent.trim() || _("Firewall rules"),
      );
    }

    chain.querySelectorAll(".nft-rules tr").forEach((row) => {
      const actionCell = row.cells[1];
      if (!actionCell) return;
      actionCell.querySelectorAll(".ifacebadge").forEach((badge) => {
        const text = badge.textContent.trim();
        const lower = text.toLowerCase();
        const matchesAny = (candidates) =>
          candidates.some(
            (c) =>
              c &&
              (lower === c.toLowerCase() || lower.startsWith(c.toLowerCase())),
          );
        if (
          /^Accept/i.test(text) ||
          matchesAny([_("Accept"), _("Accept packets")])
        ) {
          badge.classList.add("md3e-nft-accept");
        } else if (
          /^Drop/i.test(text) ||
          matchesAny([_("Drop"), _("Drop packets")])
        ) {
          badge.classList.add("md3e-nft-drop");
        } else if (
          /^Reject/i.test(text) ||
          matchesAny([_("Reject"), _("Reject packets")])
        ) {
          badge.classList.add("md3e-nft-reject");
        } else {
          badge.classList.add("md3e-nft-jump");
        }
      });
    });
  }
}

export function styleLegacyIptables(view) {
  for (const chain of view.querySelectorAll("[data-table] > [data-chain]")) {
    const table = chain.querySelector(":scope > table.table");
    const title = chain.querySelector(":scope > h4");
    if (!table || !title?.id) continue;

    // LuCI refreshes through chain.lastElementChild and table.parentNode.
    chain.classList.add("md3e-data-scroll");
    chain.setAttribute("role", "region");
    chain.tabIndex = 0;
    chain.setAttribute("aria-labelledby", title.id);
    styleNativeTable(table);
  }
}
