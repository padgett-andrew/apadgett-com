(function () {
  var storageKey = "apadgett-theme";

  function applyTheme(theme) {
    var root = document.documentElement;
    root.classList.remove("light", "dark");
    root.classList.add(theme);
    root.setAttribute("data-theme", theme);

    var meta = document.querySelector('meta[name="theme-color"]');
    if (meta) {
      meta.setAttribute("content", theme === "light" ? "#f6f4ef" : "#0d1016");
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
    var current = document.documentElement.classList.contains("light") ? "light" : "dark";
    applyTheme(current);

    var button = document.getElementById("theme-toggle");
    if (!button) return;

    button.addEventListener("click", function () {
      var isLight = document.documentElement.classList.contains("light");
      var next = isLight ? "dark" : "light";
      try {
        localStorage.setItem(storageKey, next);
      } catch {
        // Ignore storage errors in restricted browsing modes
      }
      applyTheme(next);
    });
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", init);
  } else {
    init();
  }
})();
