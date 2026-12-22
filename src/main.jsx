import { useEffect, useLayoutEffect, useState } from "react";
import { createRoot } from "react-dom/client";
import {
  BrowserRouter,
  Link,
  Outlet,
  Route,
  Routes,
  useLocation,
} from "react-router-dom";
import Header from "./components/Header";
import Footer from "./components/Footer";
import ScrollToTop from "./components/ScrollToTop";
import Support from "./components/Support";
import Home from "./pages/Home";
import About from "./pages/About";
import Contacts from "./pages/Contacts";
import { Catalog, Favorites } from "./pages/Catalog";
import Product from "./pages/Product";
import Cart from "./pages/Cart";
import Profile from "./pages/Profile";
import Admin from "./pages/Admin";
import { pages, schemas } from "./page-data";
import { ShopProvider, useShop } from "./shop";
import { categories, money } from "./api";
import "../css/style.css";
import "../css/shop.css";

const themeKey = "instrumental-theme";
const hiddenFromSearch = new Set([
  "/favorites.html",
  "/profile.html",
  "/admin.html",
]);

function RouteMetadata({ product }) {
  const { pathname } = useLocation();
  const route = pathname === "/" ? "/index.html" : pathname;
  const page = pages[route];
  const title = product
    ? `${product.name} — купить в INSTRUMENTAL`
    : page?.title || "INSTRUMENTAL — магазин инструментов";
  const description = product
    ? `${product.description}. Цена: ${money(product.price)}. Категория: ${categories[product.category] ?? "Инструменты"}.`.slice(
        0,
        300,
      )
    : page?.description || "Магазин инструментов, оборудования и оснастки.";
  const schema = product
    ? {
        "@context": "https://schema.org",
        "@type": "Product",
        name: product.name,
        description: product.description,
        image: new URL(product.image, window.location.origin).href,
        offers: {
          "@type": "Offer",
          price: product.price,
          priceCurrency: "RUB",
          url: window.location.href.split("#")[0],
        },
      }
    : schemas[route];

  useEffect(() => {
    document.title = title;
    for (const [selector, value] of [
      ['meta[name="description"]', description],
      ['meta[property="og:title"]', title],
      ['meta[property="og:description"]', description],
      ['meta[name="twitter:title"]', title],
      ['meta[name="twitter:description"]', description],
      [
        'meta[name="robots"]',
        hiddenFromSearch.has(route) ? "noindex, nofollow" : "index, follow",
      ],
    ])
      document.head.querySelector(selector)?.setAttribute("content", value);
    if (!schema) return;
    const script = document.createElement("script");
    script.type = "application/ld+json";
    script.textContent = JSON.stringify(schema);
    document.head.append(script);
    return () => script.remove();
  }, [title, description, route, schema]);

  return null;
}

function StoreLayout({ light, setLight }) {
  const { account, catalog, ready } = useShop();
  const { pathname, search } = useLocation();
  const name = new URLSearchParams(search).get("name");
  const product =
    pathname === "/product.html"
      ? catalog.data?.find((item) => item.name === name)
      : null;

  return (
    <>
      <RouteMetadata product={product} />
      <Header light={light} setLight={setLight} />
      <Outlet />
      <Footer />
      <ScrollToTop />
      <Support ready={ready} key={account?.id ?? "guest"} />
    </>
  );
}

function App() {
  const [light, setLight] = useState(
    () => document.documentElement.dataset.theme === "light",
  );
  const { pathname, search, hash } = useLocation();

  function changeTheme(value) {
    setLight(value);
    try {
      localStorage.setItem(themeKey, value ? "light" : "dark");
    } catch {}
  }

  useLayoutEffect(() => {
    document.documentElement.dataset.theme = light ? "light" : "dark";
  }, [light]);

  useEffect(() => {
    const sync = (event) => {
      if (event.key === themeKey || event.key === null)
        setLight(event.newValue === "light");
    };
    window.addEventListener("storage", sync);
    return () => window.removeEventListener("storage", sync);
  }, []);

  useLayoutEffect(() => {
    if (hash)
      document.getElementById(hash.slice(1).split("&")[0])?.scrollIntoView();
    else window.scrollTo(0, 0);
  }, [pathname, search, hash]);

  return (
    <Routes>
      <Route
        path="/admin.html"
        element={
          <>
            <RouteMetadata />
            <Admin />
          </>
        }
      />
      <Route
        element={
          <ShopProvider>
            <StoreLayout light={light} setLight={changeTheme} />
          </ShopProvider>
        }
      >
        <Route index element={<Home />} />
        <Route path="/index.html" element={<Home />} />
        <Route path="/catalog.html" element={<Catalog />} />
        <Route path="/product.html" element={<Product />} />
        <Route path="/favorites.html" element={<Favorites />} />
        <Route path="/cart.html" element={<Cart />} />
        <Route path="/profile.html" element={<Profile />} />
        <Route path="/about.html" element={<About />} />
        <Route path="/contacts.html" element={<Contacts />} />
        <Route
          path="*"
          element={
            <main className="container page-content">
              <div className="empty-state">
                <h1>Страница не найдена</h1>
                <Link className="button button--primary" to="/">
                  На главную
                </Link>
              </div>
            </main>
          }
        />
      </Route>
    </Routes>
  );
}

createRoot(document.getElementById("root")).render(
  <BrowserRouter>
    <App />
  </BrowserRouter>,
);
