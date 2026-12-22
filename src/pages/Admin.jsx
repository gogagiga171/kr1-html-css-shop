import { useEffect, useRef, useState } from "react";
import { Link } from "react-router-dom";
import { categories, money, request, shortDate, useResource } from "../api";
import { Logo } from "../components/Header";
import { Messages } from "../components/Support";

const sections = [
  ["products", "Товары", "/api/products"],
  ["comments", "Комментарии", "/api/admin/comments"],
  ["tickets", "Заявки из чата", "/api/admin/tickets"],
];

function ProductsPanel({ products, run, busy, reload }) {
  const [selected, setSelected] = useState(null);
  const [formKey, setFormKey] = useState(0);
  const editor = useRef(null);
  const original = selected?.name ?? "";

  function edit(product = null) {
    setSelected(product);
    setFormKey((key) => key + 1);
  }

  useEffect(() => {
    if (formKey) editor.current.elements.name.focus();
  }, [formKey]);

  function save(event) {
    event.preventDefault();
    const form = event.currentTarget;
    const data = Object.fromEntries(new FormData(form));
    data.price = Number(data.price);
    data.popular = form.elements.popular.checked;
    data.isNew = form.elements.isNew.checked;
    run(async () => {
      const url = original
        ? "/api/admin/products?" + new URLSearchParams({ name: original })
        : "/api/admin/products";
      const result = await request(url, original ? "PUT" : "POST", data);
      edit(result);
      reload();
      return "Товар сохранён.";
    });
  }

  function remove() {
    if (!window.confirm(`Удалить «${original}» и его отзывы?`)) return;
    run(async () => {
      await request(
        "/api/admin/products?" + new URLSearchParams({ name: original }),
        "DELETE",
      );
      edit();
      reload();
      return "Товар удалён.";
    });
  }

  return (
    <section className="admin-grid" id="admin-products" aria-label="Товары">
      <div className="admin-surface">
        <div className="admin-subheading">
          <h2>Каталог</h2>
          <button
            className="button button--secondary"
            type="button"
            disabled={busy}
            onClick={() => edit()}
          >
            Добавить товар
          </button>
        </div>
        <div className="admin-list">
          {products?.map((product) => (
            <button
              className="admin-list-button"
              key={product.name}
              type="button"
              disabled={busy}
              onClick={() => edit(product)}
            >
              <span>{product.name}</span>
              <strong>{money(product.price)}</strong>
            </button>
          ))}
          {products?.length === 0 && (
            <p className="muted">В каталоге пока нет товаров.</p>
          )}
        </div>
      </div>
      <form
        className="admin-surface admin-editor"
        key={formKey}
        ref={editor}
        id="product-editor"
        onSubmit={save}
      >
        <h2>{original ? "Редактирование товара" : "Новый товар"}</h2>
        <label>
          Название
          <input
            name="name"
            maxLength="120"
            required
            defaultValue={selected?.name}
          />
        </label>
        <div className="admin-form-row">
          <label>
            Категория
            <select
              name="category"
              required
              defaultValue={selected?.category ?? "power"}
            >
              {Object.entries(categories).map(([id, name]) => (
                <option key={id} value={id}>
                  {name}
                </option>
              ))}
            </select>
          </label>
          <label>
            Цена, ₽
            <input
              name="price"
              type="number"
              step="1"
              min="0"
              max="100000000"
              required
              defaultValue={selected?.price}
            />
          </label>
        </div>
        <label>
          Описание
          <textarea
            name="description"
            rows="4"
            maxLength="2000"
            defaultValue={selected?.description}
            required
          />
        </label>
        <label>
          Изображение
          <input
            name="image"
            maxLength="2048"
            placeholder="/assets/products/… или https://…"
            defaultValue={selected?.image}
          />
        </label>
        <label>
          Альтернативный текст изображения
          <input name="alt" maxLength="150" defaultValue={selected?.alt} />
        </label>
        <div className="admin-flags">
          <label>
            <input
              name="popular"
              type="checkbox"
              defaultChecked={selected?.popular}
            />
            Популярное
          </label>
          <label>
            <input
              name="isNew"
              type="checkbox"
              defaultChecked={selected?.isNew}
            />
            Новинка
          </label>
        </div>
        <div className="admin-actions">
          <button
            className="button button--primary"
            type="submit"
            disabled={busy}
          >
            Сохранить
          </button>
          {original && (
            <button
              className="button button--secondary"
              type="button"
              disabled={busy}
              onClick={remove}
            >
              Удалить товар
            </button>
          )}
        </div>
      </form>
    </section>
  );
}

function CommentsPanel({ comments, run, busy, reload }) {
  function moderate(comment, remove) {
    if (remove && !window.confirm("Удалить комментарий?")) return;
    run(async () => {
      await request(
        `/api/admin/comments/${comment.kind}/${comment.id}`,
        remove ? "DELETE" : "PATCH",
        { hidden: !comment.hidden },
      );
      reload();
      return remove
        ? "Комментарий удалён."
        : "Видимость комментария обновлена.";
    });
  }

  return (
    <section
      className="admin-surface"
      id="admin-comments"
      aria-labelledby="admin-comments-title"
    >
      <h2 id="admin-comments-title">Комментарии к товарам</h2>
      <div className="admin-list admin-list--comments">
        {comments?.map((comment) => (
          <article
            className="admin-comment"
            key={`${comment.kind}-${comment.id}`}
          >
            <div className="admin-subheading">
              <h3>{comment.product}</h3>
              <span className="admin-state">
                {comment.hidden ? "Скрыт" : "Опубликован"}
              </span>
            </div>
            <p className="muted">
              {comment.kind === "reply" ? "Ответ" : "Отзыв"} · {comment.author}{" "}
              · {shortDate(comment.date)}
            </p>
            <p className="admin-comment__body">{comment.text}</p>
            <div className="admin-actions">
              <button
                className="button button--secondary"
                type="button"
                disabled={busy}
                onClick={() => moderate(comment, false)}
              >
                {comment.hidden ? "Показать" : "Скрыть"}
              </button>
              <button
                className="button button--secondary"
                type="button"
                disabled={busy}
                onClick={() => moderate(comment, true)}
              >
                Удалить
              </button>
            </div>
          </article>
        ))}
        {comments?.length === 0 && (
          <p className="muted">Комментарии пока отсутствуют.</p>
        )}
      </div>
    </section>
  );
}

function TicketsPanel({
  tickets,
  ticketID,
  selectTicket,
  detail,
  run,
  busy,
  reload,
}) {
  function reply(event) {
    event.preventDefault();
    const form = event.currentTarget;
    const text = form.elements.text.value.trim();
    if (!text) return;
    run(async () => {
      await request(`/api/admin/tickets/${ticketID}`, "POST", { text });
      form.reset();
      reload();
      return "Ответ отправлен.";
    });
  }

  return (
    <section
      className="admin-grid"
      id="admin-tickets"
      aria-label="Заявки из чата"
    >
      <div className="admin-surface">
        <h2>Заявки из чата</h2>
        <div className="admin-list">
          {tickets?.map((ticket) => (
            <button
              className="admin-list-button admin-list-button--ticket"
              key={ticket.id}
              type="button"
              disabled={busy}
              aria-pressed={ticketID === ticket.id}
              onClick={() => selectTicket(ticket.id)}
            >
              <strong>Заявка №{ticket.id}</strong>
              <span
                className="admin-state"
                data-waiting={ticket.sender === "visitor"}
              >
                {ticket.sender === "visitor"
                  ? "Ждёт ответа"
                  : "Ответ отправлен"}
              </span>
              <span className="admin-ticket-preview">{ticket.text}</span>
            </button>
          ))}
          {tickets?.length === 0 && (
            <p className="muted">
              Заявки появятся после первого сообщения посетителя.
            </p>
          )}
        </div>
      </div>
      <div className="admin-surface">
        <h2>{ticketID ? `Заявка №${ticketID}` : "Переписка"}</h2>
        {!ticketID && (
          <p className="muted">
            Выберите заявку, чтобы прочитать сообщения и ответить.
          </p>
        )}
        {detail.loading && !detail.data && (
          <p className="muted">Загрузка переписки…</p>
        )}
        {detail.error && <p role="alert">{detail.error.message}</p>}
        {detail.data && (
          <>
            <Messages
              key={ticketID}
              messages={detail.data.messages}
              visitorLabel="Посетитель"
              className="admin-messages"
            />
            <form
              className="admin-editor"
              key={`reply-${ticketID}`}
              onSubmit={reply}
            >
              <label>
                Ответ
                <textarea name="text" rows="3" maxLength="2000" required />
              </label>
              <button
                className="button button--primary"
                type="submit"
                disabled={busy}
              >
                Отправить ответ
              </button>
            </form>
          </>
        )}
      </div>
    </section>
  );
}

export default function Admin() {
  const [loggedIn, setLoggedIn] = useState(false);
  const [checking, setChecking] = useState(true);
  const [section, setSection] = useState("products");
  const [ticketID, setTicketID] = useState(0);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const endpoint = sections.find(([id]) => id === section)?.[2];
  const list = useResource(loggedIn ? endpoint : null);
  const detail = useResource(
    loggedIn && ticketID ? `/api/admin/tickets/${ticketID}` : null,
  );

  useEffect(() => {
    const controller = new AbortController();
    request("/api/admin/session", "GET", undefined, controller.signal)
      .then(
        () => setLoggedIn(true),
        (error) => {
          if (!controller.signal.aborted && error.status !== 401)
            setMessage(error.message);
        },
      )
      .finally(() => {
        if (!controller.signal.aborted) setChecking(false);
      });
    return () => controller.abort();
  }, []);

  useEffect(() => {
    if (list.error?.status === 401 || detail.error?.status === 401) {
      setLoggedIn(false);
      setMessage("Сессия истекла. Войдите в панель снова.");
    }
  }, [list.error, detail.error]);

  async function run(action) {
    if (busy) return;
    setBusy(true);
    setMessage("");
    try {
      setMessage((await action()) ?? "");
    } catch (error) {
      if (error.status === 401) setLoggedIn(false);
      setMessage(error.message);
    } finally {
      setBusy(false);
    }
  }

  function login(event) {
    event.preventDefault();
    const data = Object.fromEntries(new FormData(event.currentTarget));
    run(async () => {
      await request("/api/admin/login", "POST", data);
      setSection("products");
      setTicketID(0);
      setLoggedIn(true);
    });
  }

  function logout() {
    run(async () => {
      await request("/api/admin/logout", "POST");
      setLoggedIn(false);
    });
  }

  function refresh() {
    list.reload();
    if (section === "tickets" && ticketID) detail.reload();
  }

  return (
    <>
      <header className="admin-header">
        <div className="container">
          <Logo />
          <Link className="text-link" to="/">
            ← В магазин
          </Link>
        </div>
      </header>
      <main className="container admin-main">
        <div className="admin-heading">
          <h1>Панель администратора</h1>
          {loggedIn && (
            <button
              className="button button--secondary"
              type="button"
              disabled={busy}
              onClick={logout}
            >
              Выйти
            </button>
          )}
        </div>
        <p className="admin-status" role="status">
          {checking ? "Проверяем вход…" : message || list.error?.message}
        </p>
        {!checking && !loggedIn && (
          <form
            className="admin-surface admin-login"
            id="admin-login"
            onSubmit={login}
          >
            <h2>Вход</h2>
            <label>
              Логин
              <input name="login" autoComplete="username" required />
            </label>
            <label>
              Пароль
              <input
                name="password"
                type="password"
                autoComplete="current-password"
                maxLength="256"
                required
              />
            </label>
            <button
              className="button button--primary"
              type="submit"
              disabled={busy}
            >
              Войти
            </button>
          </form>
        )}
        {loggedIn && (
          <div>
            <nav className="admin-nav" aria-label="Разделы панели">
              {sections.map(([key, label]) => (
                <button
                  key={key}
                  className="button button--secondary"
                  type="button"
                  aria-controls={`admin-${key}`}
                  aria-pressed={section === key}
                  disabled={busy}
                  onClick={() => {
                    setMessage("");
                    setSection(key);
                  }}
                >
                  {label}
                </button>
              ))}
              <button
                className="button button--secondary admin-refresh"
                type="button"
                disabled={busy}
                onClick={refresh}
              >
                Обновить
              </button>
            </nav>
            {list.loading && !list.data && <p className="muted">Загрузка…</p>}
            <div hidden={section !== "products"}>
              <ProductsPanel
                products={section === "products" ? list.data : undefined}
                run={run}
                busy={busy}
                reload={list.reload}
              />
            </div>
            {section === "comments" && (
              <CommentsPanel
                comments={list.data}
                run={run}
                busy={busy}
                reload={list.reload}
              />
            )}
            <div hidden={section !== "tickets"}>
              <TicketsPanel
                tickets={section === "tickets" ? list.data : undefined}
                ticketID={ticketID}
                selectTicket={setTicketID}
                detail={detail}
                run={run}
                busy={busy}
                reload={refresh}
              />
            </div>
          </div>
        )}
      </main>
    </>
  );
}
