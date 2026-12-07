'use strict';

function menuPageUrl(menu, index) {
  return './assets/menus/' + menu.folder + '/' + String(index + 1).padStart(2, '0') + '.' + menu.extension;
}

function foodPrices(menu) {
  const list = document.createDocumentFragment();
  for (const [category, items] of menu.prices) {
    const table = element('table', 'menu-prices');
    table.createCaption().textContent = category + '（元）';
    const body = table.createTBody();
    for (const [dish, price] of items) {
      const row = body.insertRow();
      const name = element('th', '', dish);
      name.scope = 'row';
      row.append(name, element('td', '', price));
    }
    list.append(table);
  }
  const phone = element('a', 'map-link', '訂購專線 ' + menu.phone);
  phone.href = 'tel:' + menu.phone.replaceAll('-', '');
  list.append(phone);
  return list;
}

function menuTrigger(placeKey, label = '查看電子菜單') {
  const menu = trip.menus[placeKey];
  const link = element('a', 'map-link menu-trigger', label);
  link.prepend(icon('book'));
  link.href = menuPageUrl(menu, 0);
  link.setAttribute('aria-label', label + '，' + trip.places[placeKey].name);
  link.setAttribute('aria-haspopup', 'dialog');
  link.dataset.menu = placeKey;
  return link;
}

function setupMenuReader() {
  const dialog = byId('menu-reader');
  const select = byId('menu-category');
  const canvas = byId('menu-canvas');
  const photo = byId('menu-page');
  const zoom = byId('menu-zoom');
  const prices = byId('menu-price-list');
  const format = byId('menu-format');
  let menu, pages, pageIndex;
  let startTouch = null;

  function setZoom(enlarge) {
    canvas.classList.toggle('enlarged', enlarge);
    zoom.setAttribute('aria-pressed', String(enlarge));
    zoom.textContent = enlarge ? '縮小' : '放大';
    canvas.scrollTo(0, 0);
  }

  function showPage(index) {
    if (index < 0 || index >= pages.length) return;
    prices.hidden = true;
    format.textContent = '文字價目表';
    zoom.disabled = false;
    pageIndex = index;
    select.value = String(index);
    setZoom(false);
    byId('menu-prev').disabled = index === 0;
    byId('menu-next').disabled = index === pages.length - 1;
    byId('menu-position').textContent = (index + 1) + ' / ' + pages.length;
    byId('menu-error').hidden = true;
    photo.hidden = false;
    photo.alt = byId('menu-title').textContent + '，第 ' + (index + 1) + ' 頁，' + pages[index];
    photo.src = menuPageUrl(menu, index);
  }

  document.addEventListener('click', event => {
    const trigger = event.target.closest('a[data-menu]');
    if (!trigger || typeof dialog.showModal !== 'function' || event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) return;
    event.preventDefault();
    menu = trip.menus[trigger.dataset.menu];
    byId('menu-title').textContent = trip.places[trigger.dataset.menu].name;
    pages = [];
    select.replaceChildren();
    for (const [category, titles] of menu.categories) {
      const group = element('optgroup');
      group.label = category;
      for (const title of titles) {
        group.append(new Option(title, String(pages.length)));
        pages.push(title);
      }
      select.append(group);
    }
    prices.replaceChildren();
    if (menu.prices) prices.append(foodPrices(menu));
    format.hidden = !menu.prices;
    dialog.showModal();
    showPage(0);
    byId('menu-close').focus();
  });
  format.addEventListener('click', () => {
    if (!prices.hidden) { showPage(pageIndex); return; }
    setZoom(false);
    photo.hidden = true;
    byId('menu-error').hidden = true;
    prices.hidden = false;
    zoom.disabled = true;
    format.textContent = '返回原始菜單';
  });
  // Keep enlarged images pannable and leave multi-touch gestures to the browser.
  canvas.addEventListener('touchstart', event => {
    startTouch = event.touches.length === 1 && !canvas.classList.contains('enlarged') && prices.hidden
      ? {x: event.touches[0].clientX, y: event.touches[0].clientY} : null;
  }, {passive:true});
  canvas.addEventListener('touchcancel', () => { startTouch = null; });
  canvas.addEventListener('touchend', event => {
    if (!startTouch) return;
    const dx = event.changedTouches[0].clientX - startTouch.x;
    const dy = event.changedTouches[0].clientY - startTouch.y;
    startTouch = null;
    if (!event.touches.length && Math.abs(dx) > 50 && Math.abs(dx) > 1.5 * Math.abs(dy)) {
      showPage(pageIndex + (dx < 0 ? 1 : -1));
    }
  }, {passive:true});
  select.addEventListener('change', () => showPage(Number(select.value)));
  byId('menu-prev').addEventListener('click', () => showPage(pageIndex - 1));
  byId('menu-next').addEventListener('click', () => showPage(pageIndex + 1));
  byId('menu-close').addEventListener('click', () => dialog.close());
  byId('menu-retry').addEventListener('click', () => showPage(pageIndex));
  zoom.addEventListener('click', () => setZoom(!canvas.classList.contains('enlarged')));
  photo.addEventListener('error', () => {
    if (!dialog.open || !prices.hidden) return;
    photo.hidden = true;
    byId('menu-error').hidden = false;
  });
  dialog.addEventListener('keydown', event => {
    if (event.target === select || canvas.classList.contains('enlarged')) return;
    if (event.key === 'ArrowRight' || event.key === 'ArrowLeft') {
      event.preventDefault();
      showPage(pageIndex + (event.key === 'ArrowRight' ? 1 : -1));
    }
  });
  dialog.addEventListener('close', () => photo.removeAttribute('src'));
}
