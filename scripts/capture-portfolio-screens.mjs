#!/usr/bin/env node
/**
 * Reusable zero-dependency portfolio screenshot studio using Chrome DevTools Protocol.
 * Captures Dark & Light Desktop (1440x900) and Mobile (390x844 @2x -> 780x1688) PNGs
 * across live portfolio apps plus a read-only local server for @apadgett/design.
 *
 * Usage:
 *   node capture-portfolio-screens.mjs [--out ./dir] [--only finance,weather] [--design-dist ../padgett-design/dist]
 */

import { spawn } from "node:child_process";
import fs from "node:fs";
import http from "node:http";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));

const SHOWCASE_WEATHER_CITIES = [
  { label: "Boston, MA", lat: 42.3601, lon: -71.0589 },
  { label: "Buffalo, NY", lat: 42.8864, lon: -78.8784 },
  { label: "Seattle, WA", lat: 47.6062, lon: -122.3321 },
  { label: "Chicago, IL", lat: 41.8781, lon: -87.6298 },
  { label: "Miami, FL", lat: 25.7617, lon: -80.1918 },
  { label: "Denver, CO", lat: 39.7392, lon: -104.9903 },
  { label: "Minneapolis, MN", lat: 44.9778, lon: -93.265 },
];

const MIME_TYPES = {
  ".css": "text/css; charset=utf-8",
  ".html": "text/html; charset=utf-8",
  ".ico": "image/x-icon",
  ".js": "application/javascript; charset=utf-8",
  ".json": "application/json; charset=utf-8",
  ".png": "image/png",
  ".svg": "image/svg+xml",
  ".webp": "image/webp",
  ".woff2": "font/woff2",
};

function parseArgs(argv) {
  const opts = {
    outDir: __dirname,
    only: null,
    chromePath: process.env.CHROME_PATH || "",
    designDist: path.resolve(__dirname, "../padgett-design/dist"),
    timezone: "America/Chicago",
    weatherCity: null,
  };
  for (let i = 0; i < argv.length; i += 1) {
    const flag = argv[i];
    const next = argv[i + 1];
    if (flag === "--out" && next) {
      opts.outDir = path.resolve(next);
      i += 1;
    } else if (flag === "--only" && next) {
      opts.only = new Set(next.split(",").map((s) => s.trim()).filter(Boolean));
      i += 1;
    } else if (flag === "--chrome" && next) {
      opts.chromePath = next;
      i += 1;
    } else if (flag === "--design-dist" && next) {
      opts.designDist = path.resolve(next);
      i += 1;
    } else if (flag === "--tz" && next) {
      opts.timezone = next;
      i += 1;
    } else if (flag === "--weather-city" && next) {
      const [latStr, lonStr, ...rest] = next.split(",");
      opts.weatherCity = {
        lat: Number(latStr),
        lon: Number(lonStr),
        label: rest.join(",").trim() || `${latStr},${lonStr}`,
      };
      i += 1;
    }
  }
  return opts;
}

function findChrome(explicitPath) {
  const candidates = [
    explicitPath,
    "/usr/bin/google-chrome",
    "/usr/bin/chromium",
    "/usr/bin/chromium-browser",
    "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome",
  ].filter(Boolean);
  for (const candidate of candidates) {
    if (fs.existsSync(candidate)) return candidate;
  }
  throw new Error("Chrome/Chromium executable not found. Pass --chrome /path/to/chrome.");
}

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

function startStaticServer(rootDir) {
  return new Promise((resolve, reject) => {
    const server = http.createServer((req, res) => {
      const cleanUrl = (req.url || "/").split("?")[0];
      const rel = cleanUrl === "/" ? "index.html" : cleanUrl.replace(/^\/+/, "");
      let filePath = path.join(rootDir, rel);
      if (!filePath.startsWith(rootDir)) {
        res.writeHead(403);
        res.end();
        return;
      }
      if (!fs.existsSync(filePath) || fs.statSync(filePath).isDirectory()) {
        filePath = path.join(rootDir, "index.html");
      }
      const ext = path.extname(filePath).toLowerCase();
      res.writeHead(200, { "Content-Type": MIME_TYPES[ext] || "application/octet-stream" });
      fs.createReadStream(filePath).pipe(res);
    });
    server.on("error", reject);
    server.listen(0, "127.0.0.1", () => {
      const addr = server.address();
      resolve({
        url: `http://127.0.0.1:${addr.port}`,
        close: () => new Promise((done) => server.close(done)),
      });
    });
  });
}

async function launchChrome(chromePath) {
  const userDataDir = fs.mkdtempSync(path.join("/tmp", "cdp-studio-"));
  const proc = spawn(
    chromePath,
    [
      "--headless=new",
      "--remote-debugging-port=0",
      "--no-sandbox",
      "--disable-gpu",
      "--disable-dev-shm-usage",
      "--hide-scrollbars",
      "--disable-background-timer-throttling",
      `--user-data-dir=${userDataDir}`,
      "about:blank",
    ],
    { stdio: ["ignore", "pipe", "pipe"] }
  );

  const wsUrl = await new Promise((resolve, reject) => {
    let stderr = "";
    const timer = setTimeout(() => reject(new Error(`Chrome startup timeout: ${stderr}`)), 15000);
    proc.stderr.on("data", (chunk) => {
      stderr += chunk.toString();
      const match = stderr.match(/DevTools listening on (ws:\/\/[^\s]+)/);
      if (match) {
        clearTimeout(timer);
        resolve(match[1]);
      }
    });
    proc.once("exit", (code) => {
      clearTimeout(timer);
      reject(new Error(`Chrome exited early (${code}): ${stderr}`));
    });
  });

  const ws = new WebSocket(wsUrl);
  await new Promise((resolve, reject) => {
    ws.addEventListener("open", resolve, { once: true });
    ws.addEventListener("error", reject, { once: true });
  });

  let nextId = 1;
  const pending = new Map();
  const listeners = new Set();

  ws.addEventListener("message", (event) => {
    const msg = JSON.parse(String(event.data));
    if (msg.id && pending.has(msg.id)) {
      const { resolve, reject } = pending.get(msg.id);
      pending.delete(msg.id);
      if (msg.error) reject(new Error(`${msg.error.code}: ${msg.error.message}`));
      else resolve(msg.result);
    } else {
      for (const fn of listeners) fn(msg);
    }
  });

  const send = (method, params = {}, sessionId = undefined) =>
    new Promise((resolve, reject) => {
      const id = nextId++;
      pending.set(id, { resolve, reject });
      const payload = sessionId ? { id, method, params, sessionId } : { id, method, params };
      ws.send(JSON.stringify(payload));
    });

  return {
    send,
    onEvent: (fn) => {
      listeners.add(fn);
      return () => listeners.delete(fn);
    },
    async close() {
      const exited = new Promise((resolve) => {
        if (proc.exitCode !== null) resolve();
        else proc.once("exit", resolve);
      });
      try {
        await send("Browser.close");
      } catch {
        // Ignore close errors
      }
      ws.close();
      proc.kill("SIGTERM");
      await Promise.race([exited, sleep(1500)]);
      try {
        fs.rmSync(userDataDir, { recursive: true, force: true, maxRetries: 5, retryDelay: 150 });
      } catch {
        // Ignore lingering temp profile locks
      }
    },
  };
}

function pngDimensions(buf) {
  return { width: buf.readUInt32BE(16), height: buf.readUInt32BE(20) };
}

async function withSession(chrome, config, fn) {
  const { browserContextId } = await chrome.send("Target.createBrowserContext", {
    disposeOnDetach: true,
  });
  const { targetId } = await chrome.send("Target.createTarget", {
    url: "about:blank",
    browserContextId,
  });
  const { sessionId } = await chrome.send("Target.attachToTarget", {
    targetId,
    flatten: true,
  });
  const send = (method, params = {}) => chrome.send(method, params, sessionId);

  let inflight = 0;
  let lastActivity = Date.now();
  const off = chrome.onEvent((msg) => {
    if (msg.sessionId !== sessionId) return;
    if (msg.method === "Network.requestWillBeSent") {
      inflight += 1;
      lastActivity = Date.now();
    } else if (msg.method === "Network.loadingFinished" || msg.method === "Network.loadingFailed") {
      inflight = Math.max(0, inflight - 1);
      lastActivity = Date.now();
    }
  });

  await send("Page.enable");
  await send("Network.enable");
  await send("Runtime.enable");
  await send("Emulation.setDeviceMetricsOverride", {
    width: config.width,
    height: config.height,
    deviceScaleFactor: config.scale,
    mobile: config.mobile,
  });
  await send("Emulation.setEmulatedMedia", {
    features: [{ name: "prefers-color-scheme", value: config.mode }],
  });
  await send("Emulation.setTimezoneOverride", { timezoneId: config.timezone });

  if (config.cookies?.length) {
    await send("Network.setCookies", { cookies: config.cookies });
  }
  if (config.initScript) {
    await send("Page.addScriptToEvaluateOnNewDocument", { source: config.initScript });
  }

  const evalJs = async (expression) => {
    const res = await send("Runtime.evaluate", {
      expression,
      awaitPromise: true,
      returnByValue: true,
    });
    if (res.exceptionDetails) {
      throw new Error(res.exceptionDetails.text || "Runtime evaluation failed");
    }
    return res.result?.value;
  };

  const waitSettled = async (extraMs = 1500, timeoutMs = 15000) => {
    const start = Date.now();
    while (Date.now() - start < timeoutMs) {
      if (inflight === 0 && Date.now() - lastActivity >= 600) break;
      await sleep(150);
    }
    await evalJs(`(async () => {
      if (document.fonts) await document.fonts.ready;
      const imgs = Array.from(document.querySelectorAll('img')).filter((i) => i.loading !== 'lazy');
      await Promise.all(imgs.map((i) => i.complete ? null : new Promise((r) => { i.onload = r; i.onerror = r; setTimeout(r, 2500); })));
    })()`);
    await sleep(extraMs);
  };

  const goto = async (url, extraMs = 1800) => {
    inflight = 0;
    lastActivity = Date.now();
    await send("Page.navigate", { url });
    await sleep(400);
    await waitSettled(extraMs);
  };

  const waitForText = async (needle, timeoutMs = 15000) => {
    const start = Date.now();
    const escaped = JSON.stringify(needle);
    while (Date.now() - start < timeoutMs) {
      const ok = await evalJs(`(() => (document.body?.innerText || "").includes(${escaped}))()`);
      if (ok) return true;
      await sleep(200);
    }
    return false;
  };

  const capture = async (filePath) => {
    const { data } = await send("Page.captureScreenshot", { format: "png", fromSurface: true });
    const buf = Buffer.from(data, "base64");
    fs.writeFileSync(filePath, buf);
    return { ...pngDimensions(buf), bytes: buf.length };
  };

  try {
    return await fn({ send, evalJs, waitSettled, waitForText, goto, capture });
  } finally {
    off();
    try {
      await chrome.send("Target.disposeBrowserContext", { browserContextId });
    } catch {
      // Ignore cleanup errors
    }
  }
}

async function pickActiveWeatherCity(override) {
  if (override) return { ...override, preferLiquid: true };
  let best = { ...SHOWCASE_WEATHER_CITIES[0], score: -1, preferLiquid: true };
  for (const city of SHOWCASE_WEATHER_CITIES) {
    try {
      const res = await fetch(
        `https://weather.apadgett.com/api/weather/ensemble?lat=${city.lat}&lon=${city.lon}`,
        { signal: AbortSignal.timeout(8000) }
      );
      if (!res.ok) continue;
      const data = await res.json();
      const h24 = data?.windows?.h24 || {};
      const h72 = data?.windows?.h72 || {};
      const qpf = Number(h24?.qpfIn?.p50 || 0);
      const snow = Number(h72?.snowIn?.p50 || 0);
      const agreement = Number(h24?.agreementPct || 0);
      const score = agreement + qpf * 45 + snow * 18;
      if (score > best.score) {
        best = { ...city, score, preferLiquid: qpf >= 0.25 && snow < 0.8 };
      }
    } catch {
      // Continue sampling remaining showcase cities
    }
  }
  return best;
}

const VIEWPORTS = {
  desktop: { width: 1440, height: 900, scale: 1, mobile: false },
  mobile: { width: 390, height: 844, scale: 2, mobile: true },
};

async function run() {
  const opts = parseArgs(process.argv.slice(2));
  fs.mkdirSync(opts.outDir, { recursive: true });
  const shouldRun = (app) => !opts.only || opts.only.has(app);
  const chromePath = findChrome(opts.chromePath);
  const chrome = await launchChrome(chromePath);
  const manifest = [];
  let staticServer = null;

  const record = (entry, meta) => {
    const item = {
      ...entry,
      width: meta.width,
      height: meta.height,
      sizeKb: Math.round(meta.bytes / 1024),
      capturedAt: new Date().toISOString(),
    };
    manifest.push(item);
    console.log(`[ok] ${entry.file} (${meta.width}x${meta.height}, ${item.sizeKb} KB)`);
  };

  try {
    if (shouldRun("finance")) {
      const views = [
        { key: "today", path: "/", label: "Today Hub", waitText: "Foundation" },
        { key: "decisions", path: "/wealth?tab=decisions", label: "Retirement Strategy Lab", openJointLab: true, dismissDefaults: true },
        { key: "plan", path: "/wealth?tab=plan", label: "Retirement Outlook Fan Chart", waitText: "Retirement Outlook", dismissDefaults: true },
        { key: "spend", path: "/spend", label: "Spending Pace", waitText: "Net Cash Flow", ensureCleanSpend: true },
        { key: "networth", path: "/wealth", label: "Net Worth & Portfolio", waitText: "Portfolio Mix" },
        { key: "xray", path: "/wealth?tab=xray", label: "Look-Through Portfolio", waitText: "Invested Portfolio" },
        { key: "accounts", path: "/accounts", label: "Household Accounts", waitText: "Cash & Banking" },
      ];
      for (const vpName of ["desktop", "mobile"]) {
        for (const mode of ["dark", "light"]) {
          await withSession(
            chrome,
            {
              ...VIEWPORTS[vpName],
              mode,
              timezone: opts.timezone,
              cookies: [{ name: "hf-theme", value: mode, domain: "finance-demo.apadgett.com", path: "/" }],
              initScript: `localStorage.setItem("hf-theme", "${mode}");`,
            },
            async ({ goto, evalJs, waitSettled, waitForText, capture }) => {
              for (const view of views) {
                const url = `https://finance-demo.apadgett.com${view.path}`;
                await goto(url, 1800);
                if (view.waitText) await waitForText(view.waitText, 15000);
                if (view.openJointLab) {
                  await waitForText("Tune Strategy", 15000);
                  await evalJs(`(() => {
                    const el = Array.from(document.querySelectorAll('a, button'))
                      .find((n) => n.textContent?.includes('Tune Strategy'));
                    if (el) el.click();
                  })()`);
                  await waitSettled(1200);
                  await waitForText("Best mix:", 15000);
                  const hasWasmErr = await evalJs(`(() => document.body.innerText.includes('WASM runtime is not initialized'))()`);
                  if (hasWasmErr) {
                    await evalJs(`(() => {
                      const btn = Array.from(document.querySelectorAll('button'))
                        .find((b) => b.textContent?.trim() === 'Try Again');
                      if (btn) btn.click();
                    })()`);
                    await waitSettled(1500);
                    await waitForText("Best mix:", 15000);
                  }
                }
                if (view.dismissDefaults) {
                  await evalJs(`(() => {
                    const btn = document.querySelector('button[aria-label*="Dismiss"], button[title*="Dismiss"]')
                      || Array.from(document.querySelectorAll('button')).find((b) => b.textContent?.trim() === '×');
                    if (btn) btn.click();
                  })()`);
                  await sleep(500);
                }
                if (view.ensureCleanSpend) {
                  const needsPrev = await evalJs(`(() => document.body.innerText.includes('$18,585'))()`);
                  if (needsPrev) {
                    await evalJs(`(() => {
                      const prev = document.querySelector('button[aria-label*="Previous"]')
                        || Array.from(document.querySelectorAll('button')).find((b) => b.textContent?.trim() === '‹');
                      if (prev) prev.click();
                    })()`);
                    await waitSettled(2000);
                  }
                }
                const file = `finance-${vpName}-${view.key}-${mode}.png`;
                const finalUrl = view.openJointLab
                  ? "https://finance-demo.apadgett.com/wealth?tab=decisions&lab=joint"
                  : url;
                const meta = await capture(path.join(opts.outDir, file));
                record({ app: "personal-finance", view: view.key, label: view.label, viewport: vpName, mode, url: finalUrl, file }, meta);
              }
            }
          );
        }
      }
    }

    if (shouldRun("weather")) {
      const city = await pickActiveWeatherCity(opts.weatherCity);
      console.log(`[weather] Selected active city: ${city.label} (${city.lat}, ${city.lon})`);
      const views = [
        { key: "overview", tab: "today", label: `Today Briefing (${city.label})`, extraMs: 2600 },
        { key: "models", tab: "models", label: `Models & 96h Spread (${city.label})`, extraMs: 2400, clickLiquid: city.preferLiquid },
        { key: "radar", tab: "radar", label: `Sandwiched Storm Radar (${city.label})`, extraMs: 3800 },
      ];
      for (const vpName of ["desktop", "mobile"]) {
        for (const mode of ["dark", "light"]) {
          await withSession(
            chrome,
            {
              ...VIEWPORTS[vpName],
              mode,
              timezone: opts.timezone,
              initScript: `localStorage.setItem("weather:theme-preference:v1", "${mode}");`,
            },
            async ({ goto, evalJs, capture }) => {
              for (const view of views) {
                const url = `https://weather.apadgett.com/?lat=${city.lat}&lon=${city.lon}&tab=${view.tab}`;
                await goto(url, view.extraMs);
                if (view.clickLiquid) {
                  await evalJs(`(() => {
                    const el = Array.from(document.querySelectorAll('button, [role="radio"]'))
                      .find((n) => n.textContent?.trim() === 'Liquid');
                    if (el) el.click();
                  })()`);
                  await sleep(900);
                }
                const file =
                  vpName === "desktop"
                    ? `weather-${view.key}-${mode}.png`
                    : `weather-mobile-${view.key}-${mode}.png`;
                const meta = await capture(path.join(opts.outDir, file));
                record({ app: "weather", view: view.key, label: view.label, viewport: vpName, mode, url, file }, meta);
              }
            }
          );
        }
      }
    }

    if (shouldRun("macros")) {
      for (const vpName of ["desktop", "mobile"]) {
        for (const mode of ["dark", "light"]) {
          await withSession(
            chrome,
            {
              ...VIEWPORTS[vpName],
              mode,
              timezone: opts.timezone,
              initScript: `localStorage.setItem("themePreference", "${mode}");`,
            },
            async ({ goto, evalJs, waitSettled, capture }) => {
              const entryUrl = "https://macros.apadgett.com/?demo=1";
              await goto(entryUrl, 2200);
              const todayFile = vpName === "desktop" ? `macros-today-${mode}.png` : `macros-mobile-today-${mode}.png`;
              record(
                { app: "macros", view: "today", label: "Today Dashboard", viewport: vpName, mode, url: entryUrl, file: todayFile },
                await capture(path.join(opts.outDir, todayFile))
              );

              const navViews = [
                { key: "log", href: "/log", label: "Nutrition Log" },
                { key: "training", href: "/training", label: "Training & Body Trends" },
                ...(vpName === "desktop" ? [{ key: "kitchen", href: "/kitchen", label: "Kitchen Library" }] : []),
              ];
              for (const nv of navViews) {
                await evalJs(`(() => {
                  const link = document.querySelector('a[href="${nv.href}"]')
                    || Array.from(document.querySelectorAll('a')).find((a) => a.textContent?.trim() === '${nv.key[0].toUpperCase() + nv.key.slice(1)}');
                  if (link) link.click();
                })()`);
                await waitSettled(2000);
                const file = vpName === "desktop" ? `macros-${nv.key}-${mode}.png` : `macros-mobile-${nv.key}-${mode}.png`;
                const meta = await capture(path.join(opts.outDir, file));
                record(
                  { app: "macros", view: nv.key, label: nv.label, viewport: vpName, mode, url: `https://macros.apadgett.com${nv.href}`, file },
                  meta
                );
              }
            }
          );
        }
      }
    }

    if (shouldRun("kantorei")) {
      for (const vpName of ["desktop", "mobile"]) {
        await withSession(
          chrome,
          { ...VIEWPORTS[vpName], mode: "light", timezone: opts.timezone },
          async ({ goto, evalJs, waitSettled, capture }) => {
            await goto("https://demo.kantorei.apadgett.com/portal/music", 2200);
            await evalJs(`(() => {
              const btn = Array.from(document.querySelectorAll('button')).find((b) => b.textContent?.trim() === 'Soprano 1');
              if (btn) btn.click();
            })()`);
            await waitSettled(2000);
            const portalFile = vpName === "desktop" ? "kantorei-portal.png" : "kantorei-mobile-portal.png";
            record(
              { app: "kantorei", view: "portal-music", label: "Singer Portal Music Library (Soprano 1 Demo)", viewport: vpName, mode: "light", url: "https://demo.kantorei.apadgett.com/portal/music", file: portalFile },
              await capture(path.join(opts.outDir, portalFile))
            );

            await goto("https://demo.kantorei.apadgett.com/portal", 1800);
            const dashFile = vpName === "desktop" ? "kantorei-portal-dashboard.png" : "kantorei-mobile-portal-dashboard.png";
            record(
              { app: "kantorei", view: "portal-dashboard", label: "Singer Portal Home (Soprano 1 Demo)", viewport: vpName, mode: "light", url: "https://demo.kantorei.apadgett.com/portal", file: dashFile },
              await capture(path.join(opts.outDir, dashFile))
            );

            if (vpName === "desktop") {
              await goto("https://demo.kantorei.apadgett.com/", 2000);
              record(
                { app: "kantorei", view: "home", label: "Public Concert Site", viewport: vpName, mode: "light", url: "https://demo.kantorei.apadgett.com/", file: "kantorei-home.png" },
                await capture(path.join(opts.outDir, "kantorei-home.png"))
              );

              await goto("https://demo.kantorei.apadgett.com/concerts", 1800);
              record(
                { app: "kantorei", view: "concerts", label: "Public Concerts & Tickets", viewport: vpName, mode: "light", url: "https://demo.kantorei.apadgett.com/concerts", file: "kantorei-concerts.png" },
                await capture(path.join(opts.outDir, "kantorei-concerts.png"))
              );
            }
          }
        );
      }
    }

    if (shouldRun("design") && fs.existsSync(opts.designDist)) {
      staticServer = await startStaticServer(opts.designDist);
      for (const mode of ["dark", "light"]) {
        await withSession(
          chrome,
          {
            ...VIEWPORTS.desktop,
            mode,
            timezone: opts.timezone,
            initScript: `localStorage.setItem("pd-preview-theme", "${mode}");`,
          },
          async ({ goto, evalJs, capture }) => {
            await goto(staticServer.url, 1400);
            const compFile = `design-specimen-comparator-${mode}.png`;
            record(
              { app: "padgett-design", view: "comparator", label: "Hero & Dark/Light Split Comparator", viewport: "desktop", mode, url: "https://design.apadgett.com/", file: compFile },
              await capture(path.join(opts.outDir, compFile))
            );

            await evalJs(`(() => {
              const el = document.querySelector('section[aria-label="Five signature app accents"]');
              if (el) window.scrollTo({ top: Math.max(0, el.getBoundingClientRect().top + window.scrollY - 88), behavior: "instant" });
            })()`);
            await sleep(450);
            const slicesFile = `design-specimen-slices-${mode}.png`;
            record(
              { app: "padgett-design", view: "slices", label: "Five Signature Mineral Accent Slices", viewport: "desktop", mode, url: "https://design.apadgett.com/", file: slicesFile },
              await capture(path.join(opts.outDir, slicesFile))
            );
          }
        );
      }
      await withSession(
        chrome,
        {
          ...VIEWPORTS.mobile,
          mode: "dark",
          timezone: opts.timezone,
          initScript: 'localStorage.setItem("pd-preview-theme", "dark");',
        },
        async ({ goto, capture }) => {
          await goto(staticServer.url, 1400);
          record(
            { app: "padgett-design", view: "mobile", label: "Design Specimen Mobile", viewport: "mobile", mode: "dark", url: "https://design.apadgett.com/", file: "design-specimen-mobile-dark.png" },
            await capture(path.join(opts.outDir, "design-specimen-mobile-dark.png"))
          );
        }
      );
    }

    if (shouldRun("decision-lab")) {
      const url = "https://apadgett.com/projects/decision-lab/retirement-tax";
      for (const mode of ["dark", "light"]) {
        await withSession(
          chrome,
          {
            ...VIEWPORTS.desktop,
            mode,
            timezone: opts.timezone,
            initScript: `localStorage.setItem("apadgett-theme", "${mode}");`,
          },
          async ({ goto, evalJs, waitForText, capture }) => {
            await goto(url, 2200);
            await waitForText("Solved locally in Rust/WASM", 15000);
            await sleep(600);
            const taxFile = `decision-lab-retirement-tax-${mode}.png`;
            record(
              { app: "decision-lab", view: "retirement-tax", label: "Study 04: 50-State Retirement Tax Comparator & WASM Readout", viewport: "desktop", mode, url, file: taxFile },
              await capture(path.join(opts.outDir, taxFile))
            );

            await evalJs(`(() => {
              const h = Array.from(document.querySelectorAll('h2, h3')).find((el) => el.textContent?.includes('Monte Carlo'));
              const box = h?.closest('section, article, div.tonal-panel') || h;
              if (box) {
                document.documentElement.style.scrollBehavior = "auto";
                window.scrollTo({ top: Math.max(0, box.getBoundingClientRect().top + window.scrollY - 48), behavior: "instant" });
              }
            })()`);
            await sleep(600);
            const mcFile = `decision-lab-retirement-mc-${mode}.png`;
            record(
              { app: "decision-lab", view: "retirement-mc", label: "Study 04: 1928-2025 Block-Bootstrap Monte Carlo Fan Chart", viewport: "desktop", mode, url, file: mcFile },
              await capture(path.join(opts.outDir, mcFile))
            );
          }
        );
      }
    }

    const manifestPath = path.join(opts.outDir, "manifest.json");
    let merged = manifest;
    if (opts.only && fs.existsSync(manifestPath)) {
      try {
        const prev = JSON.parse(fs.readFileSync(manifestPath, "utf8")).screenshots || [];
        const byFile = new Map(prev.map((item) => [item.file, item]));
        for (const item of manifest) byFile.set(item.file, item);
        merged = Array.from(byFile.values());
      } catch {
        merged = manifest;
      }
    }
    fs.writeFileSync(
      manifestPath,
      `${JSON.stringify({ generatedAt: new Date().toISOString(), count: merged.length, screenshots: merged }, null, 2)}\n`
    );
    console.log(`[done] Captured ${manifest.length} screenshots (${merged.length} total in manifest) -> ${manifestPath}`);
  } finally {
    if (staticServer) await staticServer.close();
    await chrome.close();
  }
}

run().catch((err) => {
  console.error("[error]", err);
  process.exit(1);
});
