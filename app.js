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
  link.href = trip.maps[event.nav || event.map];
  link.target = '_blank';
  link.rel = 'noopener noreferrer';
  const labels = [venueLabel(event), event.mapLabel || '開啟地圖', event.title];
  link.setAttribute('aria-label', labels.filter(Boolean).join('，') + '（另開分頁）');
}

const lastDate = trip.days[trip.days.length - 1].date;
byId('cover-dates').textContent = firstDay.date.replaceAll('-', '.') + ' — ' +
  (lastDate.slice(0,4) === firstDay.date.slice(0,4) ? lastDate.slice(5) : lastDate).replaceAll('-', '.');
byId('cover-stay').textContent = trip.places.hotel.name;
byId('meet-date').textContent = firstDay.label;
function setMeetingTimes(meetId, departId) {
  for (const [id, event] of [[meetId, meeting], [departId, departure]]) {
    const time = byId(id);
    time.textContent = event.time;
    time.dateTime = firstDay.date + 'T' + event.time + ':00+08:00';
  }
}
setMeetingTimes('meet-time', 'depart-time');

function renderMeeting(info) {
  const pickup = info?.stationPickup;
  byId('group-times').hidden = !!pickup;
  byId('station-meeting').hidden = !pickup;
  byId('station-meeting').textContent = pickup ? info.vehicle + ' · 預計 ' + info.meeting + ' 接人' : '';
  const place = byId('meet-place');
  place.closest('.ticket').classList.toggle('station-ticket', !!pickup);
  place.textContent = pickup ? info.pickupStop.name : trip.places[meeting.map].name;
  if (pickup) place.append(' ', element('span', 'station-exit', info.pickupStop.exit));
  setMapLink(byId('meet-map'), pickup ? {map: pickup.place, title: info.place} : meeting);
}
renderMeeting();

const memberPanel = byId('member-panel');
const memberSearch = byId('member-search');
const memberLinks = byId('member-links');
let memberView = 'rooms';

const loanPanel = byId('vehicle-loan');
loanSteps().forEach((steps, day) => {
  const title = element('h4', '', trip.days[day].label + (day ? ' 回程還車' : ' 去程取車'));
  title.prepend(icon(day ? 'return' : 'car'));
  const list = element('ol');
  for (const step of steps) list.append(element('li', '', step.text));
  loanPanel.append(title, list);
});
loanPanel.append(element('small', '', '取車與交接時間待確認。'));

let rideDirection = rideStages[0].key;
for (const {key, label} of rideStages) {
  const button = element('button', '', label);
  const [journey, stage] = label.split('・');
  if (stage) button.replaceChildren(journey, element('span', 'stage-dot', '・'), element('span', 'stage-name', stage));
  button.setAttribute('aria-label', label);
  button.type = 'button';
  button.dataset.direction = key;
  button.setAttribute('aria-controls', 'member-list');
  byId('ride-directions').append(button);
}

function renderLunchChanges() {
  const changes = lunchChanges();
  byId('lunch-changes').hidden = !changes.length || rideDirection === 'returnRides';
  byId('lunch-location').textContent = trip.places.lunch.name + '用餐後，其餘組員維持原車。';
  byId('lunch-moves').replaceChildren(...changes.map(({name, from, to}) => {
    const item = element('li');
    item.append(element('strong', '', name), element('span', '', from + '車'),
      element('span', 'transfer-arrow', '→'), element('b', '', to + '車'));
    return item;
  }));
}

function passengerList(ride) {
  const passengers = element('div', 'ride-passengers');
  passengers.append(element('span', 'roster-label', '乘客'));
  const names = element('ul');
  for (const name of ride.passengers) {
    const item = element('li', '', name);
    if (ride.pickup?.passengers.includes(name)) item.append(element('span', 'boarding-tag', '斗六上車'));
    names.append(item);
  }
  passengers.append(names);
  return passengers;
}

function renderRideSummary(direction) {
  const stats = rideStats(direction);
  const cells = [
    ['car', stats.cars, '台車'], ['wheel', stats.drivers, '位司機'],
    ['person', stats.passengers, '位乘客'], ['users', stats.total, '人同行']
  ];
  byId('ride-totals').replaceChildren(...cells.map(([symbol, count, unit]) => {
    const cell = element('li');
    cell.append(icon(symbol), element('strong', '', count), element('span', '', unit));
    return cell;
  }));
  const section = byId('return-flows');
  section.hidden = direction !== 'returnRides';
  const pickup = byId('pickup-total');
  renderLunchChanges();
  pickup.hidden = direction !== 'rides';
  if (direction === 'afterLunchRides') return;
  if (direction === 'rides') {
    pickup.replaceChildren();
    const atStation = rideFor(selectedPerson, 'rides')?.pickup?.passengers.includes(selectedPerson);
    if (!atStation) {
      pickup.append(icon('bus'), element('strong', '', trip.places[meeting.map].name),
        element('span', '', meeting.time + ' 集合 · ' + departure.time + ' 準時出發'));
    }
    for (const [key, cars] of stationGroups(0)) {
      const count = cars.reduce((sum, car) => sum + car.pickup.passengers.length, 0);
      const station = trip.places[key];
      pickup.append(icon('train'), element('strong', '', station.location),
        element('span', '', '預計 ' + station.estimate + ' · 接人 ' + count + ' 人'));
    }
    return;
  }
  const {station, early, afterDinner} = returnFlows();
  const stationRides = memberAssignments.returnRides.filter(ride => ride.dropoff);
  const earlyRides = memberAssignments.returnRides.filter(ride => ride.earlyReturn);
  const groups = [
    ['train', '高鐵台中站下車', station, stationRides.map(ride => ride.dropoff.passengers.join('、') + '，由' + ride.driver + '車接送。').join('')],
    ['car', '提前返回高雄', early, earlyRides.map(earlyReturnNote).join('')],
    ['return', '晚餐後返回高雄', afterDinner, '含完成高鐵接送後繼續返程的組員。']
  ];
  const list = element('ul', 'flow-list');
  for (const [symbol, label, people, note] of groups) {
    const row = element('li');
    row.append(icon(symbol), element('strong', '', label), element('b', 'flow-count', people.length + ' 人'), element('p', '', note));
    list.append(row);
  }
  section.replaceChildren(element('h3', '', '回程分流安排'), list,
    element('p', 'flow-note', '返回高雄共 ' + (early.length + afterDinner.length) + ' 人，含提前返程。此處僅統計搭車分配。'));
}

function renderMembers() {
  const rooms = memberView === 'rooms';
  const query = canonicalName(memberSearch.value);
  const groups = rooms ? memberAssignments.rooms : memberAssignments[rideDirection];
  const cards = [];
  loanPanel.hidden = rooms;
  byId('ride-directions').hidden = rooms;
  byId('ride-totals').hidden = rooms;
  if (!rooms) {
    for (const button of byId('ride-directions').children) button.setAttribute('aria-pressed', String(button.dataset.direction === rideDirection));
    renderRideSummary(rideDirection);
  } else {
    byId('return-flows').hidden = true;
    byId('lunch-changes').hidden = true;
    byId('pickup-total').hidden = true;
  }
  for (const group of groups) {
    const names = rooms ? group.guests : occupants(group);
    if (!names.some(name => name.includes(query))) continue;
    const card = element('li', 'member-card');
    if (!rooms) card.dataset.vehicle = group.vehicle;
    const heading = element('h3', 'member-card-title');
    const isMine = names.includes(selectedPerson);
    card.classList.toggle('is-mine', isMine);
    heading.append(rooms ? element('span','room-number',group.number) : icon('car'),
      element('span','', rooms ? group.type : group.driver + '車'));
    if (!rooms && group.pickup) heading.append(element('span', 'pickup-tag', '斗六接人'));
    card.append(heading);
    if (isMine) card.append(element('span','mine-label',rooms ? '我的房間' : '我的車輛'));
    if (rooms) {
      card.append(element('p','member-names',names.join('、')),element('p','allocation-detail','入住 ' + names.length + ' 人'));
    } else {
      card.append(element('p','member-names','司機　' + group.driver),
        passengerList(group),
        element('p','allocation-detail','含司機共 ' + names.length + ' 人'));
      if (group.directTo) card.append(element('p', 'direct-route', directLunchNote(group)));
      if (group.pickup || group.dropoff) card.append(stationCard(group));
      if (group.earlyReturn) {
        const note = element('div', 'station-card early-return');
        note.append(element('h4', '', '提前直接返回高雄'), element('p', '', earlyReturnNote(group)));
        card.append(note);
      }
    }
    cards.push(card);
  }
  byId('member-list').replaceChildren(...cards);
  const count = byId('member-count');
  count.hidden = !rooms && cards.length > 0;
  count.textContent = cards.length ? (rooms ? (query ? '符合搜尋：' : '') + cards.length + ' 間房' : '') : '找不到符合的組員，請試試其他名字。';

}
for (const button of byId('ride-directions').children) button.addEventListener('click', () => {
  rideDirection = button.dataset.direction;
  renderMembers();
});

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
  box.classList.toggle('group-gathering', state.gathering);
  if (lastNext !== next || lastCurrent !== current || lastHomePhase !== phase) {
    lastNext = next; lastCurrent = current; lastHomePhase = phase;
    box.replaceChildren();
    if (!box.hidden) {
      if (current) {
        const group = current === meeting || current === departure ? '團體行程 · ' : '';
        const status = next && !next.time ? '最近排定 · ' : '預定進行中 · ';
        box.append(element('p', '', group + status + scheduleLabel(current) + ' ' + current.title));
      }
      if (current && venueLabel(current)) box.append(element('p', '', venueLabel(current)));
      if (next) {
        const heading = element('strong');
        heading.append(element('span', 'next-when', '下一站 · ' + nextDay.label + ' ' + scheduleLabel(next)), ' ', next.title);
        box.append(heading);
        const wait = element('p'); wait.id = 'next-wait'; box.append(wait);
        const place = trip.places[next.nav || next.map || next.place];
        if (place) {
          if (venueLabel(next)) box.append(element('p', '', venueLabel(next)));
          if (place.photo) {
            const img = element('img', 'next-photo');
            img.alt = place.photoLabel || place.name; img.loading = 'lazy';
            img.referrerPolicy = 'no-referrer'; img.onerror = () => img.remove();
            img.src = place.photo;
            box.append(img);
            if (place.source) box.append(guideLink('照片 · ' + place.credit, place.source));
          }
          const nav = externalLabel('map-link', next === departure ? '教會集合地點導航' : 'Google Maps 導航');
          setMapLink(nav, {...next, map: next.map || next.place});
          box.append(nav);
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
  byId('day-english').textContent = day.english || '';
  byId('count').textContent = day.events.length + ' 筆行程';
  const rows = day.events.map(event => {
    const row = element('li', event.feature || event.meal ? 'stop illustrated-stop' : 'stop');
    const time = element(event.time ? 'time' : 'span', 'stop-time', event.time || event.period);
    if (event.until) time.append(element('small', 'range-end', '至 ' + event.until));
    if (event.tentative) time.append(element('small', '', '暫定'));
    if (event.time) time.dateTime = day.date + 'T' + event.time + ':00+08:00';
    const card = element('div', 'stop-card');
    const tile = element('span', 'stop-symbol tone-' + event.icon);
    tile.append(icon(event.icon));
    const content = element('div', 'stop-copy');
    const marker = element('span', 'next-label', '下一站');
    marker.hidden = true;
    content.append(marker);
    if (event.feature === 'craft') {
      card.classList.add('craft-card');
      content.append(element('span','guide-script','MY LITTLE CHRISTMAS TREE'));
    }
    content.append(element('p', 'stop-title', event.title));
    if (event.feature === 'craft') content.append(element('small','craft-date',day.label + ' ' + scheduleLabel(event)));
    if (event.detail) content.append(element('span', 'stop-detail', event.detail));
    if (event.meal) content.append(element('span', 'stop-detail', trip.places[event.map].address));
    if (event.minimum) content.append(element('strong', 'meal-minimum', minimumLabel(event)));
    card.append(tile, content);
    if ((event.map || event.nav) && event.feature !== 'craft' && event.map !== 'pear') {
      const link = element('a', 'map-link', venueLabel(event) || event.mapLabel || (event.nav === 'craft' ? '手作教室導航' : '開啟地圖'));
      link.prepend(icon('pin'));
      setMapLink(link, event);
      card.append(link);
    }
    if (event === departure) {
      for (const [key, rides] of stationGroups(index)) {
        const station = trip.places[key];
        const branch = element('div', 'pickup-summary');
        branch.append(icon('train'), element('strong', '', '預計 ' + station.estimate + ' 接人'),
          element('span', '', station.location),
          ...rides.map(ride => element('span', '', pickupLabel(ride))));
        card.append(branch);
      }
    }
    if (event.map === 'lunch') {
      card.append(element('p', 'lunch-route', lunchChangeNote()));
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
      loadMapAsset('script', './map-view.js?v=6356ab388b')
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
    for (const key of new Set(day.events.map(event => event.map))) {
      const parking = trip.parking[key];
      if (parking && parking.map !== key) box.append(guideLink(parking.label + '停車導航', trip.maps[parking.map]));
    }
    for (const [key, rides] of stationGroups(i)) {
      const names = rides.map(ride => ride.driver + '車').join('、');
      const station = trip.places[key];
      const label = i === 0 ? station.location + '（預計 ' + station.estimate + '）' : station.name;
      box.append(guideLink(names + '・' + label + '導航', trip.maps[key]));
      const loan = memberAssignments.vehicleLoan;
      const returningLoan = rides.find(ride => ride.dropoff && ride.vehicle === loan.id);
      if (returningLoan) box.append(guideLink(returningLoan.driver + '・' + trip.places[loan.exchangePlace].name + '還車交接', trip.maps[loan.exchangePlace]));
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
    byId('phase-label').textContent = phase === 'before' ? '距離教會集合' :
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
