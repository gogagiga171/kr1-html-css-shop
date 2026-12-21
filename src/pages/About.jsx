import { Link } from "react-router-dom";
import FAQ from "../components/FAQ";

export default function About() {
  return (
    <main className="page-content">
      <div className="container">
        <nav aria-label="Хлебные крошки" className="breadcrumbs">
          <Link to="/index.html"> Главная </Link>
          <span> / </span>
          <span> О нас </span>
        </nav>
        <section className="page-intro about-intro">
          <h1>
            ИНСТРУМЕНТЫ
            <br />
            <span> ДЛЯ ДЕЛА. </span>
          </h1>
          <p>
            INSTRUMENTAL — магазин инструментов и оборудования для мастерской,
            монтажных, строительных и ремонтных задач. Мы собрали в каталоге
            электроинструменты, ручной инструмент, оборудование и полезную
            оснастку, чтобы вы могли подобрать подходящее решение для своей
            работы.
          </p>
        </section>
        <section
          aria-labelledby="about-details-title"
          className="about-details section"
        >
          <div className="about-details__content">
            <h2 id="about-details-title">
              ПОДХОДЯЩИЙ ИНСТРУМЕНТ
              <span> ДЛЯ КАЖДОЙ ЗАДАЧИ. </span>
            </h2>
            <p>
              В каталоге представлены ударные дрели, шлифмашины, шуруповёрты,
              перфораторы, ручной инструмент, сварочное оборудование,
              измерительные приборы и аксессуары. На страницах товаров можно
              посмотреть описание и стоимость, а для оформления заявки —
              связаться с магазином.
            </p>
            <p>
              Если нужна помощь с выбором или уточнение наличия, свяжитесь с
              нами по телефону или электронной почте в рабочее время.
            </p>
          </div>
          <div className="about-details__hours">
            <h3>ВРЕМЯ РАБОТЫ</h3>
            <p>Понедельник — пятница</p>
            <strong> 09:00–18:00 </strong>
            <p>Суббота и воскресенье — выходные</p>
          </div>
        </section>
        <section
          aria-labelledby="about-map-title"
          className="about-map section"
        >
          <div className="section-heading">
            <div>
              <h2 id="about-map-title">
                ГДЕ
                <span> МЫ НАХОДИМСЯ </span>
              </h2>
            </div>
            <p className="section-heading__note">
              МОСКВА, НОСОВИХИНСКОЕ ШОССЕ, 9
            </p>
          </div>
          <div className="about-map__frame">
            <iframe
              allowFullScreen
              loading="lazy"
              src="https://yandex.ru/map-widget/v1/?ll=37.860279%2C55.745585&amp;z=17&amp;pt=37.860279%2C55.745585,pm2rdm"
              title="INSTRUMENTAL на карте — Москва, Носовихинское шоссе, 9"
            ></iframe>
          </div>
          <a
            className="text-link about-map__link"
            href="https://yandex.ru/maps/21621/reutov/house/nosovikhinskoye_shosse_9/Z04YfgFgS0IOQFtvfXt1dHlrYQ==/?indoorLevel=1&amp;ll=37.861182%2C55.745521&amp;z=17.49"
            rel="noopener noreferrer"
            target="_blank"
          >
            ОТКРЫТЬ В ЯНДЕКС КАРТАХ ↗
          </a>
        </section>
        <FAQ />
        <section aria-labelledby="faq-contact-title" className="faq-contact">
          <h2 id="faq-contact-title">Не нашли ответ?</h2>
          <p>
            Если нужной информации нет в списке вопросов, перейдите на страницу
            контактов.
          </p>
          <Link className="button button--primary" to="/contacts.html">
            Связаться с нами
          </Link>
        </section>
      </div>
    </main>
  );
}
