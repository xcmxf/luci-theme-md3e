export const DEFAULT_MGMT_OBSERVE_OPTIONS = {
  childList: true,
  attributes: true,
  attributeFilter: [
    "disabled",
    "reconnect",
    "disconnect",
    "data-tab-active",
    "data-offset",
    "title",
  ],
  subtree: true,
};

export function observeManagementView(
  view,
  frameKey,
  refresh,
  options = DEFAULT_MGMT_OBSERVE_OPTIONS,
) {
  const scheduleRefresh = () => theme.scheduleFrame(frameKey, refresh);
  refresh();
  return theme.observeDomMutations(
    view,
    "management-page",
    scheduleRefresh,
    options,
  );
}
