// @luci-require baseclass
// @luci-require ui
// @luci-require md3e.menu-md3e-v2 as theme

import { nativeEditorMethods, rowMenuMethods } from "./lib/menus.js";
import {
  getInterfaceActions,
  styleDhcpLeases,
  styleDhcpServiceTables,
  styleDiagnostics,
  styleDnsRecords,
  styleNetworkTables,
  styleStaticRoutes,
  styleSwitch,
  updateInterfaceSummary,
} from "./lib/network.js";
import { observeManagementView } from "./lib/runtime.js";
import {
  editorMapId,
  markTonalNativeSettings,
  styleTonalSettingsTabs,
} from "./lib/tables.js";
import { styleWireless } from "./lib/wireless.js";

export default baseclass.extend({
  __init__() {
    const view = document.getElementById("view");
    if (!view) return;

    const initialPage = document.body.dataset.page || "";
    if (initialPage === "admin-network-network") {
      this.actions = getInterfaceActions();
      if (HTMLElement.prototype.showPopover && L.hasViewPermission() !== false) {
        this.buildMenu();
      }
    }
    if (editorMapId(initialPage)) this.styleNativeEditor();

    const refresh = () => {
      const page = document.body.dataset.page || "";
      markTonalNativeSettings(view, page);
      if (this.current && !this.current.trigger.isConnected) {
        this.menu?.hidePopover();
      }

      if (page === "admin-network-network") {
        this.actions = getInterfaceActions();
        if (
          !this.menu &&
          HTMLElement.prototype.showPopover &&
          L.hasViewPermission() !== false
        ) {
          this.buildMenu();
        }
        styleNetworkTables(view);
        const root = view.querySelector("#cbi-network-interface");
        root
          ?.querySelectorAll(".cbi-section-table-row[data-sid]")
          .forEach((row) => {
            this.updateSummary(row);
            if (this.menu) this.addMenuTrigger(row);
          });
      } else if (page === "admin-network-dhcp") {
        styleDhcpLeases(view);
        styleTonalSettingsTabs(
          view,
          ":is(#cbi-dhcp-dnsmasq, #cbi-dhcp-odhcpd) > .cbi-section-node-tabbed",
          true,
        );
        styleDhcpServiceTables(view);
      } else if (page === "admin-network-dns") {
        styleDnsRecords(view);
        styleTonalSettingsTabs(
          view,
          "#cbi-dhcp-dnsmasq > .cbi-section-node-tabbed",
        );
      } else if (page === "admin-network-routes") {
        styleStaticRoutes(view);
      } else if (page === "admin-network-switch") {
        styleSwitch(view);
      } else if (page === "admin-network-wireless") {
        styleWireless(view);
      } else if (page === "admin-network-diagnostics") {
        styleDiagnostics(view);
      }

      if (this.current) this.updateMenu();
    };

    observeManagementView(view, "_md3eNetworkRefreshFrame", refresh);
  },

  updateSummary: updateInterfaceSummary,
  ...rowMenuMethods,
  ...nativeEditorMethods,
});
