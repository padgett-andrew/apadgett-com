function initCvPrint(): void {
  const btn = document.getElementById("cv-print-btn");
  if (!(btn instanceof HTMLButtonElement)) return;
  btn.addEventListener("click", () => {
    window.print();
  });
}

if (document.readyState === "loading") {
  document.addEventListener("DOMContentLoaded", initCvPrint, { once: true });
} else {
  initCvPrint();
}
