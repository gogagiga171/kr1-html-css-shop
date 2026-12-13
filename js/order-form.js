const orderDialog = document.querySelector("#order-dialog"),
  orderForm = document.querySelector("#order-form"),
  successMessage = document.querySelector("#success-message"),
  selectedProductInput = document.querySelector("#selected-product"),
  productBox = document.querySelector("#order-product"),
  productImage = document.querySelector("#order-product-image"),
  productTitle = document.querySelector("#order-product-title"),
  productPrice = document.querySelector("#order-product-price");
let bonusChoice = null;
function closeDialog() {
  if (orderDialog?.open) orderDialog.close();
}
async function setupBonusOption() {
  if (!orderForm) return;
  bonusChoice = orderForm.querySelector("#use-bonuses");
  if (!bonusChoice) {
    const label = document.createElement("label");
    label.className = "order-bonus-option";
    label.innerHTML =
      '<input type="checkbox" id="use-bonuses" name="use-bonuses"> Использовать бонусы для оплаты';
    orderForm.insertBefore(
      label,
      orderForm.querySelector(".order-form__actions"),
    );
    bonusChoice = label.querySelector("input");
  }
  try {
    const me = await fetch("/api/auth/me").then((r) => r.json());
    const label = bonusChoice.closest("label");
    if (!me.authenticated) {
      label.hidden = true;
      bonusChoice.checked = false;
      return;
    }
    const profile = await fetch("/api/profile").then((r) => r.json());
    label.hidden = false;
    label.textContent = ` Использовать бонусы для оплаты (доступно: ${Number(profile.account.bonus_balance).toLocaleString("ru-RU")} бонусов)`;
    label.prepend(bonusChoice);
    bonusChoice.checked = false;
  } catch {
    bonusChoice.closest("label").hidden = true;
  }
}
document.addEventListener("click", (event) => {
  const button = event.target.closest(".product-card__button");
  if (button?.hasAttribute("data-cart-add")) return;
  if (button && orderDialog) {
    const { product = "", price = "", image = "" } = button.dataset;
    selectedProductInput.value = product;
    productTitle.textContent = product;
    productPrice.textContent = price;
    productImage.src = image;
    productImage.alt = product ? `Изображение: ${product}` : "";
    productBox.hidden = !product;
    successMessage.hidden = true;
    setupBonusOption();
    orderDialog.showModal();
  }
  if (event.target.closest("#close-order-dialog, #cancel-order-dialog"))
    closeDialog();
});
orderForm?.addEventListener("submit", async (event) => {
  event.preventDefault();
  if (!orderForm.reportValidity()) return;
  const fd = new FormData(orderForm);
  const payload = {
    product_name: selectedProductInput.value,
    name: String(fd.get("name") || ""),
    email: String(fd.get("email") || ""),
    phone: String(fd.get("phone") || ""),
    comment: String(fd.get("comment") || ""),
    use_bonuses: Boolean(bonusChoice?.checked),
  };
  const submit = orderForm.querySelector('button[type="submit"]');
  if (submit) submit.disabled = true;
  try {
    const res = await fetch("/api/orders", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      }),
      data = await res.json();
    if (!res.ok) throw new Error(data.error || "Не удалось оформить заявку");
    closeDialog();
    orderForm.reset();
    productBox.hidden = true;
    successMessage.hidden = false;
    successMessage.textContent = `ЗАЯВКА ПРИНЯТА. Итог: ${Number(data.total).toLocaleString("ru-RU")} ₽. Скидка: ${data.discount}%. Использовано бонусов: ${data.bonus_spent}.`;
    successMessage.scrollIntoView({ behavior: "smooth", block: "center" });
  } catch (e) {
    alert(e.message || "Ошибка отправки заявки");
  } finally {
    if (submit) submit.disabled = false;
  }
});
orderDialog?.addEventListener("click", (event) => {
  if (event.target === orderDialog) closeDialog();
});
