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
function externalLabel(className, text) {
  const link = element('a', className, text);
  link.append(icon('external'));
  return link;
}
function setMapLink(link, event) {
  link.href = trip.maps[event.map];
  link.target = '_blank';
  link.rel = 'noopener noreferrer';
  link.setAttribute('aria-label', (event.mapLabel || '開啟地圖') + '，' + event.title + '（另開分頁）');
}

const firstDay = trip.days[0];
const departure = firstDay.events[0];
const lastDate = trip.days[trip.days.length - 1].date;
byId('cover-dates').textContent = firstDay.date.replaceAll('-', '.') + ' — ' +
  (lastDate.slice(0,4) === firstDay.date.slice(0,4) ? lastDate.slice(5) : lastDate).replaceAll('-', '.');
byId('cover-stay').textContent = trip.places.hotel.name;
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
    const isMine = typeof selectedPerson !== 'undefined' && names.includes(selectedPerson);
    card.classList.toggle('is-mine', isMine);
    if (isRoom) {
      heading.append(element('span', 'room-number', group.number), element('span', 'room-type', group.type));
    } else {
      const number = memberAssignments.rides.indexOf(group) + 1;
      card.append(element('p', 'allocation-detail', '第 ' + number + ' 車'));
      heading.append(element('span', 'roster-label', '去程駕駛'), document.createTextNode(group.driver));
    }
    const people = element('p', 'member-names');
    if (!isRoom) people.append(element('span', 'roster-label', '去程乘客'));
    people.append(document.createTextNode((isRoom ? group.guests : group.passengers).join('、')));
    card.append(heading, people);
    if (isMine) card.append(element('span', 'mine-label', isRoom ? '我的房間' : '我的車輛'));
    if (isRoom) {
      card.append(element('p', 'allocation-detail', '入住 ' + names.length + ' 人'));
    } else if (group.returnChange) {
      const crew = returnCrewFor(group);
      for (const [label, value] of [['回程駕駛', crew.driver], ['回程乘客', crew.passengers.join('、') || '無']]) {
        const row = element('p', 'member-names');
        row.append(element('span', 'roster-label', label), document.createTextNode(value));
        card.append(row);
      }
      if (crew.earlyReturn) card.append(element('p', 'pickup-note', crew.earlyReturn.name + '：' + crew.earlyReturn.plan + '。'));
    } else {
      card.append(element('p', 'allocation-detail', '回程駕駛與乘客同去程'));
    }
    if (!isRoom) card.append(element('p', 'allocation-detail', '團體出發 ' + departure.time + ' · ' + trip.places[departure.map].name +
      (group.pickup ? '；車站接送時間待確認。' : '')));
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

  });
  memberLinks.append(action);
}
memberSearch.addEventListener('input', renderMembers);

const tabs = byId('tabs');
const panel = byId('schedule-panel');
let activeDay = Math.max(0, trip.days.findIndex(day => day.date === localTime().date));

let lastNext, lastCurrent, lastHomePhase;
function updateHome(state) {
  const {current, next, nextDay, phase} = state;
  const box = byId('upcoming-summary');
  box.hidden = phase !== 'during';
  if (lastNext !== next || lastCurrent !== current || lastHomePhase !== phase) {
    lastNext = next; lastCurrent = current; lastHomePhase = phase;
    box.replaceChildren();
    if (phase === 'during') {
      if (current) box.append(element('p', '', (next && !next.time ? '最近排定 · ' : '預定進行中 · ') + scheduleLabel(current) + ' ' + current.title));
      if (next) {
        box.append(element('strong', '', '下一站 · ' + nextDay.label + ' ' + scheduleLabel(next) + ' ' + next.title));
        const wait = element('p'); wait.id = 'next-wait'; box.append(wait);
        const place = trip.places[next.map || next.place];
        if (place) {
          const img = element('img', 'next-photo'); img.alt = place.photoLabel || place.name; img.loading = 'lazy';
          img.referrerPolicy = 'no-referrer'; img.onerror = () => img.remove(); img.src = place.photo;
          const nav = externalLabel('map-link', 'Google Maps 導航');
          setMapLink(nav, {...next, map: next.map || next.place});
          const credit = externalLabel('next-credit', '照片 · ' + place.credit);
          credit.href = place.source; credit.target = '_blank'; credit.rel = 'noopener noreferrer';
          box.append(img, credit, nav);
        } else box.append(element('p', '', '活動地點待確認'));
        const leg = element('p', '', '預估移動時間 · 車程待確認');
        box.append(leg);
        arrivalText(nextDay, next).then(text => { leg.textContent = '預估移動 · ' + text; });
      } else box.append(element('strong', '', '今日已是最後一筆預定行程'));
      box.append(element('small', '', '依預定時間推算，未使用 GPS 定位。'));
    }
  }
  if (next && byId('next-wait')) {
    const start = eventTime(nextDay, next);
    const remaining = start === null ? null : Math.ceil((start - Date.now()) / 60000);
    byId('next-wait').textContent = remaining === null ? '確切時間依當日安排' : '距預定開始 ' + formatDuration(Math.max(0, remaining));
  }
}

function showUpcoming() {
  const state = scheduledProgress();
  const {current, next, local} = state;
  updateHome(state);
  const selected = trip.days[activeDay];
  let completed = 0;
  Array.from(byId('timeline').children).forEach((row, i) => {
    const event = selected.events[i];
    const isCurrent = current === event;
    const isNext = next === event;
    const done = !isCurrent && (selected.date < local.date || selected.date === local.date && i < state.anchor);
    if (done) completed++;
    row.classList.toggle('is-current', isCurrent);
    row.classList.toggle('is-next', isNext);
    row.classList.toggle('is-done', done);
    const badge = row.querySelector('.next-label');
    badge.hidden = false;
    badge.textContent = isCurrent ? (next && !next.time ? '最近排定' : '預定進行中') : isNext ? '下一站' : done ? '預定已完成' : '尚未開始';
  });
  byId('day-meter').max = selected.events.length;
  byId('day-meter').value = completed;
  byId('day-status').textContent = '預定已完成 ' + completed + ' / ' + selected.events.length + ' 筆';
  for (const [id, event] of [['map-current',current], ['map-next',next]]) {
    byId(id).disabled = !(event?.place || event?.map);
    byId(id).title = byId(id).disabled ? '此時段沒有已定位的站點' : event.title;
  }
  if (!byId('map-panel').hidden) {
    const items = [];
    if (current) items.push((next && !next.time ? '最近排定　' : '目前行程　') + scheduleLabel(current) + ' ' + current.title);
    if (next) items.push('下一站　' + scheduleLabel(next) + ' ' + next.title);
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
  byId('day-theme').textContent = day.theme;
  byId('count').textContent = day.events.length + ' 筆行程';
  const rows = day.events.map(event => {
    const row = element('li', event.feature || event.meal ? 'stop illustrated-stop' : 'stop');
    const time = element(event.time ? 'time' : 'span', 'stop-time', event.time || event.period);
    if (event.tentative) time.append(element('small', '', '暫定'));
    if (event.time) time.dateTime = day.date + 'T' + event.time + ':00+08:00';
    const card = element('div', 'stop-card');
    const tile = element('span', 'stop-symbol tone-' + event.icon);
    tile.append(icon(event.icon));
    const content = element('div', 'stop-copy');
    const marker = element('span', 'next-label', '下一站');
    marker.hidden = true;
    content.append(marker, element('p', 'stop-title', event.title));
    if (event.detail) content.append(element('span', 'stop-detail', event.detail));
    if (event.meal) content.append(element('span', 'stop-detail', trip.places[event.map].address));
    if (event.minimum) content.append(element('strong', 'meal-minimum', minimumLabel(event)));
    card.append(tile, content);
    if (event.map) {
      const link = element('a', 'map-link', event.mapLabel || '開啟地圖');
      link.prepend(icon('pin'));
      setMapLink(link, event);
      card.append(link);
    }
    activityDetails(event, day, card);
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
const loadedAssets = new Map();

function loadMapAsset(tag, path) {
  if (loadedAssets.has(path)) return loadedAssets.get(path);
  const pending = new Promise((resolve, reject) => {
    const node = document.createElement(tag);
    if (tag === 'link') {
      node.rel = 'stylesheet';
      node.href = path;
    } else {
      node.src = path;
    }
    const timer = setTimeout(() => node.onerror(), 12000);
    node.onload = () => { clearTimeout(timer); resolve(); };
    node.onerror = () => {
      clearTimeout(timer);
      loadedAssets.delete(path);
      node.remove();
      reject(new Error(path));
    };
    document.head.append(node);
  });
  loadedAssets.set(path, pending);
  return pending;
}

function prepareMap() {
  if (!mapAssets) {
    mapAssets = Promise.all([
      loadMapAsset('link', './assets/leaflet/leaflet.css?v=1.9.4'),
      loadMapAsset('script', './assets/leaflet/leaflet.js?v=1.9.4'),
      loadMapAsset('script', './map-view.js?v=95d543a338')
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
    box.append(element('h3', '', day.label), element('p', '', day.transportNote));
    for (const event of day.events.filter(item => item.map)) {
      const link = externalLabel('map-link', scheduleLabel(event) + ' ' + event.title);
      setMapLink(link, event);
      box.append(link);
    }
  });
}

let viewRequest = 0;
async function displayMap() {
  const request = ++viewRequest;
  const loading = byId('map-loading');
  byId('map-retry').hidden = true;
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
    byId('map-retry').hidden = false;
  }
  showUpcoming();
}

function changeMode(map) {
  if (location.hash === '#map' || location.hash === '#itinerary') {
    history.replaceState(null, '', map ? '#map' : '#itinerary');
  }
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
byId('map-retry').addEventListener('click', displayMap);
for (const [id,key] of [['map-current','current'],['map-next','next']]) {
  byId(id).addEventListener('click', async () => {
    const event = scheduledProgress()[key];
    const i = trip.days.findIndex(day => day.events.includes(event));
    if (i < 0 || !(event.map || event.place)) return;
    if (scope !== 'all' && scope !== i) { scope = i; selectDay(i); await displayMap(); }
    window.tripMapView?.focusEvent(event);
  });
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
    if (scope !== 'all') selectDay(scope);
    displayMap();
  });
  byId('map-scopes').append(button);
});
selectDay(activeDay);
const countDigits = ['天', '小時', '分鐘', '秒'].map(unit => {
  const cell = element('span');
  const value = element('b');
  cell.append(value, element('small', '', unit));
  byId('count-units').append(cell);
  return value;
});
let lastMinute = -1;
let lastClockState;
function tick() {
  const now = Date.now();
  const minute = Math.floor(now / 60000);
  if (minute !== lastMinute) {
    lastMinute = minute;
    lastClockState = scheduledProgress();
    const {phase, day} = lastClockState;
    byId('phase-label').textContent = phase === 'before' ? '距離聖誕旅行出發' :
      phase === 'during' ? 'Day ' + (trip.days.indexOf(day) + 1) + ' 旅行進行中' : '感謝一起創造美好的聖誕回憶';
    byId('count-units').hidden = phase !== 'before';
    showUpcoming();
    document.dispatchEvent(new Event('tripclock'));
  }
  if (lastClockState.phase !== 'before') return;
  const seconds = Math.max(0, Math.ceil((lastClockState.start - now) / 1000));
  [Math.floor(seconds / 86400), Math.floor(seconds / 3600) % 24, Math.floor(seconds / 60) % 60, seconds % 60]
    .forEach((n,i) => { countDigits[i].textContent = String(n).padStart(2, '0'); });
}
tick();
setInterval(tick, 1000);
document.addEventListener('visibilitychange', () => { if (!document.hidden) tick(); });
