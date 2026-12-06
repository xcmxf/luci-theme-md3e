// @luci-require baseclass
// @luci-require md3e.menu-md3e-v2 as theme

import { styleLegacyIptables, styleNftables } from "./lib/firewall.js";
import { observeManagementView } from "./lib/runtime.js";
import {
  handleRoutingKeys,
  styleDmesg,
  styleLog,
  styleRealtime,
  styleRoutingTables,
} from "./lib/status.js";
import { markTonalNativeSettings } from "./lib/tables.js";
import { styleChannelAnalysis } from "./lib/wireless.js";

export default baseclass.extend({
  __init__() {
    const view = document.getElementById("view");
    if (!view) return;

    const initialPage = document.body.dataset.page || "";
    if (["admin-status-routes", "admin-status-routesj"].includes(initialPage)) {
      view.addEventListener("keydown", handleRoutingKeys);
      observeManagementView(
        view,
        "_md3eRoutingRefreshFrame",
        () => styleRoutingTables(view),
        {
          childList: true,
          attributes: true,
          attributeFilter: ["data-tab-active", "data-sort-direction"],
          subtree: true,
        },
      );
      return;
    }

    const refresh = () => {
      const page = document.body.dataset.page || "";
      markTonalNativeSettings(view, page);

      if (
        ["admin-status-iptables", "admin-status-nftables-iptables"].includes(
          page,
        )
      ) {
        styleLegacyIptables(view);
      } else if (page === "admin-status-nftables") {
        styleNftables(view);
      } else if (page === "admin-status-channel_analysis") {
        styleChannelAnalysis(view);
      } else if (page && page.startsWith("admin-status-realtime-")) {
        styleRealtime(view);
      } else if (page === "admin-status-logs-dmesg") {
        this.styleDmesg(view.querySelector("#content_syslog"));
      } else {
        this.styleLog(view.querySelector("#content_syslog"));
      }
    };

    observeManagementView(view, "_md3eStatusRefreshFrame", refresh);
  },

  styleLog,
  styleDmesg,
});
