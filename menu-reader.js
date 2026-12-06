'use strict';

function menuPageUrl(menu, index) {
  return './assets/menus/' + menu.folder + '/' + String(index + 1).padStart(2, '0') + '.' + menu.extension;
}

function menuTrigger(placeKey) {
  const menu = trip.menus[placeKey];
  const link = element('a', 'map-link menu-trigger', '查看電子菜單');
  link.prepend(icon('book'));
  link.href = menu.pdf || menuPageUrl(menu, 0);
  link.setAttribute('aria-label', '查看電子菜單，' + trip.places[placeKey].name);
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
  let menu, pages, pageIndex;

  function setZoom(enlarge) {
    canvas.classList.toggle('enlarged', enlarge);
    zoom.setAttribute('aria-pressed', String(enlarge));
    zoom.textContent = enlarge ? '縮小' : '放大';
    canvas.scrollTo(0, 0);
  }

  function showPage(index) {
    if (index < 0 || index >= pages.length) return;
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
    const originals = byId('menu-originals');
    originals.replaceChildren();
    if (menu.pdf) originals.append(guideLink('開啟原版 PDF', menu.pdf));
    if (menu.officialMenu) originals.append(guideLink('官方菜單', menu.officialMenu));
    originals.hidden = !originals.childElementCount;
    dialog.showModal();
    showPage(0);
    byId('menu-close').focus();
  });
  select.addEventListener('change', () => showPage(Number(select.value)));
  byId('menu-prev').addEventListener('click', () => showPage(pageIndex - 1));
  byId('menu-next').addEventListener('click', () => showPage(pageIndex + 1));
  byId('menu-close').addEventListener('click', () => dialog.close());
  byId('menu-retry').addEventListener('click', () => showPage(pageIndex));
  zoom.addEventListener('click', () => setZoom(!canvas.classList.contains('enlarged')));
  photo.addEventListener('error', () => {
    if (!dialog.open) return;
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
