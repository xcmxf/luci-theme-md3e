import {
  precedingHeadingLabel,
  styleCbiDataTables,
  styleNativeTable,
} from "./tables.js";

const statusSelector = '[data-name="_ifacestat"] > div';

export function getInterfaceActions() {
  return [
    {
      selector: ".reconnect",
      title: _("Restart interface %s?"),
      message: _(
        "Restarting this interface may temporarily interrupt its connections.",
      ),
    },
    // LuCI checks the inbound interface and confirms a potential disconnect.
    { selector: ".down", danger: true },
    {
      selector: ".cbi-button-remove",
      danger: true,
      title: _("Delete interface %s?"),
      message: _(
        "This removes the interface from the pending configuration. Use Save & Apply to apply the removal.",
      ),
    },
  ];
}

export function styleNetworkTables(view) {
  view.querySelector("#cbi-network-interface")?.classList.add("md3e-tonal-data");
  view.querySelector("#cbi-network-device")?.classList.add("md3e-tonal-data");
  view.querySelector("#cbi-network-globals")?.classList.add("md3e-tonal-settings");
  styleCbiDataTables(view, "#cbi-network-device", _("Devices"));
}

export function styleSwitch(view) {
  view.querySelector("#cbi-network-switch_vlan")?.classList.add("md3e-tonal-data");
  for (const section of view.querySelectorAll(
    "#cbi-network > .cbi-section:not(#cbi-network-switch_vlan)",
  )) {
    if (
      section.querySelector(
        ":scope > .cbi-section-node > .cbi-value > .cbi-value-field",
      )
    ) {
      section.classList.add("md3e-tonal-settings");
    }
  }
  styleCbiDataTables(view, "#cbi-network-switch_vlan", _("Switch"));
}

export function styleDhcpLeases(view) {
  const leases = view.querySelector("#cbi-dhcp-__leases__ > .cbi-section-node");
  leases?.classList.add("md3e-tonal-shell");

  const staticGrid = leases?.querySelector("#cbi-dhcp-host");
  const staticGroup = staticGrid?.closest(".cbi-value");
  if (staticGroup) {
    staticGroup.classList.add("md3e-tonal-data");
    if (!staticGroup.querySelector(":scope > h3")) {
      staticGroup.prepend(E("h3", {}, _("Static Leases")));
    }

    const help = staticGrid.querySelector(":scope > .cbi-section-descr");
    if (help?.textContent.trim() && !help.querySelector(":scope > details")) {
      help.append(
        E("details", { class: "md3e-data-help" }, [
          E("summary", {}, _("Help")),
          ...help.childNodes,
        ]),
      );
    }
  }

  const leaseTables = [
    ["#lease_status_table", _("Active DHCPv4 Leases")],
    ["#lease6_status_table", _("Active DHCPv6 Leases")],
    ["#cbi-dhcp-host > table, #cbi-dhcp-host > .md3e-data-scroll > table", null],
  ];

  for (const [selector, headingFallback] of leaseTables) {
    const table = view.querySelector(selector);
    if (!table) continue;

    // The lease tables carry a visible <h4>; the static grid has none, so it
    // keeps the localized fallback chain.
    const holder = table.closest(".cbi-value, .cbi-section");
    if (headingFallback) holder?.classList.add("md3e-tonal-data");
    const label =
      (headingFallback && precedingHeadingLabel(table)) ||
      holder
        ?.querySelector(".cbi-value-title, .cbi-title > h3")
        ?.textContent.trim() ||
      headingFallback ||
      _("Static Leases");
    styleNativeTable(table, label);
  }
}

export function styleDnsRecords(view) {
  const dnsRecordTables = [
    ["cbi-dhcp-domain", _("Hostnames")],
    ["cbi-dhcp-srvhost", _("SRV records")],
    ["cbi-dhcp-mxhost", _("MX records")],
    ["cbi-dhcp-cname", _("CNAME records")],
    ["cbi-dhcp-dnsrr", _("Additional DNS records")],
    ["cbi-dhcp-ipset", _("IP sets")],
  ];

  const records = view.querySelector("#cbi-dhcp-__dnsrecords__");
  records?.closest(".cbi-value")?.classList.add("md3e-tonal-shell");
  records
    ?.querySelector(":scope > .cbi-tabmenu")
    ?.classList.add("md3e-secondary-tabs");
  records
    ?.querySelector(":scope > .cbi-section-node-tabbed")
    ?.classList.add("md3e-tonal-shell");

  for (const [id, fallback] of dnsRecordTables) {
    const grid = view.querySelector(`#${id}`);
    if (!grid) continue;
    const table = grid.matches("table")
      ? grid
      : grid.querySelector(
          ":scope > table, :scope > .md3e-data-scroll > table, table.cbi-section-table",
        );
    if (!table) continue;

    // The DNS grids keep their own headings and row actions; only the scroll
    // region and the empty state are added around the native table.
    const holder = grid.closest(".cbi-value, .cbi-section") || grid;
    holder.classList.add("md3e-tonal-data");
    if (holder.parentElement?.matches(".cbi-value")) {
      holder.parentElement.classList.add("md3e-tonal-shell");
    }
    const label =
      grid
        .querySelector(":scope > h3, :scope > h4, :scope > .cbi-section-title")
        ?.textContent.trim() ||
      holder
        .querySelector(".cbi-value-title, .cbi-title > h3")
        ?.textContent.trim() ||
      fallback;
    styleNativeTable(table, label);
  }
}

export function styleStaticRoutes(view) {
  const sections =
    ":is(#cbi-network-route, #cbi-network-route6, #cbi-network-rule, #cbi-network-rule6)";
  view
    .querySelectorAll(sections)
    .forEach((section) => section.classList.add("md3e-tonal-data"));
  styleCbiDataTables(view, sections, _("Static Routes"));
}

export function styleDhcpServiceTables(view) {
  const sections = [
    ["relay", _("Relay")],
    ["tag", _("Match Tags")],
    ["match", _("Set Tags")],
    ["vendorclass", _("VC")],
    ["userclass", _("UC")],
    ["boot", _("PXE/TFTP")],
    ["boot6", _("PXE over IPv6")],
  ];
  for (const [name, label] of sections) {
    const selector = `#cbi-dhcp-${name}`;
    const section = view.querySelector(selector);
    if (!section) continue;

    section.classList.add("md3e-dhcp-service-table");
    const group = section.closest(".cbi-value") || section;
    group.classList.add(
      group.closest(".md3e-tonal-settings")
        ? "md3e-tonal-shell"
        : "md3e-tonal-data",
    );
    styleCbiDataTables(view, selector, label);
  }
}

export function updateInterfaceSummary(row) {
  const heading = row.querySelector(".ifacebox-head");
  const status = row.querySelector(statusSelector);
  if (!heading || !status) return;

  row.classList.add("md3e-interface-row");
  heading
    .closest('[data-name="_ifacebox"]')
    ?.classList.add("md3e-interface-cell");
  status.parentElement?.classList.add("md3e-interface-status-cell");
  row
    .querySelector(".cbi-section-actions")
    ?.classList.add("md3e-interface-actions-cell");

  let summary = heading.querySelector(".md3e-iface-summary");
  if (!summary) {
    summary = E("div", { class: "md3e-iface-summary" }, [
      E("span", { class: "md3e-iface-badge" }),
      E("span", { class: "md3e-iface-addresses" }),
    ]);
    heading.append(summary);
  }

  const values = new Map();
  for (const line of status.querySelectorAll(":scope > .nowrap")) {
    const label = line.firstElementChild;
    if (!label?.matches("strong, b")) continue;
    const key = label.textContent.trim().replace(/:$/, "");
    const value = line.textContent.slice(label.textContent.length).trim();
    if (!values.has(key)) values.set(key, []);
    values.get(key).push(value);
    if (key === _("IPv4") || key === _("IPv6")) {
      line.classList.add("md3e-iface-duplicate-address");
    }
  }

  let state = _("Status unavailable");
  let active = false;
  if (status.hasAttribute("reconnect")) state = _("Starting…");
  else if (status.hasAttribute("disconnect")) state = _("Stopping…");
  else if (values.get(_("Information"))?.includes(_("Interface disabled")))
    state = _("Disabled");
  else if (values.has(_("Protocol"))) {
    if (status.querySelector("a")) state = _("Pending changes");
    else {
      active = values.has(_("Uptime"));
      state = active ? _("Up") : _("Down");
    }
  }

  const addresses = [
    ...(values.get(_("IPv4")) || []),
    ...(values.get(_("IPv6")) || []),
  ].join(" · ");
  const [badge, ip] = summary.children;
  if (badge.textContent !== state) badge.textContent = state;
  badge.classList.toggle("is-up", active);
  if (ip.textContent !== addresses) ip.textContent = addresses;
}

// Network -> Diagnostics renders bare inputs in a native table cell, each
// followed by a span.diag-action holding the command button. The upstream
// handlers read `ev.currentTarget.parentNode.previousSibling.value`, so the
// label goes before the input and never between it and the action span.
function getDiagnosticsMaps() {
  return {
    targets: new Map([
      ["ping", _("Ping target")],
      ["traceroute", _("Traceroute target")],
      ["nslookup", _("DNS lookup target")],
      ["arp-scan", _("ARP device")],
      ["command-output", _("Command output")],
    ]),
    buttons: new Map([
      [_("Ping"), "ping"],
      [_("Traceroute"), "traceroute"],
      [_("Nslookup"), "nslookup"],
      [_("Arp-scan"), "arp-scan"],
    ]),
  };
}

function diagnosticsCommand(action, maps) {
  const choice = action.querySelector("li[data-value]");
  if (choice) {
    return maps.targets.has(choice.dataset.value) ? choice.dataset.value : "";
  }
  const button = action.querySelector(":scope > .cbi-button");
  return maps.buttons.get(button?.textContent.trim()) || "";
}

function labelDiagnosticsField(field, command, maps) {
  if (
    field.labels?.length ||
    field.getAttribute("aria-label")?.trim() ||
    field.getAttribute("aria-labelledby")?.trim()
  ) {
    return;
  }
  if (!field.id) {
    const base = `md3e-diag-${command}`;
    let id = base;
    for (let index = 2; document.getElementById(id); index++) {
      id = `${base}-${index}`;
    }
    field.id = id;
  }
  field.before(
    E("label", { class: "md3e-diag-label", for: field.id }, [
      maps.targets.get(command),
    ]),
  );
}

export function styleDiagnostics(view) {
  const map = view.querySelector(".cbi-map");
  if (!map) return;

  const maps = getDiagnosticsMaps();
  for (const action of map.querySelectorAll("span.diag-action")) {
    const field = action.previousElementSibling;
    if (!field?.matches("input[type=text], select")) continue;
    const command = diagnosticsCommand(action, maps);
    if (command) labelDiagnosticsField(field, command, maps);
  }

  const output = map.querySelector("#command-output > textarea");
  if (output) {
    output.closest(".cbi-section")?.classList.add("md3e-tonal-data");
    labelDiagnosticsField(output, "command-output", maps);
  }
}
