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

function showUpcoming() {
  const day = trip.days[activeDay];
  const now = localTime();
  const today = trip.days.find(item => item.date === now.date);
  const nextEvent = today?.events.find(event => event.time >= now.time);
  byId('upcoming-summary').hidden = !nextEvent;
  if (nextEvent) byId('upcoming-text').textContent = nextEvent.time + '　' + nextEvent.title;
  const upcoming = today === day && nextEvent ? day.events.indexOf(nextEvent) : -1;
  Array.from(byId('timeline').children).forEach((row, i) => {
    const isNext = i === upcoming;
    row.classList.toggle('is-next', isNext);
    row.querySelector('.next-label').hidden = !isNext;
  });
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
selectDay(activeDay);
setInterval(showUpcoming, 30000);
document.addEventListener('visibilitychange', () => { if (!document.hidden) showUpcoming(); });
