import { useEffect, useRef, useState } from "react";
import { Link } from "react-router-dom";
import { money, productURL } from "../api";
import { useShop } from "../shop";

export function AddToCart({ name, className, children }) {
  const { updateCart, ready } = useShop();
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const timer = useRef();

  useEffect(() => () => clearTimeout(timer.current), []);

  async function add() {
    setBusy(true);
    clearTimeout(timer.current);
    try {
      await updateCart("/api/cart", "POST", {
        product_name: name,
        quantity: 1,
      });
      setMessage("ДОБАВЛЕНО ✓");
    } catch (error) {
      setMessage(error.message);
    } finally {
      setBusy(false);
      timer.current = setTimeout(() => setMessage(""), 1800);
    }
  }

  return (
    <button
      className={className}
      type="button"
      onClick={add}
      disabled={!ready || busy}
      aria-live="polite"
    >
      {message || children}
    </button>
  );
}

export function FavoriteButton({ name, detail = false }) {
  const { favorites, ready, toggleFavorite } = useShop();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const active = favorites.some((item) => item.name === name);

  async function toggle() {
    setBusy(true);
    setError("");
    try {
      await toggleFavorite(name);
    } catch (failure) {
      setError(failure.message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <>
      <button
        type="button"
        className={[
          "favorite-toggle",
          detail && "favorite-toggle--detail",
          active && "is-active",
        ]
          .filter(Boolean)
          .join(" ")}
        aria-label={
          active
            ? `Удалить «${name}» из избранного`
            : `Добавить «${name}» в избранное`
        }
        aria-pressed={active}
        disabled={!ready || busy}
        onClick={toggle}
      >
        <span aria-hidden="true">{active ? "♥" : "♡"}</span>
      </button>
      {error && <span role="alert">{error}</span>}
    </>
  );
}

export function ProductCard({ product, badge = false, featured = false }) {
  const url = productURL(product.name);
  const label = product.popular ? "ПОПУЛЯРНОЕ" : product.isNew ? "НОВИНКА" : "";
  return (
    <article
      className={
        featured ? "product-card product-card--featured" : "product-card"
      }
    >
      {badge && label && <span className="product-card__badge">{label}</span>}
      <Link
        className="product-card__image-wrap"
        to={url}
        aria-label={`Подробнее: ${product.name}`}
      >
        <img
          className="product-card__img"
          src={product.image}
          alt={product.alt || product.name}
          loading="lazy"
        />
      </Link>
      <h3 className="product-card__title">
        <Link to={url}>{product.name}</Link>
      </h3>
      <p className="product-card__description">{product.description}</p>
      <div className="product-card__bottom">
        <p className="product-card__price">{money(product.price)}</p>
        <AddToCart
          name={product.name}
          className="button button--order product-card__button"
        >
          В КОРЗИНУ +
        </AddToCart>
        <FavoriteButton name={product.name} />
      </div>
    </article>
  );
}

export function PopularProducts() {
  const { catalog } = useShop();
  const products = catalog.data
    ?.filter((product) => product.popular)
    .slice(0, 6);
  return (
    <div className="products-grid" id="popular-products">
      {catalog.loading && <p className="muted">Загрузка товаров…</p>}
      {catalog.error && (
        <p className="empty-state" role="alert">
          {catalog.error.message}
        </p>
      )}
      {products?.map((product, index) => (
        <ProductCard
          key={product.name}
          product={product}
          badge
          featured={index === 0}
        />
      ))}
      {products?.length === 0 && (
        <p className="empty-state">
          Популярные товары появятся здесь.{" "}
          <Link to="/catalog.html">Открыть каталог →</Link>
        </p>
      )}
    </div>
  );
}
