function recomputeHubOptions(hub) {
  let childList = false;
  let subtree = false;
  let attributes = false;
  let observeAllAttributes = false;
  const attributeFilter = new Set();

  for (const sub of hub.subscribers.values()) {
    childList = childList || sub.options.childList;
    subtree = subtree || sub.options.subtree;
    attributes = attributes || sub.options.attributes;

    if (sub.options.attributes) {
      if (sub.options.attributeFilter) {
        for (const name of sub.options.attributeFilter) {
          attributeFilter.add(name);
        }
      } else {
        observeAllAttributes = true;
      }
    }
  }

  const observerOptions = { childList, subtree };
  if (attributes) {
    observerOptions.attributes = true;
    if (!observeAllAttributes && attributeFilter.size) {
      observerOptions.attributeFilter = Array.from(attributeFilter);
    }
  }
  return observerOptions;
}

function filterMutationsForSubscriber(mutations, target, opts) {
  return mutations.filter((mutation) => {
    if (!opts.subtree && mutation.target !== target) return false;
    if (mutation.type === "childList") return opts.childList;
    if (mutation.type === "attributes") {
      if (!opts.attributes) return false;
      if (!opts.attributeFilter) return true;
      return opts.attributeFilter.has(mutation.attributeName);
    }
    return false;
  });
}

export const observerMethods = {
  forEachElementMatch(scope, selector, callback) {
    if (!scope || !selector || typeof callback !== "function") return;

    if (scope instanceof HTMLElement && scope.matches(selector)) {
      callback(scope);
    }

    scope.querySelectorAll?.(selector).forEach(callback);
  },

  watchForAddedElement(watchKey, target, selector, callback, timeout = 4000) {
    if (!target || this[watchKey]) return;

    const watchers = target._md3eLazyInitWatchers || new Map();
    target._md3eLazyInitWatchers = watchers;

    const syncSelector = () => {
      target._md3eLazyInitSelector = Array.from(watchers.values())
        .map((watcher) => watcher.selector)
        .filter(Boolean)
        .join(", ");
    };

    const stop = () => {
      const watcher = watchers.get(watchKey);
      if (watcher?.timeoutId) clearTimeout(watcher.timeoutId);
      watchers.delete(watchKey);
      this[watchKey] = null;

      if (!watchers.size && target._md3eLazyInitDisconnect) {
        target._md3eLazyInitDisconnect();
        target._md3eLazyInitDisconnect = null;
        target._md3eLazyInitSelector = "";
      } else {
        syncSelector();
      }
    };

    const watcher = {
      selector,
      timeoutId: setTimeout(stop, timeout),
      run: () => {
        stop();
        callback();
      },
    };

    watchers.set(watchKey, watcher);
    this[watchKey] = watcher;
    syncSelector();

    if (!target._md3eLazyInitDisconnect) {
      target._md3eLazyInitDisconnect = this.observeDomMutations(
        target,
        "__md3e-lazy-init__",
        (mutations) => {
          const matched = new Set();
          const combinedSelector = target._md3eLazyInitSelector;
          if (!combinedSelector) return;

          for (const mutation of mutations) {
            for (const node of mutation.addedNodes) {
              if (node.nodeType !== 1) continue;
              if (
                !node.matches?.(combinedSelector) &&
                !node.querySelector?.(combinedSelector)
              ) {
                continue;
              }

              for (const [key, activeWatcher] of watchers) {
                if (
                  node.matches?.(activeWatcher.selector) ||
                  node.querySelector?.(activeWatcher.selector)
                ) {
                  matched.add(key);
                }
              }
            }
          }

          matched.forEach((key) => watchers.get(key)?.run());
        },
        { childList: true, subtree: true },
      );
    }
  },

  observeDomMutations(target, subscriberKey, callback, options = {}) {
    if (
      !(target instanceof HTMLElement) ||
      !subscriberKey ||
      typeof callback !== "function"
    ) {
      return null;
    }

    const hub = target._md3eMutationHub || {
      subscribers: new Map(),
      observer: null,
    };
    target._md3eMutationHub = hub;

    const subOptions = {
      childList: Boolean(options.childList),
      subtree: Boolean(options.subtree),
      attributes: Boolean(options.attributes),
      attributeFilter: Array.isArray(options.attributeFilter)
        ? new Set(options.attributeFilter)
        : null,
    };

    if (!subOptions.childList && !subOptions.attributes) {
      subOptions.childList = true;
    }

    hub.subscribers.set(subscriberKey, { callback, options: subOptions });

    if (!hub.observer) {
      hub.observer = new MutationObserver((mutations) => {
        const subscribers = Array.from(hub.subscribers.values());
        for (const subscriber of subscribers) {
          const matched = filterMutationsForSubscriber(
            mutations,
            target,
            subscriber.options,
          );
          if (matched.length) {
            subscriber.callback(matched);
          }
        }
      });
    } else {
      hub.observer.disconnect();
    }

    hub.observer.observe(target, recomputeHubOptions(hub));

    return () => {
      if (!hub.subscribers.delete(subscriberKey)) return;
      if (!hub.subscribers.size) {
        hub.observer.disconnect();
        target._md3eMutationHub = null;
        return;
      }
      hub.observer.disconnect();
      hub.observer.observe(target, recomputeHubOptions(hub));
    };
  },

  observeModalOverlay(subscriberKey, callback) {
    if (!subscriberKey || typeof callback !== "function") return;

    const existing = document.getElementById("modal_overlay");
    if (existing instanceof HTMLElement) {
      callback(existing);
      return;
    }

    this._modalOverlayWaiters = this._modalOverlayWaiters || new Map();
    this._modalOverlayWaiters.set(subscriberKey, callback);

    if (this._modalOverlayDisconnect || !document.body) return;

    this._modalOverlayDisconnect = this.observeDomMutations(
      document.body,
      "__md3e-modal-overlay-waiter__",
      () => {
        const overlay = document.getElementById("modal_overlay");
        if (!(overlay instanceof HTMLElement)) return;

        const disconnect = this._modalOverlayDisconnect;
        this._modalOverlayDisconnect = null;
        disconnect?.();

        const waiters = Array.from(this._modalOverlayWaiters.values());
        this._modalOverlayWaiters.clear();
        waiters.forEach((fn) => fn(overlay));
      },
      { childList: true },
    );
  },

  scheduleFrame(frameKey, callback) {
    if (!frameKey || typeof callback !== "function") return;
    if (this[frameKey]) return;

    this[frameKey] = requestAnimationFrame(() => {
      this[frameKey] = null;
      callback();
    });
  },

  scheduleElementFrame(element, frameKey, callback) {
    if (
      !(element instanceof HTMLElement) ||
      !frameKey ||
      typeof callback !== "function"
    ) {
      return;
    }

    if (element[frameKey]) {
      cancelAnimationFrame(element[frameKey]);
    }

    element[frameKey] = requestAnimationFrame(() => {
      element[frameKey] = null;
      callback();
    });
  },
};
