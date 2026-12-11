(() => {
    const STORAGE_KEY = "instrumental-theme";
    const root = document.documentElement;

    function getTheme() {
        try {
            const saved = localStorage.getItem(STORAGE_KEY);
            return saved === "light" ? "light" : "dark";
        } catch {
            return "dark";
        }
    }

    function applyTheme(theme) {
        root.dataset.theme = theme;
        try {
            localStorage.setItem(STORAGE_KEY, theme);
        } catch {}
        const button = document.querySelector("[data-theme-toggle]");
        if (button) {
            const light = theme === "light";
            button.setAttribute("aria-label", light ? "Включить тёмную тему" : "Включить светлую тему");
            button.setAttribute("aria-pressed", String(light));
            button.innerHTML = light ? '<span class="theme-toggle__symbol" aria-hidden="true">☾</span><span class="theme-toggle__label">ТЁМНАЯ</span>' : '<span class="theme-toggle__symbol" aria-hidden="true">☀</span><span class="theme-toggle__label">СВЕТЛАЯ</span>';
        }
    }

    // Применяем сохранённую тему до отрисовки элементов.
    applyTheme(getTheme());

    function addHeaderControls() {
        const header = document.querySelector(".site-header__inner");
        if (!header) return;

        let tools = header.querySelector(".header-tools");
        if (!tools) {
            tools = document.createElement("div");
            tools.className = "header-tools";
            tools.innerHTML = `
                <a class="header-favorites" href="favorites.html" aria-label="Избранное">
                    <span class="header-favorites__heart" aria-hidden="true">♡</span>
                    <span class="header-favorites__label">ИЗБРАННОЕ</span>
                    <b class="favorites-count" data-favorites-count hidden>0</b>
                </a>`;
            const cart = header.querySelector(".header-cart");
            const account = header.querySelector(".header-account");
            header.insertBefore(tools, cart || account || null);
        }

        let toggle = header.querySelector("[data-theme-toggle]");
        if (!toggle) {
            toggle = document.createElement("button");
            toggle.className = "theme-toggle";
            toggle.type = "button";
            toggle.dataset.themeToggle = "";
            toggle.innerHTML = '<span class="theme-toggle__symbol" aria-hidden="true">☀</span>';
        }
        const account = header.querySelector(".header-account");
        if (account) account.insertAdjacentElement("afterend", toggle);
        else header.append(toggle);
        applyTheme(getTheme());
    }

    document.addEventListener("DOMContentLoaded", addHeaderControls);
    if (document.readyState !== "loading") addHeaderControls();

    document.addEventListener("click", event => {
        const button = event.target.closest("[data-theme-toggle]");
        if (!button) return;
        applyTheme(root.dataset.theme === "light" ? "dark" : "light");
    });

    window.addEventListener("storage", event => {
        if (event.key === STORAGE_KEY) {
            root.dataset.theme = event.newValue === "light" ? "light" : "dark";
            applyTheme(root.dataset.theme);
        }
    });
})();
