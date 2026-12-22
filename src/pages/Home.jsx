import { Link } from "react-router-dom";
import { PopularProducts } from "../components/ProductCard";

export default function Home() {
  return (
    <main>
      <section className="hero">
        <div className="container hero__inner">
          <div className="hero__content">
            <h1>
              Инструменты
              <br />
              <span>для работы</span>
            </h1>
            <p className="hero__description">
              Электроинструмент, оснастка и оборудование для мастерской, ремонта
              и стройки.
            </p>
            <Link className="button button--primary" to="/catalog.html">
              Открыть каталог <span aria-hidden="true">→</span>
            </Link>
          </div>
        </div>
      </section>

      <section className="section section--products" id="popular">
        <div className="container">
          <div className="section-heading">
            <div>
              <h2>
                ПОПУЛЯРНЫЕ
                <br />
                <span> ТОВАРЫ </span>
              </h2>
            </div>
          </div>
          <PopularProducts />
          <div className="section-more">
            <Link className="text-link" to="/catalog.html">
              ОТКРЫТЬ ВЕСЬ КАТАЛОГ
              <span> → </span>
            </Link>
          </div>
        </div>
      </section>

      <section className="container info-section">
        <div className="info-panel">
          <div className="info-panel__content">
            <h2>
              СОЗДАНО
              <br />
              <span> ДЛЯ ПРАКТИКИ. </span>
            </h2>
            <p>
              В каталоге собраны электроинструменты, ручной инструмент,
              оборудование и полезная оснастка. Выбирайте подходящую позицию,
              изучайте характеристики и оставляйте заявку.
            </p>
            <Link className="text-link" to="/catalog.html">
              ПЕРЕЙТИ В КАТАЛОГ
              <span> → </span>
            </Link>
          </div>
          <div className="info-panel__visual">
            <div className="info-panel__stamp">
              DESIGNED
              <br />
              TO WORK
            </div>
            <div className="info-panel__serial">IN — 2026 / TOOLS</div>
          </div>
        </div>
      </section>

      <section className="container feature-line">
        <div>
          <strong> 01 / ВЫБОР </strong>
          <span> Основные категории инструмента </span>
        </div>
        <div>
          <strong> 02 / ДЕТАЛИ </strong>
          <span> Описания и цены </span>
        </div>
        <div>
          <strong> 03 / ОТЗЫВЫ </strong>
          <span> Оценки покупателей </span>
        </div>
        <div>
          <strong> 04 / ЗАЯВКА </strong>
          <span> Простая форма связи </span>
        </div>
      </section>
    </main>
  );
}
