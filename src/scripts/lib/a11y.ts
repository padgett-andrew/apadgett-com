/**
 * Shared accessible live-region announcement and clipboard copy helpers
 * for interactive Decision Lab simulators.
 */

export function createDebouncedAnnouncer(
  target: HTMLElement | null,
  delayMs = 350
): (message: string) => void {
  let timer: ReturnType<typeof setTimeout> | null = null;
  let lastMessage = "";
  return (message: string): void => {
    if (!target || !message) return;
    if (timer !== null) clearTimeout(timer);
    timer = setTimeout(() => {
      timer = null;
      if (message === lastMessage) return;
      lastMessage = message;
      target.textContent = message;
    }, delayMs);
  };
}

export interface CopyLinkOptions {
  idleLabel?: string;
  liveRegion?: HTMLElement | null;
}

function fallbackCopyText(text: string): boolean {
  if (typeof document === "undefined" || !document.body) return false;
  const textarea = document.createElement("textarea");
  textarea.value = text;
  textarea.setAttribute("readonly", "");
  textarea.setAttribute("aria-hidden", "true");
  textarea.tabIndex = -1;
  textarea.className = "sr-only";
  document.body.appendChild(textarea);
  const prevFocus = document.activeElement instanceof HTMLElement ? document.activeElement : null;
  try {
    textarea.focus({ preventScroll: true });
    textarea.select();
    textarea.setSelectionRange(0, text.length);
    return typeof document.execCommand === "function" && document.execCommand("copy");
  } catch {
    return false;
  } finally {
    textarea.remove();
    prevFocus?.focus({ preventScroll: true });
  }
}

export function bindCopyLinkButton(
  button: HTMLButtonElement | null,
  getUrl: () => string,
  options: string | CopyLinkOptions = "Copy link"
): void {
  if (!button) return;
  const idleLabel = typeof options === "string" ? options : (options.idleLabel ?? "Copy link");
  const liveRegion = typeof options === "string" ? null : (options.liveRegion ?? null);
  let resetTimer: ReturnType<typeof setTimeout> | null = null;

  const announceStatus = (message: string): void => {
    if (liveRegion) liveRegion.textContent = message;
  };

  const flashLabel = (label: string, statusMessage: string): void => {
    button.textContent = label;
    announceStatus(statusMessage);
    if (resetTimer !== null) clearTimeout(resetTimer);
    resetTimer = setTimeout(() => {
      resetTimer = null;
      button.textContent = idleLabel;
    }, 1800);
  };

  const runFallback = (url: string): void => {
    if (fallbackCopyText(url)) {
      flashLabel("Copied", "Link copied to clipboard.");
    } else {
      flashLabel("Copy failed", "Could not copy link to clipboard.");
    }
  };

  button.addEventListener("click", () => {
    const url = getUrl();
    if (navigator.clipboard && typeof navigator.clipboard.writeText === "function") {
      void navigator.clipboard.writeText(url).then(
        () => flashLabel("Copied", "Link copied to clipboard."),
        () => runFallback(url)
      );
      return;
    }
    runFallback(url);
  });
}
