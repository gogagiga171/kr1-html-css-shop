import { useEffect, useRef, useState } from "react";
import { Link } from "react-router-dom";
import { productURL, request, shortDate, useResource } from "../api";
import { useShop } from "../shop";
import Breadcrumbs from "../components/Breadcrumbs";
import { ProductCard } from "../components/ProductCard";

function AuthForm() {
  const { refresh } = useShop();
  const [mode, setMode] = useState("login");
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const registering = mode === "register";

  async function submit(event) {
    event.preventDefault();
    const data = Object.fromEntries(new FormData(event.currentTarget));
    setBusy(true);
    setMessage("");
    try {
      await request(`/api/auth/${mode}`, "POST", data);
      await refresh();
    } catch (error) {
      setMessage(error.message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <section id="profile-auth" className="profile-auth">
      <div className="profile-auth__tabs">
        {[
          ["login", "ВХОД"],
          ["register", "РЕГИСТРАЦИЯ"],
        ].map(([value, label]) => (
          <button
            key={value}
            type="button"
            className={`button button--secondary${mode === value ? " is-active" : ""}`}
            aria-pressed={mode === value}
            disabled={busy}
            onClick={() => {
              setMessage("");
              setMode(value);
            }}
          >
            {label}
          </button>
        ))}
      </div>
      <form id="auth-form" className="profile-auth__form" onSubmit={submit}>
        {registering && (
          <label>
            ИМЯ (ДЛЯ РЕГИСТРАЦИИ)
            <input
              name="name"
              minLength="2"
              autoComplete="name"
              placeholder="Ваше имя"
              required
            />
          </label>
        )}
        <label>
          E-MAIL
          <input
            name="email"
            type="email"
            autoComplete="email"
            placeholder="example@mail.ru"
            required
          />
        </label>
        <label>
          ПАРОЛЬ
          <input
            name="password"
            type="password"
            minLength="8"
            autoComplete={registering ? "new-password" : "current-password"}
            placeholder="Не менее 8 символов"
            required
          />
        </label>
        <button
          className="button button--primary"
          type="submit"
          disabled={busy}
        >
          {registering ? "ЗАРЕГИСТРИРОВАТЬСЯ ↗" : "ВОЙТИ ↗"}
        </button>
        <p role="status">{message}</p>
      </form>
    </section>
  );
}

function BonusWheel({ account, onSpin }) {
  const [angle, setAngle] = useState(0);
  const [busy, setBusy] = useState(false);
  const [now, setNow] = useState(Date.now);
  const [message, setMessage] = useState("");
  const [cooldown, setCooldown] = useState(0);
  const timer = useRef();
  const lastSpin = account.last_wheel_at
    ? new Date(account.last_wheel_at).getTime()
    : 0;
  const available = cooldown || (lastSpin ? lastSpin + 86_400_000 : 0);
  const locked = available > now;

  useEffect(() => {
    if (!locked) return;
    const timeout = setTimeout(
      () => setNow(Date.now()),
      Math.max(0, available - Date.now()),
    );
    return () => clearTimeout(timeout);
  }, [available, locked]);
  useEffect(() => () => clearTimeout(timer.current), []);

  async function spin() {
    setBusy(true);
    setMessage("");
    try {
      const result = await request("/api/wheel/spin", "POST");
      const target = (330 - result.prize_index * 60 + 360) % 360;
      setAngle(
        (position) =>
          position + 1800 + ((target - (position % 360) + 360) % 360),
      );
      const reduced = window.matchMedia(
        "(prefers-reduced-motion: reduce)",
      ).matches;
      timer.current = setTimeout(
        () => {
          setMessage("Ваш приз: " + result.prize);
          setCooldown(new Date(result.available_at).getTime());
          setNow(Date.now());
          onSpin(result.account);
          setBusy(false);
        },
        reduced ? 0 : 4100,
      );
    } catch (error) {
      setMessage(error.message);
      setBusy(false);
    }
  }

  return (
    <section className="fortune-section">
      <h2>КОЛЕСО ФОРТУНЫ</h2>
      <p>
        Один случайный приз. Повторная попытка будет доступна один раз в 24
        часа.
      </p>
      <div className="fortune-wheel-wrap">
        <span className="fortune-wheel-pointer" aria-hidden="true">
          ▼
        </span>
        <div
          className="fortune-wheel"
          style={{ transform: `rotate(${angle}deg)` }}
        >
          <div className="fortune-wheel__segments">
            {["10%", "20%", "25%", "500 Б", "1000 Б", "2000 Б"].map((item) => (
              <span key={item}>{item}</span>
            ))}
          </div>
          <div className="fortune-wheel__hub">IS</div>
        </div>
      </div>
      <button
        className="button button--primary"
        type="button"
        disabled={busy || locked}
        onClick={spin}
      >
        КРУТИТЬ ↗
      </button>
      <p role="status">{message}</p>
      <p className="muted">
        {locked
          ? "Следующая попытка: " + new Date(available).toLocaleString("ru-RU")
          : "Попытка доступна."}
      </p>
    </section>
  );
}

function ProfileContent() {
  const { account, favorites, refresh, setNotifications } = useShop();
  const profile = useResource("/api/profile");
  const viewed = useResource("/api/viewed");
  const [seen, setSeen] = useState(false);
  const [reward, setReward] = useState(null);
  const [loggingOut, setLoggingOut] = useState(false);
  const [error, setError] = useState("");
  const data = profile.data;
  const user = reward ?? data?.account ?? account;
  const notes = data?.favorite_notifications ?? [];
  const replies = data?.notifications ?? [];

  useEffect(() => {
    if (!data || seen) return;
    const controller = new AbortController();
    function markSeen() {
      if (document.visibilityState !== "visible") return;
      request("/api/profile/seen", "POST", {}, controller.signal)
        .then(() => {
          if (controller.signal.aborted) return;
          setSeen(true);
          setNotifications(0);
        })
        .catch(() => {});
    }
    markSeen();
    document.addEventListener("visibilitychange", markSeen);
    return () => {
      controller.abort();
      document.removeEventListener("visibilitychange", markSeen);
    };
  }, [data, seen, setNotifications]);

  async function logout() {
    setLoggingOut(true);
    try {
      await request("/api/auth/logout", "POST");
      await refresh();
    } catch (failure) {
      setError(failure.message);
    } finally {
      setLoggingOut(false);
    }
  }

  const classes = (read) =>
    `profile-notification${read || seen ? "" : " is-unread"}`;
  const notificationDate = (note) =>
    `${shortDate(note.date)} · ${note.read || seen ? "Просмотрено" : "Новое"}`;

  return (
    <section id="profile-content">
      <section className="profile-section profile-section--personal">
        <h2>ЛИЧНАЯ ИНФОРМАЦИЯ</h2>
        <div className="profile-overview">
          <div>
            <h2>{user.name}</h2>
            <p>{user.email}</p>
          </div>
          <div className="profile-overview__actions">
            <Link className="button button--secondary" to="/cart.html">
              МОЯ КОРЗИНА ↗
            </Link>
            <button
              type="button"
              className="button button--secondary"
              onClick={logout}
              disabled={loggingOut}
            >
              ВЫЙТИ
            </button>
          </div>
        </div>
        {(error || profile.error) && (
          <p role="alert">{error || profile.error.message}</p>
        )}
      </section>
      <section className="profile-bonus-layout">
        <BonusWheel account={user} onSpin={setReward} />
        <section className="profile-bonus-summary">
          <h2>ВАШИ ПРЕИМУЩЕСТВА</h2>
          <div className="profile-stats">
            <article className="profile-stat">
              <span>ТЕКУЩИЕ БОНУСЫ</span>
              <strong>
                {Number(user.bonus_balance ?? 0).toLocaleString("ru-RU")}
              </strong>
              <small>1 бонус = 1 ₽ при оплате заказа</small>
            </article>
            <article className="profile-stat">
              <span>АКТИВНАЯ СКИДКА</span>
              <strong>{user.active_discount ?? 0}%</strong>
              <small>Скидка применится к заказу автоматически</small>
            </article>
          </div>
        </section>
      </section>
      <section className="profile-section">
        <h2>ИЗБРАННЫЕ ТОВАРЫ</h2>
        <div className="products-grid">
          {favorites.length ? (
            favorites.map((product) => (
              <ProductCard key={product.name} product={product} />
            ))
          ) : (
            <p className="muted">
              Избранных товаров пока нет.{" "}
              <Link to="/catalog.html">Перейти в каталог</Link>
            </p>
          )}
        </div>
        <h3 className="profile-subheading">СООБЩЕНИЯ ПО ИЗБРАННОМУ</h3>
        <div className="profile-notifications">
          {notes.length ? (
            notes.map((note) => (
              <article
                key={
                  note.id ?? `${note.product_name}-${note.date}-${note.message}`
                }
                className={classes(note.read)}
              >
                <strong>{note.product_name}</strong>
                <p>{note.message}</p>
                <small>{notificationDate(note)}</small>
              </article>
            ))
          ) : (
            <p className="muted">Сообщений по избранным товарам пока нет.</p>
          )}
        </div>
      </section>
      <section className="profile-section">
        <h2>НЕДАВНО ПРОСМОТРЕННЫЕ</h2>
        <div className="products-grid">
          {viewed.data?.map((product) => (
            <ProductCard key={product.name} product={product} />
          ))}
          {viewed.loading && <p className="muted">Загрузка товаров…</p>}
          {viewed.error && <p role="alert">{viewed.error.message}</p>}
          {viewed.data?.length === 0 && (
            <p className="muted">История просмотров пока пуста.</p>
          )}
        </div>
      </section>
      <section className="profile-section">
        <h2>МОИ ОТЗЫВЫ</h2>
        <div className="profile-reviews">
          {data?.reviews?.length ? (
            data.reviews.map((review) => (
              <Link
                key={review.id}
                className={`profile-review${review.unread_count && !seen ? " is-unread" : ""}`}
                to={`${productURL(review.product_name)}#reviews`}
              >
                <strong>{review.product_name}</strong>
                <span>
                  ★ {review.rating}/5 · {shortDate(review.date)}
                  {review.unread_count && !seen ? " · Есть ответ" : ""}
                </span>
                <p>{review.text}</p>
              </Link>
            ))
          ) : (
            <p className="muted">Вы пока не оставляли отзывы.</p>
          )}
        </div>
      </section>
      <section className="profile-section">
        <h2>
          ОТВЕТЫ НА ОТЗЫВЫ
          {!seen && data?.unread_count > 0 && (
            <span className="profile-unread-count">
              {" "}
              ({data.unread_count} новых)
            </span>
          )}
        </h2>
        <div className="profile-notifications">
          {replies.length ? (
            replies.map((reply) => (
              <Link
                key={reply.reply_id}
                className={classes(reply.read)}
                to={`${productURL(reply.product_name)}#reviews&reply=${reply.reply_id}`}
              >
                <strong>{reply.product_name}</strong>
                <p>
                  <span className="notification-review">
                    Ваш отзыв: {reply.review_text}
                  </span>
                </p>
                <p>
                  <b>{reply.author} ответил:</b> {reply.reply}
                </p>
                <small>{notificationDate(reply)}</small>
              </Link>
            ))
          ) : (
            <p className="muted">Ответов на отзывы пока нет.</p>
          )}
        </div>
      </section>
    </section>
  );
}

export default function Profile() {
  const { account, ready, error } = useShop();
  return (
    <main className="container page-content profile-page">
      <Breadcrumbs trail={[{ label: "Личный кабинет" }]} />
      <section className="page-intro">
        <h1>
          ЛИЧНЫЙ
          <br />
          <span>КАБИНЕТ</span>
        </h1>
        <p>Управляйте бонусами, избранными товарами и своими отзывами.</p>
      </section>
      {error && <p role="alert">{error.message}</p>}
      {account ? (
        <ProfileContent key={account.id} />
      ) : ready ? (
        <AuthForm />
      ) : (
        <p className="muted">Загрузка профиля…</p>
      )}
    </main>
  );
}
