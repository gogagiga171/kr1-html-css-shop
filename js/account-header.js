(() => {
  const controls = document.querySelector(".header-tools");
  if (!controls) return;

  const page = location.pathname.split("/").pop();
  const currentPage = (href) => (page === href ? ' aria-current="page"' : "");
  controls.innerHTML = `
    <label class="header-control theme-toggle">
      <input type="checkbox" role="switch" aria-label="Светлая тема" data-theme-toggle
        ${document.documentElement.dataset.theme === "light" ? "checked" : ""}>
      <span class="theme-toggle__track" aria-hidden="true">
        <svg class="theme-toggle__moon" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.4" stroke-linecap="round" stroke-linejoin="round"><path d="M7.5 2.2a5.8 5.8 0 1 0 6.3 7 5.3 5.3 0 0 1-6.3-7Z"/></svg>
        <svg class="theme-toggle__sun" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.4" stroke-linecap="round"><circle cx="8" cy="8" r="2.7"/><path d="M8 1.5v1m0 11v1m6.5-6.5h-1m-11 0h-1m11.1-4.6-.7.7m-7.8 7.8-.7.7m9.2 0-.7-.7M4.1 4.1l-.7-.7"/></svg>
      </span>
      <span class="header-control__label" aria-hidden="true">Тема</span>
    </label>
    <a class="header-control header-favorites" href="favorites.html" aria-label="Избранное"${currentPage("favorites.html")}>
      <svg class="header-control__icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M20.8 8.5c0 3.7-5 7.6-8.8 10.1C8.2 16.1 3.2 12.2 3.2 8.5a4.5 4.5 0 0 1 8.8-1 4.5 4.5 0 0 1 8.8 1Z"/></svg>
      <span class="header-control__label">Избранное</span>
      <span class="header-control__badge" data-favorites-count hidden>0</span>
    </a>
    <a class="header-control header-cart" href="cart.html" aria-label="Корзина"${currentPage("cart.html")}>
      <svg class="header-control__icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M2.5 4h3l2.2 11h10.7l2.6-7.5H6.2"/><circle cx="9.5" cy="19.5" r="1"/><circle cx="17.5" cy="19.5" r="1"/></svg>
      <span class="header-control__label">Корзина</span>
      <span class="header-control__badge" data-cart-count hidden>0</span>
    </a>
    <a class="header-control header-account" href="profile.html" aria-label="Профиль"${currentPage("profile.html")}>
      <svg class="header-control__icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="8" r="3.3"/><path d="M5 19.5c.3-3.1 3.1-5.3 7-5.3s6.7 2.2 7 5.3"/></svg>
      <span class="header-control__label">Профиль</span>
      <span class="header-control__badge" data-account-notifications hidden>0</span>
    </a>`;

  fetch("/api/cart")
    .then((response) => (response.ok ? response.json() : null))
    .then((cart) => {
      if (!cart) return;
      const count = cart.items.reduce(
        (total, item) => total + item.quantity,
        0,
      );
      const badge = controls.querySelector("[data-cart-count]");
      badge.textContent = String(count);
      badge.hidden = count === 0;
    })
    .catch(() => {});

  fetch("/api/notifications/count")
    .then((response) => (response.ok ? response.json() : null))
    .then((profile) => {
      if (!profile) return;
      const count = profile.unread_count || 0;
      const badge = controls.querySelector("[data-account-notifications]");
      badge.textContent = String(count);
      badge.hidden = count === 0;
    })
    .catch(() => {});
})();

document.addEventListener("click", async (event) => {
  const button = event.target.closest("[data-cart-add]");
  if (!button || button.dataset.cartBusy === "1") return;
  event.preventDefault();
  button.dataset.cartBusy = "1";
  button.disabled = true;
  const original = button.textContent;
  try {
    const response = await fetch("/api/cart", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        product_name: button.dataset.cartAdd,
        quantity: 1,
      }),
    });
    const result = await response.json();
    if (!response.ok)
      throw new Error(result.error || "Не удалось добавить товар");
    button.textContent = "ДОБАВЛЕНО ✓";
    const countResponse = await fetch("/api/cart");
    const cartData = await countResponse.json();
    const badge = document.querySelector("[data-cart-count]");
    if (badge) {
      const count = (cartData.items || []).reduce(
        (sum, item) => sum + item.quantity,
        0,
      );
      badge.textContent = String(count);
      badge.hidden = !count;
    }
  } catch (error) {
    button.textContent = error.message || "Ошибка";
  } finally {
    delete button.dataset.cartBusy;
    button.disabled = false;
    if (button.textContent === "ДОБАВЛЕНО ✓")
      setTimeout(() => {
        button.textContent = original;
      }, 1800);
  }
});
