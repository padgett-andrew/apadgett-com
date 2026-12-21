import fs from "node:fs";
import path from "node:path";
import { afterEach, describe, expect, it, vi } from "vitest";
import { bindCopyLinkButton } from "../src/scripts/lib/a11y";
import { createHistoryUrlSync } from "../src/scripts/lib/url-sync";
import { pickLargestSrcsetUrl, resolveTriggerImage } from "../src/scripts/project-lightbox";
import { bindRegimeChartScrub } from "../src/scripts/screening-lab/regime-curve-scrub";
import { bindAxisScrub } from "../src/scripts/spia-lab/chart-scrub";
import {
  bindCalibrationChartScrub,
  bindEwpaChartScrub,
} from "../src/scripts/sports-lab/chart-scrub";

const rootDir = path.resolve(import.meta.dirname, "..");
const distDir = path.join(rootDir, "dist");

const readDist = (rel: string) => fs.readFileSync(path.join(distDir, rel), "utf8");
const readRepo = (rel: string) => fs.readFileSync(path.join(rootDir, rel), "utf8");

class MockNode {
  private listeners = new Map<string, Array<(ev: unknown) => void>>();
  textContent = "";

  addEventListener(type: string, fn: (ev: unknown) => void): void {
    const list = this.listeners.get(type) ?? [];
    list.push(fn);
    this.listeners.set(type, list);
  }

  dispatch(type: string, event: Record<string, unknown> = {}): void {
    const list = this.listeners.get(type) ?? [];
    for (const fn of list) fn({ preventDefault: () => {}, ...event });
  }

  contains(other: unknown): boolean {
    return other === this;
  }

  getBoundingClientRect() {
    return { left: 0, top: 0, width: 400, height: 240, right: 400, bottom: 240 };
  }
}

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

describe("Debounced URL sync (Safari SecurityError protection)", () => {
  it("debounces rapid slider updates into one replaceState write and skips identical URLs", () => {
    vi.useFakeTimers();
    const writes: string[] = [];
    const sync = createHistoryUrlSync({
      delayMs: 150,
      initialUrl: "/projects/decision-lab/nfl-fourth-down",
      replaceState: (url) => writes.push(url),
    });

    // No-op when URL matches initial URL
    sync.schedule("/projects/decision-lab/nfl-fourth-down");
    vi.advanceTimersByTime(300);
    expect(writes).toEqual([]);

    // 50 rapid slider input frames settle into a single replaceState call
    for (let dist = 42; dist <= 66; dist++) {
      sync.schedule(`/projects/decision-lab/nfl-fourth-down?dist=${dist}`);
      vi.advanceTimersByTime(10);
    }
    expect(writes).toEqual([]);
    vi.advanceTimersByTime(150);
    expect(writes).toEqual(["/projects/decision-lab/nfl-fourth-down?dist=66"]);

    // Dragging away and back to last written URL before debounce expires cancels the write
    sync.schedule("/projects/decision-lab/nfl-fourth-down?dist=65");
    vi.advanceTimersByTime(50);
    sync.schedule("/projects/decision-lab/nfl-fourth-down?dist=66");
    vi.advanceTimersByTime(200);
    expect(writes).toEqual(["/projects/decision-lab/nfl-fourth-down?dist=66"]);

    // flush() commits immediately and cancels pending timers
    sync.schedule("/projects/decision-lab/nfl-fourth-down?dist=52");
    sync.flush();
    vi.advanceTimersByTime(200);
    expect(writes).toEqual([
      "/projects/decision-lab/nfl-fourth-down?dist=66",
      "/projects/decision-lab/nfl-fourth-down?dist=52",
    ]);
  });

  it("swallows SecurityError from rate-limited browsers without throwing", () => {
    const sync = createHistoryUrlSync({
      delayMs: 150,
      initialUrl: "/initial",
      replaceState: () => {
        throw new Error("SecurityError: Attempt to use history.replaceState() more than 100 times");
      },
    });
    expect(() => sync.flush("/updated")).not.toThrow();
  });

  it("never invokes history.replaceState inside ResizeObserver callbacks", () => {
    const sportsScript = readRepo("src/scripts/sports-decision-lab.ts");
    const screeningScript = readRepo("src/scripts/screening-decision-lab.ts");
    const spiaScript = readRepo("src/scripts/spia-decision-lab.ts");
    expect(sportsScript).not.toContain("window.history.replaceState");
    expect(screeningScript).not.toContain("window.history.replaceState");
    expect(spiaScript).not.toContain("window.history.replaceState");
    expect(screeningScript).toContain('() => render(false, "none")');
    expect(spiaScript).toContain('() => render(false, "none", true)');
  });
});

describe("Chart scrub pointer guards, touch axis lock, and pin cleanup", () => {
  it("ignores stray pointerup without pointerdown and ignores non-primary buttons on EWPA & Regime charts", () => {
    const mockDoc = new MockNode();
    vi.stubGlobal("document", mockDoc);
    vi.stubGlobal("Node", MockNode);

    const ewpaSvg = new MockNode();
    const ewpaApplyBtn = new MockNode();
    const ewpaScrubs: Array<number | null> = [];
    const ewpaApplies: number[] = [];
    let currentScrubDist: number | null = null;

    bindEwpaChartScrub(ewpaSvg as unknown as SVGSVGElement, {
      getGeometry: () => ({
        W: 400,
        padL: 0,
        plotW: 400,
        minDist: 42,
        maxDist: 66,
        points: [],
      }),
      getCurrentDistance: () => 59,
      getScrubDistance: () => currentScrubDist,
      keepOpenInside: ewpaApplyBtn as unknown as Element,
      onScrub: (d) => {
        currentScrubDist = d;
        ewpaScrubs.push(d);
      },
      onApply: (d) => {
        currentScrubDist = null;
        ewpaApplies.push(d);
      },
    });

    // Stray pointerup (e.g. releasing slider drag over SVG) must NOT apply
    ewpaSvg.dispatch("pointerup", { pointerType: "mouse", button: 0, clientX: 200 });
    expect(ewpaApplies).toEqual([]);

    // Right-click (button 2) must NOT scrub or apply
    ewpaSvg.dispatch("pointerdown", { pointerType: "mouse", button: 2, clientX: 200 });
    ewpaSvg.dispatch("pointerup", { pointerType: "mouse", button: 2, clientX: 200 });
    expect(ewpaScrubs).toEqual([]);
    expect(ewpaApplies).toEqual([]);

    // Legitimate primary-button click DOES scrub and apply
    ewpaSvg.dispatch("pointerdown", { pointerType: "mouse", button: 0, clientX: 200 });
    ewpaSvg.dispatch("pointerup", { pointerType: "mouse", button: 0, clientX: 200 });
    expect(ewpaScrubs).toEqual([54]);
    expect(ewpaApplies).toEqual([54]);

    // Touch tap pins, then clicking applyScrubBtn clears touchPinned so pointerleave resets cleanly
    ewpaSvg.dispatch("touchstart", { touches: [{ clientX: 100, clientY: 100 }] });
    ewpaSvg.dispatch("touchend", { changedTouches: [{ clientX: 100, clientY: 100 }] });
    expect(currentScrubDist).toBe(48);
    ewpaApplyBtn.dispatch("click");
    ewpaScrubs.length = 0;
    ewpaSvg.dispatch("pointerleave", { pointerType: "mouse" });
    expect(ewpaScrubs).toEqual([null]);

    // Same pointer guards on Screening Regime chart
    const regimeSvg = new MockNode();
    const regimeApplies: number[] = [];
    const regimeScrubs: Array<number | null> = [];
    bindRegimeChartScrub(regimeSvg as unknown as SVGSVGElement, {
      getGeometry: () =>
        ({
          W: 400,
          padL: 0,
          plotW: 400,
        }) as never,
      getCurrentPrevalence: () => 0.015,
      getScrubPrevalence: () => null,
      onScrub: (p) => regimeScrubs.push(p),
      onApply: (p) => regimeApplies.push(p),
    });

    regimeSvg.dispatch("pointerup", { pointerType: "mouse", button: 0, clientX: 200 });
    regimeSvg.dispatch("pointerdown", { pointerType: "mouse", button: 2, clientX: 200 });
    regimeSvg.dispatch("pointerup", { pointerType: "mouse", button: 2, clientX: 200 });
    expect(regimeScrubs).toEqual([]);
    expect(regimeApplies).toEqual([]);

    // Same pointer guards on Study 03 SPIA chart scrubber
    const spiaSvg = new MockNode();
    const spiaApplies: number[] = [];
    const spiaScrubs: Array<number | null> = [];
    bindAxisScrub<number>(spiaSvg as unknown as SVGSVGElement, {
      getGeometry: () => ({ W: 400, padL: 0, plotW: 400 }),
      fracToValue: (frac) => Math.round(65 + frac * 35),
      getCurrentValue: () => 85,
      getScrubValue: () => null,
      stepValue: () => null,
      isSameValue: (a, b) => a === b,
      onScrub: (v) => spiaScrubs.push(v),
      onApply: (v) => spiaApplies.push(v),
    });

    spiaSvg.dispatch("pointerup", { pointerType: "mouse", button: 0, clientX: 200 });
    spiaSvg.dispatch("pointerdown", { pointerType: "mouse", button: 2, clientX: 200 });
    spiaSvg.dispatch("pointerup", { pointerType: "mouse", button: 2, clientX: 200 });
    expect(spiaScrubs).toEqual([]);
    expect(spiaApplies).toEqual([]);
  });

  it("ignores vertical touch scrolling on calibration chart and focuses on tap or horizontal scrub", () => {
    const mockDoc = new MockNode();
    vi.stubGlobal("document", mockDoc);
    vi.stubGlobal("Node", MockNode);

    const calSvg = new MockNode();
    const focused: Array<number | null> = [];
    const bins = [
      { pred_mean: 0.2, obs_rate: 0.21, n: 20 },
      { pred_mean: 0.8, obs_rate: 0.82, n: 30 },
    ];

    bindCalibrationChartScrub(
      calSvg as unknown as SVGSVGElement,
      bins,
      () => ({ W: 400, calX: (p: number) => p * 400 }) as never,
      (idx) => focused.push(idx)
    );

    // Vertical touch scroll must NOT pin or focus any bin
    calSvg.dispatch("touchstart", { touches: [{ clientX: 100, clientY: 100 }] });
    calSvg.dispatch("touchmove", { touches: [{ clientX: 103, clientY: 140 }] });
    calSvg.dispatch("touchend", { changedTouches: [{ clientX: 103, clientY: 140 }] });
    expect(focused).toEqual([]);

    // Horizontal touch scrub DOES focus nearest bin
    calSvg.dispatch("touchstart", { touches: [{ clientX: 50, clientY: 100 }] });
    calSvg.dispatch("touchmove", { touches: [{ clientX: 320, clientY: 102 }] });
    calSvg.dispatch("touchend", { changedTouches: [{ clientX: 320, clientY: 102 }] });
    expect(focused).toEqual([1]);
  });
});

describe("Lightbox high-res srcset resolution & clipboard fallback", () => {
  it("selects the largest width descriptor from srcset (e.g. 1440w over 640w) and honors data-lightbox-src", () => {
    expect(
      pickLargestSrcsetUrl(
        "/_astro/screen.640.webp 640w, /_astro/screen.1440.webp 1440w, /_astro/screen.1024.webp 1024w"
      )
    ).toBe("/_astro/screen.1440.webp");
    expect(pickLargestSrcsetUrl("/_astro/a.webp 1x, /_astro/b.webp 2x")).toBe("/_astro/b.webp");
    expect(pickLargestSrcsetUrl("")).toBeNull();
    expect(pickLargestSrcsetUrl(null)).toBeNull();

    vi.stubGlobal("document", {
      documentElement: { classList: { contains: (cls: string) => cls === "light" } },
    });

    const lightImg = {
      alt: "Dashboard light",
      currentSrc: "/_astro/dash.640.webp",
      dataset: {} as Record<string, string | undefined>,
      getAttribute: (name: string) =>
        name === "srcset"
          ? "/_astro/dash.640.webp 640w, /_astro/dash.1024.webp 1024w, /_astro/dash.1440.webp 1440w"
          : "/_astro/dash.640.webp",
    };
    const trigger = {
      querySelector: (selector: string) => (selector === "img.theme-img-light" ? lightImg : null),
    };
    expect(resolveTriggerImage(trigger as unknown as HTMLButtonElement)).toEqual({
      src: "/_astro/dash.1440.webp",
      alt: "Dashboard light",
    });

    lightImg.dataset.lightboxSrc = "/_astro/dash.custom.webp";
    expect(resolveTriggerImage(trigger as unknown as HTMLButtonElement)).toEqual({
      src: "/_astro/dash.custom.webp",
      alt: "Dashboard light",
    });
  });

  it("announces clipboard success in live region and falls back to execCommand when Clipboard API rejects", async () => {
    vi.useFakeTimers();
    const btn = new MockNode();
    const live = new MockNode();
    let copiedText = "";
    const execCommand = vi.fn(() => true);

    const mockTextarea = {
      value: "",
      className: "",
      tabIndex: 0,
      setAttribute: vi.fn(),
      focus: vi.fn(),
      select: vi.fn(),
      setSelectionRange: vi.fn(),
      remove: vi.fn(),
    };
    const mockDocument = {
      body: {
        appendChild: (node: typeof mockTextarea) => {
          copiedText = node.value;
        },
      },
      activeElement: null,
      createElement: () => mockTextarea,
      execCommand,
    };

    vi.stubGlobal("document", mockDocument);
    vi.stubGlobal("HTMLElement", MockNode);
    vi.stubGlobal("navigator", {
      clipboard: {
        writeText: vi.fn(() => Promise.reject(new Error("NotAllowedError"))),
      },
    });

    bindCopyLinkButton(
      btn as unknown as HTMLButtonElement,
      () => "https://apadgett.com/projects/decision-lab/nfl-fourth-down?dist=52",
      { liveRegion: live as unknown as HTMLElement }
    );

    btn.dispatch("click");
    await vi.waitFor(() => {
      expect(btn.textContent).toBe("Copied");
    });
    expect(copiedText).toBe("https://apadgett.com/projects/decision-lab/nfl-fourth-down?dist=52");
    expect(mockTextarea.className).toBe("sr-only");
    expect(execCommand).toHaveBeenCalledWith("copy");
    expect(live.textContent).toBe("Link copied to clipboard.");

    vi.advanceTimersByTime(1800);
    expect(btn.textContent).toBe("Copy link");
  });
});

describe("WCAG 2.1 AA, print styles, security headers, and CI browser-verify invariants", () => {
  it("keeps header home link accessible name synced to Andrew Padgett without label-content-name-mismatch", () => {
    for (const rel of [
      "index.html",
      "projects/index.html",
      "cv/index.html",
      "writing/index.html",
    ]) {
      const html = readDist(rel);
      const homeLink = html.match(/<header\b[\s\S]*?(<a\b[^>]*href="\/"[^>]*>)([\s\S]*?)<\/a>/i);
      expect(homeLink, `missing header home link in ${rel}`).not.toBeNull();
      expect(
        homeLink![1],
        `header home link should not override visible text with aria-label in ${rel}`
      ).not.toContain("aria-label=");
      expect(homeLink![2], `monogram span missing aria-hidden in ${rel}`).toMatch(
        /<span\b[^>]*aria-hidden="true"[^>]*>\s*AP\s*<\/span>/i
      );
      expect(homeLink![2], `name span should use sr-only sm:not-sr-only in ${rel}`).toMatch(
        /<span\b[^>]*\bsr-only\b[^>]*\bsm:not-sr-only\b[^>]*>\s*Andrew Padgett\s*<\/span>/i
      );
    }
  });

  it("renders resting underline on screening-thresholds PubMed citation link", () => {
    const html = readDist("projects/decision-lab/screening-thresholds/index.html");
    const pubmed = html.match(
      /<a\b[^>]*href="https:\/\/pubmed\.ncbi\.nlm\.nih\.gov\/30932247\/"[^>]*>/i
    );
    expect(pubmed, "missing PubMed link").not.toBeNull();
    expect(pubmed![0]).toMatch(/\bunderline\b/);
    expect(pubmed![0]).toContain("underline-offset-2");
    expect(pubmed![0]).not.toContain("hover:underline");
  });

  it("fixes lightbox dialog markup (no empty src, aria-live, Previous/Next accessible names)", () => {
    const html = readDist("projects/personal-finance/index.html");
    const dialog = html.match(/<dialog\b[^>]*id="screenshot-lightbox"[\s\S]*?<\/dialog>/i)?.[0];
    expect(dialog, "missing lightbox dialog").toBeTruthy();

    expect(dialog).not.toMatch(/id="lightbox-img"[^>]*\bsrc=""/i);
    expect(dialog).toMatch(/id="lightbox-title"[^>]*aria-live="polite"/i);
    expect(dialog).toMatch(/id="lightbox-counter"[^>]*aria-live="polite"/i);
    expect(dialog).toMatch(
      /id="lightbox-prev"[^>]*aria-label="Previous screenshot"[^>]*>[\s\S]*?<span[^>]*aria-hidden="true"[^>]*>[^<]*<\/span>\s*Previous\s*<\/button>/i
    );
    expect(dialog).toMatch(
      /id="lightbox-next"[^>]*aria-label="Next screenshot"[^>]*>\s*Next\s*<span[^>]*aria-hidden="true"[^>]*>[^<]*<\/span>\s*<\/button>/i
    );
  });

  it("allows 0 timeouts on #lab-timeouts slider and removes redundant local print accent override", () => {
    const nflHtml = readDist("projects/decision-lab/nfl-fourth-down/index.html");
    const timeoutInput = nflHtml.match(/<input\b[^>]*id="lab-timeouts"[^>]*>/i)?.[0];
    expect(timeoutInput, "missing #lab-timeouts input").toBeTruthy();
    expect(timeoutInput).toContain('min="0"');

    const appCss = readRepo("src/styles/app.css");
    expect(appCss).not.toContain("@media print");

    const astroCssFiles = fs
      .readdirSync(path.join(distDir, "_astro"))
      .filter((f) => f.endsWith(".css"));
    const combinedCss = astroCssFiles
      .map((f) => fs.readFileSync(path.join(distDir, "_astro", f), "utf8"))
      .join("\n");
    expect(combinedCss).toContain("--pd-color-blue:#276084");
  });

  it("keeps strict CSP (connect-src 'none', script-src 'self') and wires browser-verify.yml@v2", () => {
    const headers = readRepo("public/_headers");
    expect(headers).toContain("connect-src 'none'");
    expect(headers).toContain("script-src 'self'");
    expect(headers).not.toContain("cloudflareinsights.com");

    const ci = readRepo(".github/workflows/ci-cd.yml");
    expect(ci).toContain("padgett-andrew/workflows/.github/workflows/browser-verify.yml@v2");
    expect(ci).toContain("needs: [preview]");
    expect(ci).toContain("require-csp: true");
    expect(ci).toContain("require-hsts: true");
    expect(ci).toContain("require-coop: true");
    expect(ci).toContain("require-permissions-policy: true");
    expect(ci).toContain(
      'axe-paths: "/,/projects,/projects/decision-lab/nfl-fourth-down,/projects/decision-lab/screening-thresholds,/projects/decision-lab/spia-annuities,/writing,/cv"'
    );
  });
});
