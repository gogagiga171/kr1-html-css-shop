import { Link } from "react-router-dom";
import { PopularProducts } from "../components/ProductCard";

export default function Contacts() {
  return (
    <main className="container page-content">
      <nav className="breadcrumbs">
        <Link to="/index.html"> Главная </Link>
        <span> / </span>
        <span> Контакты </span>
      </nav>
      <section className="page-intro">
        <h1>
          ДАВАЙТЕ
          <br />
          <span> ОБСУДИМ ЗАДАЧУ. </span>
        </h1>
        <p>
          Свяжитесь с нами по вопросам подбора инструмента, наличия товаров и
          оформления заказа.
        </p>
      </section>
      <section className="contact-grid">
        <article className="contact-card">
          <h2>АДРЕС</h2>
          <a
            href="https://yandex.ru/maps/21621/reutov/house/nosovikhinskoye_shosse_9/Z04YfgFgS0IOQFtvfXt1dHlrYQ==/?indoorLevel=1&amp;ll=37.861182%2C55.745521&amp;z=17.49"
            rel="noopener noreferrer"
            target="_blank"
          >
            Москва, Носовихинское шоссе, 9
          </a>
          <p>Открыть адрес на Яндекс Картах</p>
        </article>
        <article className="contact-card">
          <h2>ТЕЛЕФОН</h2>
          <a href="tel:+79296017300"> +7 929 601-73-00 </a>
          <p>Пн–Пт, 09:00–18:00</p>
        </article>
        <article className="contact-card">
          <h2>ВРЕМЯ РАБОТЫ</h2>
          <p>Пн–Пт, 09:00–18:00</p>
          <p>Суббота и воскресенье — выходные</p>
        </article>
        <article className="contact-card">
          <h2>ЭЛЕКТРОННАЯ ПОЧТА</h2>
          <a href="mailto:vasya.simple@gmail.com"> vasya.simple@gmail.com </a>
          <p>Для вопросов по каталогу и заказам</p>
        </article>
      </section>
      <section
        className="section section--products contacts-popular"
        id="popular"
      >
        <div className="container">
          <div className="section-heading">
            <div>
              <h2>
                ПОПУЛЯРНЫЕ
                <br />
                <span> ТОВАРЫ </span>
              </h2>
            </div>
            <p className="section-heading__note">
              ПОДБОРКА ХОДОВЫХ ПОЗИЦИЙ КАТАЛОГА
            </p>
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
      <section className="contact-cta">
        <div>
          <h2>
            ЕСТЬ ВОПРОС
            <br />
            <span> ПО ТОВАРУ? </span>
          </h2>
          <p>Откройте каталог и оставьте заявку на интересующую позицию.</p>
        </div>
        <Link className="button button--primary" to="/catalog.html">
          ВЫБРАТЬ ИНСТРУМЕНТ ↗
        </Link>
      </section>
    </main>
  );
}
