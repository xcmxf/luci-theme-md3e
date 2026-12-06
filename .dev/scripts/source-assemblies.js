export const CSS_LAYER_ORDER = Object.freeze([
  "reset",
  "tokens",
  "base",
  "layout",
  "components",
  "pages",
  "overrides",
  "plugins",
  "utilities",
]);

export const sourceAssemblies = [
  {
    label: "CSS entry",
    output: "src/media/main.css",
    layerOrder: CSS_LAYER_ORDER,
    parts: [
      "src/media/main/00-reset.css",
      "src/media/main/01-fonts.css",
      "src/media/main/02-system-tokens.css",
      "src/media/main/02-compat-aliases.css",
      "src/media/main/02-dark-tokens.css",
      "src/media/main/02-tokens-motion.css",
      "src/media/main/03-theme-transitions.css",
      "src/media/main/10-base.css",
      "src/media/main/20-layout-theme-header.css",
      "src/media/main/20-layout-content-shell.css",
      "src/media/main/20-layout-footer-controls.css",
      "src/media/main/21-controls-theme-switcher.css",
      "src/media/main/21-controls-buttons.css",
      "src/media/main/21-controls-page-actions.css",
      "src/media/main/21-controls-fields.css",
      "src/media/main/21-controls-dropdown-base.css",
      "src/media/main/21-controls-dropdown-panels.css",
      "src/media/main/21-controls-split-button.css",
      "src/media/main/21-controls-tooltips.css",
      "src/media/main/22-feedback-messages.css",
      "src/media/main/22-feedback-progress.css",
      "src/media/main/22-feedback-badges.css",
      "src/media/main/22-feedback-sections.css",
      "src/media/main/22-status-card-shared.css",
      "src/media/main/22-status-network-cards.css",
      "src/media/main/22-status-port-cards.css",
      "src/media/main/22-modal-dialogs.css",
      "src/media/main/22-sidebar-navigation.css",
      "src/media/main/22-mobile-drawer.css",
      "src/media/main/22-mobile-topbar.css",
      "src/media/main/23-table-layout.css",
      "src/media/main/23-processes.css",
      "src/media/main/23-table-network-interfaces.css",
      "src/media/main/23-form-layout.css",
      "src/media/main/23-segmented-tabs.css",
      "src/media/main/24-navigation-tabs.css",
      "src/media/main/24-desktop-nav-shell.css",
      "src/media/main/24-page-sections.css",
      "src/media/main/24-parameter-groups.css",
      "src/media/main/24-data-groups.css",
      "src/media/main/24-management-pages.css",
      "src/media/main/24-sidebar-indicators-tools.css",
      "src/media/main/24-responsive-shell.css",
      "src/media/main/25-login.css",
      "src/media/main/30-utilities.css",
      "src/media/main/40-plugins.css",
      /* Former public/md3e/components.css parts — compiled & minified into unified main.css */
      {
        path: "src/public-md3e/components/00-tokens-surfaces-buttons.css",
        defaultLayer: "overrides",
      },
      {
        path: "src/public-md3e/components/10-page-actions.css",
        defaultLayer: "overrides",
      },
      {
        path: "src/public-md3e/components/11-split-buttons.css",
        defaultLayer: "overrides",
      },
      {
        path: "src/public-md3e/components/12-action-groups.css",
        defaultLayer: "overrides",
      },
      {
        path: "src/public-md3e/components/13-action-responsive.css",
        defaultLayer: "overrides",
      },
      {
        path: "src/public-md3e/components/14-expressive-apply.css",
        defaultLayer: "overrides",
      },
      {
        path: "src/public-md3e/components/20-forms-dropdowns.css",
        defaultLayer: "overrides",
      },
      {
        path: "src/public-md3e/components/30-content-rows-dynlists.css",
        defaultLayer: "overrides",
      },
      {
        path: "src/public-md3e/components/40-dark-rail.css",
        defaultLayer: "overrides",
      },
      {
        path: "src/public-md3e/components/50-tabs.css",
        defaultLayer: "overrides",
      },
      {
        path: "src/public-md3e/components/60-page-outline.css",
        defaultLayer: "overrides",
      },
    ],
  },
];

export function getPartPath(part) {
  return typeof part === "string" ? part : part.path;
}
