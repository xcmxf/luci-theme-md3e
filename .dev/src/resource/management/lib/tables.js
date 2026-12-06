// LuCI's native CBI grids render their column labels as a header row and their
// empty state as a single placeholder cell. Both are chrome, not data, so the
// empty-state detection below skips them.
export const nativeTableHeaderSelector =
  "tr.table-titles, tr.cbi-section-table-titles, .tr.table-titles, .tr.cbi-section-table-titles, thead tr, .thead .tr";

export function precedingHeadingLabel(table) {
  // LuCI renders the lease tables under a visible <h4>; reuse that translated
  // label so the scroll region is announced with the same text.
  for (let node = table, depth = 0; node && depth < 3; depth++) {
    for (
      let sibling = node.previousElementSibling;
      sibling;
      sibling = sibling.previousElementSibling
    ) {
      const heading = sibling.matches("h2, h3, h4")
        ? sibling
        : sibling.querySelector(":scope > h2, :scope > h3, :scope > h4");
      const label = heading?.textContent.trim();
      if (label) return label;
    }
    node = node.parentElement;
  }
  return "";
}

export function getTableRows(table) {
  if (!table) return [];
  if (table.rows && table.rows.length) return [...table.rows];
  return Array.from(
    table.querySelectorAll(
      ":scope > tr, :scope > tbody > tr, :scope > thead > tr, :scope > .tr, :scope > .tbody > .tr, :scope > .thead > .tr",
    ),
  );
}

export function getRowCells(row) {
  if (!row) return [];
  if (row.cells && row.cells.length) return [...row.cells];
  return Array.from(row.children).filter((c) => c.matches("th, td, .th, .td"));
}

export function nativeTableDataRows(table) {
  return getTableRows(table).filter(
    (row) =>
      !row.closest("thead, .thead") &&
      !row.classList.contains("placeholder") &&
      !row.classList.contains("table-titles") &&
      !row.classList.contains("cbi-section-table-titles"),
  );
}

export function styleDataTable(table, label, preferredLayout) {
  let scroll = table.parentElement;
  if (!scroll.classList.contains("md3e-data-scroll")) {
    scroll = E("div", {
      class: "md3e-data-scroll md3e-native-grid",
      role: "region",
      tabindex: 0,
      "aria-label":
        label || table.getAttribute("aria-label") || _("Data table"),
    });
    table.before(scroll);
    scroll.append(table);
  } else {
    scroll.classList.add("md3e-native-grid");
    if (label && !scroll.getAttribute("aria-label")) {
      scroll.setAttribute("aria-label", label);
    }
  }

  const header = table.querySelector(nativeTableHeaderSelector);
  const columns = getRowCells(header).length || 0;
  header?.querySelectorAll("th").forEach((cell) => {
    cell.scope = "col";
  });

  // LuCI renders the empty state as one cell; span it over the real column
  // count so the localized text stays readable instead of wrapping one
  // character per line.
  const placeholder = table.querySelector(
    "tr.placeholder > td, .tr.placeholder > .td",
  );
  if (placeholder && columns > 1 && placeholder.colSpan !== columns) {
    placeholder.colSpan = columns;
  }

  // Opt-in state shared with the stylesheet: an empty grid keeps its header row
  // and placeholder out of the data count so the CSS can drop the minimum width
  // and the column labels without touching populated tables.
  const empty = !!placeholder && nativeTableDataRows(table).length === 0;
  table.classList.toggle("md3e-table-empty", empty);

  // Column count drives the shared --md3e-table-min hooks: wide grids keep a
  // readable floor, medium ones a smaller one, and empty grids clear it so the
  // placeholder cell is not scrolled inside a blank grid.
  const layout = empty
    ? ""
    : (preferredLayout ?? (columns >= 5 ? "wide" : columns >= 4 ? "medium" : ""));
  if (layout) scroll.dataset.layout = layout;
  else delete scroll.dataset.layout;
  return scroll;
}

export function styleNativeTable(table, label) {
  table.closest(".cbi-value, .cbi-section")?.classList.add("md3e-data-group");
  styleDataTable(table, label);
}

export function styleCbiDataTables(view, sectionSelector, fallback) {
  const tables = view.querySelectorAll(
    `${sectionSelector} > table.cbi-section-table, ${sectionSelector} > .md3e-data-scroll > table.cbi-section-table`,
  );
  for (const table of tables) {
    styleNativeTable(table, precedingHeadingLabel(table) || fallback);
  }
}

export function syncTableDataTitles(table) {
  const header = table.querySelector(nativeTableHeaderSelector);
  if (!header) return;
  const labels = getRowCells(header).map((cell) => cell.textContent.trim());
  let tableHasDataTitle = false;

  for (const row of nativeTableDataRows(table)) {
    let rowHasDataTitle = false;
    getRowCells(row).forEach((cell, index) => {
      const label = labels[index] || "";
      if (label) {
        if (cell.getAttribute("data-title") !== label) {
          cell.setAttribute("data-title", label);
        }
        cell.classList.add("md3e-table-data-title-cell");
        rowHasDataTitle = true;
        tableHasDataTitle = true;
      }
      if (cell.querySelector(".cbi-button, .btn, button")) {
        cell.classList.add("md3e-table-action-cell");
      }
    });
    row.classList.toggle("md3e-table-data-title-row", rowHasDataTitle);
  }

  if (tableHasDataTitle) {
    table.classList.add("md3e-table-has-data-title");
  }
}

export function styleTonalSettingsTabs(view, sectionSelector, secondary = false) {
  for (const tabs of view.querySelectorAll(sectionSelector)) {
    tabs.classList.add("md3e-tonal-shell");
    if (secondary && tabs.previousElementSibling?.matches(".cbi-tabmenu")) {
      tabs.previousElementSibling.classList.add("md3e-secondary-tabs");
    }
    for (const panel of tabs.querySelectorAll(":scope > [data-tab]")) {
      if (panel.querySelector(":scope > .cbi-value > .cbi-value-field")) {
        panel.classList.add("md3e-tonal-settings");
      }
    }
  }
}

export function markTonalNativeSettings(view, page) {
  const selectors = {
    "admin-system-admin":
      ".cbi-map .cbi-section:has(> .cbi-section-node > .cbi-value)",
    "admin-system-admin-dropbear": "#cbi-dropbear-dropbear",
    "admin-system-admin-uhttpd":
      ".cbi-map .cbi-section:has(> .cbi-section-node > .cbi-value > .cbi-value-field)",
    "admin-system-attendedsysupgrade-configuration":
      ".cbi-section:is(#cbi-attendedsysupgrade-server, #cbi-attendedsysupgrade-client)",
  };
  const selector = selectors[page];
  if (!selector) return;
  view.querySelectorAll(selector).forEach((section) => {
    section.classList.add("md3e-tonal-settings");
  });
}

export function editorMapId(page) {
  if (/^admin-network-firewall(?:-|$)/.test(page)) return "cbi-firewall";
  return {
    "admin-network-network": "cbi-network",
    "admin-network-routes": "cbi-network",
    "admin-network-switch": "cbi-network",
    "admin-network-wireless": "cbi-wireless",
    "admin-network-dhcp": "cbi-dhcp",
    "admin-network-dns": "cbi-dhcp",
    "admin-system-mounts": "cbi-fstab",
    "admin-system-leds": "cbi-system",
  }[page];
}
