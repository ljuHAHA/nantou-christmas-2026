'use strict';

const localRecords = (() => {
  const memory = new Map();
  const prefix = 'nantou.travel.v1.';
  let available = true;
  try { localStorage.setItem(prefix + 'probe', '1'); localStorage.removeItem(prefix + 'probe'); }
  catch { available = false; }
  return {
    get(key) {
      if (available) {
        try { const raw = localStorage.getItem(prefix + key); return raw === null ? null : JSON.parse(raw); }
        catch { return memory.get(key) ?? null; }
      }
      return memory.get(key) ?? null;
    },
    set(key, value) {
      memory.set(key, value);
      if (available) try {
        if (value === null) localStorage.removeItem(prefix + key);
        else localStorage.setItem(prefix + key, JSON.stringify(value));
      } catch { available = false; }
    },
    get persistent() { return available; }
  };
})();

const memberNames = [...new Set([...memberAssignments.rooms.flatMap(room => room.guests),
  ...rideStages.flatMap(({key}) => memberAssignments[key].flatMap(occupants))])];
let selectedPerson = localRecords.get('selected');
if (!memberNames.includes(selectedPerson)) selectedPerson = null;

function actionButton(label, handler) {
  const button = element('button', 'plain-action', label);
  button.type = 'button';
  button.addEventListener('click', handler);
  return button;
}

async function copyText(text, target) {
  const note = element('p', 'copy-note');
  note.setAttribute('role', 'status');
  target.querySelector('.copy-note')?.remove();
  target.append(note);
  try {
    if (!navigator.clipboard?.writeText) throw new Error('clipboard');
    await navigator.clipboard.writeText(text);
    note.textContent = '已複製，可貼到 LINE。';
  } catch {
    const area = element('textarea');
    area.readOnly = true;
    area.value = text;
    area.setAttribute('aria-label', '可手動複製的文字');
    note.append(area);
    area.select();
    let copied = false;
    try { copied = document.execCommand('copy'); } catch {}
    if (copied) note.textContent = '已複製，可貼到 LINE。';
    else note.prepend('請長按或選取下方文字複製。');
  }
}

function travelCardFor(name) {
  const room = memberAssignments.rooms.find(group => group.guests.includes(name));
  const ride = rideFor(name, 'rides');
  const afternoon = rideFor(name, 'afterLunchRides');
  const crew = rideFor(name, 'returnRides');
  const pickup = ride?.pickup?.passengers.includes(name) ? ride.pickup : null;
  const vehicle = ride ? ride.driver + '車' : '待確認';
  const returnRide = crew ? crew.driver + '車 · ' + (crew.driver === name ? '你是回程司機' : '司機 ' + crew.driver) : '回程安排待確認';
  const changesAtLunch = !!(ride && afternoon && ride.vehicle !== afternoon.vehicle);
  const changed = !!(afternoon && crew && (afternoon.vehicle !== crew.vehicle || afternoon.driver !== crew.driver));
  const afterLunch = afternoon ? afternoon.driver + '車' : '待確認';
  const station = crew?.dropoff;
  let returnNote = '';
  if (crew?.earlyReturn) returnNote = earlyReturnNote(crew);
  if (station) {
    const stop = trip.places[station.place].name;
    if (station.passengers.includes(name)) returnNote = '於' + stop + '下車。';
    else if (crew.driver === name) returnNote = '送' + station.passengers.join('、') + '至' + stop + '，再繼續返回高雄。';
    else returnNote = '本車先送組員至' + stop + '，再繼續返回高雄。';
    returnNote += '高鐵送站時間待確認。';
  }
  const pickupNav = ride?.driver === name ? ride.pickup?.place : null;
  const pickupStop = trip.places[pickup?.place || pickupNav];
  const meetingKey = pickup?.place || meeting.map;
  const place = pickup ? pickupStop.location : trip.places[meetingKey].name;
  const maps = trip.maps[meetingKey];
  return {
    name, vehicle, vehicleIds: rideStages.map(({key}) => rideFor(name, key)?.vehicle), afterLunch, changesAtLunch, changed,
    lunchCompanions: afternoon ? occupants(afternoon).filter(n => n !== name).join('、') : '待確認',
    directNote: ride?.directTo ? directLunchNote(ride) : '',
    returnDriver: crew?.driver, returnNote, station, pickupNav, pickupStop,
    loanNotes: personalLoanNotes(name), driver: ride?.driver || '待確認', returnRide,
    returnCompanions: crew ? occupants(crew).filter(n => n !== name).join('、') || '無' : null,
    companions: ride ? occupants(ride).filter(n => n !== name).join('、') : '待確認',
    room: room ? room.number + ' ' + room.type : '待確認',
    roommates: room ? room.guests.filter(n => n !== name).join('、') : '待確認',
    stationPickup: pickup, meeting: pickup ? pickupStop.estimate : meeting.time,
    departAt: pickup ? null : departure.time, place, maps,
    pickupPassengers: pickupNav ? ride.pickup.passengers : null
  };
}

function packKey() { return 'packing.' + (selectedPerson || 'guest'); }
const defaults = guide.packing.flatMap(group => group.items);
function readPack() {
  const saved = localRecords.get(packKey());
  const custom = Array.isArray(saved?.custom) ? saved.custom.filter(x => typeof x?.id === 'string' &&
    x.id.startsWith('item-') && typeof x.label === 'string' && x.label.trim().length > 0 && x.label.length <= 80) : [];
  const known = new Set([...defaults.map(x => x[0]), ...custom.map(x => x.id)]);
  const checked = Array.isArray(saved?.checked) ? [...new Set(saved.checked.filter(id => known.has(id)))] : [];
  return {custom, checked};
}
function packingProgress(pack) {
  const total = defaults.length + pack.custom.length;
  return {total, count: pack.checked.length, percent: Math.round(pack.checked.length * 100 / total)};
}
function savePack(pack) {
  localRecords.set(packKey(), pack);
  renderPacking();
}
function toggleItem(id, enabled) {
  const pack = readPack();
  pack.checked = pack.checked.filter(item => item !== id);
  if (enabled) pack.checked.push(id);
  savePack(pack);
}
function renderPacking() {
  const pack = readPack();
  const {total, count, percent} = packingProgress(pack);
  const guest = selectedPerson || '訪客';
  byId('packing-owner').textContent = guest + '的行李' + (localRecords.persistent ? ' · 儲存在這台裝置' : ' · 本次開啟期間有效');
  byId('pack-meter').max = total;
  byId('pack-meter').value = count;
  byId('pack-count').textContent = count + ' / ' + total + ' 件（' + percent + '%）' + (count === total ? '　準備好了，祝你平安出發！' : '');
  const personalProgress = byId('personal-progress');
  if (personalProgress) personalProgress.textContent = '行前準備 ' + count + ' / ' + total + ' 件 · ' + percent + '%';
  updateGiftMission(pack);
  const list = byId('pack-items');
  const groups = [...guide.packing, {title: '自訂物品', items: pack.custom.map(x => [x.id, x.label])}];
  list.replaceChildren();
  for (const group of groups) {
    if (!group.items.length) continue;
    list.append(element('h3', '', group.title));
    if (group.kind === 'registration') {
      const help = element('div', 'packing-registration-note');
      help.append(registrationStatus(), element('p', '', '勾選只記在這台裝置。請另至 LINE 群組記事本完成登記。'));
      list.append(help);
    }
    for (const [id, label] of group.items) {
      const row = element('div', 'packing-row');
      const field = element('label', 'check-row');
      const check = element('input');
      check.type = 'checkbox';
      check.dataset.item = id;
      check.checked = pack.checked.includes(id);
      check.addEventListener('change', () => {
        toggleItem(id, check.checked);
        list.querySelector('[data-item="' + CSS.escape(id) + '"]')?.focus({preventScroll:true});
      });
      const itemLabel = id === 'gift' ? label + '（' + guide.gift.budget + '、' + guide.gift.condition + '）' : label;
      field.append(check, element('span', '', itemLabel));
      row.append(field);
      if (id.startsWith('item-')) {
        const remove = actionButton('刪除', () => {
          const latest = readPack();
          latest.custom = latest.custom.filter(item => item.id !== id);
          latest.checked = latest.checked.filter(key => key !== id);
          savePack(latest);
          byId('item-name').focus();
        });
        remove.setAttribute('aria-label', '刪除' + label);
        row.append(remove);
      }
      list.append(row);
    }
  }
}

function choosePerson(name) {
  selectedPerson = name;
  localRecords.set('selected', name);
  memberSearch.value = '';
  byId('suggestions').replaceChildren();
  byId('person-message').textContent = '';
  renderPerson();
  renderMembers();
  renderPacking();
  document.dispatchEvent(new Event('person-chosen'));
  if (name) maybeRemindGift();
}
function renderPerson() {
  const box = byId('personal-card');
  box.replaceChildren();
  box.hidden = !selectedPerson;
  const info = selectedPerson ? travelCardFor(selectedPerson) : null;
  renderMeeting(info);
  if (!info) return;
  box.append(element('h3', '', info.name + '的旅行卡'));
  const fleet = element('div','personal-fleet');
  fleet.append(icon('car'));
  for (const [mode, text] of [['view','查看車隊位置'],['share','分享我的位置']]) {
    const link = element('a','',text);
    link.href='#fleet';
    link.dataset.mode=mode;
    fleet.append(link);
  }
  box.append(fleet);
  const chat=element('a','wc-entry');
  chat.href='#whispers';
  chat.append(icon('chat'),element('strong','','車隊悄悄話'),element('small','','駕駛請專心開車，聊天交給可愛的乘客們！'));
  box.append(chat);
  const list = element('dl', 'personal-facts');
  const meetingRows = info.stationPickup
    ? [['上車地點', info.place]]
    : [['集合', info.meeting + ' · ' + info.place], ['準時出發', info.departAt]];
  if (info.pickupStop) {
    if (info.pickupNav) meetingRows.push(['接人地點', info.pickupStop.location]);
    meetingRows.push(['預計接人', info.pickupStop.estimate]);
    if (info.pickupPassengers) meetingRows.push(['接送成員', info.pickupPassengers.join('、')]);
    meetingRows.push(['候車提醒', info.pickupStop.note]);
  }
  if (info.directNote) meetingRows.push(['行車安排', info.directNote]);
  const outbound = info.vehicle + ' · ' + (info.driver === info.name ? '你是去程司機' : '司機 ' + info.driver);
  const afternoon = (info.changesAtLunch ? '換至' : '') + info.afterLunch;
  const rows = [...meetingRows, ['去程', outbound], ['同車夥伴', info.companions], ['午餐後', afternoon]];
  if (info.lunchCompanions !== info.companions) rows.push(['同車夥伴', info.lunchCompanions]);
  rows.push(['回程', info.returnRide]);
  if (info.returnCompanions) rows.push(['回程同車', info.returnCompanions]);
  rows.push(['住宿', info.room], ['室友', info.roommates]);
  if (info.returnNote) rows.push(['回程接送', info.returnNote]);
  rows.push(...info.loanNotes);
  if (info.loanNotes.length) rows.push(['交接時間', '時間待確認']);
  const changeMessage = '侯～～～ 別上錯車！去程' + info.vehicle + '，回程' + info.returnDriver + '車。';
  if (info.changesAtLunch) {
    box.append(element('p', 'lunch-route', '午餐後換車：' + info.vehicle + ' → ' + info.afterLunch));
  }
  if (info.changed) box.append(element('p', 'pickup-note', changeMessage));
  for (const [key,value] of rows) {
    const detail = element('dd', '', value);
    if (info.pickupStop && value === info.pickupStop.location) {
      detail.replaceChildren(info.pickupStop.name + ' ', element('span', 'station-exit', info.pickupStop.exit));
    }
    list.append(element('dt', '', key), detail);
  }
  const nav = externalLabel('map-link', '集合地點導航');
  nav.href = info.maps; nav.target = '_blank'; nav.rel = 'noopener noreferrer';
  const progress = element('a', 'plain-action');
  progress.id = 'personal-progress'; progress.href = '#packing';
  const shareText = [document.title + '｜' + info.name + '的旅行資訊', ...meetingRows.map(([key, value]) => key + '：' + value),
    '去程：' + outbound, '午餐後：' + afternoon, '回程：' + info.returnRide, info.changed ? changeMessage : '', info.returnNote, ...info.loanNotes.map(([label, note]) => label + '：' + note), info.loanNotes.length ? '交接時間待確認。' : '', '住宿：' + info.room, info.maps,
    info.pickupNav ? info.pickupStop.name + '接人導航：' + trip.maps[info.pickupNav] : '',
    info.station ? trip.maps[info.station.place] : ''].filter(Boolean).join('\n');
  const actions = element('div', 'actions');
  actions.append(actionButton('複製我的旅行資訊', () => copyText(shareText, box)));
  if (navigator.share) actions.append(actionButton('分享', async () => {
    try { await navigator.share({text: shareText}); }
    catch (error) { if (error.name !== 'AbortError') await copyText(shareText, box); }
  }));
  const manage = element('div', 'actions');
  manage.append(actionButton('切換組員', () => { choosePerson(null); memberSearch.focus(); }),
    actionButton('清除我的記錄', () => {
      if (!confirm('清除這台裝置上你的姓名選擇與個人清單？')) return;
      localRecords.set(packKey(), null);
      choosePerson(null);
      memberSearch.focus();
    }));
  box.append(list, nav);
  if (info.pickupNav) {
    box.append(guideLink(trip.places[info.pickupNav].name + '導航', trip.maps[info.pickupNav]));
  }
  if (info.station) box.append(guideLink('高鐵台中站導航',trip.maps[info.station.place]));
  box.append(progress, actions, manage);
}

function matches(query) {
  return query ? memberNames.filter(name => name.includes(query)) : [];
}
function suggestions(submit = false) {
  const query = memberSearch.value.trim();
  const names = matches(query);
  if (submit && (names.includes(query) || names.length === 1)) {
    choosePerson(names.includes(query) ? query : names[0]);
    return;
  }
  byId('person-message').textContent = !query ? (submit ? '請輸入組員姓名。' : '') :
    !names.length ? '找不到這個名字，試試名單中的其中一個字。' : '選擇你的名字';
  byId('suggestions').replaceChildren(...names.map(name => actionButton(name, () => choosePerson(name))));
}
memberSearch.addEventListener('input', () => suggestions());
byId('person-form').addEventListener('submit', event => { event.preventDefault(); suggestions(true); });
byId('custom-item').addEventListener('submit', event => {
  event.preventDefault();
  const input = byId('item-name');
  const label = input.value.trim();
  if (!label) return;
  const pack = readPack();
  const id = 'item-' + Date.now().toString(36) + '-' + Math.random().toString(36).slice(2,9);
  pack.custom.push({id, label});
  savePack(pack);
  input.value = '';
});
byId('pack-reset').addEventListener('click', () => {
  if (confirm('清除這份清單的勾選及自訂物品？')) savePack({checked: [], custom: []});
});
setupGiftMission();
renderPerson();
renderPacking();
