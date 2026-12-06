import { FORM_CONTROL_SELECTOR, PAGE_ACTIONS_SELECTOR } from "./constants.js";

export const pageEnhancementMethods = {
  initNetworkStatusCards() {
    if (this._networkStatusCardsInitialized) return;

    const target = document.getElementById("maincontent") || document.body;
    if (!target) return;

    const enhanceCard = (card, allowNetworkCard = false) => {
      if (!(card instanceof HTMLElement)) return false;

      const isPortCard = Boolean(
        card.querySelector(":scope > .ifacebox-head.cbi-tooltip-container"),
      );

      card.classList.toggle("md3e-port-card", isPortCard);

      if (allowNetworkCard) {
        card.classList.toggle("md3e-network-card", !isPortCard);
      } else if (isPortCard) {
        card.classList.remove("md3e-network-card");
      }

      if (isPortCard) {
        card
          .querySelector(":scope > .ifacebox-head:first-child")
          ?.classList.add("md3e-port-name");
        card
          .querySelector(":scope > .ifacebox-head.cbi-tooltip-container")
          ?.classList.add("md3e-port-zone");

        const bodies = Array.from(
          card.querySelectorAll(":scope > .ifacebox-body"),
        );

        bodies[0]?.classList.add("md3e-port-link");
        bodies[1]?.classList.add("md3e-port-stats");
        bodies[1]
          ?.querySelector(":scope > .cbi-tooltip-container")
          ?.classList.add("md3e-port-traffic");
      }

      if (!isPortCard && allowNetworkCard) {
        card
          .querySelectorAll(":scope > .ifacebox-body .ifacebadge")
          .forEach((badge) => badge.classList.add("md3e-network-list-item"));
      }

      return isPortCard;
    };

    const enhance = (scope = target) => {
      const tables = [];
      if (
        scope instanceof HTMLElement &&
        scope.matches(".network-status-table")
      ) {
        tables.push(scope);
      }
      scope
        .querySelectorAll?.(".network-status-table")
        .forEach((table) => tables.push(table));

      tables.forEach((table) => {
        table.classList.add("md3e-network-card-grid");

        table.querySelectorAll(":scope > .ifacebox").forEach((card) => {
          enhanceCard(card, true);
        });
      });

      const portCards = [];
      if (
        scope instanceof HTMLElement &&
        scope.matches(".ifacebox") &&
        scope.querySelector(":scope > .ifacebox-head.cbi-tooltip-container")
      ) {
        portCards.push(scope);
      }

      scope.querySelectorAll?.(".ifacebox").forEach((card) => {
        if (
          card instanceof HTMLElement &&
          card.querySelector(":scope > .ifacebox-head.cbi-tooltip-container")
        ) {
          portCards.push(card);
        }
      });

      portCards.forEach((card) => {
        if (!enhanceCard(card, false)) return;

        const grid = card.parentElement;
        if (grid && !grid.classList.contains("network-status-table")) {
          grid.classList.add("md3e-port-card-grid");
        }
      });
    };

    this._networkStatusCardsInitialized = true;
    enhance(target);

    const pendingNodes = new Set();
    this.observeDomMutations(
      target,
      "network-status-cards",
      (mutations) => {
        for (const mutation of mutations) {
          for (const node of mutation.addedNodes) {
            if (node.nodeType === 1) pendingNodes.add(node);
          }
        }

        if (!pendingNodes.size) return;
        this.scheduleFrame("_networkStatusCardsFrame", () => {
          const batch = Array.from(pendingNodes);
          pendingNodes.clear();
          batch.forEach((node) => {
            if (node.isConnected) enhance(node);
          });
        });
      },
      {
        childList: true,
        subtree: true,
      },
    );
  },

  initActionButtonGroups() {
    const target = document.getElementById("maincontent") || document.body;
    if (!target) return;

    const enhance = (actions) => {
      if (!(actions instanceof HTMLElement)) return;
      if (actions.dataset.md3eActionGroupInit === "true") return;
      actions.dataset.md3eActionGroupInit = "true";

      const directChildren = Array.from(actions.children).filter(
        (child) => child instanceof HTMLElement,
      );
      const splitButton = directChildren.find((child) =>
        child.matches(".cbi-dropdown"),
      );
      actions.classList.toggle("md3e-has-split-button", Boolean(splitButton));

      if (splitButton) {
        this.initSplitButton(splitButton);
      }

      const secondaryButtons = directChildren.filter(
        (child) =>
          child !== splitButton &&
          child.matches("button, .btn, .cbi-button, a.btn, input.btn"),
      );

      if (!secondaryButtons.length) return;

      const orderedButtons = secondaryButtons.toSorted((a, b) => {
        const rank = (el) =>
          el.classList.contains("cbi-button-reset")
            ? 0
            : el.classList.contains("cbi-button-save")
              ? 1
              : 2;
        return rank(a) - rank(b);
      });

      let group = actions.querySelector(":scope > .md3e-action-group");
      if (!(group instanceof HTMLElement)) {
        group = document.createElement("div");
        group.className = "md3e-action-group";
        const splitHost =
          splitButton?.closest(".md3e-apply-split") || splitButton;
        const anchor =
          splitHost && splitHost.parentNode === actions
            ? splitHost
            : secondaryButtons[0]?.parentNode === actions
              ? secondaryButtons[0]
              : null;
        actions.insertBefore(group, anchor);
      }

      orderedButtons.forEach((button) => {
        group.appendChild(button);
      });
    };

    target.querySelectorAll(PAGE_ACTIONS_SELECTOR).forEach(enhance);
    this.markRowActionCells(target);

    this.observeDomMutations(
      target,
      "action-button-groups",
      (mutations) => {
        for (const mutation of mutations) {
          for (const node of mutation.addedNodes) {
            if (node.nodeType !== 1) continue;
            if (node.matches?.(PAGE_ACTIONS_SELECTOR)) enhance(node);
            node.querySelectorAll?.(PAGE_ACTIONS_SELECTOR).forEach(enhance);
            this.markRowActionCells(node);
          }
        }
      },
      {
        childList: true,
        subtree: true,
      },
    );
  },

  markRowActionCells(scope) {
    const target = document.getElementById("maincontent") || document.body;
    if (!scope) scope = target;
    const rows = new Set();
    const touchedTables = new Set();
    const tableSelector = "table, .table, .cbi-section-table";
    const rowSelector = "tr, .tr, .cbi-section-table-row";
    const cellSelector = "th, td, .th, .td, .cbi-section-table-cell";
    const dataTitleCellSelector = "td[data-title], .td[data-title]";
    const buttonSelector =
      ".cbi-button, .btn, button, a.btn, input.btn, input[type='button'], input[type='submit']";
    const rowStateSelector = [
      rowSelector,
      dataTitleCellSelector,
      buttonSelector,
      ".cbi-section-table-titles",
      ".cbi-progressbar",
      ".progress",
    ].join(", ");

    if (scope instanceof HTMLElement) {
      const row = scope.matches(rowSelector)
        ? scope
        : scope.closest(rowSelector);
      if (row instanceof HTMLElement) rows.add(row);
    }

    this.forEachElementMatch(scope, rowStateSelector, (element) => {
      if (!(element instanceof HTMLElement)) return;

      const row = element.matches(rowSelector)
        ? element
        : element.closest(rowSelector);
      if (row instanceof HTMLElement) rows.add(row);
    });

    rows.forEach((row) => {
      const cells = Array.from(row.children).filter(
        (child) => child instanceof HTMLElement && child.matches(cellSelector),
      );
      const cellStates = [];
      let actionCount = 0;
      let hasDataTitleCell = false;

      cells.forEach((cell) => {
        cell.classList.remove("md3e-row-action-cell", "md3e-row-actions");
        const children = Array.from(cell.children).filter(
          (child) => child instanceof HTMLElement,
        );
        children
          .filter((child) =>
            child.classList.contains("md3e-row-action-cluster"),
          )
          .forEach((cluster) =>
            cluster.classList.remove("md3e-row-action-cluster"),
          );
        const hasButtons = Boolean(cell.querySelector(buttonSelector));
        const hasDataTitle = cell.matches(dataTitleCellSelector);
        const actionClusters = hasButtons
          ? children.filter(
              (child) =>
                child.matches("div") &&
                child.querySelector(`:scope > :is(${buttonSelector})`),
            )
          : [];
        const buttonCount = hasButtons
          ? cell.querySelectorAll(buttonSelector).length
          : 0;
        hasDataTitleCell = hasDataTitleCell || hasDataTitle;
        cell.classList.toggle("md3e-table-action-cell", hasButtons);
        cell.classList.toggle("md3e-table-data-title-cell", hasDataTitle);
        cellStates.push({ cell, actionClusters, buttonCount, hasButtons });
      });

      row.classList.toggle(
        "md3e-table-title-row",
        Boolean(row.querySelector(".cbi-section-table-titles")),
      );
      row.classList.toggle(
        "md3e-table-progress-row",
        Boolean(row.querySelector(".cbi-progressbar, .progress")),
      );

      for (let index = cellStates.length - 1; index >= 0; index -= 1) {
        const { cell, actionClusters, buttonCount, hasButtons } =
          cellStates[index];
        actionClusters.forEach((cluster) =>
          cluster.classList.add("md3e-row-action-cluster"),
        );

        const compactText =
          cell.textContent.trim().replace(/\s+/g, " ").length <= 32;
        const isActionCell = hasButtons && compactText;

        cell.classList.toggle("md3e-row-action-cell", isActionCell);
        cell.classList.toggle(
          "md3e-row-actions",
          isActionCell && buttonCount >= 2,
        );

        if (!isActionCell) {
          break;
        }

        actionCount += 1;
      }

      row.classList.toggle("md3e-has-row-actions", actionCount >= 2);
      row.classList.toggle("md3e-table-data-title-row", hasDataTitleCell);

      const table = row.closest(tableSelector);
      if (table instanceof HTMLElement) touchedTables.add(table);
    });

    touchedTables.forEach((table) => {
      table.classList.toggle(
        "md3e-table-has-data-title",
        Boolean(table.querySelector(dataTitleCellSelector)),
      );
    });
  },

  initMobileActionGroups() {
    const target = document.getElementById("maincontent") || document.body;
    const actionCache = new WeakMap();

    const syncDirtyClass = () => {
      const anyDirty = target.querySelector(
        `${PAGE_ACTIONS_SELECTOR}[data-dirty='true']`,
      );
      document.body.classList.toggle(
        "mobile-page-actions-visible",
        Boolean(anyDirty),
      );
    };

    const setDirty = (actions, dirty) => {
      if (!actions.length) return;
      actions.forEach((action) => {
        action.dataset.dirty = dirty ? "true" : "false";
      });
      syncDirtyClass();
    };

    const getActionsForElement = (el) => {
      const cachedActions = actionCache.get(el);
      if (cachedActions?.some((action) => action.isConnected)) {
        return cachedActions.filter((action) => action.isConnected);
      }

      const scopes = [
        el.closest(".cbi-section"),
        el.closest(".cbi-map"),
        el.closest("form"),
      ].filter(Boolean);

      for (const scope of scopes) {
        const actions = Array.from(
          scope.querySelectorAll(PAGE_ACTIONS_SELECTOR),
        );
        if (actions.length) {
          actionCache.set(el, actions);
          return actions;
        }
      }

      const fallbackActions = Array.from(
        target.querySelectorAll(PAGE_ACTIONS_SELECTOR),
      );
      actionCache.set(el, fallbackActions);
      return fallbackActions;
    };

    const isFormControl = (element) =>
      element instanceof HTMLElement && element.matches(FORM_CONTROL_SELECTOR);

    target.addEventListener(
      "input",
      (event) => {
        if (isFormControl(event.target)) {
          setDirty(getActionsForElement(event.target), true);
        }
      },
      true,
    );

    target.addEventListener(
      "change",
      (event) => {
        if (isFormControl(event.target)) {
          setDirty(getActionsForElement(event.target), true);
        }
      },
      true,
    );

    target.addEventListener(
      "click",
      (event) => {
        const btn = event.target.closest(
          ".cbi-button-reset, .cbi-button-save, .cbi-button-apply, .btn.primary",
        );
        if (btn) {
          const actions = btn.closest(PAGE_ACTIONS_SELECTOR);
          if (actions) {
            const resetDelay = btn.matches(".cbi-button-reset") ? 40 : 160;
            setTimeout(() => setDirty([actions], false), resetDelay);
          }
        }
      },
      true,
    );

    syncDirtyClass();
  },
};
