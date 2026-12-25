interface LightboxItem {
  trigger: HTMLButtonElement;
  title: string;
  caption: string;
  mode: "desktop" | "mobile";
}

export function pickLargestSrcsetUrl(srcset: string | null | undefined): string | null {
  if (!srcset) return null;
  let bestUrl: string | null = null;
  let bestScore = -1;
  for (const entry of srcset.split(",")) {
    const trimmed = entry.trim();
    if (!trimmed) continue;
    const parts = trimmed.split(/\s+/);
    const url = parts[0];
    if (!url) continue;
    const descriptor = parts[1] ?? "";
    let score = 0;
    if (descriptor.endsWith("w")) {
      const width = Number.parseFloat(descriptor.slice(0, -1));
      if (Number.isFinite(width)) score = width;
    } else if (descriptor.endsWith("x")) {
      const density = Number.parseFloat(descriptor.slice(0, -1));
      if (Number.isFinite(density)) score = density * 1000;
    }
    if (bestUrl === null || score > bestScore) {
      bestUrl = url;
      bestScore = score;
    }
  }
  return bestUrl;
}

export function resolveTriggerImage(
  trigger: HTMLButtonElement
): { src: string; alt: string } | null {
  const isLight = document.documentElement.classList.contains("light");
  const preferred = trigger.querySelector<HTMLImageElement>(
    isLight ? "img.theme-img-light" : "img.theme-img-dark"
  );
  const fallback = trigger.querySelector<HTMLImageElement>("img");
  const img = preferred ?? fallback;
  if (!img) return null;
  const src =
    img.dataset.lightboxSrc ||
    pickLargestSrcsetUrl(img.getAttribute("srcset")) ||
    img.getAttribute("src") ||
    img.currentSrc ||
    "";
  if (!src) return null;
  return { src, alt: img.alt };
}

function initGalleryViewToggle(): void {
  const stage = document.querySelector<HTMLElement>("[data-gallery-stage]");
  if (!stage) return;

  const buttons = Array.from(stage.querySelectorAll<HTMLButtonElement>("[data-gallery-toggle]"));
  if (buttons.length === 0) return;

  const syncButtons = (active: "desktop" | "mobile"): void => {
    for (const btn of buttons) {
      const isSelected = btn.dataset.galleryToggle === active;
      btn.setAttribute("aria-pressed", isSelected ? "true" : "false");
    }
  };

  const isDesktopViewport =
    typeof window.matchMedia === "function"
      ? window.matchMedia("(min-width: 768px)").matches
      : true;
  syncButtons(isDesktopViewport ? "desktop" : "mobile");

  for (const btn of buttons) {
    btn.addEventListener("click", () => {
      const mode = btn.dataset.galleryToggle === "mobile" ? "mobile" : "desktop";
      stage.dataset.activeView = mode;
      syncButtons(mode);
    });
  }
}

function initProjectLightbox(): void {
  initGalleryViewToggle();

  const dialog = document.getElementById("screenshot-lightbox");
  const imgEl = document.getElementById("lightbox-img");
  const titleEl = document.getElementById("lightbox-title");
  const captionEl = document.getElementById("lightbox-caption");
  const counterEl = document.getElementById("lightbox-counter");
  const closeBtn = document.getElementById("lightbox-close");
  const prevBtn = document.getElementById("lightbox-prev");
  const nextBtn = document.getElementById("lightbox-next");
  const modeToggleBtn = document.getElementById("lightbox-mode-toggle");

  if (
    !(dialog instanceof HTMLDialogElement) ||
    !(imgEl instanceof HTMLImageElement) ||
    !(titleEl instanceof HTMLElement) ||
    !(captionEl instanceof HTMLElement) ||
    !(counterEl instanceof HTMLElement) ||
    !(closeBtn instanceof HTMLButtonElement) ||
    !(prevBtn instanceof HTMLButtonElement) ||
    !(nextBtn instanceof HTMLButtonElement)
  ) {
    return;
  }

  const triggers = Array.from(
    document.querySelectorAll<HTMLButtonElement>("[data-lightbox-trigger]")
  );
  if (triggers.length === 0) return;

  const byMode: Record<"desktop" | "mobile", LightboxItem[]> = { desktop: [], mobile: [] };
  for (const trigger of triggers) {
    const mode = trigger.dataset.lightboxMode === "mobile" ? "mobile" : "desktop";
    byMode[mode].push({
      trigger,
      title: trigger.dataset.lightboxTitle ?? "",
      caption: trigger.dataset.lightboxCaption ?? "",
      mode,
    });
  }

  let activeMode: "desktop" | "mobile" = "desktop";
  let activeList: LightboxItem[] = byMode.desktop;
  let activeIndex = 0;
  let lastTrigger: HTMLButtonElement | null = null;

  const renderSlide = (): void => {
    const item = activeList[activeIndex];
    if (!item) return;
    const resolved = resolveTriggerImage(item.trigger);
    if (resolved) {
      imgEl.src = resolved.src;
      imgEl.alt = resolved.alt;
    }
    titleEl.textContent = item.title || "Screenshot preview";
    captionEl.textContent = item.caption;
    captionEl.classList.toggle("hidden", item.caption.length === 0);
    const modeLabel = activeMode === "mobile" ? "Mobile" : "Desktop";
    counterEl.textContent = `${modeLabel} · ${activeIndex + 1} / ${activeList.length}`;
    const hasMultiple = activeList.length > 1;
    prevBtn.classList.toggle("hidden", !hasMultiple);
    nextBtn.classList.toggle("hidden", !hasMultiple);

    if (modeToggleBtn instanceof HTMLButtonElement) {
      const otherMode = activeMode === "desktop" ? "mobile" : "desktop";
      const hasOther = byMode[otherMode].length > 0;
      modeToggleBtn.classList.toggle("hidden", !hasOther);
      modeToggleBtn.textContent = otherMode === "mobile" ? "Mobile view" : "Desktop view";
    }
  };

  const openAt = (mode: "desktop" | "mobile", index: number, opener: HTMLButtonElement): void => {
    const list = byMode[mode];
    if (list.length === 0) return;
    activeMode = mode;
    activeList = list;
    activeIndex = ((index % list.length) + list.length) % list.length;
    lastTrigger = opener;
    renderSlide();
    dialog.showModal();
  };

  for (const mode of ["desktop", "mobile"] as const) {
    byMode[mode].forEach((item, idx) => {
      item.trigger.addEventListener("click", () => openAt(mode, idx, item.trigger));
    });
  }

  const step = (delta: number): void => {
    if (activeList.length <= 1) return;
    activeIndex = (activeIndex + delta + activeList.length) % activeList.length;
    renderSlide();
  };

  if (modeToggleBtn instanceof HTMLButtonElement) {
    modeToggleBtn.addEventListener("click", () => {
      const nextMode: "desktop" | "mobile" = activeMode === "desktop" ? "mobile" : "desktop";
      const nextList = byMode[nextMode];
      if (nextList.length === 0) return;
      activeMode = nextMode;
      activeList = nextList;
      activeIndex = Math.min(activeIndex, nextList.length - 1);
      renderSlide();
    });
  }

  prevBtn.addEventListener("click", () => step(-1));
  nextBtn.addEventListener("click", () => step(1));
  closeBtn.addEventListener("click", () => dialog.close());

  dialog.addEventListener("click", (ev) => {
    if (ev.target === dialog) dialog.close();
  });

  dialog.addEventListener("keydown", (ev) => {
    if (ev.key === "ArrowLeft") {
      ev.preventDefault();
      step(-1);
    } else if (ev.key === "ArrowRight") {
      ev.preventDefault();
      step(1);
    }
  });

  dialog.addEventListener("close", () => {
    lastTrigger?.focus();
    lastTrigger = null;
  });
}

if (typeof document !== "undefined") {
  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", initProjectLightbox, { once: true });
  } else {
    initProjectLightbox();
  }
}
