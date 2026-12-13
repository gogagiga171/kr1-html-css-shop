(async () => {
  const escape = shopUI.escapeHTML;
  const root = document.querySelector("#popular-products");
  const formatPrice = (value) => `${Number(value).toLocaleString("ru-RU")} ₽`;
  const items = await window.productsReady;
  if (!root || !Array.isArray(items)) return;
  const popular = items.filter((product) => product.popular).slice(0, 6);
  if (!popular.length) {
    if (!root.querySelector(".empty-state")) {
      root.innerHTML =
        '<p class="empty-state">Популярные товары появятся здесь. <a href="catalog.html">Открыть каталог →</a></p>';
    }
    return;
  }
  root.innerHTML = popular
    .map(
      (product, index) => `
        <article class="product-card ${index === 0 ? "product-card--featured" : ""}">
            <span class="product-card__badge">ПОПУЛЯРНОЕ</span>
            <a class="product-card__image-wrap" href="product.html?name=${encodeURIComponent(product.name)}" aria-label="Подробнее: ${escape(product.name)}"><img class="product-card__img" src="${escape(product.image)}" alt="${escape(product.alt || product.name)}" loading="lazy"></a>
            <h3 class="product-card__title"><a href="product.html?name=${encodeURIComponent(product.name)}">${escape(product.name)}</a></h3>
            <p class="product-card__description">${escape(product.description)}</p>
            <div class="product-card__bottom"><p class="product-card__price">${formatPrice(product.price)}</p>
                <button class="button button--order product-card__button" type="button" data-cart-add="${escape(product.name)}">В КОРЗИНУ +</button>
            </div>
        </article>`,
    )
    .join("");
})();
