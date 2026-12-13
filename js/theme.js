(() => {
  const storageKey = "instrumental-theme";
  const root = document.documentElement;

  function applyTheme(theme) {
    root.dataset.theme = theme;
    const toggle = document.querySelector("[data-theme-toggle]");
    if (toggle) toggle.checked = theme === "light";
  }

  let savedTheme;
  try {
    savedTheme = localStorage.getItem(storageKey);
  } catch {}
  applyTheme(savedTheme === "light" ? "light" : "dark");

  document.addEventListener("change", (event) => {
    const toggle = event.target;
    if (!toggle.matches("[data-theme-toggle]")) return;
    const theme = toggle.checked ? "light" : "dark";
    applyTheme(theme);
    try {
      localStorage.setItem(storageKey, theme);
    } catch {}
  });

  window.addEventListener("storage", (event) => {
    if (event.key === storageKey || event.key === null) {
      applyTheme(event.newValue === "light" ? "light" : "dark");
    }
  });
})();
