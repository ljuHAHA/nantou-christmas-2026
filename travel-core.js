'use strict';

function validAmount(value) {
  return Number.isFinite(value) && value >= 0;
}

// Public input is minutes. OSRM seconds are converted only at the presentation boundary.
function formatDuration(minutes) {
  if (!validAmount(minutes)) return '車程待確認';
  const total = Math.round(minutes);
  if (total < 60) return '約 ' + total + ' 分鐘';
  const remainder = total % 60;
  return '約 ' + Math.floor(total / 60) + ' 小時' + (remainder ? ' ' + remainder + ' 分' : '');
}

function formatDistance(metres, digits = 1) {
  return validAmount(metres) ? (metres / 1000).toFixed(digits) + ' 公里' : '距離待確認';
}

function legText(leg) {
  return formatDistance(leg?.distance) + '｜' + formatDuration(validAmount(leg?.duration) ? leg.duration / 60 : null);
}

const clock = new Intl.DateTimeFormat('sv-SE', {timeZone: 'Asia/Taipei', year: 'numeric',
  month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hourCycle: 'h23'});
function localTime(date = new Date()) {
  const parts = Object.fromEntries(clock.formatToParts(date).map(part => [part.type, part.value]));
  return {date: [parts.year, parts.month, parts.day].join('-'), time: parts.hour + ':' + parts.minute};
}
function scheduleLabel(event) {
  return (event.time || event.period) + (event.until ? '－' + event.until : '') + (event.tentative ? '（暫定）' : '');
}
function venueLabel(event) {
  return event.showVenue ? '活動地點：' + trip.places[event.map].name : '';
}
function minimumLabel(event) { return '每人低消 NT$' + event.minimum; }
function eventTime(day, event) {
  return event.time ? Date.parse(day.date + 'T' + event.time + ':00+08:00') : null;
}
const firstDay = trip.days[0];
const meeting = firstDay.events.find(event => event.kind === 'meeting');
const departure = firstDay.events.find(event => event.kind === 'departure');
const departureTime = eventTime(firstDay, departure);

function scheduledProgress(date = new Date()) {
  const local = localTime(date);
  const day = trip.days.find(d => d.date === local.date);
  const last = trip.days[trip.days.length - 1];
  const start = departureTime;
  const end = trip.endAt ? Date.parse(trip.endAt) : Date.parse(last.date + 'T00:00:00+08:00') + 86400000;
  const phase = date < start ? 'before' : date >= end ? 'after' : 'during';
  // 集合期間已開始顯示目前行程，但倒數仍指向準時出發的那一刻。
  const gathering = date >= eventTime(firstDay, meeting) && date < start;
  const events = gathering || phase === 'during' ? day?.events || [] : [];
  const anchor = events.reduce((lastIndex, event, i) => event.time && event.time <= local.time ? i : lastIndex, -1);
  const current = events[anchor];
  const next = events[anchor + 1];
  return {phase, gathering, start, day, current, next, nextDay: day, local, anchor};

}

async function fetchJSON(url, timeout = 10000) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeout);
  try {
    const response = await fetch(url, {signal: controller.signal, credentials: 'omit'});
    if (!response.ok) throw new Error('HTTP ' + response.status);
    return await response.json();
  } finally { clearTimeout(timer); }
}

// 同址的連續活動共用站號，保留各筆活動及時間。
function dayStops(dayIndex) {
  const stops = [];
  let gap = false;
  for (const event of trip.days[dayIndex].events) {
    const key = event.map || event.place;
    if (!key) { if (!event.transit) gap = true; continue; }
    let stop = stops[stops.length - 1];
    if (!stop || gap || key !== stop.key) {
      stop = {key, dayIndex, number: stops.length + 1, gapBefore: gap, returnVisit: stops.some(previous => previous.key === key), events: []};
      stops.push(stop);
    }
    stop.events.push(event);
    gap = false;
  }
  return stops;
}


function travelSections(stops) {
  const parts = [];
  let road = [];
  for (const stop of stops) {
    if (stop.gapBefore) {
      if (road.length > 1) parts.push({mode: 'road', stops: road});
      road = [];
    } else if (stop.returnVisit && road.length > 1) {
      // Split at departure so a return has its own directional estimate and retry.
      parts.push({mode: 'road', stops: road});
      road = road.slice(-1);
    }
    road.push(stop);
  }
  if (road.length > 1) parts.push({mode: 'road', stops: road});
  return parts;
}

const roadRequests = new Map();
let nextRequestTime = 0;
function clearFailedRoad(stops) {
  const key = stops.map(s => s.key).join('/');
  if (roadRequests.get(key)?.failed) roadRequests.delete(key);
}
function getRoad(stops) {
  const key = stops.map(s => s.key).join('/');
  if (roadRequests.has(key)) return roadRequests.get(key).promise;
  const entry = {failed: false};
  const wait = Math.max(0, nextRequestTime - Date.now());
  nextRequestTime = Date.now() + wait + 1100;
  entry.promise = (async () => {
    if (wait) await new Promise(resolve => setTimeout(resolve, wait));
    const points = stops.map(s => [...trip.places[s.key].coords].reverse().join(',')).join(';');
    const data = await fetchJSON('https://router.project-osrm.org/route/v1/driving/' + points + '?overview=simplified&geometries=geojson&alternatives=false');
    const road = data.routes?.[0];
    if (data.code !== 'Ok' || !Array.isArray(data.waypoints) || data.waypoints.length !== stops.length ||
        !Array.isArray(road?.legs) || road.legs.length !== stops.length - 1 ||
        road.geometry?.type !== 'LineString' || !Array.isArray(road.geometry.coordinates) || road.geometry.coordinates.length < 2 ||
        !road.geometry.coordinates.every(pair => Array.isArray(pair) && pair.length === 2 &&
          Number.isFinite(pair[0]) && Math.abs(pair[0]) <= 180 && Number.isFinite(pair[1]) && Math.abs(pair[1]) <= 90)) throw new Error('route');
    return road;
  })().catch(() => { entry.failed = true; return null; });
  roadRequests.set(key, entry);
  return entry.promise;
}

async function arrivalText(day, event) {
  const stops = dayStops(trip.days.indexOf(day));
  for (const part of travelSections(stops)) {
    const i = part.stops.findIndex(stop => stop.events[0] === event);
    if (i < 1) continue;
    const road = await getRoad(part.stops);
    return '汽車 · ' + legText(road?.legs[i - 1]);
  }
  if (stops.some(stop => stop.events.slice(1).includes(event))) return '同一地點';
  return '車程待確認';
}

function giftTiming(date = new Date()) {
  const day = trip.days.find(day => day.events.some(event => event.icon === 'gift'));
  if (!day) return null;
  const giftIndex = day.events.findIndex(event => event.icon === 'gift');
  const gift = day.events[giftIndex];
  const local = localTime(date);
  const days = (Date.parse(day.date) - Date.parse(local.date)) / 86400000;
  // A relative event has no known finish. Retire packing prompts once its preceding meal starts.
  const anchor = gift.time || day.events.slice(0, giftIndex).reverse().find(event => event.time)?.time;
  const quiet = days < 0 || (days === 0 && anchor && local.time >= anchor);
  const stage = quiet ? 'quiet' : days >= 14 ? 'find' : days >= 7 ? 'think' : days >= 3 ? 'wrap' : days >= 1 ? 'soon' : 'today';
  return {day, gift, days, stage, today: local.date, remind: days <= 3 && !quiet};
}
