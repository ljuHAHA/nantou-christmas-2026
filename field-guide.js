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

function stationCard(ride) {
  const stop = ride.pickup || ride.dropoff;
  const place = trip.places[stop.place].name;
  const section = element('section', 'station-card');
  const title = element('h4', '', place + (ride.pickup ? '接人' : '接送'));
  title.prepend(icon('train'));
  section.append(title, element('p', '', '負責司機：' + ride.driver),
    element('p', '', (ride.pickup ? '車站上車：' : '高鐵下車：') + stop.passengers.join('、')));
  if (ride.dropoff) section.append(element('p', '', '繼續返回高雄：' +
    occupants(ride).filter(name => !stop.passengers.includes(name)).join('、')));
  section.append(element('small', '', ride.pickup ? '接人時間待確認。' : trip.stationNote),
    guideLink(place + '導航', trip.maps[stop.place]));
  return section;
}

function enlargeable(label, url, width, height, caption) {
  const figure = element('figure', 'guide-photo');
  const link = element('a', 'photo-trigger');
  link.href = url;
  link.target = '_blank';
  link.rel = 'noopener';
  link.dataset.photo = label;
  link.setAttribute('aria-label', '放大' + label);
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

function priceTable() {
  const table = element('table', 'rental-prices');
  const headers = table.createTHead().insertRow();
  for (const text of ['車款', '租車價格']) {
    const th = element('th', '', text);
    th.scope = 'col';
    headers.append(th);
  }
  const rows = table.createTBody();
  for (const [name, price] of trip.rental.prices) {
    const row = rows.insertRow();
    row.insertCell().textContent = name;
    row.insertCell().textContent = 'NT$' + price;
  }
  return table;
}

function rentalGuide() {
  const rental = trip.rental;
  const guide = guideFold('租車小指南');
  guide.classList.add('rental-guide');
  guide.id = 'rental-guide';
  const body = element('div', 'guide-body');
  body.append(element('p', 'guide-script', "LET'S RIDE TOGETHER"), element('h4', '', '日月潭・聖誕騎旅'),
    element('strong', '', rental.operator), element('p', '', '從水社店出發環湖，租車點設有停車場。'),
    guideLink('租車地點導航', trip.maps.bike));
  const prices = guideFold('查看租車價格');
  prices.id = 'rental-prices';
  prices.append(priceTable(), element('p', '', '計價單位及其他費用依店家公告。'),
    enlargeable(...rental.posters.prices, '旅人租車價目表 · 點圖放大'));
  const models = guideFold('查看車款照片');
  models.id = 'rental-models';
  const all = guideFold('展開全部車款');
  const grid = element('div', 'bike-model-grid');
  for (const [i, name] of rental.models.entries()) {
    const box = element('div', 'bike-model');
    const photo = element('img');
    photo.src = './assets/guide/models/' + String(i+1).padStart(2, '0') + '.webp';
    photo.alt = name;
    photo.loading = 'lazy';
    photo.width = 260; photo.height = 150;
    const link = element('a', 'photo-trigger');
    link.href = photo.src;
    link.dataset.photo = name;
    link.target = '_blank';
    link.rel = 'noopener';
    link.setAttribute('aria-label', '放大' + name + '照片');
    link.append(photo);
    const price = rental.prices.find(([model]) => model === name);
    box.append(link, element('strong', '', name), element('small', '', price ? 'NT$' + price[1] : '價格請洽店家'));
    grid.append(box);
  }
  all.append(grid);
  models.append(enlargeable(...rental.posters.models, '車款總覽 · 旅人租車提供'), all);
  const route = guideFold('查看環湖導覽圖');
  route.append(element('p', 'guide-script', 'SUN MOON LAKE CYCLING MAP'),
    element('p', '', '店家提供的環湖路線參考。實際騎乘路線、里程及返回時間依當日安排。'),
    enlargeable(...rental.posters.route, '日月潭環湖導覽 · 旅人租車提供，點圖放大'));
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
  body.append(prices, models, route, shops, element('p', 'guide-fine', '以上資訊依店家提供的海報整理，實際費用及服務適用條件以店家當日公告為準。'));
  guide.append(body);
  return guide;
}

function setupGuide() {
  const parking = byId('parking-guide').querySelector('.fold-body');
  for (const key of Object.keys(trip.parking)) parking.append(parkingInfo(key));
  parking.append(element('small', '', '停車費率及車位依現場公告為準。'));
  const dialog = byId('guide-photo');
  const full = byId('photo-full');
  const zoom = byId('photo-zoom');
  function scale(enlarged) {
    dialog.classList.toggle('zoomed', enlarged);
    zoom.setAttribute('aria-pressed', String(enlarged));
    zoom.textContent = enlarged ? '縮小' : '放大';
    full.parentElement.scrollTo(0,0);
  }
  document.addEventListener('click', event => {
    const link = event.target.closest('a[data-photo]');
    if (!link || typeof dialog.showModal !== 'function') return;
    event.preventDefault();
    byId('photo-caption').textContent = full.alt = link.dataset.photo;
    full.src = link.href;
    scale(false);
    dialog.showModal();
    byId('photo-close').focus();
  });
  zoom.addEventListener('click', () => scale(!dialog.classList.contains('zoomed')));
  byId('photo-close').addEventListener('click', () => dialog.close());
  dialog.addEventListener('click', event => { if (event.target === dialog) dialog.close(); });
  dialog.addEventListener('close', () => full.removeAttribute('src'));
}
