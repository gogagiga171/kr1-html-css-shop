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
  if (!link) return;
  fetch('/api/profile').then(async response => {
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
