export const pages = {
  "/about.html": {
    title: "О магазине INSTRUMENTAL — инструменты и оборудование",
    description:
      "Узнайте о магазине INSTRUMENTAL: инструменты для работы, контактная информация, адрес, часы работы и ответы на частые вопросы.",
  },
  "/admin.html": {
    title: "Панель администратора — INSTRUMENTAL",
    description: "",
  },
  "/cart.html": {
    title: "Корзина — INSTRUMENTAL",
    description: "",
  },
  "/catalog.html": {
    title:
      "Каталог инструментов — электроинструменты, ручной инструмент | INSTRUMENTAL",
    description:
      "Каталог INSTRUMENTAL: электроинструменты, ручные инструменты, оборудование и аксессуары. Выберите подходящий инструмент и оставьте заявку.",
  },
  "/contacts.html": {
    title: "Контакты INSTRUMENTAL — заказать инструмент, связаться с магазином",
    description:
      "Свяжитесь с INSTRUMENTAL: телефон, электронная почта, адрес магазина в Москве, режим работы и форма обратной связи.",
  },
  "/favorites.html": {
    title: "Избранное — INSTRUMENTAL",
    description: "Сохранённые инструменты в избранном INSTRUMENTAL.",
  },
  "/index.html": {
    title: "INSTRUMENTAL — магазин инструментов для мастерской и строительства",
    description:
      "Инструменты для мастерской, ремонта и строительства: электроинструменты, ручной инструмент, оборудование и оснастка. Выберите товар в каталоге INSTRUMENTAL.",
  },
  "/product.html": {
    title: "Инструмент — характеристики, цена и отзывы | INSTRUMENTAL",
    description:
      "Подробная информация об инструменте INSTRUMENTAL: описание, цена, категория и отзывы. Оставьте заявку на интересующий товар.",
  },
  "/profile.html": {
    title: "Личный кабинет — INSTRUMENTAL",
    description:
      "Личный кабинет INSTRUMENTAL: бонусы, колесо фортуны, избранные товары и отзывы.",
  },
};

export const schemas = {
  "/contacts.html": {
    "@context": "https://schema.org",
    "@type": "HardwareStore",
    name: "INSTRUMENTAL",
    email: "vasya.simple@gmail.com",
    telephone: "+79296017300",
    address: {
      "@type": "PostalAddress",
      streetAddress: "Носовихинское шоссе, 9",
      addressLocality: "Москва",
      addressCountry: "RU",
    },
    openingHours: "Mo-Fr 09:00-18:00",
  },
  "/index.html": {
    "@context": "https://schema.org",
    "@type": "HardwareStore",
    name: "INSTRUMENTAL",
    email: "vasya.simple@gmail.com",
    telephone: "+79296017300",
    address: {
      "@type": "PostalAddress",
      streetAddress: "Носовихинское шоссе, 9",
      addressLocality: "Москва",
      addressCountry: "RU",
    },
    openingHours: "Mo-Fr 09:00-18:00",
  },
};
