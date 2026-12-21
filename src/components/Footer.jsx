import { Link } from "react-router-dom";
import { Logo } from "./Header";
import { scrollToTop } from "./ScrollToTop";

export default function Footer() {
  return (
    <footer className="site-footer">
      <div className="container">
        <div className="site-footer__main">
          <div className="site-footer__brand">
            <Logo />
            <p className="site-footer__about">
              ИНСТРУМЕНТЫ И ОБОРУДОВАНИЕ
              <br />
              ДЛЯ ПРОФЕССИОНАЛЬНОЙ РАБОТЫ.
            </p>
          </div>
          <div className="site-footer__column">
            <h3>НАВИГАЦИЯ</h3>
            <Link to="/index.html"> Главная </Link>
            <Link to="/catalog.html"> Каталог </Link>
            <Link to="/about.html"> О нас </Link>
            <Link to="/contacts.html"> Контакты </Link>
          </div>
          <div className="site-footer__column site-footer__contacts">
            <h3>МЫ НА СВЯЗИ</h3>
            <div className="footer-contact">
              <img alt="" aria-hidden="true" src="/assets/address.svg" />
              <div className="footer-contact__text">
                <strong> Адрес: </strong>
                <a
                  href="https://yandex.ru/maps/21621/reutov/house/nosovikhinskoye_shosse_9/Z04YfgFgS0IOQFtvfXt1dHlrYQ==/?indoorLevel=1&amp;ll=37.861182%2C55.745521&amp;z=17.49"
                  rel="noopener noreferrer"
                  target="_blank"
                >
                  Москва, Носовихинское шоссе, 9
                </a>
              </div>
            </div>
            <div className="footer-contact">
              <img alt="" aria-hidden="true" src="/assets/phone.svg" />
              <div className="footer-contact__text">
                <strong> Телефон: </strong>
                <a href="tel:+79296017300"> +7 929 601-73-00 </a>
              </div>
            </div>
            <div className="footer-contact">
              <img alt="" aria-hidden="true" src="/assets/clock.svg" />
              <div className="footer-contact__text">
                <strong> Время работы: </strong>
                <span> Пн–Пт, 09:00–18:00 </span>
              </div>
            </div>
            <div className="footer-contact">
              <img alt="" aria-hidden="true" src="/assets/email.svg" />
              <div className="footer-contact__text">
                <strong> Почта: </strong>
                <a href="mailto:vasya.simple@gmail.com">
                  vasya.simple@gmail.com
                </a>
              </div>
            </div>
          </div>
        </div>
        <div className="site-footer__bottom">
          <span> © 2026 INSTRUMENTAL. ВСЕ ПРАВА ЗАЩИЩЕНЫ. </span>
          <Link to="/admin.html">Админ-панель</Link>
          <a href="#topbar" onClick={scrollToTop}>
            {" "}
            НАВЕРХ{" "}
          </a>
        </div>
      </div>
    </footer>
  );
}
