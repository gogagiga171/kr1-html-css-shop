(() => {
  const $ = (s) => document.querySelector(s),
    esc = (s) =>
      String(s ?? "").replace(
        /[&<>"']/g,
        (c) =>
          ({
            "&": "&amp;",
            "<": "&lt;",
            ">": "&gt;",
            '"': "&quot;",
            "'": "&#39;",
          })[c],
      ),
    money = (n) => Number(n || 0).toLocaleString("ru-RU") + " ₽";
  const auth = $("#profile-auth"),
    content = $("#profile-content"),
    form = $("#auth-form"),
    msg = $("#auth-message");
  let mode = "login",
    wheelAngle = 0;
  function setMode(m) {
    mode = m;
    form.elements.mode.value = m;
    form.elements.name.hidden = m !== "register";
    form.elements.name.parentElement.hidden = m !== "register";
    form.querySelector("button[type=submit]").textContent =
      m === "login" ? "ВОЙТИ ↗" : "ЗАРЕГИСТРИРОВАТЬСЯ ↗";
    form.elements.password.autocomplete =
      m === "login" ? "current-password" : "new-password";
    document
      .querySelectorAll("[data-auth-tab]")
      .forEach((b) => b.classList.toggle("is-active", b.dataset.authTab === m));
  }
  document
    .querySelectorAll("[data-auth-tab]")
    .forEach((b) => (b.onclick = () => setMode(b.dataset.authTab)));
  setMode("login");
  function productCard(p, i) {
    return `<article class="product-card"><a class="product-card__image-wrap" href="product.html?name=${encodeURIComponent(p.name)}"><img class="product-card__img" src="${esc(p.image)}" alt="${esc(p.alt || p.name)}"></a><h3 class="product-card__title"><a href="product.html?name=${encodeURIComponent(p.name)}">${esc(p.name)}</a></h3><p class="product-card__description">${esc(p.description || "")}</p><p class="product-card__price">${money(p.price)}</p><button class="button button--order" data-cart-add="${esc(p.name)}" type="button">В КОРЗИНУ +</button></article>`;
  }
  async function loadProfile() {
    const response = await fetch("/api/profile");
    if (!response.ok) {
      auth.hidden = false;
      content.hidden = true;
      return;
    }
    const data = await response.json();
    auth.hidden = true;
    content.hidden = false;
    $("#profile-name").textContent = data.account.name;
    $("#profile-email").textContent = data.account.email;

    $("#bonus-balance").textContent = Number(
      data.account.bonus_balance || 0,
    ).toLocaleString("ru-RU");
    $("#active-discount").textContent =
      (data.account.active_discount || 0) + "%";

    const fav = await fetch("/api/favorites").then((r) => r.json());
    $("#profile-favorites").innerHTML = fav.length
      ? fav.map(productCard).join("")
      : '<p class="muted">Избранных товаров пока нет. <a href="catalog.html">Перейти в каталог</a></p>';
    const viewed = await fetch("/api/viewed").then((r) => r.json());
    $("#profile-viewed").innerHTML = viewed.length
      ? viewed.map(productCard).join("")
      : '<p class="muted">История просмотров пока пуста.</p>';
    const notes = data.favorite_notifications || [];
    $("#profile-favorite-notifications").innerHTML = notes.length
      ? notes
          .map(
            (n) =>
              `<article class="profile-notification ${n.read ? "" : "is-unread"}"><strong>${esc(n.product_name)}</strong><p>${esc(n.message)}</p><small>${new Date(n.date).toLocaleDateString("ru-RU")} · ${n.read ? "Просмотрено" : "Новое"}</small></article>`,
          )
          .join("")
      : '<p class="muted">Сообщений по избранным товарам пока нет.</p>';
    const reviews = $("#profile-reviews");
    reviews.innerHTML = data.reviews.length
      ? data.reviews
          .map(
            (r) =>
              `<a class="profile-review ${r.unread_count ? "is-unread" : ""}" href="product.html?name=${encodeURIComponent(r.product_name)}#reviews"><strong>${esc(r.product_name)}</strong><span>★ ${r.rating}/5 · ${new Date(r.date).toLocaleDateString("ru-RU")}${r.unread_count ? " · Есть ответ" : ""}</span><p>${esc(r.text)}</p></a>`,
          )
          .join("")
      : '<p class="muted">Вы пока не оставляли отзывы.</p>';
    const notifications = data.notifications || [];
    $("#profile-notifications").innerHTML = notifications.length
      ? notifications
          .map(
            (n) =>
              `<a class="profile-notification ${n.read ? "" : "is-unread"}" href="product.html?name=${encodeURIComponent(n.product_name)}#reviews&reply=${n.reply_id}"><strong>${esc(n.product_name)}</strong><p><span class="notification-review">Ваш отзыв: ${esc(n.review_text)}</span></p><p><b>${esc(n.author)} ответил:</b> ${esc(n.reply)}</p><small>${new Date(n.date).toLocaleDateString("ru-RU")} · ${n.read ? "Просмотрено" : "Новое"}</small></a>`,
          )
          .join("")
      : '<p class="muted">Ответов на отзывы пока нет.</p>';
    $("#profile-unread-count").textContent = data.unread_count
      ? `(${data.unread_count} новых)`
      : "";
    const wheelBtn = $("#spin-button"),
      wheel = $("#fortune-wheel"),
      cool = $("#spin-cooldown");
    const available = data.account.last_wheel_at
      ? new Date(data.account.last_wheel_at).getTime() + 86400000
      : 0;
    wheelBtn.disabled = Date.now() < available;
    cool.textContent = wheelBtn.disabled
      ? "Следующая попытка: " + new Date(available).toLocaleString("ru-RU")
      : "Попытка доступна.";
    wheelBtn.onclick = async () => {
      wheelBtn.disabled = true;
      try {
        const res = await fetch("/api/wheel/spin", { method: "POST" }),
          json = await res.json();
        if (!res.ok) throw Error(json.error || "Ошибка");
        const index = Number.isInteger(json.prize_index) ? json.prize_index : 0,
          target = (330 - index * 60 + 360) % 360,
          normalized = ((wheelAngle % 360) + 360) % 360,
          align = (target - normalized + 360) % 360;
        wheelAngle += 1800 + align;
        wheel.style.transition = "transform 4s cubic-bezier(.12,.75,.14,1)";
        wheel.style.transform = `rotate(${wheelAngle}deg)`;
        await new Promise((resolve) => setTimeout(resolve, 4200));
        $("#spin-result").textContent = "Ваш приз: " + json.prize;
        cool.textContent =
          "Следующая попытка: " +
          new Date(json.available_at).toLocaleString("ru-RU");
        await loadProfile();
      } catch (e) {
        $("#spin-result").textContent = e.message;
        wheelBtn.disabled = false;
      }
    };
    // The profile is now visible; only at this point are persistent notifications marked as seen.
    if (document.visibilityState === "visible") {
      await fetch("/api/profile/seen", { method: "POST" });
      document
        .querySelectorAll(
          ".profile-notification.is-unread,.profile-review.is-unread",
        )
        .forEach((el) => {
          el.classList.remove("is-unread");
          const small = el.querySelector("small");
          if (small)
            small.textContent = small.textContent.replace(
              "Новое",
              "Просмотрено",
            );
        });
      $("#profile-unread-count").textContent = "";
      const badge = document.querySelector("[data-account-notifications]");
      if (badge) {
        badge.hidden = true;
        badge.textContent = "0";
      }
    }
  }
  form.addEventListener("submit", async (e) => {
    e.preventDefault();
    const payload = {
      email: form.elements.email.value,
      password: form.elements.password.value,
    };
    if (mode === "register") payload.name = form.elements.name.value;
    try {
      const res = await fetch(
          `/api/auth/${mode === "login" ? "login" : "register"}`,
          {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify(payload),
          },
        ),
        d = await res.json();
      if (!res.ok) throw Error(d.error || "Ошибка");
      msg.textContent = "Успешно. Загружаем профиль…";
      await loadProfile();
    } catch (e) {
      msg.textContent = e.message;
    }
  });
  $("#logout-button").onclick = async () => {
    await fetch("/api/auth/logout", { method: "POST" });
    location.reload();
  };
  loadProfile().catch(console.error);
})();
