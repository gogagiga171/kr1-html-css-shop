import { useEffect, useRef } from "react";
import { Link, useLocation } from "react-router-dom";
import { categories } from "../api";
import { useShop } from "../shop";

const navigation = [
  ["/index.html", "Главная"],
  ["/catalog.html", "Каталог"],
  ["/about.html", "О нас"],
  ["/contacts.html", "Контакты"],
];

const toolLinks = [
  [
    "/favorites.html",
    "Избранное",
    "header-favorites",
    <path d="M20.8 8.5c0 3.7-5 7.6-8.8 10.1C8.2 16.1 3.2 12.2 3.2 8.5a4.5 4.5 0 0 1 8.8-1 4.5 4.5 0 0 1 8.8 1Z" />,
  ],
  [
    "/cart.html",
    "Корзина",
    "header-cart",
    <>
      <path d="M2.5 4h3l2.2 11h10.7l2.6-7.5H6.2" />
      <circle cx="9.5" cy="19.5" r="1" />
      <circle cx="17.5" cy="19.5" r="1" />
    </>,
  ],
  [
    "/profile.html",
    "Профиль",
    "header-account",
    <>
      <circle cx="12" cy="8" r="3.3" />
      <path d="M5 19.5c.3-3.1 3.1-5.3 7-5.3s6.7 2.2 7 5.3" />
    </>,
  ],
];

export function Logo() {
  return (
    <Link className="site-logo" to="/" aria-label="INSTRUMENTAL — на главную">
      <span className="site-logo__word">
        IS <span className="site-logo__accent">TRUE</span> MENTAL
      </span>
    </Link>
  );
}

function ThemeToggle({ light, setLight }) {
  return (
    <label className="header-control theme-toggle">
      <input
        type="checkbox"
        role="switch"
        aria-label="Светлая тема"
        checked={light}
        onChange={(event) => setLight(event.target.checked)}
      />
      <span className="theme-toggle__track" aria-hidden="true">
        <svg
          viewBox="0 0 16 16"
          fill="none"
          stroke="currentColor"
          strokeWidth="1.4"
          strokeLinecap="round"
          strokeLinejoin="round"
        >
          <path d="M7.5 2.2a5.8 5.8 0 1 0 6.3 7 5.3 5.3 0 0 1-6.3-7Z" />
        </svg>
        <svg
          viewBox="0 0 16 16"
          fill="none"
          stroke="currentColor"
          strokeWidth="1.4"
          strokeLinecap="round"
        >
          <circle cx="8" cy="8" r="2.7" />
          <path d="M8 1.5v1m0 11v1m6.5-6.5h-1m-11 0h-1m11.1-4.6-.7.7m-7.8 7.8-.7.7m9.2 0-.7-.7M4.1 4.1l-.7-.7" />
        </svg>
      </span>
      <span className="header-control__label" aria-hidden="true">
        Тема
      </span>
    </label>
  );
}

export default function Header({ light, setLight }) {
  const { pathname } = useLocation();
  const { cart, favorites, notifications } = useShop();
  const bar = useRef(null);
  const counts = [
    favorites.length,
    cart?.items.reduce((sum, item) => sum + item.quantity, 0) ?? 0,
    notifications,
  ];

  useEffect(() => {
    const element = bar.current;
    let lastY = window.scrollY;
    let offset = 0;
    function scroll() {
      const currentY = window.scrollY;
      offset += currentY > lastY ? 5 : -5;
      element.style.setProperty("--stripe-position", `${offset}px`);
      lastY = currentY;
    }
    window.addEventListener("scroll", scroll, { passive: true });
    return () => window.removeEventListener("scroll", scroll);
  }, []);

  return (
    <>
      <div className="topbar" id="topbar" ref={bar}>
        <span>МАСТЕРСКАЯ НАЧИНАЕТСЯ С ПРАВИЛЬНОГО ИНСТРУМЕНТА</span>
      </div>
      <header className="site-header" id="top">
        <div className="container site-header__inner">
          <Logo />
          <nav className="site-nav" aria-label="Основная навигация">
            <ul className="site-nav__list">
              {navigation.map(([url, label]) => {
                const dropdown = url === "/catalog.html";
                const active =
                  pathname === url ||
                  (url === "/index.html" && pathname === "/") ||
                  (dropdown && pathname === "/product.html");
                return (
                  <li
                    key={url}
                    className={
                      dropdown ? "site-nav__item--dropdown" : undefined
                    }
                  >
                    <Link
                      to={url}
                      className={
                        active
                          ? "site-nav__link site-nav__link--active"
                          : "site-nav__link"
                      }
                      aria-current={
                        active
                          ? pathname === "/product.html"
                            ? "location"
                            : "page"
                          : undefined
                      }
                    >
                      {label}
                      {dropdown && <span className="dropdown-arrow">▾</span>}
                    </Link>
                    {dropdown && (
                      <ul className="dropdown-menu">
                        {Object.entries(categories).map(([key, name]) => (
                          <li key={key}>
                            <Link to={`${url}?category=${key}`}>{name}</Link>
                          </li>
                        ))}
                        <li>
                          <Link to={url}>Все товары</Link>
                        </li>
                      </ul>
                    )}
                  </li>
                );
              })}
            </ul>
          </nav>
          <div className="header-tools">
            <ThemeToggle light={light} setLight={setLight} />
            {toolLinks.map(([url, label, name, icon], index) => (
              <Link
                key={url}
                to={url}
                className={`header-control ${name}`}
                aria-label={label}
                aria-current={pathname === url ? "page" : undefined}
              >
                <svg
                  className="header-control__icon"
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="1.8"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  aria-hidden="true"
                >
                  {icon}
                </svg>
                <span className="header-control__label">{label}</span>
                <span className="header-control__badge" hidden={!counts[index]}>
                  {counts[index]}
                </span>
              </Link>
            ))}
          </div>
        </div>
      </header>
    </>
  );
}
