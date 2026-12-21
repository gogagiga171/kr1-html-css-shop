import { useEffect, useState } from "react";
import { Link, useLocation, useSearchParams } from "react-router-dom";
import { categories, money, request, shortDate, useResource } from "../api";
import { useShop } from "../shop";
import Breadcrumbs from "../components/Breadcrumbs";
import { AddToCart, FavoriteButton } from "../components/ProductCard";

const ratingOptions = [
  "Отлично",
  "Хорошо",
  "Нормально",
  "Плохо",
  "Очень плохо",
];

function ReviewCard({ review, highlight, reload }) {
  const [busy, setBusy] = useState(false);
  const [status, setStatus] = useState("");
  const [requiresLogin, setRequiresLogin] = useState(false);

  async function reply(event) {
    event.preventDefault();
    const form = event.currentTarget;
    const text = form.elements.reply.value.trim();
    if (!text) return;
    setBusy(true);
    setStatus("");
    setRequiresLogin(false);
    try {
      await request("/api/reviews/reply", "POST", {
        review_id: review.id,
        text,
      });
      form.reset();
      setStatus("Ответ опубликован.");
      reload();
    } catch (error) {
      setRequiresLogin(error.status === 401);
      setStatus(
        error.status === 401
          ? "Войдите в профиль, чтобы отвечать."
          : error.message,
      );
    } finally {
      setBusy(false);
    }
  }

  return (
    <article className="review-card">
      <h4>{review.author}</h4>
      <p className="review-card__rating">Оценка: {review.rating} из 5</p>
      <p>{review.text}</p>
      <time dateTime={review.date}>{shortDate(review.date)}</time>
      {review.replies?.length > 0 && (
        <div className="review-replies">
          <strong>ОТВЕТЫ</strong>
          {review.replies.map((reply) => (
            <div
              key={reply.id}
              id={`review-reply-${reply.id}`}
              className={`review-reply${String(reply.id) === highlight ? " is-highlighted" : ""}`}
            >
              <div className="review-reply__author">{reply.author}</div>
              <p>{reply.text}</p>
              <small className="review-reply__date">
                {shortDate(reply.date)}
              </small>
            </div>
          ))}
        </div>
      )}
      <form className="review-reply-form" onSubmit={reply}>
        <textarea
          name="reply"
          aria-label="Ответ на отзыв"
          maxLength="2000"
          placeholder="Ответить на отзыв…"
          required
        />
        <button
          className="button button--secondary"
          type="submit"
          disabled={busy}
        >
          ОТВЕТИТЬ
        </button>
        <small className="reply-form-status" role="status">
          {status}
          {requiresLogin && (
            <>
              {" "}
              <Link to="/profile.html">Войти в профиль</Link>
            </>
          )}
        </small>
      </form>
    </article>
  );
}

function Reviews({ product, highlight, jumpToReviews }) {
  const { account } = useShop();
  const reviews = useResource(
    "/api/reviews?" + new URLSearchParams({ product }),
  );
  const items = reviews.data ?? [];
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const average = items.length
    ? (
        items.reduce((sum, item) => sum + item.rating, 0) / items.length
      ).toFixed(1)
    : null;

  useEffect(() => {
    if (highlight && reviews.data) {
      const target = document.getElementById(`review-reply-${highlight}`);
      (target ?? document.getElementById("reviews"))?.scrollIntoView({
        block: target ? "center" : "start",
      });
    }
  }, [highlight, reviews.data]);

  useEffect(() => {
    if (jumpToReviews && !highlight) {
      document.getElementById("reviews")?.scrollIntoView();
    }
  }, [jumpToReviews, highlight]);

  async function submit(event) {
    event.preventDefault();
    const form = event.currentTarget;
    const data = new FormData(form);
    const author = String(data.get("author") ?? "").trim();
    const text = String(data.get("text") ?? "").trim();
    if (!author || !text) {
      setMessage("Проверьте заполнение формы.");
      return;
    }
    setBusy(true);
    try {
      await request("/api/reviews", "POST", {
        product_name: product,
        author,
        text,
        rating: Number(data.get("rating")),
      });
      form.reset();
      setMessage("Отзыв сохранён.");
      reviews.reload();
    } catch (error) {
      setMessage(error.message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <section className="reviews section" id="reviews">
      <div className="section-heading">
        <div>
          <h2>
            ОТЗЫВЫ
            <br />
            <span>ПОКУПАТЕЛЕЙ</span>
          </h2>
        </div>
      </div>
      <p id="reviews-summary" role="status">
        {reviews.error
          ? reviews.error.message
          : items.length
            ? `Средняя оценка: ${average} из 5 · Отзывов: ${items.length}`
            : reviews.loading
              ? "Загрузка отзывов…"
              : "Пока нет отзывов. Будьте первым!"}
      </p>
      <div className="reviews__list" id="reviews-list">
        {items.map((review) => (
          <ReviewCard
            key={review.id}
            review={review}
            highlight={highlight}
            reload={reviews.reload}
          />
        ))}
      </div>
      <form className="reviews__form" id="review-form" onSubmit={submit}>
        <h3>ОСТАВИТЬ ОТЗЫВ</h3>
        <label htmlFor="review-author">Ваше имя</label>
        <input
          id="review-author"
          name="author"
          maxLength="60"
          defaultValue={account?.name ?? ""}
          key={account?.name ?? ""}
          required
        />
        <label htmlFor="review-rating">Оценка</label>
        <select id="review-rating" name="rating">
          {ratingOptions.map((option, index) => (
            <option key={option} value={5 - index}>
              {5 - index} — {option}
            </option>
          ))}
        </select>
        <label htmlFor="review-text">Текст отзыва</label>
        <textarea
          id="review-text"
          name="text"
          maxLength="1000"
          rows="5"
          required
        />
        <button
          className="button button--primary"
          type="submit"
          disabled={busy}
        >
          ОТПРАВИТЬ ОТЗЫВ
        </button>
        <p id="review-message" role="status">
          {message}
        </p>
      </form>
    </section>
  );
}

export default function Product() {
  const [params] = useSearchParams();
  const { hash } = useLocation();
  const { catalog, ready } = useShop();
  const selected = params.get("name");
  const product = catalog.data?.find((item) => item.name === selected);
  const name = product?.name;
  const highlight = new URLSearchParams(
    hash.replace(/^#reviews(?:&|$)/, ""),
  ).get("reply");
  useEffect(() => {
    if (ready && name)
      request("/api/viewed", "POST", { product_name: name }).catch(() => {});
  }, [ready, name]);

  return (
    <main className="container page-content">
      <Breadcrumbs
        trail={[
          { label: "Каталог", to: "/catalog.html" },
          { label: name ?? "Товар" },
        ]}
      />
      <section className="product-detail section" id="product-detail">
        {catalog.loading && <p>Загрузка товара…</p>}
        {catalog.error && (
          <p className="empty-state" role="alert">
            {catalog.error.message}
          </p>
        )}
        {catalog.data && !product && (
          <div className="empty-state">
            <h1>Товар не найден</h1>
            <Link className="button button--primary" to="/catalog.html">
              В КАТАЛОГ
            </Link>
          </div>
        )}
        {product && (
          <div className="product-detail__layout">
            <div className="product-detail__image-wrapper">
              <img
                className="product-detail__image"
                src={product.image}
                alt={product.alt || product.name}
              />
            </div>
            <div className="product-detail__info">
              <h1>{product.name}</h1>
              <p className="product-detail__description">
                {product.description}
              </p>
              <p className="product-detail__category">
                Категория: {categories[product.category] ?? "Инструменты"}
              </p>
              <p className="product-card__price">{money(product.price)}</p>
              <div className="product-detail__actions">
                <AddToCart
                  name={product.name}
                  className="button button--primary product-detail__order-button product-card__button"
                >
                  ДОБАВИТЬ В КОРЗИНУ ↗
                </AddToCart>
                <FavoriteButton name={product.name} detail />
              </div>
              <Link className="text-link" to="/catalog.html">
                ← ВЕРНУТЬСЯ В КАТАЛОГ
              </Link>
            </div>
          </div>
        )}
      </section>
      {product && (
        <Reviews
          key={product.name}
          product={product.name}
          highlight={highlight}
          jumpToReviews={hash === "#reviews"}
        />
      )}
    </main>
  );
}
