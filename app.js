'use strict';

const byId = id => document.getElementById(id);
function element(tag, className, text) {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text !== undefined) node.textContent = text;
  return node;
}
function icon(name) {
  const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  const use = document.createElementNS(svg.namespaceURI, 'use');
  svg.setAttribute('class', 'icon');
  svg.setAttribute('aria-hidden', 'true');
  use.setAttribute('href', '#i-' + name);
  svg.append(use);
  return svg;
}
function setMapLink(link, event) {
  link.href = trip.maps[event.map];
  link.target = '_blank';
  link.rel = 'noopener noreferrer';
  link.setAttribute('aria-label', (event.mapLabel || '開啟地圖') + '，' + event.title + '（另開分頁）');
}

const firstDay = trip.days[0];
const departure = firstDay.events[0];
byId('meet-time').textContent = departure.time;
byId('meet-time').dateTime = firstDay.date + 'T' + departure.time + ':00+08:00';
byId('meet-date').textContent = firstDay.label;
byId('meet-place').textContent = departure.title;
setMapLink(byId('meet-map'), departure);

const memberPanel = byId('member-panel');
const memberSearch = byId('member-search');
const memberLinks = byId('member-links');
let memberView = 'rooms';

function renderMembers() {
  const isRoom = memberView === 'rooms';
  const query = memberSearch.value.trim();
  const cards = [];
  for (const group of memberAssignments[memberView]) {
    const names = isRoom ? group.guests : [group.driver, ...group.passengers];
    if (!names.some(name => name.includes(query))) continue;

    const card = element('li', 'member-card');
    const heading = element('h3', 'member-card-title');
    if (isRoom) {
      heading.append(element('span', 'room-number', group.number), element('span', 'room-type', group.type));
    } else {
      heading.append(element('span', 'roster-label', '駕駛'), document.createTextNode(group.driver));
    }
    const people = element('p', 'member-names');
    if (!isRoom) people.append(element('span', 'roster-label', '乘客'));
    people.append(document.createTextNode((isRoom ? group.guests : group.passengers).join('、')));
    card.append(heading, people);
    if (!isRoom && group.pickup) {
      const { place, passengers } = group.pickup;
      const note = passengers.join('、') + '在' + place + '等候，由' + group.driver + '接送。';
      card.append(element('p', 'pickup-note', note));
    }
    cards.push(card);
  }
  byId('member-list').replaceChildren(...cards);
  byId('member-count').textContent = cards.length
    ? cards.length + (isRoom ? ' 間房' : ' 台車')
    : '找不到符合的組員，請試試其他名字。';
}

for (const [key, title, symbol] of [['rooms', '查房間', 'bed'], ['rides', '查搭車', 'car']]) {
  const action = element('button', 'member-action');
  action.type = 'button';
  action.id = 'lookup-' + key;
  action.setAttribute('aria-expanded', 'false');
  action.setAttribute('aria-controls', memberPanel.id);
  const tile = element('span', 'member-symbol tone-' + symbol);
  tile.append(icon(symbol));
  action.append(tile, element('span', '', title), icon('chevron'));
  action.addEventListener('click', () => {
    const shouldOpen = memberPanel.hidden || memberView !== key;
    memberView = key;
    memberPanel.hidden = !shouldOpen;
    memberPanel.setAttribute('aria-labelledby', action.id);
    for (const button of memberLinks.children) {
      button.setAttribute('aria-expanded', String(shouldOpen && button === action));
    }
    if (shouldOpen) renderMembers();
    else memberSearch.value = '';
  });
  memberLinks.append(action);
}
memberSearch.addEventListener('input', renderMembers);

const clock = new Intl.DateTimeFormat('sv-SE', {
  timeZone: 'Asia/Taipei', year: 'numeric', month: '2-digit', day: '2-digit',
  hour: '2-digit', minute: '2-digit', hourCycle: 'h23'
});
function localTime() {
  const parts = Object.fromEntries(clock.formatToParts(new Date()).map(p => [p.type, p.value]));
  return {date: [parts.year, parts.month, parts.day].join('-'), time: parts.hour + ':' + parts.minute};
}

const tabs = byId('tabs');
const panel = byId('schedule-panel');
let activeDay = Math.max(0, trip.days.findIndex(day => day.date === localTime().date));

// 行程表、集合卡與地圖共用台灣時間與同一組活動物件。
function scheduledProgress() {
  const now = localTime();
  const day = trip.days.find(item => item.date === now.date);
  const events = day?.events || [];
  return {
    day,
    current: events.filter(event => event.time <= now.time).pop(),
    next: events.find(event => event.time > now.time)
  };
}

function showUpcoming() {
  const { day, current, next } = scheduledProgress();
  byId('upcoming-summary').hidden = !next;
  if (next) byId('upcoming-text').textContent = next.time + '　' + next.title;
  const selected = trip.days[activeDay];
  Array.from(byId('timeline').children).forEach((row, i) => {
    const event = selected.events[i];
    const isCurrent = day === selected && current === event;
    const isNext = day === selected && next === event;
    row.classList.toggle('is-current', isCurrent);
    row.classList.toggle('is-next', isNext);
    const badge = row.querySelector('.next-label');
    badge.hidden = !isCurrent && !isNext;
    badge.textContent = isCurrent ? '目前行程' : '下一站';
  });
  if (!byId('map-panel').hidden) {
    const items = [];
    if (current) items.push('目前行程　' + current.time + ' ' + current.title);
    if (next) items.push('下一站　' + next.time + ' ' + next.title);
    byId('map-progress').replaceChildren(...items.map(text => element('strong', '', text)),
      element('span', '', '進度依台灣時間與預定行程推算，未使用組員 GPS 位置。'));
    window.tripMapView?.updateProgress(current, next);
  }
}

function selectDay(index, fromClick = false) {
  const scrolledPastHeading = fromClick && tabs.getBoundingClientRect().top <= 1;
  activeDay = index;
  const day = trip.days[index];
  Array.from(tabs.children).forEach((tab, i) => {
    tab.setAttribute('aria-selected', String(i === index));
    tab.tabIndex = i === index ? 0 : -1;
  });
  panel.setAttribute('aria-labelledby', 'tab-' + index);
  byId('count').textContent = day.events.length + ' 筆行程';
  const rows = day.events.map(event => {
    const row = element('li', 'stop');
    const time = element('time', '', event.time);
    time.dateTime = day.date + 'T' + event.time + ':00+08:00';
    const card = element('div', 'stop-card');
    const tile = element('span', 'stop-symbol tone-' + event.icon);
    tile.append(icon(event.icon));
    const content = element('div', 'stop-copy');
    const marker = element('span', 'next-label', '下一站');
    marker.hidden = true;
    content.append(marker, element('p', 'stop-title', event.title));
    if (event.detail) content.append(element('span', 'stop-detail', event.detail));
    card.append(tile, content);
    if (event.map) {
      const link = element('a', 'map-link', event.mapLabel || '📍 開啟地圖');
      setMapLink(link, event);
      card.append(link);
    }
    row.append(time, card);
    return row;
  });
  byId('timeline').replaceChildren(...rows);
  showUpcoming();
  if (scrolledPastHeading) byId('itinerary').scrollIntoView({block: 'start'});
}

trip.days.forEach((day, index) => {
  const tab = element('button', 'day-tab');
  tab.type = 'button';
  tab.id = 'tab-' + index;
  tab.setAttribute('role', 'tab');
  tab.setAttribute('aria-controls', panel.id);
  const en = element('span', 'day-en', 'DAY ' + (index + 1));
  en.setAttribute('aria-hidden', 'true');
  tab.append(en, element('span', 'day-label', day.label));
  tab.addEventListener('click', () => selectDay(index, true));
  tab.addEventListener('keydown', event => {
    const last = trip.days.length - 1;
    const targets = {ArrowRight: (index + 1) % (last + 1), ArrowLeft: (index + last) % (last + 1), Home: 0, End: last};
    if (!Object.hasOwn(targets, event.key)) return;
    event.preventDefault();
    selectDay(targets[event.key], true);
    tabs.children[activeDay].focus();
  });
  tabs.append(tab);
});
let scope = activeDay;
let mapAssets;

function loadMapAsset(tag, path) {
  return new Promise((resolve, reject) => {
    const node = document.createElement(tag);
    if (tag === 'link') {
      node.rel = 'stylesheet';
      node.href = path;
    } else {
      node.src = path;
    }
    node.onload = resolve;
    node.onerror = () => {
      node.remove();
      reject(new Error(path));
    };
    document.head.append(node);
  });
}

function prepareMap() {
  if (!mapAssets) {
    mapAssets = Promise.all([
      loadMapAsset('link', './assets/leaflet/leaflet.css?v=1.9.4'),
      loadMapAsset('script', './assets/leaflet/leaflet.js?v=1.9.4'),
      loadMapAsset('script', './map-view.js?v=24a5251f47')
    ]).catch(error => {
      mapAssets = null;
      throw error;
    });
  }
  return mapAssets;
}

function mapBackup() {
  const box = byId('map-backup');
  box.replaceChildren();
  trip.days.forEach((day, i) => {
    if (scope !== 'all' && i !== scope) return;
    box.append(element('h3', '', day.label));
    for (const event of day.events.filter(item => item.map)) {
      const link = element('a', 'map-link', event.time + ' ' + event.title + ' ↗');
      setMapLink(link, event);
      box.append(link);
    }
  });
}

let viewRequest = 0;
async function displayMap() {
  const request = ++viewRequest;
  const loading = byId('map-loading');
  Array.from(byId('map-scopes').children).forEach((btn, i) =>
    btn.setAttribute('aria-pressed', String(i === scope || (scope === 'all' && i === trip.days.length))));
  mapBackup();
  byId('map-backup').hidden = true;
  byId('map-frame').hidden = !window.tripMapView?.ready;
  loading.hidden = !!window.tripMapView?.ready;
  loading.textContent = '正在開啟地圖…';
  try {
    await prepareMap();
    if (request !== viewRequest) return;
    byId('map-frame').hidden = false;
    window.tripMapView.show(scope);
    loading.hidden = true;
  } catch {
    if (request !== viewRequest) return;
    byId('map-frame').hidden = true;
    byId('map-guide').replaceChildren();
    loading.textContent = '互動地圖暫時無法開啟，仍可使用下方地點連結。';
    loading.hidden = false;
    byId('map-backup').hidden = false;
  }
  showUpcoming();
}

function changeMode(map) {
  byId('list-mode').setAttribute('aria-pressed', String(!map));
  byId('map-mode').setAttribute('aria-pressed', String(map));
  byId('count').hidden = map;
  tabs.hidden = map;
  panel.hidden = map;
  byId('map-panel').hidden = !map;
  if (map) {
    scope = activeDay;
    displayMap();
    showUpcoming();
  } else {
    ++viewRequest;
    selectDay(scope === 'all' ? activeDay : scope);
  }
}
byId('list-mode').addEventListener('click', () => changeMode(false));
byId('map-mode').addEventListener('click', () => {
  if (byId('map-panel').hidden || !byId('map-backup').hidden) changeMode(true);
});
[...trip.days.map(day => day.label), '完整旅程'].forEach((label, i) => {
  const button = element('button', '', label);
  button.type = 'button';
  button.addEventListener('click', () => {
    scope = i === trip.days.length ? 'all' : i;
    if (scope !== 'all') activeDay = scope;
    displayMap();
  });
  byId('map-scopes').append(button);
});
selectDay(activeDay);
setInterval(showUpcoming, 30000);
document.addEventListener('visibilitychange', () => { if (!document.hidden) showUpcoming(); });
