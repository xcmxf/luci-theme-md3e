// @luci-require baseclass
// @luci-require ui
// @luci-require md3e.menu-md3e-v2 as theme

import { nativeEditorMethods, startupMenuMethods } from "./lib/menus.js";
import { observeManagementView } from "./lib/runtime.js";
import { styleLog } from "./lib/status.js";
import {
  styleCrontab,
  styleFlash,
  styleLeds,
  styleMounts,
  stylePassword,
  styleReboot,
  styleRepoKeys,
  styleStartup,
  styleSystem,
} from "./lib/system.js";
import { editorMapId, markTonalNativeSettings } from "./lib/tables.js";

export default baseclass.extend({
  __init__() {
    const view = document.getElementById("view");
    if (!view) return;

    const initialPage = document.body.dataset.page || "";
    if (editorMapId(initialPage)) this.styleNativeEditor();

    const refresh = () => {
      const page = document.body.dataset.page || "";
      markTonalNativeSettings(view, page);
      if (this.currentStartup && !this.currentStartup.trigger.isConnected) {
        this.startupMenu?.hidePopover();
      }

      if (page === "admin-system-mounts") {
        styleMounts(view);
      } else if (page === "admin-system-leds") {
        styleLeds(view);
      } else if (page === "admin-system-system") {
        this.styleSystem(view);
      } else if (page === "admin-system-startup") {
        this.styleStartup(view);
      } else if (
        (page && page.startsWith("admin-system-admin")) ||
        view.querySelector("input.cbi-input-password, input[type='password']")
      ) {
        this.stylePassword(view);
        if (page === "admin-system-admin-repokeys") {
          this.styleRepoKeys(view);
        } else if (page === "admin-system-admin-sshkeys") {
          view
            .querySelector("#view > div > .cbi-section-node:has(> .cbi-dynlist)")
            ?.classList.add("md3e-tonal-data", "md3e-ssh-key-list");
        }
      } else if (page === "admin-system-reboot") {
        this.styleReboot(view);
      } else if (page === "admin-system-crontab") {
        this.styleCrontab(view);
      } else if (page === "admin-system-flash") {
        this.styleFlash(view);
      } else {
        this.styleLog(view.querySelector("#content_syslog"));
      }

      if (this.currentStartup) this.updateStartupMenu();
    };

    observeManagementView(view, "_md3eSystemRefreshFrame", refresh);
  },

  styleSystem,
  styleLog,
  styleStartup,
  stylePassword,
  styleReboot,
  styleCrontab,
  styleFlash,
  styleRepoKeys,
  ...startupMenuMethods,
  ...nativeEditorMethods,
});
