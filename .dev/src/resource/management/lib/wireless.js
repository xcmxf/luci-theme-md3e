import {
  getRowCells,
  nativeTableDataRows,
  precedingHeadingLabel,
  styleNativeTable,
  syncTableDataTitles,
} from "./tables.js";

export function structureWirelessInfoCell(cell) {
  if (!(cell instanceof HTMLElement)) return;
  if (cell.querySelector("a, button, input, select, textarea")) return;

  // Preserve LuCI native direct-child wrapper <div> (with its data-* attributes)
  // so LuCI poll handlers calling getAttribute() on the child <div> (e.g. Mesh rows)
  // never break.
  const firstEl = cell.firstElementChild;
  const container =
    cell.children.length === 1 &&
    firstEl instanceof HTMLElement &&
    firstEl.tagName === "DIV" &&
    !firstEl.classList.contains("md3e-wireless-card-title") &&
    !firstEl.classList.contains("md3e-wireless-card-badges")
      ? firstEl
      : cell;

  if (
    container.querySelector(
      ":scope > .md3e-wireless-spec-grid, :scope > .md3e-wireless-card-title, :scope > .md3e-wireless-card-badges, :scope > .md3e-wireless-card-note",
    )
  ) {
    return;
  }

  const badges = [];
  const segments = [];
  let current = null;
  let titleText = "";

  const pushSegment = (endedByInlineKey = false) => {
    if (!current) return;
    current.endedByInlineKey = endedByInlineKey;
    if (current.key !== null || current.raw.trim()) {
      segments.push(current);
    }
    current = null;
  };

  const ensureTextSegment = () => {
    if (!current) current = { key: null, raw: "", endedByInlineKey: false };
  };

  const walk = (node) => {
    if (node.nodeType === 3) {
      const text = node.textContent;
      if (!text) return;
      if (!current && !text.trim()) return;
      ensureTextSegment();
      current.raw += text;
      return;
    }
    if (node.nodeType !== 1) return;

    if (node.classList.contains("ifacebadge")) {
      badges.push(node);
      return;
    }
    if (node.tagName === "BR") {
      pushSegment(false);
      return;
    }
    if (node.tagName === "STRONG" || node.tagName === "B") {
      const rawKey = node.textContent;
      const text = rawKey.trim();
      if (!text) return;
      if (text.endsWith(":")) {
        pushSegment(true);
        current = {
          key: text.slice(0, -1).trim(),
          raw: "",
          endedByInlineKey: false,
          keyHadTrailingSpace: /:\s+$/.test(rawKey),
        };
        return;
      }
      if (!titleText && !current && node.closest("big")) {
        titleText = text;
        return;
      }
      if (!titleText && !current && !segments.length) {
        titleText = text;
        return;
      }
      ensureTextSegment();
      current.raw += text;
      return;
    }
    Array.from(node.childNodes).forEach(walk);
  };

  Array.from(container.childNodes).forEach(walk);
  pushSegment(false);

  const specs = [];
  const notes = [];
  for (const seg of segments) {
    if (seg.key !== null) {
      let value = seg.keyHadTrailingSpace ? seg.raw : seg.raw.replace(/^ /, "");
      if (seg.endedByInlineKey) {
        value = value.replace(/ \| $/, "");
      }
      if (value.trim()) specs.push({ key: seg.key, value });
      continue;
    }

    const joined = seg.raw.trim();
    if (!joined) continue;

    // Plain-text multi-spec lines (without <strong>) only split on " | " when
    // every piece is a valid Key: Value pair.
    const pipeParts = joined.includes(" | ") ? joined.split(" | ") : null;
    if (
      pipeParts &&
      pipeParts.length > 1 &&
      pipeParts.every((p) => /^([^:]{1,40}):\s*(.+)$/.test(p.trim()))
    ) {
      for (const p of pipeParts) {
        const m = p.trim().match(/^([^:]{1,40}):\s*(.+)$/);
        if (m) specs.push({ key: m[1].trim(), value: m[2].trim() });
      }
      continue;
    }

    const match = joined.match(/^([^:]{1,40}):\s*(.+)$/);
    if (match) {
      specs.push({ key: match[1].trim(), value: match[2].trim() });
    } else {
      notes.push(joined);
    }
  }

  // Extract SSID into card title when no hardware title was present.
  const remainingSpecs = [];
  for (const spec of specs) {
    if (!titleText && spec.key.toLowerCase() === "ssid") {
      titleText = spec.value;
    } else {
      remainingSpecs.push(spec);
    }
  }

  // Only replace DOM when we parsed structured specs, notes, title, or standalone badges.
  const hasContent =
    Boolean(titleText) ||
    badges.length > 0 ||
    remainingSpecs.length > 0 ||
    notes.length > 0;
  if (!hasContent) return;

  const fragment = document.createDocumentFragment();

  if (titleText) {
    fragment.appendChild(
      E("div", { class: "md3e-wireless-card-title" }, [titleText]),
    );
  }

  if (badges.length) {
    fragment.appendChild(
      E("div", { class: "md3e-wireless-card-badges" }, badges),
    );
  }

  for (const note of notes) {
    fragment.appendChild(
      E("p", { class: "md3e-wireless-card-note" }, [note]),
    );
  }

  if (remainingSpecs.length) {
    const dl = E("dl", { class: "md3e-wireless-spec-grid" });
    for (const { key, value } of remainingSpecs) {
      const lowerKey = key.toLowerCase();
      const isWide =
        lowerKey === "encryption" ||
        lowerKey === "加密" ||
        value.length > 28;
      dl.appendChild(
        E(
          "div",
          {
            class: isWide
              ? "md3e-wireless-spec-item is-wide"
              : "md3e-wireless-spec-item",
          },
          [E("dt", {}, [key]), E("dd", {}, [value])],
        ),
      );
    }
    fragment.appendChild(dl);
  }

  container.replaceChildren(fragment);
}

// Wireless Overview renders two native grids: the associated-station list and
// the radio table inside the Wireless Overview GridSection. Both keep their
// native markup and handlers; mobile stacking and wrapping are driven by these
// classes without forcing horizontal scroll.
export function styleWireless(view) {
  const stations = view.querySelector("#wifi_assoclist_table");
  if (stations) {
    stations.closest(".cbi-section")?.classList.add("md3e-tonal-data");
    styleNativeTable(
      stations,
      precedingHeadingLabel(stations) || _("Associated Stations"),
    );
    stations.classList.add("md3e-wireless-stations-table");
    syncTableDataTitles(stations);
  }

  const radio = view.querySelector(
    "#cbi-wireless-wifi-device > :is(table, .table), #cbi-wireless-wifi-device > .md3e-data-scroll > :is(table, .table)",
  );
  if (radio) {
    radio.closest(".cbi-section")?.classList.add("md3e-tonal-data");
    styleNativeTable(
      radio,
      radio.closest(".cbi-section")?.querySelector("h3")?.textContent.trim() ||
        _("Wireless Overview"),
    );
    delete radio.parentElement.dataset.layout;
    radio.classList.add("md3e-wireless-device-table");

    for (const row of nativeTableDataRows(radio)) {
      row.classList.add("md3e-wireless-device-row");
      const hasIfaceAction = Boolean(
        row.querySelector(".cbi-button-edit, .cbi-button-remove"),
      );
      const hasRadioAction = Boolean(
        row.querySelector(".cbi-button-add") ||
          Array.from(row.querySelectorAll("button, .btn")).some((btn) =>
            /^(scan|add)$/i.test(btn.textContent.trim()),
          ),
      );
      const isIfaceRow =
        hasIfaceAction ||
        (!hasRadioAction && Boolean(row.querySelector(".ifacebadge")));
      row.classList.toggle("md3e-wireless-radio-row", !isIfaceRow);
      row.classList.toggle("md3e-wireless-iface-row", isIfaceRow);
      const cells = getRowCells(row);
      cells.forEach((cell, index) => {
        const isActionCell =
          cell.classList.contains("cbi-section-actions") ||
          (index === cells.length - 1 &&
            Boolean(cell.querySelector(".cbi-button, .btn, button")));
        if (isActionCell) {
          cell.classList.add("md3e-wireless-actions-cell");
        } else if (index === 0) {
          cell.classList.add("md3e-wireless-badge-cell");
        } else {
          cell.classList.add("md3e-wireless-info-cell");
          structureWirelessInfoCell(cell);
        }
      });
    }
  }
}

export function styleChannelAnalysis(view) {
  for (const graph of view.querySelectorAll(
    "[data-tab-title] > #channel_graph",
  )) {
    const tab = graph.parentElement;
    const table = tab.querySelector(
      ":scope > table.table, :scope > .md3e-data-scroll > table.table",
    );
    if (!table) continue;
    tab.classList.add("md3e-data-group");
    styleNativeTable(table, tab.dataset.tabTitle || _("Channel Analysis"));
  }
}
