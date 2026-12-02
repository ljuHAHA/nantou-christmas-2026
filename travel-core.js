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
function eventTime(day, event) {
  return Date.parse(day.date + 'T' + event.time + ':00+08:00');
}
function scheduledProgress(date = new Date()) {
  const local = localTime(date);
  const day = trip.days.find(d => d.date === local.date);
  const first = trip.days[0];
  const last = trip.days[trip.days.length - 1];
  const start = eventTime(first, first.events[0]);
  const end = trip.endAt ? Date.parse(trip.endAt) : Date.parse(last.date + 'T00:00:00+08:00') + 86400000;
  const phase = date < start ? 'before' : date >= end ? 'after' : 'during';
  const events = phase === 'during' ? day?.events || [] : [];
  let nextDay = day;
  let next = events.find(e => e.time > local.time);
  if (!next && phase === 'during') {
    nextDay = trip.days.find(d => d.date > local.date);
    next = nextDay?.events[0];
  }
  return {phase, start, day, current: events.filter(e => e.time <= local.time).pop(), next, nextDay, local};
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
  for (const event of trip.days[dayIndex].events) {
    const key = event.map || event.place;
    if (!key) continue;
    let stop = stops[stops.length - 1];
    if (!stop || key !== stop.key) {
      stop = {key, dayIndex, number: stops.length + 1, events: []};
      stops.push(stop);
    }
    stop.events.push(event);
  }
  return stops;
}


function travelSections(stops) {
  const parts = [];
  let road = [];
  for (const stop of stops) {
    if (road.length && stop.events.some(event => event.arrival === 'ropeway')) {
      if (road.length > 1) parts.push({mode: 'road', stops: road});
      parts.push({mode: 'ropeway', stops: [road[road.length - 1], stop]});
      road = [];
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
    if (part.mode === 'ropeway') return '纜車 · ' + formatDuration(trip.ropeway.minutes);
    const road = await getRoad(part.stops);
    return '汽車 · ' + legText(road?.legs[i - 1]);
  }
  if (stops.some(stop => stop.events.slice(1).includes(event))) return '同一地點';
  return '車程待確認';
}
