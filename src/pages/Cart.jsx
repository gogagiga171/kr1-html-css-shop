import { useState } from "react";
import { Link } from "react-router-dom";
import { money, productURL } from "../api";
import { useShop } from "../shop";
import Breadcrumbs from "../components/Breadcrumbs";

export default function Cart() {
  const { cart, error, ready, updateCart } = useShop();
  const [delivery, setDelivery] = useState("pickup");
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const items = cart?.items ?? [];
  const options = cart?.delivery_options ?? [];
  const fee = options.find((option) => option.method === delivery)?.fee ?? 0;
  const count = items.reduce((total, item) => total + item.quantity, 0);
  const subtotal = cart?.total ?? 0;

  async function changeItem(item, quantity) {
    if (busy) return;
    setBusy(true);
    setMessage("");
    try {
      await updateCart(
        `/api/cart/${encodeURIComponent(item.name)}`,
        quantity < 1 ? "DELETE" : "PUT",
        { quantity },
      );
    } catch (failure) {
      setMessage(failure.message);
    } finally {
      setBusy(false);
    }
  }

  async function checkout(event) {
    event.preventDefault();
    if (busy) return;
    const form = event.currentTarget;
    const details = Object.fromEntries(new FormData(form));
    details.use_bonuses = form.elements.use_bonuses.checked;
    setBusy(true);
    setMessage("Отправляем заявку…");
    try {
      const result = await updateCart("/api/cart/checkout", "POST", details);
      form.reset();
      setDelivery("pickup");
      setMessage(
        `Заказ №${result.checkout_id} оформлен. К оплате ${money(result.total)}. Доставка ${money(result.delivery_fee)}. Списано бонусов: ${result.bonus_spent}.`,
      );
    } catch (failure) {
      setMessage(failure.message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <main className="container page-main">
      <Breadcrumbs trail={[{ label: "Корзина" }]} />
      <section className="page-intro">
        <h1>
          Ваша <span>корзина</span>
        </h1>
        <p>Проверьте товары и выберите способ получения заказа.</p>
      </section>
      <section className="cart-layout" aria-label="Состав заказа">
        <div className="cart-items" id="cart-items">
          {!ready && <p className="muted">Загрузка корзины…</p>}
          {error && (
            <p className="empty-state" role="alert">
              {error.message}
            </p>
          )}
          {items.map((item) => (
            <article className="cart-item" key={item.name}>
              <Link to={productURL(item.name)}>
                <img src={item.image} alt={item.name} />
              </Link>
              <div className="cart-item__info">
                <h3>
                  <Link to={productURL(item.name)}>{item.name}</Link>
                </h3>
                <p>{money(item.price)} / шт.</p>
                <div className="cart-item__controls">
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => changeItem(item, item.quantity - 1)}
                    aria-label="Уменьшить количество"
                  >
                    −
                  </button>
                  <input
                    key={item.quantity}
                    type="number"
                    min="1"
                    max="99"
                    defaultValue={item.quantity}
                    disabled={busy}
                    aria-label="Количество"
                    onBlur={(event) => {
                      const value = Number(event.target.value);
                      if (
                        Number.isInteger(value) &&
                        value >= 1 &&
                        value <= 99 &&
                        value !== item.quantity
                      )
                        changeItem(item, value);
                      else event.target.value = item.quantity;
                    }}
                    onKeyDown={(event) => {
                      if (event.key === "Enter") event.currentTarget.blur();
                    }}
                  />
                  <button
                    type="button"
                    disabled={busy || item.quantity === 99}
                    onClick={() => changeItem(item, item.quantity + 1)}
                    aria-label="Увеличить количество"
                  >
                    +
                  </button>
                  <button
                    className="cart-remove"
                    type="button"
                    disabled={busy}
                    onClick={() => changeItem(item, 0)}
                  >
                    Удалить
                  </button>
                </div>
              </div>
              <strong className="cart-item__total">
                {money(item.line_total)}
              </strong>
            </article>
          ))}
          {ready && !error && !items.length && (
            <div className="empty-state">
              <h2>Корзина пока пуста</h2>
              <p>Добавьте товары из каталога, чтобы оформить заказ.</p>
              <Link className="button button--primary" to="/catalog.html">
                Перейти в каталог
              </Link>
            </div>
          )}
        </div>
        <aside className="cart-summary">
          <h2>Итого</h2>
          <dl>
            <div>
              <dt>Товаров</dt>
              <dd id="cart-count">{count}</dd>
            </div>
            <div>
              <dt>Сумма за товары</dt>
              <dd id="cart-subtotal">{money(subtotal)}</dd>
            </div>
            <div>
              <dt>Доставка</dt>
              <dd id="cart-delivery">{money(fee)}</dd>
            </div>
            <div className="cart-summary__total">
              <dt>До скидок и бонусов</dt>
              <dd id="cart-total">{money(subtotal + fee)}</dd>
            </div>
          </dl>
          <Link className="button button--secondary" to="/catalog.html">
            Продолжить покупки
          </Link>
        </aside>
      </section>
      {(count > 0 || message) && (
        <section className="cart-checkout" id="cart-checkout">
          <h2>Оформление заказа</h2>
          {count > 0 && (
            <form id="cart-checkout-form" onSubmit={checkout}>
              <div className="cart-form-grid">
                <label>
                  Имя
                  <input name="name" required autoComplete="name" />
                </label>
                <label>
                  Электронная почта
                  <input
                    name="email"
                    type="email"
                    required
                    autoComplete="email"
                  />
                </label>
                <label>
                  Телефон
                  <input name="phone" type="tel" required autoComplete="tel" />
                </label>
                <label>
                  Способ получения
                  <select
                    name="delivery_method"
                    value={delivery}
                    onChange={(event) => setDelivery(event.target.value)}
                    required
                  >
                    {options.map((option) => (
                      <option key={option.method} value={option.method}>
                        {option.label} ·{" "}
                        {option.fee ? money(option.fee) : "бесплатно"}
                      </option>
                    ))}
                  </select>
                </label>
                <label className="cart-comment" hidden={delivery === "pickup"}>
                  Адрес доставки
                  <input
                    name="delivery_address"
                    maxLength="400"
                    autoComplete="street-address"
                    disabled={delivery === "pickup"}
                    required={delivery !== "pickup"}
                  />
                </label>
                <label className="cart-comment">
                  Комментарий
                  <textarea name="comment" rows="3" />
                </label>
              </div>
              <label className="cart-bonuses">
                <input type="checkbox" name="use_bonuses" /> Использовать бонусы
                (для зарегистрированных покупателей)
              </label>
              <button
                className="button button--primary"
                type="submit"
                disabled={busy}
              >
                Оформить заказ
              </button>
            </form>
          )}
          <p id="cart-message" role="status">
            {message}
          </p>
        </section>
      )}
    </main>
  );
}
