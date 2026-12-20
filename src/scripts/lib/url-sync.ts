/**
 * Debounced, equality-guarded `history.replaceState` helper.
 * Prevents WebKit/Safari `SecurityError` (>100 calls / 30s) during continuous slider drags
 * and avoids redundant writes when the URL is already up to date.
 */

export interface HistoryUrlSync {
  /** Schedule a debounced `history.replaceState` write (no-op when unchanged). */
  schedule(url: string): void;
  /** Flush any pending URL immediately (or commit a specific URL immediately). */
  flush(url?: string): void;
}

export interface HistoryUrlSyncOptions {
  delayMs?: number;
  initialUrl?: string;
  replaceState?: (url: string) => void;
}

export function createHistoryUrlSync(opts: HistoryUrlSyncOptions = {}): HistoryUrlSync {
  const delayMs = opts.delayMs ?? 150;
  const initialUrl =
    opts.initialUrl ??
    (typeof window !== "undefined"
      ? `${window.location.pathname}${window.location.search}${window.location.hash}`
      : "");
  const write =
    opts.replaceState ??
    ((url: string) => {
      if (typeof window !== "undefined") {
        window.history.replaceState(null, "", url);
      }
    });

  let lastWrittenUrl = initialUrl;
  let pendingUrl: string | null = null;
  let timer: ReturnType<typeof setTimeout> | null = null;

  const clearTimer = (): void => {
    if (timer !== null) {
      clearTimeout(timer);
      timer = null;
    }
  };

  const commit = (url: string): void => {
    pendingUrl = null;
    if (url === lastWrittenUrl) return;
    try {
      write(url);
      lastWrittenUrl = url;
    } catch {
      // Ignore SecurityError if a browser rate-limits or restricts replaceState.
    }
  };

  return {
    schedule(url: string): void {
      if (url === lastWrittenUrl) {
        clearTimer();
        pendingUrl = null;
        return;
      }
      pendingUrl = url;
      clearTimer();
      timer = setTimeout(() => {
        timer = null;
        if (pendingUrl !== null) commit(pendingUrl);
      }, delayMs);
    },
    flush(url?: string): void {
      clearTimer();
      const target = url ?? pendingUrl;
      if (target !== null) commit(target);
    },
  };
}
