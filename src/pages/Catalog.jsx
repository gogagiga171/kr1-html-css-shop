import { useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { categories } from "../api";
import { useShop } from "../shop";
import Breadcrumbs from "../components/Breadcrumbs";
import { ProductCard } from "../components/ProductCard";

const defaultFilters = { from: 0, to: Infinity, tags: [] };

export function Catalog() {
  const { catalog } = useShop();
  const [params] = useSearchParams();
  const [filters, setFilters] = useState(defaultFilters);
  const category = params.get("category");
  const categoryTitle = Object.hasOwn(categories, category)
    ? categories[category]
    : null;
  const items = (catalog.data ?? []).filter(
    (product) =>
      (!categoryTitle || product.category === category) &&
      product.price >= filters.from &&
      product.price <= filters.to &&
      filters.tags.every((tag) =>
        tag === "popular" ? product.popular : product.isNew,
      ),
  );

  function applyFilters(event) {
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    setFilters({
      from: Math.max(0, Number(data.get("from"))),
      to: data.get("to") === "" ? Infinity : Number(data.get("to")),
      tags: data.getAll("tag"),
    });
  }

  return (
    <main className="container page-content">
      <Breadcrumbs trail={[{ label: "Каталог" }]} />
      <section className="page-intro">
        <h1>
          КАТАЛОГ
          <br />
          <span>ИНСТРУМЕНТОВ</span>
        </h1>
        <p>
          Подберите инструмент для мастерской, ремонта и строительных задач.
        </p>
      </section>
      <div className="catalog-layout">
        <aside className="catalog-filters">
          <h2>ФИЛЬТРЫ</h2>
          <form
            className="catalog-filters__form"
            onSubmit={applyFilters}
            onReset={() => setFilters(defaultFilters)}
          >
            <fieldset className="catalog-filters__group">
              <legend>Цена, ₽</legend>
              <label htmlFor="price-from">От</label>
              <input
                className="catalog-filters__input"
                id="price-from"
                name="from"
                min="0"
                placeholder="0"
                type="number"
              />
              <label htmlFor="price-to">До</label>
              <input
                className="catalog-filters__input"
                id="price-to"
                name="to"
                min="0"
                placeholder="Без ограничений"
                type="number"
              />
            </fieldset>
            <fieldset className="catalog-filters__group">
              <legend>Подборка</legend>
              <label className="catalog-filters__label">
                <input name="tag" type="checkbox" value="popular" /> Популярные
              </label>
              <label className="catalog-filters__label">
                <input name="tag" type="checkbox" value="new" /> Новинки
              </label>
            </fieldset>
            <button className="button button--primary" type="submit">
              ПРИМЕНИТЬ
            </button>
            <button className="filter-reset" type="reset">
              СБРОСИТЬ ФИЛЬТРЫ
            </button>
          </form>
        </aside>
        <section className="catalog-products">
          <div className="catalog-products__heading">
            <h2 className="catalog-products__title">
              {categoryTitle?.toLocaleUpperCase("ru") ?? "ВСЕ ТОВАРЫ"}
            </h2>
            <p aria-live="polite" id="catalog-count">
              {catalog.data && `Найдено: ${items.length}`}
            </p>
          </div>
          <div className="products-grid">
            {catalog.loading && <p className="muted">Загрузка товаров…</p>}
            {catalog.error && (
              <p className="empty-state" role="alert">
                {catalog.error.message}
              </p>
            )}
            {items.map((product) => (
              <ProductCard key={product.name} product={product} badge />
            ))}
            {catalog.data && !items.length && (
              <p className="empty-state">
                По заданным параметрам товары не найдены. Измените фильтры.
              </p>
            )}
          </div>
        </section>
      </div>
    </main>
  );
}

export function Favorites() {
  const { favorites, ready, error } = useShop();
  return (
    <main className="container page-content favorites-page">
      <Breadcrumbs trail={[{ label: "Избранное" }]} />
      <section className="page-intro">
        <h1>
          ИЗБРАННЫЕ
          <br />
          <span>ТОВАРЫ</span>
        </h1>
        <p>Сохраняйте нужные инструменты, чтобы вернуться к ним позже.</p>
      </section>
      <section aria-label="Избранные товары">
        <div className="products-grid" id="favorites-products">
          {!ready && <p className="muted">Загрузка избранного…</p>}
          {error && (
            <p className="empty-state" role="alert">
              {error.message}
            </p>
          )}
          {favorites.map((product) => (
            <ProductCard key={product.name} product={product} />
          ))}
          {ready && !error && !favorites.length && (
            <div className="empty-state favorites-empty">
              <h2>СПИСОК ПОКА ПУСТ</h2>
              <p>
                Добавляйте товары в избранное, нажимая на значок сердца в
                карточке товара.
              </p>
              <Link className="button button--primary" to="/catalog.html">
                ПЕРЕЙТИ В КАТАЛОГ
              </Link>
            </div>
          )}
        </div>
      </section>
    </main>
  );
}
