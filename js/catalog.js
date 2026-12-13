(async () => {
  const escape = shopUI.escapeHTML;
  const items = await window.productsReady;
  const categories = window.categories;
  const params = new URLSearchParams(location.search);
  const requestedCategory = params.get("category");
  const category = Object.hasOwn(categories, requestedCategory)
    ? requestedCategory
    : "all";
  const grid = document.querySelector(".products-grid");
  const heading = document.querySelector(".catalog-products__title");
  const count = document.querySelector("#catalog-count");
  const form = document.querySelector(".catalog-filters__form");
  if (!grid) return;
  if (heading)
    heading.textContent = categories[category].toLocaleUpperCase("ru");

  function renderProducts() {
    const from = Math.max(
      0,
      Number(document.querySelector("#price-from")?.value || 0),
    );
    const toRaw = document.querySelector("#price-to")?.value;
    const to = toRaw === "" || toRaw == null ? Infinity : Number(toRaw);
    const selectedTags = [
      ...document.querySelectorAll('input[name="tag"]:checked'),
    ].map((input) => input.value);
    const filtered = items.filter(
      (p) =>
        (category === "all" || p.category === category) &&
        p.price >= from &&
        p.price <= to &&
        (!selectedTags.length ||
          selectedTags.every((tag) =>
            tag === "popular" ? p.popular : tag === "new" ? p.isNew : true,
          )),
    );
    if (count) count.textContent = `Найдено: ${filtered.length}`;
    if (!filtered.length) {
      grid.innerHTML =
        '<p class="empty-state">По заданным параметрам товары не найдены. Измените фильтры.</p>';
      return;
    }
    grid.innerHTML = filtered
      .map(
        (product) => `
            <article class="product-card">${product.popular ? '<span class="product-card__badge">ПОПУЛЯРНОЕ</span>' : product.isNew ? '<span class="product-card__badge">НОВИНКА</span>' : ""}
            <a class="product-card__image-wrap" href="product.html?name=${encodeURIComponent(product.name)}"><img class="product-card__img" src="${escape(product.image)}" alt="${escape(product.alt || product.name)}" loading="lazy"></a>
            <h3 class="product-card__title"><a href="product.html?name=${encodeURIComponent(product.name)}">${escape(product.name)}</a></h3>
            <p class="product-card__description">${escape(product.description)}</p>
            <div class="product-card__bottom"><p class="product-card__price">${product.price.toLocaleString("ru-RU")} ₽</p>
            <button class="button button--order product-card__button" type="button" data-cart-add="${escape(product.name)}">В КОРЗИНУ +</button></div></article>`,
      )
      .join("");
  }
  form?.addEventListener("submit", (e) => {
    e.preventDefault();
    renderProducts();
  });
  form?.addEventListener("reset", () => setTimeout(renderProducts));
  renderProducts();
})();
