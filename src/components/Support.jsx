import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { request } from "../api";

const dateFormat = new Intl.DateTimeFormat("ru-RU", {
  day: "numeric",
  month: "short",
  hour: "2-digit",
  minute: "2-digit",
});

export function Messages({ messages, visitorLabel, className = "" }) {
  const list = useRef(null);
  const pinned = useRef(true);
  const lastID = messages.at(-1)?.id;

  useLayoutEffect(() => {
    if (pinned.current) list.current.scrollTop = list.current.scrollHeight;
  }, [lastID]);

  return (
    <ul
      className={`support-messages ${className}`.trim()}
      aria-label="Переписка"
      aria-live="polite"
      ref={list}
      onScroll={(event) => {
        const current = event.currentTarget;
        pinned.current =
          current.scrollHeight - current.scrollTop - current.clientHeight < 28;
      }}
    >
      {messages.map((message) => (
        <li
          className="support-message"
          data-sender={message.sender}
          key={message.id}
        >
          <strong>
            {message.sender === "staff" ? "Поддержка" : visitorLabel}
          </strong>
          <time dateTime={message.date}>
            {dateFormat.format(new Date(message.date))}
          </time>
          <p>{message.text}</p>
        </li>
      ))}
    </ul>
  );
}

export default function Support({ ready }) {
  const [open, setOpen] = useState(false);
  const [ticket, setTicket] = useState(null);
  const [text, setText] = useState("");
  const [message, setMessage] = useState("");
  const [networkError, setNetworkError] = useState("");
  const [sending, setSending] = useState(false);
  const launch = useRef(null);
  const input = useRef(null);
  const lastID = ticket?.messages.at(-1)?.id ?? 0;

  useEffect(() => {
    if (open) input.current?.focus();
  }, [open]);

  useEffect(() => {
    if (!open || !ready || sending) return;
    let active = true;
    const controller = new AbortController();
    async function poll() {
      try {
        const next = await request(
          "/api/support",
          "GET",
          undefined,
          controller.signal,
        );
        if (!active) return;
        setTicket((current) =>
          !current ||
          current.id !== next.id ||
          (current.messages.at(-1)?.id ?? 0) < (next.messages.at(-1)?.id ?? 0)
            ? next
            : current,
        );
        setNetworkError("");
      } catch (error) {
        if (active) setNetworkError(error.message);
      }
    }
    poll();
    const timer = setInterval(poll, 4000);
    return () => {
      active = false;
      controller.abort();
      clearInterval(timer);
    };
  }, [open, ready, sending]);

  function close() {
    setOpen(false);
    launch.current.focus();
  }

  async function send(event) {
    event.preventDefault();
    const value = text.trim();
    if (!value || sending) return;
    setSending(true);
    setNetworkError("");
    setMessage("Отправляем…");
    try {
      const next = await request("/api/support", "POST", { text: value });
      setTicket(next);
      setText((current) => (current.trim() === value ? "" : current));
      setMessage("Сообщение отправлено.");
    } catch (error) {
      setMessage(error.message);
    } finally {
      setSending(false);
    }
  }

  return (
    <div className="support-widget">
      {open && (
        <section
          className="support-panel"
          id="support-panel"
          aria-labelledby="support-title"
          onKeyDown={(event) => {
            if (event.key === "Escape") close();
          }}
        >
          <header className="support-panel__header">
            <div>
              <h2 id="support-title">Поддержка магазина</h2>
              {ticket?.id > 0 && <p>Заявка №{ticket.id}</p>}
            </div>
            <button
              className="support-close"
              type="button"
              aria-label="Закрыть чат"
              onClick={close}
            >
              ×
            </button>
          </header>
          {lastID ? (
            <Messages messages={ticket.messages} visitorLabel="Вы" />
          ) : (
            <p className="support-empty">
              Напишите нам, если нужна помощь с выбором инструмента или заказом.
            </p>
          )}
          <form className="support-form" onSubmit={send}>
            <label htmlFor="support-text">Сообщение</label>
            <textarea
              id="support-text"
              ref={input}
              name="text"
              rows="2"
              maxLength="2000"
              required
              placeholder="Чем вам помочь?"
              value={text}
              onChange={(event) => setText(event.target.value)}
            />
            <button
              className="button button--primary"
              type="submit"
              disabled={!ready || sending}
            >
              Отправить
            </button>
            <p className="support-status" role="status">
              {networkError || message}
            </p>
          </form>
        </section>
      )}
      <button
        className="support-launch button button--primary"
        type="button"
        aria-controls="support-panel"
        aria-expanded={open}
        disabled={!ready}
        ref={launch}
        onClick={() => (open ? close() : setOpen(true))}
      >
        <span className="support-launch__icon" aria-hidden="true" /> Чат с
        магазином
      </button>
    </div>
  );
}
