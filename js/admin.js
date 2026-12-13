(() => {
  const { request, money, escapeHTML: escape } = shopUI;
  const find = (selector) => document.querySelector(selector);
  const status = find("#admin-status");
  const login = find("#admin-login");
  const logout = find("#admin-logout");
  const workspace = find("#admin-workspace");
  const nav = find(".admin-nav");
  const editor = find("#product-editor");
  const productList = find("#product-list");
  const removeProduct = find("#product-delete");
  const commentList = find("#comment-list");
  const ticketList = find("#ticket-list");
  const reply = find("#ticket-reply");
  const messages = find("#ticket-messages");
  let section = "products";
  let products = [];
  let selectedProduct = "";
  let selectedTicket = 0;
  let busy = false;

  function setLoggedIn(loggedIn) {
    workspace.hidden = logout.hidden = !loggedIn;
    login.hidden = loggedIn;
    if (!loggedIn) {
      editProduct();
      editTicket();
      productList.replaceChildren();
      ticketList.replaceChildren();
      commentList.replaceChildren();
    }
  }

  async function run(action, control) {
    if (busy) return;
    busy = true;
    if (control) control.disabled = true;
    status.textContent = "";
    try {
      await action();
    } catch (error) {
      if (error.status === 401 && !workspace.hidden) setLoggedIn(false);
      status.textContent = error.message;
    } finally {
      busy = false;
      if (control) control.disabled = false;
    }
  }

  function activate(name) {
    section = name;
    for (const button of nav.querySelectorAll("[data-section]")) {
      const active = name === button.dataset.section;
      button.setAttribute("aria-pressed", String(active));
      document.getElementById(button.getAttribute("aria-controls")).hidden =
        !active;
    }
  }

  function editProduct(product) {
    editor.reset();
    selectedProduct = product?.name ?? "";
    removeProduct.hidden = !product;
    find("#product-editor-title").textContent = product
      ? "Редактирование товара"
      : "Новый товар";
    if (!product) return;
    for (const field of [
      "name",
      "category",
      "price",
      "description",
      "image",
      "alt",
    ]) {
      editor.elements[field].value = product[field] ?? "";
    }
    editor.elements.popular.checked = Boolean(product.popular);
    editor.elements.isNew.checked = Boolean(product.isNew);
  }

  async function loadProducts() {
    products = await request("/api/products");
    productList.innerHTML = products.length
      ? products
          .map(
            (product, index) => `
            <button class="admin-list-button" type="button" data-product="${index}">
                <span>${escape(product.name)}</span><strong>${money(product.price)}</strong>
            </button>`,
          )
          .join("")
      : '<p class="muted">В каталоге пока нет товаров.</p>';
  }

  async function loadComments() {
    const comments = await request("/api/admin/comments");
    commentList.innerHTML = comments.length
      ? comments
          .map(
            (comment) => `
            <article class="admin-comment" data-comment-kind="${comment.kind}" data-comment-id="${comment.id}">
                <div class="admin-subheading">
                    <h3>${escape(comment.product)}</h3>
                    <span class="admin-state">${comment.hidden ? "Скрыт" : "Опубликован"}</span>
                </div>
                <p class="muted">${comment.kind === "reply" ? "Ответ" : "Отзыв"} · ${escape(comment.author)}
                    · ${new Date(comment.date).toLocaleDateString("ru-RU")}</p>
                <p class="admin-comment__body">${escape(comment.text)}</p>
                <div class="admin-actions">
                    <button class="button button--secondary" type="button" data-hide="${!comment.hidden}">
                        ${comment.hidden ? "Показать" : "Скрыть"}
                    </button>
                    <button class="button button--secondary" type="button" data-delete-comment>Удалить</button>
                </div>
            </article>`,
          )
          .join("")
      : '<p class="muted">Комментарии пока отсутствуют.</p>';
  }

  function editTicket(ticket) {
    const nextId = ticket?.id ?? 0;
    if (selectedTicket !== nextId) reply.reset();
    selectedTicket = nextId;
    find("#ticket-title").textContent = ticket
      ? `Заявка №${ticket.id}`
      : "Переписка";
    find("#ticket-placeholder").hidden = Boolean(ticket);
    messages.hidden = reply.hidden = !ticket;
    shopUI.renderMessages(messages, ticket?.messages ?? [], "Посетитель");
    for (const button of ticketList.querySelectorAll("[data-ticket]")) {
      button.setAttribute(
        "aria-pressed",
        String(Number(button.dataset.ticket) === selectedTicket),
      );
    }
  }

  async function loadTickets() {
    const tickets = await request("/api/admin/tickets");
    ticketList.innerHTML = tickets.length
      ? tickets
          .map(
            (ticket) => `
            <button class="admin-list-button admin-list-button--ticket" type="button" data-ticket="${ticket.id}" aria-pressed="false">
                <strong>Заявка №${ticket.id}</strong>
                <span class="admin-state" data-waiting="${ticket.sender === "visitor"}">${ticket.sender === "visitor" ? "Ждёт ответа" : "Ответ отправлен"}</span>
                <span class="admin-ticket-preview">${escape(ticket.text)}</span>
            </button>`,
          )
          .join("")
      : '<p class="muted">Заявки появятся после первого сообщения посетителя.</p>';
    if (selectedTicket)
      editTicket(await request(`/api/admin/tickets/${selectedTicket}`));
  }

  function refresh() {
    return {
      products: loadProducts,
      comments: loadComments,
      tickets: loadTickets,
    }[section]();
  }

  login.addEventListener("submit", (event) => {
    event.preventDefault();
    run(async () => {
      await request(
        "/api/admin/login",
        "POST",
        Object.fromEntries(new FormData(login)),
      );
      login.reset();
      setLoggedIn(true);
      activate("products");
      await refresh();
    }, event.submitter);
  });
  logout.addEventListener("click", () =>
    run(async () => {
      await request("/api/admin/logout", "POST");
      setLoggedIn(false);
      login.elements.login.focus();
    }, logout),
  );

  nav.addEventListener("click", (event) => {
    const button = event.target.closest("button");
    if (!button) return;
    run(async () => {
      if (button.dataset.section) activate(button.dataset.section);
      await refresh();
    }, button);
  });

  productList.addEventListener("click", (event) => {
    const item = event.target.closest("[data-product]");
    if (!item || busy) return;
    editProduct(products[Number(item.dataset.product)]);
    editor.elements.name.focus();
  });
  find("#product-new").addEventListener("click", () => {
    if (busy) return;
    editProduct();
    editor.elements.name.focus();
  });
  editor.addEventListener("submit", (event) => {
    event.preventDefault();
    run(async () => {
      const payload = Object.fromEntries(new FormData(editor));
      payload.price = Number(payload.price);
      payload.popular = editor.elements.popular.checked;
      payload.isNew = editor.elements.isNew.checked;
      const url = selectedProduct
        ? `/api/admin/products?name=${encodeURIComponent(selectedProduct)}`
        : "/api/admin/products";
      const product = await request(
        url,
        selectedProduct ? "PUT" : "POST",
        payload,
      );
      editProduct(product);
      await loadProducts();
      status.textContent = "Товар сохранён.";
    }, event.submitter);
  });
  removeProduct.addEventListener("click", () => {
    if (busy || !confirm(`Удалить «${selectedProduct}» и его отзывы?`)) return;
    run(async () => {
      await request(
        `/api/admin/products?name=${encodeURIComponent(selectedProduct)}`,
        "DELETE",
      );
      editProduct();
      await loadProducts();
      status.textContent = "Товар удалён.";
    }, removeProduct);
  });

  commentList.addEventListener("click", (event) => {
    const button = event.target.closest("button");
    const comment = button?.closest("[data-comment-id]");
    if (!comment || busy) return;
    const remove = button.hasAttribute("data-delete-comment");
    if (remove && !confirm("Удалить комментарий?")) return;
    run(async () => {
      const { commentKind, commentId } = comment.dataset;
      await request(
        `/api/admin/comments/${commentKind}/${commentId}`,
        remove ? "DELETE" : "PATCH",
        { hidden: button.dataset.hide === "true" },
      );
      await loadComments();
      status.textContent = remove
        ? "Комментарий удалён."
        : "Видимость комментария обновлена.";
    }, button);
  });

  ticketList.addEventListener("click", (event) => {
    const button = event.target.closest("[data-ticket]");
    if (!button) return;
    run(async () => {
      const ticket = await request(
        `/api/admin/tickets/${button.dataset.ticket}`,
      );
      editTicket(ticket);
      messages.scrollTop = messages.scrollHeight;
    }, button);
  });
  reply.addEventListener("submit", (event) => {
    event.preventDefault();
    const text = reply.elements.text.value.trim();
    if (!text || !selectedTicket) return;
    run(async () => {
      await request(`/api/admin/tickets/${selectedTicket}`, "POST", { text });
      reply.reset();
      await loadTickets();
      messages.scrollTop = messages.scrollHeight;
      status.textContent = "Ответ отправлен.";
    }, event.submitter);
  });

  run(async () => {
    try {
      await request("/api/admin/session");
      setLoggedIn(true);
    } catch (error) {
      setLoggedIn(false);
      if (error.status === 401) return;
      throw error;
    }
    await refresh();
  });
})();
