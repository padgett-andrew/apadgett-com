(() => {
  var storageKey = "apadgett-theme";

  function readPreference() {
    var saved;
    try {
      saved = localStorage.getItem(storageKey);
      if (saved === "light" || saved === "dark" || saved === "system" || saved === "auto") {
        return saved === "auto" ? "system" : saved;
      }
    } catch {
      // Ignore storage errors in restricted browsing modes
    }
    return document.documentElement.getAttribute("data-theme-preference") || "system";
  }

  function applyTheme(theme, pref) {
    var root = document.documentElement;
    root.classList.remove("light", "dark");
    root.classList.add(theme);
    root.setAttribute("data-theme", theme);
    if (pref) {
      root.setAttribute("data-theme-preference", pref);
    }

    var meta = document.querySelector('meta[name="theme-color"]');
    var themeColor;
    if (meta) {
      themeColor =
        meta.getAttribute(theme === "light" ? "data-color-light" : "data-color-dark") ||
        getComputedStyle(root).getPropertyValue("--pd-bg").trim();
      if (themeColor) {
        meta.setAttribute("content", themeColor);
      }
    }

    var button = document.getElementById("theme-toggle");
    var nextLabel;
    if (button) {
      nextLabel = theme === "light" ? "Switch to dark mode" : "Switch to light mode";
      button.setAttribute("aria-label", nextLabel);
      button.setAttribute("title", nextLabel);
    }
  }

  function init() {
    var pref = readPreference();
    var current = document.documentElement.classList.contains("light") ? "light" : "dark";
    var mq;
    var onSystemChange;
    applyTheme(current, pref);

    if (typeof window.matchMedia === "function") {
      mq = window.matchMedia("(prefers-color-scheme: light)");
      onSystemChange = (e) => {
        if (readPreference() === "system") {
          applyTheme(e.matches ? "light" : "dark", "system");
        }
      };
      if (mq && typeof mq.addEventListener === "function") {
        mq.addEventListener("change", onSystemChange);
      } else if (mq && typeof mq.addListener === "function") {
        mq.addListener(onSystemChange);
      }
    }

    var button = document.getElementById("theme-toggle");
    if (!button) return;

    button.addEventListener("click", () => {
      var isLight = document.documentElement.classList.contains("light");
      var next = isLight ? "dark" : "light";
      try {
        localStorage.setItem(storageKey, next);
      } catch {
        // Ignore storage errors in restricted browsing modes
      }
      applyTheme(next, next);
    });
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", init);
  } else {
    init();
  }
})();
