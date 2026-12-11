(function () {
  var storageKey = "apadgett-theme";
  var theme = "dark";
  try {
    var saved = localStorage.getItem(storageKey);
    if (saved === "light" || saved === "dark") {
      theme = saved;
    } else if (window.matchMedia && window.matchMedia("(prefers-color-scheme: light)").matches) {
      theme = "light";
    }
  } catch {
    theme = "dark";
  }

  var root = document.documentElement;
  root.classList.remove("light", "dark");
  root.classList.add(theme);
  root.setAttribute("data-theme", theme);
})();
