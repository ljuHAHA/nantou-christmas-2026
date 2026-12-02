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

const notice = byId('notice');
for (const [key, title, symbol] of [['rooms', '查房間', 'bed'], ['rides', '查搭車', 'car']]) {
  const url = trip.members[key].trim();
  const action = element(url ? 'a' : 'button', 'member-action');
  if (url) {
    action.href = url;
    action.target = '_blank';
    action.rel = 'noopener noreferrer';
    action.setAttribute('aria-label', title + '（另開試算表分頁）');
  } else {
    action.type = 'button';
    action.setAttribute('aria-haspopup', 'dialog');
    action.addEventListener('click', () => {
      byId('notice-title').textContent = title;
      notice.showModal();
    });
  }
  const tile = element('span', 'member-symbol tone-' + symbol);
  tile.append(icon(symbol));
  action.append(tile, element('span', '', title), icon(url ? 'external' : 'chevron'));
  byId('member-links').append(action);
}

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
