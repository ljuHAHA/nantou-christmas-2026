'use strict';

function sceneFrom(name) {
  return document.getElementById(name + '-scene').content.cloneNode(true);
}

function cyclingAdvice() {
  const details = element('details', 'activity-advice');
  details.append(element('summary', '', '騎乘注意事項'));
  const list = element('ul');
  list.append(...guide.cyclingTips.map(text => element('li', '', text)));
  details.append(list);
  return details;
}

function placePicture(place) {
  const figure = element('figure', 'activity-picture');
  const img = element('img');
  img.alt = place.photoLabel || place.name;
  img.width = 800;
  img.height = 420;
  img.loading = 'lazy';
  img.referrerPolicy = 'no-referrer';
  img.onerror = () => img.remove();
  img.src = place.photo;
  const source = externalLabel('', (place.photoLabel || place.name) + ' · ' + place.credit);
  source.href = place.source;
  source.rel = 'noopener noreferrer';
  source.target = '_blank';
  const caption = element('figcaption');
  caption.append(source);
  figure.append(img, caption);
  return figure;
}

function giftRuleList() {
  const {budget, condition, theme} = guide.gift;
  const list = element('ul', 'gift-rules');
  const price = element('li');
  price.append('禮物金額：', element('strong', 'gift-budget', budget), '。');
  list.append(price, element('li', '', '須為' + condition + '。'), element('li', '', theme));
  return list;
}

function activityDetails(event, day, card) {
  const place = trip.places[event.map];
  if (event.feature === 'craft') {
    const detail = element('div', 'craft-detail');
    detail.append(enlargeable(place.photoLabel, place.photo, 754, 798),
      element('p','craft-quote','胖胖的、瘦瘦的、歪歪的，'),
      element('p','craft-quote','只要自己生的都很可愛！'),
      sceneFrom('wood'), guideLink('觀看手作影片',trip.courseVideo),guideLink('手作教室導航',trip.maps.craft));
    card.append(detail);
  } else if (event.feature === 'bike') {
    const feature = element('div', 'bike-insert');
    const note = element('aside', 'bike-pack-note');
    const heading = element('h4', '', '騎車小提醒');
    heading.prepend(icon('bike'));
    note.append(heading, element('strong', '', '記得準備一個小背包唷！'),
      element('p', '', '輕裝出發，方便攜帶水壺、手機及個人用品。'));
    card.classList.add('cycling-card');
    feature.append(placePicture(place), element('strong', '', '從' + place.name + '出發環湖'),
      element('p', '', place.address + ' · 租車點設有停車場。'), sceneFrom('bike'), note, rentalGuide(), cyclingAdvice());
    card.append(feature);
  } else if (event.icon === 'gift') {
    const agreement = guideFold('交換禮物小約定');
    agreement.append(giftRuleList());
    card.append(agreement);
  } else if (trip.menus[event.map] && place) {
    if (event.meal && place.photo) card.append(placePicture(place));
    const menu = element('div', 'dinner-menu');
    if (event.map === 'pear') menu.append(element('p', '', '時間靠近會請大家先點餐唷！'));
    menu.append(menuTrigger(event.map, event.map === 'lunch' ? '查看菜單' : '查看電子菜單'));
    if (event.map === 'pear') {
      const official = guideLink('梨子咖啡官方網站', trip.menus.pear.website);
      official.prepend(icon('globe'));
      const parking = trip.parking.pear;
      const navigation = element('div', 'dinner-navigation');
      navigation.append(guideLink('餐廳導航', trip.maps.pear), guideLink('停車場導航', trip.maps[parking.map]));
      menu.append(official, navigation, element('small', 'parking-rate', '停車 ' + parking.rate + '。' + parking.note));
    }
    card.append(menu);
  }
  const task = guide.registration.tasks.find(item => item.place === event.map);
  if (task && event.feature !== 'bike') card.append(element('p', 'registration-caption', task.reminder));
  if (trip.parking[event.map] && event.map !== 'pear') card.append(parkingInfo(event.map));
  if (event.icon === 'return') {
    const copy = card.querySelector('.stop-copy');
    for (const ride of memberAssignments.returnRides) {
      if (ride.dropoff) {
        const station = trip.places[ride.dropoff.place].name;
        copy.append(element('small', 'stop-detail', ride.driver + '車先送組員至' + station + '，再繼續返回高雄。'));
      }
      if (ride.earlyReturn) copy.append(element('small', 'stop-detail', ride.driver + '車另行提前返程，時間依個別安排。'));
    }
  }
}

const giftStages = {
  find: '開始尋找你的神秘禮物吧！', think: '想好要送什麼禮物了嗎？',
  wrap: '交換禮物快到啦！準備好了嗎？', soon: '侯～～～ 禮物還沒準備好嗎？',
  today: '出門前最後確認！你的神秘禮物有帶嗎？', quiet: ''
};

function updateGiftMission(pack) {
  const tasks = guide.gift.tasks;
  const count = tasks.filter(([id]) => pack.checked.includes(id)).length;
  const percent = Math.round(count * 100 / tasks.length);
  const done = count === tasks.length;
  const card = byId('christmas');
  const timing = giftTiming();
  card.classList.toggle('mission-complete', done);
  byId('gift-question').textContent = timing?.stage === 'quiet' ? '聖誕交換禮物之夜' : '你的交換禮物準備好了嗎？';
  card.dataset.stage = done ? 'ready' : timing?.stage || 'quiet';
  byId('gift-season').textContent = done ? '太棒啦！你的神秘禮物準備完成！' : giftStages[card.dataset.stage];
  byId('gift-percent').textContent = percent + '%';
  byId('gift-count').textContent = count + '/' + tasks.length + ' 項已完成';
  byId('gift-meter').max = tasks.length;
  byId('gift-meter').value = count;
  byId('mission-message').textContent = done ? '神秘禮物任務完成！太棒啦！記得把你的神秘禮物帶來唷！' :
    '噓～～～ 這是你跟聖誕老人之間的秘密。';
  for (const check of byId('gift-tasks').querySelectorAll('input')) check.checked = pack.checked.includes(check.value);
}

// The handbook opens once per document, after either a new or a remembered PIN.
function showArrivalReminder() {
  const dialog = byId('gathering-dialog');
  const info = selectedPerson && travelCardFor(selectedPerson);
  const station = info?.stationPickup && info.pickupStop;
  const cutoff = station ? eventTime(firstDay, station) : departureTime;
  if (Date.now() >= cutoff || typeof dialog.showModal !== 'function') {
    maybeRemindGift();
    return;
  }

  byId('gather-date').textContent = firstDay.label;
  if (station) {
    byId('gather-site').textContent = info.place;
    dialog.querySelector('.gather-times').remove();
    dialog.classList.add('station-reminder');
    dialog.querySelector('.gather-station-sign text').textContent = station.exit.split('－')[0];
    const note = byId('gather-pickup');
    note.hidden = false;
    note.append(element('strong', '', station.estimate + '來接你囉！'),
      element('span', '', info.name + '，由' + info.driver + '接送'));
    byId('gather-nudge').textContent = '侯～～～不要跑錯出口喔！';
    byId('gather-ok').textContent = '我知道啦！';
  } else {
    byId('gather-site').textContent = '集合地點：' + trip.places[meeting.map].name;
    setMeetingTimes('gather-meet', 'gather-depart');
  }
  const [hours, minutes] = (station || meeting).time.split(':').map(Number);
  dialog.querySelector('.alarm-short')?.setAttribute('transform', 'rotate(' + (hours * 30 + minutes / 2) + ' -5 79)');
  dialog.querySelector('.alarm-long')?.setAttribute('transform', 'rotate(' + (minutes * 6) + ' -5 79)');

  let celebration;
  const close = () => dialog.close();
  const expire = () => {
    if (dialog.open && Date.now() >= cutoff) dialog.close('departed');
  };
  byId('gather-close').addEventListener('click', close);
  byId('gather-ok').addEventListener('click', () => {
    if (celebration) return;
    if (matchMedia('(prefers-reduced-motion: reduce)').matches || document.body.classList.contains('scenes-paused')) {
      close();
      return;
    }
    dialog.classList.add('celebrating');
    celebration = setTimeout(close, 480);
  });
  dialog.addEventListener('close', () => {
    clearTimeout(celebration);
    document.removeEventListener('tripclock', expire);
    window.removeEventListener('pageshow', expire);
    if (dialog.returnValue !== 'departed') maybeRemindGift();
  }, {once:true});
  document.addEventListener('tripclock', expire);
  window.addEventListener('pageshow', expire);
  dialog.showModal();
}

function maybeRemindGift() {
  const timing = giftTiming();
  const dialog = byId('gift-dialog');
  if (byId('whispers')?.open || byId('fleet-dialog')?.open || !timing?.remind || byId('gathering-dialog').open || dialog.open || document.body.classList.contains('at-entry') || document.hidden) return;
  if (guide.gift.tasks.every(([id]) => readPack().checked.includes(id))) return;
  const key = 'reminder.' + packKey();
  if (localRecords.get(key) === timing.today || typeof dialog.showModal !== 'function') return;
  dialog.returnValue = '';
  dialog.showModal();
  localRecords.set(key, timing.today);
}

function setupGiftMission() {
  for (const host of document.querySelectorAll('[data-secret-scene]')) host.prepend(sceneFrom('secret'));
  for (const [id, label] of guide.gift.tasks) {
    const row = element('label', 'check-row');
    const check = element('input');
    check.type = 'checkbox';
    check.id = id === 'gift' ? 'gift-ready' : id;
    check.value = id;
    check.addEventListener('change', () => toggleItem(id, check.checked));
    row.append(check, element('span', '', label));
    byId('gift-tasks').append(row);
  }
  byId('gift-dialog').addEventListener('close', event => {
    if (event.target.returnValue !== 'mission') return;
    const mission = byId('gift-mission');
    mission.open = true;
    mission.scrollIntoView({block: 'center'});
    mission.querySelector('summary').focus({preventScroll:true});
  });
  document.addEventListener('handbook-open', showArrivalReminder, {once:true});
  document.addEventListener('tripclock', () => updateGiftMission(readPack()));
  const pauseHiddenScenes = () => document.body.classList.toggle('scenes-hidden', document.hidden);
  document.addEventListener('visibilitychange', pauseHiddenScenes);
  pauseHiddenScenes();
}
