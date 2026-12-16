'use strict';

function guideLink(label, url) {
  const link = externalLabel('map-link', label);
  link.href = url;
  link.target = '_blank';
  link.rel = 'noopener noreferrer';
  return link;
}

function registrationStatus() {
  const config = guide.registration;
  if (config.notebookUrl) {
    return guideLink('前往登記', config.notebookUrl);
  }
  return element('span', 'notebook-status', config.pending);
}

function guideFold(label) {
  const details = element('details', 'guide-fold');
  details.append(element('summary', '', label));
  return details;
}

function parkingInfo(key) {
  const parking = trip.parking[key];
  const details = guideFold(parking.label + '停車資訊');
  details.firstChild.prepend(icon('parking'));
  details.append(element('strong', 'guide-amount', parking.rate));
  if (parking.note) details.append(element('p', '', parking.note));
  details.append(guideLink('停車導航', trip.maps[parking.map]));
  return details;
}

function pickupDetails(station) {
  const details = element('div', 'pickup-details');
  details.append(element('strong', '', '預計 ' + station.estimate + ' 接人'),
    element('span', '', station.location), element('small', '', station.note));
  return details;
}

function stationCard(ride) {
  const stop = ride.pickup || ride.dropoff;
  const place = trip.places[stop.place].name;
  const section = element('section', 'station-card');
  const title = element('h4', '', ride.pickup ? '車站接人' : place + '接送');
  title.prepend(icon('train'));
  section.append(title, element('p', '', '負責司機：' + ride.driver),
    element('p', '', (ride.pickup ? '車站上車：' : '高鐵下車：') + stop.passengers.join('、')));
  if (ride.dropoff) section.append(element('p', '', '繼續返回高雄：' +
    occupants(ride).filter(name => !stop.passengers.includes(name)).join('、')));
  section.append(ride.pickup ? pickupDetails(trip.places[stop.place]) : element('small', '', trip.stationNote),
    guideLink(place + '導航', trip.maps[stop.place]));
  return section;
}

function photoLink(label, url) {
  const link = element('a', 'photo-trigger');
  link.href = url;
  link.target = '_blank';
  link.rel = 'noopener';
  link.dataset.photo = label;
  link.setAttribute('aria-label', '放大' + label);
  return link;
}

function enlargeable(label, url, width, height, caption) {
  const figure = element('figure', 'guide-photo');
  const link = photoLink(label, url);
  const image = element('img');
  image.src = url;
  image.alt = label;
  image.width = width;
  image.height = height;
  image.loading = 'lazy';
  link.append(image);
  figure.append(link, element('figcaption', '', caption || label + ' · 點圖放大'));
  return figure;
}

function modelName(model) {
  return model.variant ? model.name + ' ' + model.variant : model.name;
}

function priceTable(models) {
  const table = element('table', 'rental-prices');
  const headers = table.createTHead().insertRow();
  for (const text of ['車款', '租車價格']) {
    const th = element('th', '', text);
    th.scope = 'col';
    headers.append(th);
  }
  const rows = table.createTBody();
  for (const model of [...models].sort((a, b) => a.price - b.price)) {
    const row = rows.insertRow();
    row.insertCell().textContent = modelName(model);
    row.insertCell().textContent = 'NT$' + model.price;
  }
  return table;
}

function catalogFilter(bar, id, label, all, options) {
  const field = element('div', 'model-field');
  const caption = element('label', '', label);
  caption.htmlFor = id;
  const select = element('select');
  select.id = id;
  select.add(new Option(all, ''));
  for (const [value, text] of options) select.add(new Option(text, value));
  field.append(caption, select);
  bar.append(field);
  return select;
}

function modelCatalog(rental) {
  const section = element('section', 'model-catalog');
  const filters = element('div', 'model-filters');
  const category = catalogFilter(filters, 'bike-category', '車款分類', '全部車款', Object.entries(rental.categories));
  const amounts = [...new Set(rental.models.map(model => model.price))].sort((a, b) => a - b);
  const price = catalogFilter(filters, 'bike-price', '租車價格', '全部價格', amounts.map(value => [value, 'NT$' + value]));
  const count = element('p', 'model-count');
  count.setAttribute('role', 'status');
  const grid = element('ul', 'bike-model-grid');
  const variantNote = element('p', 'guide-fine', '特殊款 A～D 為網站照片編號，店家名稱皆為「特殊款電動車」。');

  for (const model of rental.models) {
    const name = modelName(model);
    const item = element('li', 'bike-model');
    const link = photoLink(name, rental.photoDirectory + model.photo + '.webp');
    const image = element('img');
    image.loading = 'lazy';
    image.decoding = 'async';
    image.alt = name;
    image.src = link.href;
    link.append(image);
    item.append(link, element('strong', '', name), element('span', 'model-price', 'NT$' + model.price));
    grid.append(item);
  }

  function filterModels() {
    let visible = 0;
    let hasVariants = false;
    rental.models.forEach((model, i) => {
      const matches = (!category.value || model.categories.includes(category.value))
        && (!price.value || model.price === Number(price.value));
      grid.children[i].hidden = !matches;
      if (matches) { visible++; hasVariants ||= Boolean(model.variant); }
    });
    count.textContent = visible ? '共 ' + visible + ' 款' : '沒有符合的車款，試試其他分類或價格。';
    variantNote.hidden = !hasVariants;
  }
  filters.addEventListener('change', filterModels);
  filterModels();
  section.append(filters, count, grid, variantNote);
  return section;
}

function rentalGuide() {
  const rental = trip.rental;
  const task = guide.registration.tasks.find(task => task.place === 'bike');
  const details = guideFold('租車小指南');
  details.classList.add('rental-guide');
  details.id = 'rental-guide';
  const body = element('div', 'guide-body');
  const poster = photoLink('完整租車價目表', rental.photoDirectory + 'poster.jpg');
  poster.classList.add('map-link', 'rental-poster-link');
  poster.setAttribute('aria-label', '查看完整租車價目表');
  poster.append(icon('book'), '查看完整租車價目表');
  body.append(element('h4', '', trip.places.bike.name), element('p', '', '從水社店出發環湖，租車點設有停車場。'),
    guideLink('租車地點導航', trip.maps.bike), poster);
  const prices = guideFold('文字價目表');
  prices.append(priceTable(rental.models));
  const route = guideFold('查看環湖導覽圖');
  route.append(element('p', 'guide-script', 'SUN MOON LAKE CYCLING MAP'),
    element('p', '', '店家提供的環湖路線參考。實際騎乘路線、里程及返回時間依當日安排。'),
    enlargeable(...rental.routePoster, '日月潭環湖導覽 · 旅人租車提供，點圖放大'));
  const shops = guideFold('分店、電話與服務');
  shops.append(element('p', '', '水社店 · ' + trip.places.bike.address),
    element('p', '', '伊達邵店 · ' + rental.secondShop));
  for (const phone of rental.phones) {
    const link = element('a', 'map-link', phone); link.href = 'tel:' + phone.replaceAll('-',''); shops.append(link);
  }
  const services = element('ul', 'rental-services');
  for (const [symbol,label] of rental.services) {
    const li = element('li', '', label); li.prepend(icon(symbol)); services.append(li);
  }
  shops.append(services);
  const reminder = element('aside', 'registration-caption rental-registration');
  reminder.append(element('strong', '', task.prompt), element('p', '', task.reminder));
  body.append(modelCatalog(rental), prices, route, shops,
    element('p', 'guide-fine', '租車價格及服務適用條件以店家當日公告為準。'));
  details.append(body);
  const guideBlock = element('div', 'rental-block');
  guideBlock.append(reminder, details);
  return guideBlock;
}

function setupGuide() {
  const parking = byId('parking-guide').querySelector('.fold-body');
  for (const key of Object.keys(trip.parking)) parking.append(parkingInfo(key));
  parking.append(element('small', '', '停車費率及車位依現場公告為準。'));
  const dialog = byId('guide-photo');
  const full = byId('photo-full');
  const zoom = byId('photo-zoom');
  const viewport = full.parentElement;
  let magnification = 1;
  let pinch = null;

  function setScale(factor) {
    magnification = Math.min(5, Math.max(1, factor));
    const enlarged = magnification > 1;
    full.style.setProperty('--photo-size', magnification * 100 + '%');
    dialog.classList.toggle('zoomed', enlarged);
    zoom.setAttribute('aria-pressed', String(enlarged));
    zoom.textContent = enlarged ? '縮小' : '放大';
  }

  // Anchor a pinch to the same spot in the image while keeping the toolbar visible.
  function fingers(touches) {
    const [a, b] = touches;
    const bounds = viewport.getBoundingClientRect();
    return {x:(a.clientX + b.clientX) / 2 - bounds.left, y:(a.clientY + b.clientY) / 2 - bounds.top,
      distance:Math.hypot(a.clientX - b.clientX, a.clientY - b.clientY)};
  }
  viewport.addEventListener('touchstart', event => {
    if (!dialog.classList.contains('rental-preview') || event.touches.length !== 2) return;
    const start = fingers(event.touches);
    if (!start.distance) return;
    event.preventDefault();
    pinch = {factor:magnification, distance:start.distance,
      x:(viewport.scrollLeft + start.x) / magnification, y:(viewport.scrollTop + start.y) / magnification};
  }, {passive:false});
  viewport.addEventListener('touchmove', event => {
    if (!pinch || event.touches.length !== 2) return;
    event.preventDefault();
    const now = fingers(event.touches);
    setScale(pinch.factor * now.distance / pinch.distance);
    viewport.scrollTo(pinch.x * magnification - now.x, pinch.y * magnification - now.y);
  }, {passive:false});
  viewport.addEventListener('touchend', event => {
    if (pinch) event.preventDefault();
    pinch = null;
  }, {passive:false});
  viewport.addEventListener('touchcancel', () => { pinch = null; });
  document.addEventListener('click', event => {
    const link = event.target.closest('a[data-photo]');
    if (!link || typeof dialog.showModal !== 'function' || event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) return;
    event.preventDefault();
    byId('photo-caption').textContent = full.alt = link.dataset.photo;
    dialog.classList.toggle('rental-preview', Boolean(link.closest('.rental-guide')));
    full.src = link.href;
    setScale(1);
    viewport.scrollTo(0, 0);
    link.focus({preventScroll:true});
    dialog.showModal();
    byId('photo-close').focus();
  });
  function toggleZoom(event) {
    const previous = magnification;
    const bounds = viewport.getBoundingClientRect();
    const onImage = event.target === full;
    const x = onImage ? event.clientX - bounds.left : viewport.clientWidth / 2;
    const y = onImage ? event.clientY - bounds.top : viewport.clientHeight / 2;
    const left = (viewport.scrollLeft + x) / previous;
    const top = (viewport.scrollTop + y) / previous;
    setScale(previous > 1 ? 1 : 2.5);
    if (dialog.classList.contains('rental-preview')) {
      viewport.scrollTo(left * magnification - x, top * magnification - y);
    } else viewport.scrollTo(0, 0);
  }
  zoom.addEventListener('click', toggleZoom);
  full.addEventListener('click', toggleZoom);
  byId('photo-close').addEventListener('click', () => dialog.close());
  dialog.addEventListener('click', event => { if (event.target === dialog) dialog.close(); });
  dialog.addEventListener('close', () => { pinch = null; full.removeAttribute('src'); });
}
