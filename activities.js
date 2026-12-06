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
  const source = element('a', '', (place.photoLabel || place.name) + ' · ' + place.credit + ' ↗');
  source.href = place.source;
  source.rel = 'noopener noreferrer';
  source.target = '_blank';
  const caption = element('figcaption');
  caption.append(source);
  figure.append(img, caption);
  return figure;
}

function activityDetails(event, day, card) {
  const place = trip.places[event.map];
  if (event.feature === 'surprise') {
    const feature = element('div', 'surprise-insert');
    const stage = element('div', 'scene-holder');
    stage.append(sceneFrom('secret'), element('span', 'comic-bubble', '噓～～～'));
    feature.append(element('span', 'ribbon-label', 'SECRET CHRISTMAS TRIP'), element('h4', '', day.theme),
      stage, element('p', '', '聖誕老人正在偷偷準備第二天的驚喜！'),
      element('strong', '', '精彩行程，敬請期待！'), element('small', 'surprise-stamp', 'COMING SOON'));
    card.append(feature);
  } else if (event.feature === 'bike') {
    const feature = element('div', 'bike-insert');
    const scenic = placePicture(place);
    feature.append(scenic, element('strong', '', '租車地點 · ' + place.name), element('p', '', place.address),
      element('p', '', '集合入口、租車費用及里程待確認。詳細騎乘路線依當日安排。'),
      sceneFrom('bike'), cyclingAdvice());
    card.append(feature);
  } else if (event.meal && place) {
    card.append(placePicture(place));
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

function maybeRemindGift() {
  const timing = giftTiming();
  const dialog = byId('gift-dialog');
  if (!timing?.remind || dialog.open || document.body.classList.contains('at-entry') || document.hidden) return;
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
  document.addEventListener('handbook-open', maybeRemindGift, {once:true});
  document.addEventListener('tripclock', () => updateGiftMission(readPack()));
  const pauseHiddenScenes = () => document.body.classList.toggle('scenes-hidden', document.hidden);
  document.addEventListener('visibilitychange', pauseHiddenScenes);
  pauseHiddenScenes();
}
