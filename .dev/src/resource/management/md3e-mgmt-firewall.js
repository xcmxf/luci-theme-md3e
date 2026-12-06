// @luci-require baseclass
// @luci-require ui
// @luci-require md3e.menu-md3e-v2 as theme

import {
  getFirewallActions,
  styleFirewallCustom,
  styleFirewallGrids,
} from "./lib/firewall.js";
import { nativeEditorMethods, rowMenuMethods } from "./lib/menus.js";
import { observeManagementView } from "./lib/runtime.js";
import { editorMapId, markTonalNativeSettings } from "./lib/tables.js";

export default baseclass.extend({
  __init__() {
    const view = document.getElementById("view");
    if (!view) return;

    const initialPage = document.body.dataset.page || "";
    this.actions = getFirewallActions();
    if (HTMLElement.prototype.showPopover && L.hasViewPermission() !== false) {
      this.buildMenu();
    }
    if (editorMapId(initialPage)) this.styleNativeEditor();

    const refresh = () => {
      const page = document.body.dataset.page || "";
      markTonalNativeSettings(view, page);
      if (this.current && !this.current.trigger.isConnected) {
        this.menu?.hidePopover();
      }

      this.actions = getFirewallActions();
      if (
        !this.menu &&
        HTMLElement.prototype.showPopover &&
        L.hasViewPermission() !== false
      ) {
        this.buildMenu();
      }

      const root = view.querySelector("#cbi-firewall");
      root
        ?.querySelectorAll(".cbi-section-table-row[data-sid]")
        .forEach((row) => {
          if (this.menu) this.addMenuTrigger(row);
        });

      if (page === "admin-network-firewall-custom") {
        styleFirewallCustom(view);
      } else {
        if (page === "admin-network-firewall-zones") {
          view
            .querySelectorAll(
              "#cbi-firewall > .cbi-section:has(> .cbi-section-node > .cbi-value)",
            )
            .forEach((section) => section.classList.add("md3e-tonal-settings"));
        }
        styleFirewallGrids(view);
      }

      if (this.current) this.updateMenu();
    };

    observeManagementView(view, "_md3eFirewallRefreshFrame", refresh);
  },

  ...rowMenuMethods,
  ...nativeEditorMethods,
});
