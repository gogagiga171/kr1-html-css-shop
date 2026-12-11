(() => {
  const ensureAccountLink = () => {
    const header = document.querySelector('.site-header__inner');
    if (!header) return null;
    let link = header.querySelector('.header-account');
    if (!link) {
      link = document.createElement('a');
      link.className = 'header-account';
      link.href = 'profile.html';
      link.setAttribute('aria-label', 'Профиль');
      link.innerHTML = '<span class="header-account__icon">♙</span><span class="header-account__label">ПРОФИЛЬ</span><span class="header-notifications" data-account-notifications hidden>0</span>';
      header.append(link);
    }
    return link;
  };
  const link = ensureAccountLink();
  const header = document.querySelector('.site-header__inner');
  if (header && !header.querySelector('.header-cart')) {
    const cart = document.createElement('a');
    cart.className = 'header-account header-cart';
    cart.href = 'cart.html';
    cart.setAttribute('aria-label', 'Корзина');
    cart.innerHTML = '<span class="header-cart__icon" aria-hidden="true">🛒</span><span class="header-cart__label">КОРЗИНА</span><span class="header-cart__count" data-cart-count hidden>0</span>'; 
    header.insertBefore(cart, link || null);
  }
  fetch('/api/cart').then(r=>r.ok?r.json():null).then(data=>{
    const badge=document.querySelector('[data-cart-count]');
    if(badge&&data){const count=(data.items||[]).reduce((n,item)=>n+item.quantity,0);badge.textContent=count;badge.hidden=!count;}
  }).catch(()=>{});
  if (!link) return;
  fetch('/api/notifications/count').then(async response => {
    if (!response.ok) return null;
    return response.json();
  }).then(profile => {
    if (!profile) return;
    const badge = link.querySelector('[data-account-notifications]');
    if (badge) {
      badge.textContent = String(profile.unread_count || 0);
      badge.hidden = !(profile.unread_count > 0);
    }
  }).catch(() => {});
})();

document.addEventListener('click', async event => {
  const button = event.target.closest('[data-cart-add]');
  if (!button || button.dataset.cartBusy === '1') return;
  event.preventDefault();
  button.dataset.cartBusy = '1';
  button.disabled = true;
  const original = button.textContent;
  try {
    const response = await fetch('/api/cart', {method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({product_name:button.dataset.cartAdd,quantity:1})});
    const result = await response.json();
    if (!response.ok) throw new Error(result.error || 'Не удалось добавить товар');
    button.textContent = 'ДОБАВЛЕНО ✓';
    const countResponse = await fetch('/api/cart');
    const cartData = await countResponse.json();
    const badge = document.querySelector('[data-cart-count]');
    if (badge) { const count=(cartData.items||[]).reduce((sum,item)=>sum+item.quantity,0); badge.textContent=String(count); badge.hidden=!count; }
  } catch (error) { button.textContent = error.message || 'Ошибка'; }
  finally { delete button.dataset.cartBusy; button.disabled = false; if(button.textContent==='ДОБАВЛЕНО ✓') setTimeout(()=>{button.textContent=original},1800); }
});
