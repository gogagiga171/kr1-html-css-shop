(() => {
  const widget = document.createElement("div");
  widget.className = "support-widget";
  widget.innerHTML = `
        <section class="support-panel" id="support-panel" aria-labelledby="support-title" hidden>
            <header class="support-panel__header">
                <div>
                    <h2 id="support-title">Поддержка магазина</h2>
                    <p id="support-ticket" hidden></p>
                </div>
                <button class="support-close" type="button" aria-label="Закрыть чат">×</button>
            </header>
            <p class="support-empty">Напишите нам, если нужна помощь с выбором инструмента или заказом.</p>
            <ul class="support-messages" aria-label="Переписка" aria-live="polite" hidden></ul>
            <form class="support-form">
                <label for="support-text">Сообщение</label>
                <textarea id="support-text" name="text" rows="2" maxlength="2000" required placeholder="Чем вам помочь?"></textarea>
                <button class="button button--primary" type="submit">Отправить</button>
                <p class="support-status" role="status"></p>
            </form>
        </section>
        <button class="support-launch button button--primary" type="button" aria-controls="support-panel" aria-expanded="false">
            <span class="support-launch__icon" aria-hidden="true"></span> Чат с магазином
        </button>`;
  document.body.append(widget);

  const launch = widget.querySelector(".support-launch");
  const panel = widget.querySelector(".support-panel");
  const list = widget.querySelector(".support-messages");
  const empty = widget.querySelector(".support-empty");
  const ticketLabel = widget.querySelector("#support-ticket");
  const form = widget.querySelector(".support-form");
  const input = form.elements.text;
  const submit = form.querySelector("button");
  const status = widget.querySelector(".support-status");
  let timer;
  let latestMessage = 0;
  let ticketID = 0;
  let sending = false;
  let refreshVersion = 0;

  function display(ticket) {
    const latest = ticket.messages.at(-1)?.id ?? 0;
    if (latest === latestMessage && ticket.id === ticketID) return;
    latestMessage = latest;
    ticketID = ticket.id;
    ticketLabel.hidden = !ticketID;
    ticketLabel.textContent = ticketID ? `Заявка №${ticketID}` : "";
    empty.hidden = Boolean(ticketID);
    list.hidden = !ticketID;
    shopUI.renderMessages(list, ticket.messages, "Вы");
  }

  async function refresh() {
    if (sending || document.hidden) return;
    const version = ++refreshVersion;
    try {
      const ticket = await shopUI.request("/api/support");
      if (version === refreshVersion && !panel.hidden) {
        display(ticket);
        if (status.dataset.refreshError) status.textContent = "";
        delete status.dataset.refreshError;
      }
    } catch (error) {
      if (version === refreshVersion && !panel.hidden) {
        status.textContent = error.message;
        status.dataset.refreshError = "true";
      }
    }
  }

  function toggle(open) {
    panel.hidden = !open;
    launch.setAttribute("aria-expanded", String(open));
    clearInterval(timer);
    if (open) {
      input.focus();
      refresh();
      timer = setInterval(refresh, 4000);
    } else {
      refreshVersion++;
      launch.focus();
    }
  }

  launch.addEventListener("click", () => toggle(panel.hidden));
  widget
    .querySelector(".support-close")
    .addEventListener("click", () => toggle(false));
  panel.addEventListener("keydown", (event) => {
    if (event.key === "Escape") toggle(false);
  });

  form.addEventListener("submit", async (event) => {
    event.preventDefault();
    const text = input.value.trim();
    if (!text || sending) return;
    sending = true;
    refreshVersion++;
    submit.disabled = true;
    delete status.dataset.refreshError;
    status.textContent = "Отправляем…";
    try {
      const ticket = await shopUI.request("/api/support", "POST", { text });
      display(ticket);
      if (input.value.trim() === text) input.value = "";
      list.scrollTop = list.scrollHeight;
      status.textContent = "Сообщение отправлено.";
    } catch (error) {
      status.textContent = error.message;
    } finally {
      sending = false;
      submit.disabled = false;
    }
  });
})();
