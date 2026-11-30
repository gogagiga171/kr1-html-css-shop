(() => {
    let favorites = [];
    let productsList = [];
    let busy = false;

    const escapeHtml = value => String(value ?? "").replace(/[&<>"']/g, ch => ({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[ch]));
    const priceText = value => `${Number(value).toLocaleString("ru-RU")} ₽`;
    const names = () => favorites.map(p => p.name);

    async function fetchFavorites() {
        const response = await fetch("/api/favorites");
        if (!response.ok) throw new Error("Favorites API failed");
        favorites = await response.json();
        updateAll();
    }

    function makeFavoriteButton(name, extraClass = "") {
        const button = document.createElement("button");
        button.type = "button";
        button.className = `favorite-toggle ${extraClass}`.trim();
        button.dataset.favoriteToggle = "";
        button.dataset.productName = name;
        button.setAttribute("aria-label", `Добавить «${name}» в избранное`);
        button.innerHTML = '<span aria-hidden="true">♡</span>';
        return button;
    }

    function decorateCards(scope = document) {
        const cards = [];
        if (scope.nodeType === Node.ELEMENT_NODE && scope.matches?.(".product-card")) cards.push(scope);
        scope.querySelectorAll?.(".product-card").forEach(card => cards.push(card));
        cards.forEach(card => {
            const bottom = card.querySelector(".product-card__bottom");
            const order = card.querySelector(".product-card__button");
            if (!bottom || bottom.querySelector("[data-favorite-toggle]")) return;
            const name = order?.dataset.product || card.querySelector(".product-card__title")?.textContent.trim();
            if (name) bottom.append(makeFavoriteButton(name));
        });
        const order = scope.querySelector?.(".product-detail__order-button");
        const info = scope.querySelector?.(".product-detail__info");
        if (order && info && !info.querySelector("[data-favorite-toggle]")) {
            const name = order.dataset.product;
            if (name) {
                const actions = document.createElement("div");
                actions.className = "product-detail__actions";
                order.parentNode.insertBefore(actions, order);
                actions.append(order, makeFavoriteButton(name, "favorite-toggle--detail"));
            }
        }
    }

    function updateButtons() {
        const saved = new Set(names());
        document.querySelectorAll("[data-favorite-toggle]").forEach(button => {
            const name = button.dataset.productName;
            const active = saved.has(name);
            button.classList.toggle("is-active", active);
            button.innerHTML = `<span aria-hidden="true">${active ? "♥" : "♡"}</span>`;
            button.setAttribute("aria-pressed", String(active));
            button.setAttribute("aria-label", `${active ? "Удалить" : "Добавить"} «${name}» ${active ? "из" : "в"} избранное`);
        });
    }
    function updateCounters() {
        const count = favorites.length;
        document.querySelectorAll("[data-favorites-count]").forEach(node => { node.textContent = String(count); node.hidden = count === 0; });
    }

    function renderFavoritesPage() {
        const grid = document.querySelector("#favorites-products");
        if (!grid) return;
        grid.replaceChildren();
        if (!favorites.length) {
            const empty = document.createElement("div");
            empty.className = "empty-state favorites-empty";
            empty.innerHTML = '<h2>СПИСОК ПОКА ПУСТ</h2><p>Добавляйте товары в избранное, нажимая на значок сердца в карточке товара.</p><a class="button button--primary" href="catalog.html">ПЕРЕЙТИ В КАТАЛОГ</a>';
            grid.append(empty); return;
        }
        favorites.forEach((product, index) => {
            const card = document.createElement("article"); card.className = "product-card";
            card.innerHTML = `<a class="product-card__image-wrap" href="product.html?name=${encodeURIComponent(product.name)}" aria-label="Подробнее: ${escapeHtml(product.name)}"><img class="product-card__img" src="${escapeHtml(product.image)}" alt="${escapeHtml(product.alt || product.name)}" loading="lazy"></a>
                <p class="product-card__code">ITEM / ${String(index + 1).padStart(3,"0")} — SAVED</p><h3 class="product-card__title"><a href="product.html?name=${encodeURIComponent(product.name)}">${escapeHtml(product.name)}</a></h3>
                <p class="product-card__description">${escapeHtml(product.description)}</p><div class="product-card__bottom"><p class="product-card__price">${priceText(product.price)}</p><button class="button button--order product-card__button" type="button" data-product="${escapeHtml(product.name)}" data-price="${priceText(product.price)}" data-image="${escapeHtml(product.image)}">ЗАКАЗАТЬ <span>↗</span></button></div>`;
            grid.append(card);
        });
        decorateCards(grid);
    }
    function updateAll() { updateCounters(); updateButtons(); renderFavoritesPage(); }

    document.addEventListener("click", async event => {
        const button = event.target.closest("[data-favorite-toggle]");
        if (!button || busy) return;
        const productName = button.dataset.productName;
        if (!productName) return;
        busy = true; button.disabled = true;
        try {
            const response = await fetch("/api/favorites", { method: "POST", headers: { "Content-Type":"application/json" }, body: JSON.stringify({ product_name: productName }) });
            if (!response.ok) throw new Error("Could not update favorites");
            await fetchFavorites();
        } catch (error) {
            console.error(error);
            alert("Не удалось обновить избранное. Проверьте соединение с сервером.");
        } finally { busy = false; button.disabled = false; }
    });

    async function initialize() {
        await window.productsReady;
        try { await fetchFavorites(); } catch (error) { console.error(error); }
        decorateCards(); updateAll();
        const observer = new MutationObserver(records => {
            let cardsAdded = false;
            for (const record of records) record.addedNodes.forEach(node => {
                if (node.nodeType !== Node.ELEMENT_NODE) return;
                if (node.matches?.(".product-card") || node.querySelector?.(".product-card") || node.matches?.(".product-detail__info")) { decorateCards(node); cardsAdded = true; }
            });
            if (cardsAdded) updateButtons();
        });
        observer.observe(document.body, { childList:true, subtree:true });
    }
    if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", initialize, { once:true }); else initialize();
})();
