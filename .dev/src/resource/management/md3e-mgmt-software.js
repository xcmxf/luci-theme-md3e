// @luci-require baseclass
// @luci-require md3e.menu-md3e-v2 as theme

import { observeManagementView } from "./lib/runtime.js";
import { styleSoftware } from "./lib/software.js";
import { markTonalNativeSettings } from "./lib/tables.js";

export default baseclass.extend({
  __init__() {
    const view = document.getElementById("view");
    if (!view) return;

    const refresh = () => {
      const page = document.body.dataset.page || "";
      markTonalNativeSettings(view, page);
      this.styleSoftware(view);
    };

    observeManagementView(view, "_md3eSoftwareRefreshFrame", refresh);
  },

  styleSoftware,
});
