(async () => {
  const escape = shopUI.escapeHTML;
  const products = await window.productsReady;
  const categories = window.categories;
  const params = new URLSearchParams(location.search);
  const product = products.find((item) => item.name === params.get("name"));
  const detail = document.querySelector("#product-detail");
  const breadcrumb = document.querySelector("#product-breadcrumb");
  const reviewsSection = document.querySelector("#reviews");
  if (!detail) return;

  if (!product) {
    detail.innerHTML =
      '<div class="empty-state"><h1>ТОВАР НЕ НАЙДЕН</h1><p>Проверьте ссылку или вернитесь в каталог.</p><a class="button button--primary" href="catalog.html">В КАТАЛОГ</a></div>';
    if (reviewsSection) reviewsSection.hidden = true;
    return;
  }

  fetch("/api/viewed", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ product_name: product.name }),
  }).catch(() => {});
  document.title = `${product.name} — купить в INSTRUMENTAL`;
  const productDescription = `${product.description}. Цена: ${product.price.toLocaleString("ru-RU")} ₽. Категория: ${categories[product.category] || "Инструменты"}.`;
  document
    .querySelector('meta[name="description"]')
    ?.setAttribute("content", productDescription.slice(0, 300));
  document
    .querySelector('meta[property="og:title"]')
    ?.setAttribute("content", document.title);
  document
    .querySelector('meta[property="og:description"]')
    ?.setAttribute("content", productDescription.slice(0, 300));
  const schema = {
    "@context": "https://schema.org",
    "@type": "Product",
    name: product.name,
    description: product.description,
    image: product.image,
    category: categories[product.category] || product.category,
    offers: {
      "@type": "Offer",
      priceCurrency: "RUB",
      price: String(product.price),
      url: location.href,
    },
  };
  const schemaNode = document.createElement("script");
  schemaNode.type = "application/ld+json";
  schemaNode.textContent = JSON.stringify(schema);
  document.head.append(schemaNode);
  if (breadcrumb) breadcrumb.textContent = product.name;
  detail.innerHTML = `<div class="product-detail__layout"><div class="product-detail__image-wrapper"><img class="product-detail__image" src="${escape(product.image)}" alt="${escape(product.alt || product.name)}"></div><div class="product-detail__info"><h1>${escape(product.name)}</h1><p class="product-detail__description">${escape(product.description)}</p><p class="product-detail__category">Категория: ${categories[product.category] || "Инструменты"}</p><p class="product-card__price">${product.price.toLocaleString("ru-RU")} ₽</p><button class="button button--primary product-detail__order-button product-card__button" type="button" data-cart-add="${escape(product.name)}">ДОБАВИТЬ В КОРЗИНУ ↗</button><a class="text-link" href="catalog.html">← ВЕРНУТЬСЯ В КАТАЛОГ</a></div></div>`;

  const form = document.querySelector("#review-form"),
    list = document.querySelector("#reviews-list"),
    summary = document.querySelector("#reviews-summary"),
    message = document.querySelector("#review-message");
  if (!form || !list || !summary || !message) return;
  async function getReviews() {
    const response = await fetch(
      `/api/reviews?product=${encodeURIComponent(product.name)}`,
    );
    if (!response.ok) throw new Error("Review API error");
    return response.json();
  }
  async function renderReviews() {
    try {
      const reviews = await getReviews();
      const ratings = reviews
        .map((review) => Number(review.rating ?? review.Rating))
        .filter(
          (rating) => Number.isFinite(rating) && rating >= 1 && rating <= 5,
        );
      const average = ratings.length
        ? (
            ratings.reduce((sum, rating) => sum + rating, 0) / ratings.length
          ).toFixed(1)
        : null;
      summary.textContent = reviews.length
        ? `Средняя оценка: ${average ?? "нет данных"} из 5 · Отзывов: ${reviews.length}`
        : "Пока нет отзывов. Будьте первым!";
      list.replaceChildren();
      reviews.forEach((review) => {
        const card = document.createElement("article");
        card.className = "review-card";
        card.dataset.reviewId = review.id;
        const title = document.createElement("h4");
        title.textContent = review.author;
        const rating = document.createElement("p");
        rating.className = "review-card__rating";
        rating.textContent = `Оценка: ${Number(review.rating ?? review.Rating) || "—"} из 5`;
        const body = document.createElement("p");
        body.textContent = review.text;
        const date = document.createElement("time");
        date.textContent = new Date(review.date).toLocaleDateString("ru-RU");
        card.append(title, rating, body, date);
        if (review.replies?.length) {
          const replyBox = document.createElement("div");
          replyBox.className = "review-replies";
          replyBox.innerHTML = "<strong>ОТВЕТЫ</strong>";
          review.replies.forEach((reply) => {
            const row = document.createElement("div");
            row.className = "review-reply";
            row.id = `review-reply-${reply.id}`;
            const author = document.createElement("div");
            author.className = "review-reply__author";
            author.textContent = reply.author;
            const text = document.createElement("p");
            text.textContent = reply.text;
            const dt = document.createElement("small");
            dt.className = "review-reply__date";
            dt.textContent = new Date(reply.date).toLocaleDateString("ru-RU");
            row.append(author, text, dt);
            replyBox.append(row);
          });
          card.append(replyBox);
        }
        const replyForm = document.createElement("form");
        replyForm.className = "review-reply-form";
        replyForm.innerHTML =
          '<textarea name="reply" maxlength="2000" placeholder="Ответить на отзыв…" required></textarea><button class="button button--secondary" type="submit">ОТВЕТИТЬ</button><small class="reply-form-status"></small>';
        replyForm.addEventListener("submit", async (ev) => {
          ev.preventDefault();
          const text = replyForm.elements.reply.value.trim();
          if (!text) return;
          const status = replyForm.querySelector(".reply-form-status");
          const button = replyForm.querySelector("button");
          button.disabled = true;
          try {
            const res = await fetch("/api/reviews/reply", {
              method: "POST",
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify({ review_id: review.id, text }),
            });
            const data = await res.json();
            if (!res.ok)
              throw new Error(data.error || "Не удалось отправить ответ");
            status.textContent = "Ответ опубликован.";
            await renderReviews();
          } catch (e) {
            status.textContent =
              e.message || "Войдите в профиль, чтобы отвечать.";
            if (e.message === "authentication required") {
              const login = document.createElement("a");
              login.href = "profile.html";
              login.textContent = "Войти в профиль";
              status.append(" ", login);
            }
            button.disabled = false;
          }
        });
        card.append(replyForm);
        list.append(card);
      });
      const params = new URLSearchParams(
        location.hash.replace(/^#reviews(?:&|$)/, ""),
      );
      const replyId = params.get("reply");
      if (replyId) {
        const target = document.getElementById(`review-reply-${replyId}`);
        if (target) {
          target.scrollIntoView({ behavior: "smooth", block: "center" });
          target.classList.add("is-highlighted");
        }
      }
    } catch (error) {
      console.error(error);
      summary.textContent =
        "Не удалось загрузить отзывы. Проверьте соединение с сервером.";
    }
  }
  form.addEventListener("submit", async (event) => {
    event.preventDefault();
    const data = new FormData(form);
    const author = String(data.get("author") || "").trim();
    const text = String(data.get("text") || "").trim();
    const rating = Number(data.get("rating"));
    if (
      !author ||
      !text ||
      !Number.isInteger(rating) ||
      rating < 1 ||
      rating > 5
    ) {
      message.textContent = "Проверьте заполнение формы.";
      return;
    }
    const submit = form.querySelector('button[type="submit"]');
    if (submit) submit.disabled = true;
    try {
      const response = await fetch("/api/reviews", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          product_name: product.name,
          author,
          text,
          rating,
        }),
      });
      if (!response.ok) throw new Error("Could not save review");
      form.reset();
      message.textContent = "Отзыв сохранён.";
      await renderReviews();
    } catch (error) {
      console.error(error);
      message.textContent =
        "Не удалось сохранить отзыв. Проверьте соединение с сервером.";
    } finally {
      if (submit) submit.disabled = false;
    }
  });
  await renderReviews();
})();
