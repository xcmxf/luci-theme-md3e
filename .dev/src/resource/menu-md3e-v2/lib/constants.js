import {
  layoutBreakpoints,
  mobileLayoutQuery,
} from "../../../shared/layout-breakpoints.js";

export const MOBILE_LAYOUT_MAX_WIDTH = layoutBreakpoints.mobileMaxWidth;
export const MOBILE_LAYOUT_QUERY = mobileLayoutQuery;
export const TAB_CONTAINER_SELECTOR = ".cbi-section-node-tabbed, .cbi-map-tabbed";
export const TAB_PANEL_SELECTOR =
  ".cbi-map-tabbed > [data-tab-title], .cbi-section-node-tabbed > [data-tab-title]";
export const PAGE_ACTIONS_SELECTOR = ".cbi-page-actions";
export const FORM_CONTROL_SELECTOR = "input, select, textarea";
