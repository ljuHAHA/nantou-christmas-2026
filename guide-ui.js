'use strict';

const destinations = [
  ['itinerary','每日行程','book'], ['map','旅遊地圖','pin'], ['members','我的旅行資訊','users'],
  ['member-links','搭車與住宿','bed'], ['packing','行前準備','check'], ['christmas','聖誕活動','gift']
];
function navLink([id,label,symbol]) {
  const link = element('a');
  link.href = '#' + id;
  link.append(icon(symbol), element('span', '', label));
  return link;
}
byId('quick-nav').append(...destinations.map(navLink));
byId('bottom-nav').append(...[['top','首頁','home'],['itinerary','行程','book'],['map','地圖','pin'],['fleet','車隊','car'],['whispers','悄悄話','chat'],['members','我的','users']].map(navLink));
function markNav(key) {
  for (const link of byId('bottom-nav').children) {
    if (link.hash === '#' + key) link.setAttribute('aria-current','location');
    else link.removeAttribute('aria-current');
  }
}
function syncNavigation() {
  const y = Math.min(innerHeight * .3, 180);
  let key = 'top';
  const inside = id => { const rect = byId(id).getBoundingClientRect(); return rect.top <= y && rect.bottom > y; };
  if (inside('itinerary')) key = byId('map-panel').hidden ? 'itinerary' : 'map';
  if (inside('members') || inside('packing')) key = 'members';
  markNav(key);
}
let scrollFrame = 0;
window.addEventListener('scroll', () => {
  if (scrollFrame) return;
  scrollFrame = requestAnimationFrame(() => { scrollFrame = 0; syncNavigation(); });
}, {passive:true});
function openDestination() {
  const id = location.hash.slice(1);
  if (id === 'rental-guide') {
    const cyclingDay = trip.days.findIndex(day => day.events.some(event => event.feature === 'bike'));
    if (cyclingDay < 0) return;
    if (!byId('map-panel').hidden) changeMode(false);
    if (activeDay !== cyclingDay) selectDay(cyclingDay);
  }
  const node = byId(id === 'map' ? 'itinerary' : id);
  if (!node) return;
  if (id === 'map' && byId('map-panel').hidden) changeMode(true);
  if (id === 'itinerary' && !byId('map-panel').hidden) changeMode(false);
  if (id === 'member-links' && memberPanel.hidden) byId('lookup-rides').click();
  if ((id === 'lookup-rooms' || id === 'lookup-rides') && node.getAttribute('aria-expanded') !== 'true') node.click();
  if (node.tagName === 'DETAILS') node.open = true;
  if (id === 'christmas') node.querySelector('details').open = true;
  if (id === 'rental-guide') node.querySelector('summary').focus({preventScroll:true});
  const target = id === 'rental-guide' ? node.closest('.rental-block') : node;
  target.scrollIntoView({block: 'start', behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth'});
  markNav(id === 'rental-guide' ? 'itinerary' : id === 'member-links' || id === 'packing' ? 'members' : id);
}
document.addEventListener('click', event => {
  const link = event.target.closest('a[href^="#"]');
  if (link?.hash && link.hash === location.hash) openDestination();
});
window.addEventListener('hashchange', openDestination);
byId('list-mode').addEventListener('click', syncNavigation);
byId('map-mode').addEventListener('click', syncNavigation);
document.addEventListener('handbook-open', () => {
  if (location.hash) openDestination();
  else syncNavigation();
}, {once: true});

for (const task of guide.registration.tasks) {
  const day = trip.days.find(d => d.events.some(event => event.map === task.place));
  if (!day) continue;
  const row = element('li');
  const text = element('div', 'task-label');
  text.append(element('small', '', day.label.split('（')[0] + ' ' + task.occasion),
    element('strong', '', task.title));
  let action;
  if (task.place === 'bike') {
    action = element('a', 'map-link', '查看車款及價格');
    action.href = '#rental-guide';
    action.prepend(icon('bike'));
  } else {
    action = menuTrigger(task.place, '查看菜單');
  }
  row.append(text, action);
  byId('before-tasks').append(row);
}
byId('notebook-organizer').textContent = guide.registration.organizerNote;
byId('notebook-status').append(registrationStatus());

setupGuide();
setupMenuReader();
const fuel = byId('fuel-form');
const carPicker = byId('fuel-car');
for (const {key: direction, label: stage, day} of rideStages) {
  const label = trip.days[day].label.split('（')[0] + ' ' + stage;
  const group = element('optgroup');
  group.label = label;
  memberAssignments[direction].forEach((ride,i) => {
    const option = element('option','',label + ' · ' + ride.driver + '車（' + occupants(ride).length + ' 人）');
    option.value = direction + '/' + i;
    group.append(option);
  });
  carPicker.append(group);
}
carPicker.addEventListener('change', () => {
  const [direction, index] = carPicker.value.split('/');
  const ride = memberAssignments[direction]?.[index];
  fuel.elements.people.value = ride ? occupants(ride).length : '';
  byId('fuel-crew').textContent = ride ? '目前搭乘 ' + occupants(ride).length + ' 人，可調整實際分攤人數。' +
    (ride.dropoff ? '部分乘客於高鐵站下車，實際分攤由同車成員協調。' : '') : '';
  updateFuel();
});
function fuelSummary(oil, people, other) {
  if (!validAmount(oil) || !validAmount(other) || !Number.isSafeInteger(people) || people < 1) return '';
  const cents = Math.round(oil * 100) + Math.round(other * 100);
  if (!Number.isSafeInteger(cents)) return '';
  const perPerson = cents / 100 / people;
  const rounded = Math.round(perPerson);
  const diff = (cents - rounded * 100 * people) / 100;
  const money = n => n.toLocaleString('zh-TW', {maximumFractionDigits:2});
  return '總交通費 NT$' + money(cents / 100) + '，' + people + ' 人均分，每人約 NT$' + perPerson.toFixed(2) +
    '。四捨五入至整元，每人 NT$' + money(rounded) + '。' + (diff ? '按整元收取會' +
      (diff > 0 ? '少收' : '多收') + ' NT$' + money(Math.abs(diff)) + '，請同車協調尾差。' : '沒有尾差。');
}
function updateFuel() {
  const {oil,people,other} = fuel.elements;
  const valid = [oil,people,other].every(input => input.validity.valid);
  const text = valid ? fuelSummary(oil.valueAsNumber, people.valueAsNumber, other.value === '' ? 0 : other.valueAsNumber) : '';
  byId('fuel-result').textContent = text || '請輸入有效油資、正整數人數及非負的共同費用。';
  byId('fuel-copy').disabled = !text;
  fuel.querySelector('.copy-note')?.remove();
}
fuel.addEventListener('input', updateFuel);
fuel.addEventListener('reset', () => { byId('fuel-crew').textContent = ''; requestAnimationFrame(updateFuel); });
fuel.addEventListener('submit', event => event.preventDefault());
byId('fuel-copy').addEventListener('click', () => copyText(byId('fuel-result').textContent, fuel));
updateFuel();

byId('version-label').textContent = '網站 v' + guide.version + ' · 更新 ' + guide.updated;
document.querySelectorAll('[data-provided]').forEach(node => { node.textContent = guide.provided; });
document.querySelectorAll('[data-gift-rules]').forEach(slot => slot.replaceWith(giftRuleList()));
byId('gift-care').textContent = guide.gift.note;
const exchange = giftTiming();
if (exchange) {
  const {day, gift} = exchange;
  const facts = byId('gift-event');
  for (const [symbol, label, value] of [
    ['cal', '活動日期', day.label],
    ['clock', '活動時間', scheduleLabel(gift)],
    ['pin', '活動地點', trip.places[gift.map || gift.place]?.name]
  ]) {
    if (!value) continue;
    const term = element('dt');
    term.append(icon(symbol), label);
    facts.append(term, element('dd', '', value));
  }
}
for (const day of trip.days) {
  const dinner = day.events.find(event => event.minimum);
  if (dinner) byId('dinner-rule').replaceChildren(
    element('span', '', day.label + ' ' + scheduleLabel(dinner)),
    element('span', '', trip.places[dinner.map].name),
    element('span', '', minimumLabel(dinner) + '。')
  );
}
document.querySelector('[data-cycling]').append(...guide.cyclingTips.map(text => element('li', '', text)));

function showMemories() {
  const {phase} = scheduledProgress();
  const box = byId('memory-body');
  box.replaceChildren(element('p', '', phase === 'after' ? '謝謝同行！旅行照片與分享待更新。' : '期待一起創造美好的聖誕回憶'));
  if (phase !== 'after') return;
  for (const [label,url] of Object.entries(guide.memories)) {
    if (!url.startsWith('https://')) continue;
    const link = externalLabel('map-link',label); link.href = url; link.target = '_blank'; link.rel = 'noopener noreferrer';
    box.append(link);
  }
}
showMemories();
document.addEventListener('tripclock', showMemories);
function connectionState() { byId('offline-banner').hidden = navigator.onLine; }
connectionState();
window.addEventListener('online', connectionState);
window.addEventListener('offline', connectionState);

async function enableOffline() {
  const status = byId('offline-status');
  if (!('serviceWorker' in navigator) || !['https:','http:'].includes(location.protocol)) {
    status.textContent = '本次使用一般網頁模式。'; return;
  }
  try {
    const reg = await handbookRegistration;
    if (!reg) { status.textContent = '目前使用一般網頁模式。'; return; }
    const update = byId('apply-update');
    const offer = () => { if (reg.waiting && navigator.serviceWorker.controller) update.hidden = false; };
    let applying = false;
    update.addEventListener('click', () => {
      if (reg.waiting) { applying = true; reg.waiting.postMessage('activate-update'); }
    });
    navigator.serviceWorker.addEventListener('controllerchange', () => { if (applying) location.reload(); });
    reg.addEventListener('updatefound', () => {
      const worker = reg.installing;
      worker?.addEventListener('statechange', () => {
        if (worker.state === 'installed') offer();
        if (worker.state === 'redundant' && !reg.active) status.textContent = '離線資料尚未儲存，仍可使用一般網頁。';
      });
    });
    offer();
    await navigator.serviceWorker.ready;
    status.textContent = '離線手冊已備妥 · 資料更新 ' + guide.updated;
  } catch { status.textContent = '目前使用一般網頁模式。'; }
}
enableOffline();
