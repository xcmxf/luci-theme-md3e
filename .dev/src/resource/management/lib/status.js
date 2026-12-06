import { styleDataTable } from "./tables.js";

function getHorizontalScrollHint() {
  const fallback = "Scroll horizontally to see all columns";
  const localized = _(fallback);
  if (localized !== fallback) return localized;
  const lang = (
    document.documentElement.lang ||
    L?.env?.lang ||
    ""
  ).toLowerCase();
  if (lang.startsWith("zh")) {
    return /zh[-_](?:tw|hk|mo|hant)/.test(lang)
      ? "左右滑動查看完整列"
      : "左右滑动查看完整列";
  }
  return localized;
}

export function styleRoutingTable(table, label) {
  const headers = Array.from(table.rows[0]?.cells ?? []);
  const labels = headers.map((header) => header.textContent.trim());
  const layout = labels.includes(_("Target"))
    ? "wide"
    : labels.includes(_("MAC address"))
      ? "medium"
      : "fluid";
  const scroll = styleDataTable(table, label, layout);
  // Empty tables have no horizontal content to explore with the keyboard.
  scroll.tabIndex = table.classList.contains("md3e-table-empty") ? -1 : 0;
  const address = [
    _("IP address"),
    _("MAC address"),
    _("Target"),
    _("Gateway"),
    _("Source"),
  ];
  const numeric = [_("Metric"), _("Priority")];
  headers.forEach((header, index) => {
    if (!header.matches("th")) return;
    const headerLabel = labels[index];
    const kind = address.includes(headerLabel)
      ? "address"
      : numeric.includes(headerLabel)
        ? "number"
        : null;
    if (kind) {
      for (const row of table.rows) {
        const cell = row.cells[index];
        if (cell && !row.classList.contains("placeholder")) {
          cell.dataset.md3eColumn = kind;
        }
      }
    }

    if (!header.hasAttribute("data-sortable-row")) return;
    header.tabIndex = 0;
    const order = header.dataset.sortDirection;
    if (order) {
      header.setAttribute(
        "aria-sort",
        order === "asc" ? "ascending" : "descending",
      );
    } else {
      header.removeAttribute("aria-sort");
    }
  });
}

export function styleRoutingTables(view) {
  const title = view.querySelector(":scope > h2:first-child");
  if (title?.textContent.trim() === _("Routing")) {
    title.classList.add("md3e-routing-copy");
    title.hidden = true;
    const intro = title.nextElementSibling;
    if (
      intro?.matches("p") &&
      intro.textContent.trim() ===
        _("The following rules are currently active on this system.")
    ) {
      intro.classList.add("md3e-routing-copy");
      intro.hidden = true;
    }
  }

  for (const panel of view.querySelectorAll(
    ":scope > div > :is([data-tab=ipv4routing], [data-tab=ipv6routing])",
  )) {
    panel.classList.add("md3e-routing-panel");
    for (const heading of panel.querySelectorAll(":scope > h3")) {
      const table = heading.nextElementSibling;
      if (!table?.matches("table")) continue;

      const group = E("section", {
        class: "cbi-section md3e-parameter-group md3e-data-group",
      });
      heading.before(group);
      heading.setAttribute("aria-level", "2");
      group.append(
        E("div", { class: "cbi-title" }, heading),
        table,
        E("p", { class: "md3e-data-scroll-hint" }, getHorizontalScrollHint()),
      );
    }

    for (const group of panel.querySelectorAll(":scope > .md3e-data-group")) {
      const table = group.querySelector(
        ":scope > table, :scope > .md3e-data-scroll > table",
      );
      const heading = group.querySelector(":scope > .cbi-title > h3");
      if (table && heading) styleRoutingTable(table, heading.textContent.trim());
    }
  }

  const tabs = view.querySelector(":scope > .cbi-tabmenu");
  if (!tabs) return;
  tabs.classList.add("md3e-routing-tabs");
  tabs.setAttribute("role", "tablist");
  tabs.setAttribute("aria-label", _("Routing"));
  for (const item of tabs.querySelectorAll(":scope > li[data-tab]")) {
    const tab = item.firstElementChild;
    const panel = view.querySelector(
      `:scope > div > .md3e-routing-panel[data-tab="${CSS.escape(item.dataset.tab)}"]`,
    );
    if (!tab?.matches("a") || !panel) continue;
    const id = `md3e-${item.dataset.tab}`;
    const selected = panel.dataset.tabActive === "true";
    item.setAttribute("role", "presentation");
    tab.id = `${id}-tab`;
    tab.setAttribute("role", "tab");
    tab.setAttribute("aria-controls", id);
    tab.setAttribute("aria-selected", selected);
    tab.tabIndex = selected ? 0 : -1;
    panel.id = id;
    panel.setAttribute("role", "tabpanel");
    panel.setAttribute("aria-labelledby", tab.id);
  }
}

export function handleRoutingKeys(event) {
  const target = event.target;
  if (
    target.matches(".md3e-data-scroll th[data-sortable-row]") &&
    ["Enter", " "].includes(event.key)
  ) {
    event.preventDefault();
    target.click();
    return;
  }
  if (!target.matches(".md3e-routing-tabs [role=tab]")) return;
  const tabs = Array.from(
    target.closest("[role=tablist]").querySelectorAll("[role=tab]"),
  );
  const index = tabs.indexOf(target);
  const rtl = getComputedStyle(target).direction === "rtl";
  const offsets = { ArrowLeft: rtl ? 1 : -1, ArrowRight: rtl ? -1 : 1 };
  const next =
    event.key === "Home"
      ? tabs[0]
      : event.key === "End"
        ? tabs.at(-1)
        : offsets[event.key]
          ? tabs[(index + offsets[event.key] + tabs.length) % tabs.length]
          : event.key === " "
            ? target
            : null;
  if (!next) return;
  event.preventDefault();
  next.click();
  next.focus();
}

export function styleRealtime(view) {
  const title = view.querySelector("h2");
  if (title) {
    title.classList.add("md3e-view-copy");
    title.hidden = true;
  }
  const descr = view.querySelector(".cbi-map-descr");
  if (descr) {
    descr.classList.add("md3e-view-copy");
    descr.hidden = true;
  }

  const toolbar = view.querySelector("#settings-row");
  if (toolbar && !toolbar.classList.contains("md3e-realtime-toolbar")) {
    toolbar.classList.add("md3e-realtime-toolbar");
  }

  for (const plot of view.querySelectorAll(".cbi-section > div:has(> svg)")) {
    plot.classList.add("md3e-realtime-plot");
    plot.parentElement.classList.add("md3e-realtime-panel");
  }

  const connTable = view.querySelector("table#connections");
  if (connTable) {
    const group = connTable.closest(".cbi-section-node");
    group?.classList.add("md3e-data-group", "md3e-realtime-connections");
    styleDataTable(connTable, _("Active connections"), "wide");
  }

  const page = document.body.dataset.page || "";
  const isLoad = page === "admin-status-realtime-load";
  const isBw = page === "admin-status-realtime-bandwidth";
  const isConn = page === "admin-status-realtime-connections";
  const isWireless = page === "admin-status-realtime-wireless";

  const firstColTitle = isLoad
    ? _("Interval")
    : isBw
      ? _("Direction")
      : isConn
        ? _("Protocol")
        : _("Metric");

  for (const table of view.querySelectorAll(
    ".cbi-section > table.table:not(#connections)",
  )) {
    if (table.classList.contains("md3e-stats-matrix")) continue;

    const rows = Array.from(table.rows);
    if (!rows.length || !rows.every((r) => r.cells.length === 6)) continue;

    table.classList.add("md3e-stats-matrix");

    const thead = E("thead", {}, [
      E("tr", { class: "tr table-titles" }, [
        E("th", { class: "th md3e-stats-header-label", scope: "col" }, [
          firstColTitle,
        ]),
        E("th", { class: "th md3e-stats-header-val", scope: "col" }, [
          _("Current"),
        ]),
        E("th", { class: "th md3e-stats-header-val", scope: "col" }, [
          _("Average"),
        ]),
        E("th", { class: "th md3e-stats-header-val", scope: "col" }, [
          _("Peak"),
        ]),
      ]),
    ]);

    rows.forEach((row, rowIndex) => {
      const labelCell = row.cells[0];
      const curCell = row.cells[1];
      const avgLabelCell = row.cells[2];
      const avgCell = row.cells[3];
      const peakLabelCell = row.cells[4];
      const peakCell = row.cells[5];

      labelCell.classList.add("md3e-stats-cell-label");
      const strong = labelCell.querySelector("strong");
      if (strong) {
        let lineKey = "";
        if (isLoad) {
          lineKey =
            rowIndex === 0 ? "load01" : rowIndex === 1 ? "load05" : "load15";
        } else if (isBw) {
          lineKey = rowIndex === 0 ? "rx" : "tx";
        } else if (isConn) {
          lineKey = rowIndex === 0 ? "udp" : rowIndex === 1 ? "tcp" : "other";
        } else if (isWireless) {
          lineKey = curCell.id.match(/^(rssi|noise|rate)_bw_cur$/)?.[1] || "";
        }

        const rawText = strong.textContent.trim().replace(/:\s*$/, "");
        strong.remove();

        let cleanText = rawText;
        if (isLoad) {
          if (/^1\s*Minute(\s*Load)?$/i.test(rawText)) {
            cleanText = _("1 Minute");
          } else if (/^5\s*Minute(s)?(\s*Load)?$/i.test(rawText)) {
            cleanText = _("5 Minutes");
          } else if (/^15\s*Minute(s)?(\s*Load)?$/i.test(rawText)) {
            cleanText = _("15 Minutes");
          } else {
            cleanText = rawText.replace(/\s*Load$/i, "");
          }
        }

        const marker = E("span", {
          class: `md3e-stats-legend-marker md3e-marker-${lineKey}`,
        });
        const labelText = E("span", { class: "md3e-stats-label-text" }, [
          cleanText,
        ]);
        labelCell.append(marker, labelText);
      }

      curCell.classList.add("md3e-stats-cell-val", "md3e-stats-cur");
      curCell.setAttribute("data-label", _("Current"));

      avgCell.classList.add("md3e-stats-cell-val", "md3e-stats-avg");
      avgCell.setAttribute("data-label", _("Average"));

      peakCell.classList.add("md3e-stats-cell-val", "md3e-stats-peak");
      peakCell.setAttribute("data-label", _("Peak"));

      avgLabelCell.remove();
      peakLabelCell.remove();
    });

    table.prepend(thead);
  }
}

export function styleLog(content) {
  if (!content) return;
  content.classList.add("md3e-log-panel");
  const title = content.parentElement?.querySelector(":scope > h2");
  if (title) {
    title.classList.add("md3e-view-copy");
    title.hidden = true;
  }
  const descr = content.querySelector(".cbi-section-descr");
  if (descr && !descr.textContent.trim()) {
    descr.remove();
  }
  if (content.dataset.md3eLogFilters) return;
  const specs = [
    [
      "logFacilitySelect",
      "invertLogFacilitySearch",
      _("Invert facility filter"),
    ],
    [
      "logSeveritySelect",
      "invertLogSeveritySearch",
      _("Invert severity filter"),
    ],
    ["logTextFilter", "invertLogTextSearch", _("Invert text filter")],
    ["logMaxRows"],
  ];
  const controls = specs.map(([id, invertId, invertName]) => ({
    input: content.querySelector("#" + id),
    label: content.querySelector('label[for="' + id + '"]'),
    invert: invertId && content.querySelector("#" + invertId),
    invertLabel:
      invertId && content.querySelector('label[for="' + invertId + '"]'),
    invertName,
  }));
  if (controls.some(({ input, label }) => !input || !label)) return;
  content.dataset.md3eLogFilters = "true";

  const fields = [];
  const rowsToClean = new Set();
  for (const { input, label, invert, invertLabel, invertName } of controls) {
    rowsToClean.add(label.parentElement);
    if (input && !input.placeholder && input.id === "logMaxRows") {
      input.placeholder = "1000";
    }
    const labelRow = E("div", { class: "md3e-log-label-row" }, [label]);
    if (invert) {
      invert.setAttribute("aria-label", invertName);
      const invertText = invertLabel?.textContent.trim() || _("Not");
      const invertWrap = E(
        "label",
        { class: "md3e-log-invert", for: invert.id },
        [invert, E("span", { class: "md3e-log-invert-text" }, [invertText])],
      );
      labelRow.append(invertWrap);
    }
    const field = E("div", { class: "md3e-log-field" }, [labelRow, input]);
    fields.push(field);
  }

  const toolbar = E("div", { class: "md3e-log-toolbar" }, fields);
  const firstRow = Array.from(rowsToClean)[0];
  if (firstRow) {
    firstRow.before(toolbar);
    rowsToClean.forEach((r) => r.remove());
  }

  content
    .querySelector("#scrollDownButton")
    ?.parentElement.classList.add("md3e-log-jump");
  content
    .querySelector("#scrollUpButton")
    ?.parentElement.classList.add("md3e-log-jump");
}

export function styleDmesg(content) {
  if (!content) return;
  content.classList.add("md3e-log-panel");
  const title = content.parentElement?.querySelector(":scope > h2");
  if (title) {
    title.classList.add("md3e-view-copy");
    title.hidden = true;
  }
  if (content.dataset.md3eLogFilters) return;
  const timeRow = content.querySelector("#logFromTime")?.parentElement;
  const sevRow = content.querySelector("#logSeveritySelect")?.parentElement;
  const sortRow = content.querySelector("#invertAscendingSort")?.parentElement;
  const textRow = content.querySelector("#logTextFilter")?.parentElement;

  if (!timeRow || !sevRow || !sortRow || !textRow) return;
  content.dataset.md3eLogFilters = "true";

  const invertRange = timeRow.querySelector("#invertLogRangeTime");
  const fromInput = timeRow.querySelector("#logFromTime");
  const toInput = timeRow.querySelector("#logToTime");
  toInput?.setAttribute("aria-label", _("To"));
  fromInput?.setAttribute("aria-label", _("From"));

  const getFilterLabel = (row, invertId, fallback) => {
    const label = Array.from(row.querySelectorAll("label")).find((el) => {
      if (el.getAttribute("for") === invertId) return false;
      if (el.querySelector(`#${invertId}`)) return false;
      const txt = el.textContent.trim();
      return txt && txt !== _("Not") && txt !== "Not";
    });
    return label?.textContent.trim() || fallback;
  };

  const nativeTimeLabel = getFilterLabel(
    timeRow,
    "invertLogRangeTime",
    _("Time range (seconds):"),
  );
  const timeLabelRow = E("div", { class: "md3e-log-label-row" }, [
    E("label", { for: "logFromTime" }, [nativeTimeLabel]),
  ]);
  if (invertRange) {
    invertRange.setAttribute("aria-label", _("Invert time range"));
    timeLabelRow.append(
      E("label", { class: "md3e-log-invert", for: "invertLogRangeTime" }, [
        invertRange,
        E("span", { class: "md3e-log-invert-text" }, [_("Not")]),
      ]),
    );
  }
  const timeInputs = E("div", { class: "md3e-log-range-inputs" }, [
    fromInput,
    E("span", { class: "md3e-log-range-sep" }, [_("to")]),
    toInput,
  ]);
  const timeField = E("div", { class: "md3e-log-field md3e-log-field-range" }, [
    timeLabelRow,
    timeInputs,
  ]);

  const invertSev = sevRow.querySelector("#invertSeverity");
  const sevSelect = sevRow.querySelector("#logSeveritySelect");
  const nativeSevLabel = getFilterLabel(
    sevRow,
    "invertSeverity",
    _("Severity:"),
  );
  const sevLabelRow = E("div", { class: "md3e-log-label-row" }, [
    E("label", { for: "logSeveritySelect" }, [nativeSevLabel]),
  ]);
  if (invertSev) {
    invertSev.setAttribute("aria-label", _("Invert severity filter"));
    sevLabelRow.append(
      E("label", { class: "md3e-log-invert", for: "invertSeverity" }, [
        invertSev,
        E("span", { class: "md3e-log-invert-text" }, [_("Not")]),
      ]),
    );
  }
  const sevField = E("div", { class: "md3e-log-field" }, [
    sevLabelRow,
    sevSelect,
  ]);

  const invertText = textRow.querySelector("#invertLogTextSearch");
  const textInput = textRow.querySelector("#logTextFilter");
  const nativeTextLabel = getFilterLabel(
    textRow,
    "invertLogTextSearch",
    _("Search text:"),
  );
  const textLabelRow = E("div", { class: "md3e-log-label-row" }, [
    E("label", { for: "logTextFilter" }, [nativeTextLabel]),
  ]);
  if (invertText) {
    invertText.setAttribute("aria-label", _("Invert text filter"));
    textLabelRow.append(
      E("label", { class: "md3e-log-invert", for: "invertLogTextSearch" }, [
        invertText,
        E("span", { class: "md3e-log-invert-text" }, [_("Not")]),
      ]),
    );
  }
  const textField = E("div", { class: "md3e-log-field" }, [
    textLabelRow,
    textInput,
  ]);

  const invertSort = sortRow.querySelector("#invertAscendingSort");
  const nativeSortLabel =
    sortRow
      .querySelector("label:not([for='invertAscendingSort'])")
      ?.textContent.trim() || _("Order:");
  const nativeSortText =
    sortRow
      .querySelector("label[for='invertAscendingSort']")
      ?.textContent.trim() || _("Reverse sort");
  const sortLabelRow = E("div", { class: "md3e-log-label-row" }, [
    E("label", { for: "invertAscendingSort" }, [nativeSortLabel]),
  ]);
  const sortToggleWrap = E(
    "label",
    { class: "md3e-log-toggle-field", for: "invertAscendingSort" },
    [invertSort, E("span", {}, [nativeSortText])],
  );
  const sortField = E("div", { class: "md3e-log-field md3e-log-field-toggle" }, [
    sortLabelRow,
    sortToggleWrap,
  ]);

  const filterGrid = E(
    "div",
    { class: "md3e-log-toolbar md3e-log-toolbar-dmesg" },
    [timeField, sevField, textField, sortField],
  );

  timeRow.replaceWith(filterGrid);
  sevRow.remove();
  sortRow.remove();
  textRow.remove();

  content
    .querySelector("#scrollDownButton")
    ?.parentElement.classList.add("md3e-log-jump");
  content
    .querySelector("#scrollUpButton")
    ?.parentElement.classList.add("md3e-log-jump");
}
