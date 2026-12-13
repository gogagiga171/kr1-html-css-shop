const shopUI = (() => {
  const formatter = new Intl.NumberFormat("ru-RU", {
    style: "currency",
    currency: "RUB",
    maximumFractionDigits: 0,
  });
  const textEntities = {
    "&": "&amp;",
    "<": "&lt;",
    ">": "&gt;",
    '"': "&quot;",
    "'": "&#39;",
  };

  async function request(url, method = "GET", data = {}) {
    const options = { method };
    if (method !== "GET") {
      options.headers = { "Content-Type": "application/json" };
      options.body = JSON.stringify(data);
    }
    const response = await fetch(url, options);
    if (response.status === 204) return null;
    const payload = await response.json().catch(() => null);
    if (!response.ok) {
      const error = new Error(payload?.error || "Не удалось выполнить запрос.");
      error.status = response.status;
      throw error;
    }
    return payload;
  }

  function renderMessages(list, messages, visitorLabel) {
    const atBottom =
      list.scrollHeight - list.scrollTop - list.clientHeight < 28;
    list.replaceChildren(
      ...messages.map((message) => {
        const row = document.createElement("li");
        row.className = "support-message";
        row.dataset.sender = message.sender;
        const author = document.createElement("strong");
        author.textContent =
          message.sender === "staff" ? "Поддержка" : visitorLabel;
        const date = document.createElement("time");
        date.dateTime = message.date;
        date.textContent = new Date(message.date).toLocaleString("ru-RU", {
          day: "numeric",
          month: "short",
          hour: "2-digit",
          minute: "2-digit",
        });
        const text = document.createElement("p");
        text.textContent = message.text;
        row.append(author, date, text);
        return row;
      }),
    );
    if (atBottom) list.scrollTop = list.scrollHeight;
  }

  return {
    request,
    renderMessages,
    money: (value) => formatter.format(value),
    escapeHTML: (value) =>
      String(value ?? "").replace(/[&<>"']/g, (char) => textEntities[char]),
  };
})();
