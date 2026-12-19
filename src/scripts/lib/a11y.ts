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

export function bindCopyLinkButton(
  button: HTMLButtonElement | null,
  getUrl: () => string,
  idleLabel = "Copy link"
): void {
  if (!button) return;
  let resetTimer: ReturnType<typeof setTimeout> | null = null;

  const flashLabel = (label: string): void => {
    button.textContent = label;
    if (resetTimer !== null) clearTimeout(resetTimer);
    resetTimer = setTimeout(() => {
      resetTimer = null;
      button.textContent = idleLabel;
    }, 1800);
  };

  button.addEventListener("click", () => {
    const url = getUrl();
    if (navigator.clipboard && typeof navigator.clipboard.writeText === "function") {
      void navigator.clipboard.writeText(url).then(
        () => flashLabel("Copied"),
        () => flashLabel("Copy failed")
      );
      return;
    }
    flashLabel("Copy failed");
  });
}
