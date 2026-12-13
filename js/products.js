// Product catalog is loaded from the Go API, not from browser storage.
window.products = [];
window.categories = {
  all: "Все товары",
  power: "Электроинструменты",
  hand: "Ручные инструменты",
  equipment: "Оборудование",
  accessories: "Аксессуары",
};
window.productsReady = fetch("/api/products")
  .then((response) => {
    if (!response.ok) throw new Error("Не удалось загрузить товары");
    return response.json();
  })
  .then((items) => {
    window.products = Array.isArray(items) ? items : [];
    return window.products;
  })
  .catch((error) => {
    console.error("Products API:", error);
    const grids = document.querySelectorAll(
      ".products-grid, #popular-products, #favorites-products",
    );
    grids.forEach(
      (grid) =>
        (grid.innerHTML =
          '<p class="empty-state">Не удалось загрузить товары. Проверьте, запущен ли сервер.</p>'),
    );
    return [];
  });
