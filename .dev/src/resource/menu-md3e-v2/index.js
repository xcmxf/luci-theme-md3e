// @luci-require baseclass
// @luci-require ui
// @luci-require request

import { customSelectMethods } from "./lib/custom-select.js";
import { descriptionPlacementMethods } from "./lib/description-placement.js";
import { dropdownPositioningMethods } from "./lib/dropdown-positioning.js";
import { indicatorsProgressMethods } from "./lib/indicators-progress.js";
import { layoutThemeMethods } from "./lib/layout-theme.js";
import { mobileMenuMethods } from "./lib/mobile-menu.js";
import { modalToastMethods } from "./lib/modal-toast.js";
import { navBuilderMethods } from "./lib/nav-builders.js";
import { navIconMethods } from "./lib/nav-icons.js";
import { navRenderMethods } from "./lib/nav-render.js";
import { observerMethods } from "./lib/observers.js";
import { pageEnhancementMethods } from "./lib/page-enhancements.js";
import { pageOutlineMethods } from "./lib/page-outline.js";
import { splitButtonMethods } from "./lib/split-buttons.js";
import { tabMethods } from "./lib/tabs.js";

export default baseclass.extend({
  __init__() {
    this.initThemeSync();
    this.initResponsiveLayout();
    this.syncMobilePageTitle();
    ui.menu.load().then((tree) => this.render(tree));
    this.initMobileMenu();
    this.initNetworkStatusCards();
    this.initActionButtonGroups();
    this.initMobileActionGroups();
    this.initUciIndicator();
    this.initProgressRings();
    this.initVercelTabs();
    this.initTabContentAnimation();
    this.initCustomSelects();
    this.initDescriptionPlacement();
    this.initToastAutoDismiss();
    this.initModalOverride();
  },

  ...observerMethods,
  ...layoutThemeMethods,
  ...navIconMethods,
  ...navBuilderMethods,
  ...navRenderMethods,
  ...mobileMenuMethods,
  ...pageOutlineMethods,
  ...indicatorsProgressMethods,
  ...modalToastMethods,
  ...tabMethods,
  ...dropdownPositioningMethods,
  ...splitButtonMethods,
  ...customSelectMethods,
  ...descriptionPlacementMethods,
  ...pageEnhancementMethods,
});
