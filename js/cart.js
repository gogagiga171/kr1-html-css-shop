(() => {
  const { request, money, escapeHTML: escape } = shopUI;
  const find = (selector) => document.querySelector(selector);
  const form = find("#cart-checkout-form");
  const submit = form.querySelector('button[type="submit"]');
  const addressField = find("#delivery-address-field");
  const address = form.elements.delivery_address;
  const delivery = form.elements.delivery_method;
  const itemList = find("#cart-items");
  const message = find("#cart-message");
  let cart;
  let busy = false;

  function updateSummary() {
    const option = cart?.delivery_options.find(
      (option) => option.method === delivery.value,
    );
    const fee = option?.fee ?? 0;
    const subtotal = cart?.total ?? 0;
    const hasDelivery = Boolean(option && option.method !== "pickup");
    address.required = hasDelivery;
    address.disabled = !hasDelivery;
    addressField.hidden = !hasDelivery;
    find("#cart-subtotal").textContent = money(subtotal);
    find("#cart-delivery").textContent = money(fee);
    find("#cart-total").textContent = money(subtotal + fee);
  }

  async function load() {
    cart = await request("/api/cart");
    const count = cart.items.reduce((total, item) => total + item.quantity, 0);
    const selected = delivery.value;
    delivery.replaceChildren(
      ...cart.delivery_options.map(
        (option) =>
          new Option(
            `${option.label} · ${option.fee ? money(option.fee) : "бесплатно"}`,
            option.method,
          ),
      ),
    );
    if (cart.delivery_options.some((option) => option.method === selected))
      delivery.value = selected;
    find("#cart-count").textContent = count;
    const badge = find("[data-cart-count]");
    if (badge) {
      badge.textContent = count;
      badge.hidden = count === 0;
    }
    itemList.innerHTML = count
      ? cart.items
          .map((item) => {
            const name = escape(item.name);
            const url = `product.html?name=${encodeURIComponent(item.name)}`;
            return `
                <article class="cart-item">
                    <a href="${url}"><img src="${escape(item.image)}" alt="${name}"></a>
                    <div class="cart-item__info">
                        <h3><a href="${url}">${name}</a></h3>
                        <p>${money(item.price)} / шт.</p>
                        <div class="cart-item__controls">
                            <button type="button" data-item="${name}" data-quantity="${item.quantity - 1}" aria-label="Уменьшить количество">−</button>
                            <input aria-label="Количество" type="number" min="1" max="99" value="${item.quantity}" data-item="${name}">
                            <button type="button" data-item="${name}" data-quantity="${item.quantity + 1}" aria-label="Увеличить количество" ${item.quantity === 99 ? "disabled" : ""}>+</button>
                            <button type="button" class="cart-remove" data-item="${name}" data-quantity="0">Удалить</button>
                        </div>
                    </div>
                    <strong class="cart-item__total">${money(item.line_total)}</strong>
                </article>`;
          })
          .join("")
      : `
            <div class="empty-state">
                <h2>Корзина пока пуста</h2>
                <p>Добавьте товары из каталога, чтобы оформить заказ.</p>
                <a class="button button--primary" href="catalog.html">Перейти в каталог</a>
            </div>`;
    find("#cart-checkout").hidden = !count && !message.textContent;
    form.hidden = !count;
    updateSummary();
  }

  async function update(name, quantity) {
    if (busy) return;
    busy = true;
    submit.disabled = true;
    message.textContent = "";
    const url = `/api/cart/${encodeURIComponent(name)}`;
    try {
      await request(url, quantity < 1 ? "DELETE" : "PUT", { quantity });
      await load();
    } catch (error) {
      message.textContent = error.message;
    } finally {
      busy = false;
      submit.disabled = false;
    }
  }

  itemList.addEventListener("click", (event) => {
    const button = event.target.closest("button[data-item]");
    if (button) update(button.dataset.item, Number(button.dataset.quantity));
  });
  itemList.addEventListener("change", (event) => {
    const input = event.target.closest("input[data-item]");
    if (input)
      update(
        input.dataset.item,
        Math.max(1, Math.min(99, Math.trunc(Number(input.value)) || 1)),
      );
  });
  delivery.addEventListener("change", updateSummary);

  form.addEventListener("submit", async (event) => {
    event.preventDefault();
    if (busy) return;
    busy = true;
    submit.disabled = true;
    message.textContent = "Отправляем заявку…";
    const payload = Object.fromEntries(new FormData(form));
    payload.use_bonuses = form.elements.use_bonuses.checked;
    try {
      const order = await request("/api/cart/checkout", "POST", payload);
      form.reset();
      message.textContent = `Заказ №${order.checkout_id} оформлен. К оплате ${money(order.total)}. Доставка ${money(order.delivery_fee)}. Списано бонусов: ${order.bonus_spent}.`;
      form.hidden = true;
      await load().catch(() => {
        itemList.textContent = "Обновите страницу, чтобы проверить корзину.";
      });
    } catch (error) {
      message.textContent = error.message;
    } finally {
      busy = false;
      submit.disabled = false;
    }
  });

  load().catch((error) => {
    itemList.textContent = error.message;
  });
})();
