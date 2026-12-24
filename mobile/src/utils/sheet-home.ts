type Listener = () => void;
const listeners = new Set<Listener>();

/**
 * Asks the month sheet to show its main page (the summary cards). Tab
 * screens stay mounted, so a direct signal is more reliable than a route
 * param, which keeps its old value between taps.
 */
export const sheetHome = {
  request() {
    for (const listener of listeners) listener();
  },
  subscribe(listener: Listener) {
    listeners.add(listener);
    return () => {
      listeners.delete(listener);
    };
  },
};
