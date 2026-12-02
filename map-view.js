'use strict';

window.tripMapView = (() => {
  const colors = ['#205441', '#993b47'];
  const routes = new Map();
  const pins = new Map();
  let map, markers, lines, visibleBounds, activeScope, revision = 0;
  let currentEvent, nextEvent, fittedCenter, fittedZoom;
  const frame = byId('map-frame');
  const canvas = byId('travel-map');

  // 同一地點的連續活動共用一個站號；完整旅程中，同址標記列出兩天的造訪。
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

  function external(text, url, className) {
    const link = element('a', className, text);
    link.href = url;
    link.target = '_blank';
    link.rel = 'noopener noreferrer';
    return link;
  }

  function popup(key, visits) {
    const place = trip.places[key];
    const box = element('div', 'place-popup');
    box.append(element('h3', '', place.name));
    const photo = element('img', 'place-photo');
    photo.alt = place.name;
    photo.width = 230;
    photo.height = 102;
    photo.referrerPolicy = 'no-referrer';
    photo.onerror = () => photo.replaceWith(element('small', '', '照片暫時無法載入，可查看照片來源。'));
    photo.src = place.photo;
    box.append(photo, external('照片來源 · ' + place.credit + ' ↗', place.source, 'photo-credit'));
    for (const stop of visits) {
      const heading = element('strong', 'popup-date', trip.days[stop.dayIndex].label + ' · 第 ' + stop.number + ' 站');
      box.append(heading);
      stop.events.forEach(event => box.append(element('div', '', event.time + '　' + event.title)));
    }
    const params = new URLSearchParams({api: '1', destination: place.coords.join(','), destination_place_id: place.placeId});
    box.append(external('Google Maps 導航 ↗', 'https://www.google.com/maps/dir/?' + params, 'place-nav'));
    return box;
  }

  function pinIcon(pin) {
    const first = pin.visits[0];
    const place = trip.places[first.key];
    const badge = element('span', 'pin-badge day-' + first.dayIndex);
    badge.append(icon(place.icon || first.events[0].icon));
    badge.append(element('b', '', pin.visits.map(stop => stop.number).join('/')));
    if (pin.visits.length > 1) badge.classList.add('shared-pin');
    const includes = event => event && pin.visits.some(stop => stop.events.includes(event));
    if (includes(currentEvent)) badge.classList.add('current-pin');
    if (includes(nextEvent)) badge.classList.add('next-pin');
    return L.divIcon({className: 'trip-pin', html: badge, iconSize: [44, 44], iconAnchor: [22, 38], popupAnchor: [0, -29]});
  }

  function updateProgress(current, next) {
    currentEvent = current;
    nextEvent = next;
    for (const pin of pins.values()) {
      pin.marker.setIcon(pinIcon(pin));
      for (const {button, stop} of pin.buttons) {
        const labels = [];
        if (stop.events.includes(current)) labels.push('目前行程');
        if (stop.events.includes(next)) labels.push('下一站');
        const state = button.querySelector('.waypoint-state');
        state.hidden = !labels.length;
        state.textContent = labels.join('・');
      }
    }
  }

  function fit() {
    if (!map || !visibleBounds?.isValid()) return;
    map.closePopup();
    map.invalidateSize();
    map.fitBounds(visibleBounds, {padding: [32, 38], maxZoom: 15, animate: false});
    fittedCenter = map.getCenter();
    fittedZoom = map.getZoom();
  }

  // Safari 的一般網頁元素可能沒有原生全螢幕 API。
  function fullState() {
    const full = document.fullscreenElement === frame || frame.classList.contains('screen-fill');
    byId('map-full').setAttribute('aria-pressed', String(full));
    byId('map-full').textContent = full ? '退出全螢幕' : '全螢幕';
    document.body.classList.toggle('map-expanded', full);
    requestAnimationFrame(fit);
  }
  async function toggleFull() {
    if (document.fullscreenElement === frame) {
      await document.exitFullscreen();
    } else if (frame.classList.contains('screen-fill')) {
      frame.classList.remove('screen-fill');
      fullState();
    } else {
      try {
        if (!frame.requestFullscreen) throw new Error('fullscreen');
        await frame.requestFullscreen();
      } catch {
        frame.classList.add('screen-fill');
        fullState();
      }
    }
  }

  function init() {
    map = L.map(canvas, {scrollWheelZoom: false, zoomControl: false, minZoom: 4, maxZoom: 19});
    L.control.zoom({zoomInTitle: '放大地圖', zoomOutTitle: '縮小地圖'}).addTo(map);
    const tiles = L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', {
      maxZoom: 19, attribution: '&copy; <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener">OpenStreetMap</a>'
    });
    let tileFailure = false;
    tiles.on('loading', () => { tileFailure = false; });
    tiles.on('tileerror', () => { tileFailure = true; byId('tile-note').hidden = false; });
    tiles.on('load', () => { byId('tile-note').hidden = !tileFailure; });
    tiles.addTo(map);
    lines = L.layerGroup().addTo(map);
    markers = L.layerGroup().addTo(map);
    byId('map-fit').addEventListener('click', fit);
    byId('map-full').addEventListener('click', toggleFull);
    document.addEventListener('fullscreenchange', fullState);
    document.addEventListener('keydown', event => {
      if (event.key === 'Escape' && frame.classList.contains('screen-fill')) toggleFull();
    });
    if ('ResizeObserver' in window) new ResizeObserver(() => map.invalidateSize()).observe(canvas);
  }

  async function roadRoute(stops) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 10000);
    try {
      const points = stops.map(stop => [...trip.places[stop.key].coords].reverse().join(',')).join(';');
      const res = await fetch('https://router.project-osrm.org/route/v1/driving/' + points +
        '?overview=simplified&geometries=geojson&alternatives=false', {signal: controller.signal, credentials: 'omit'});
      if (!res.ok) throw new Error('road status');
      const data = await res.json();
      const road = data.routes?.[0];
      if (data.code !== 'Ok' || data.waypoints?.length !== stops.length || road?.legs?.length !== stops.length - 1 ||
          road.geometry?.type !== 'LineString' || !Array.isArray(road.geometry.coordinates) || road.geometry.coordinates.length < 2 ||
          !road.geometry.coordinates.every(pair => Array.isArray(pair) && pair.length === 2 &&
            Number.isFinite(pair[0]) && Math.abs(pair[0]) <= 180 && Number.isFinite(pair[1]) && Math.abs(pair[1]) <= 90) ||
          !road.legs.every(leg => Number.isFinite(leg.distance) && leg.distance >= 0 && Number.isFinite(leg.duration) && leg.duration >= 0)) {
        throw new Error('road data');
      }
      return road;
    } finally {
      clearTimeout(timer);
    }
  }

  function roadSegment(stops, list, dayIndex, renderId) {
    if (stops.length < 2) return;
    const coords = stops.map(stop => trip.places[stop.key].coords);
    const items = stops.slice(1).map((to, i) => {
      const li = element('li');
      const estimate = element('span', 'leg-stat', '查詢道路中…');
      li.append(element('span', '', trip.places[stops[i].key].name + ' → ' + trip.places[to.key].name), estimate);
      list.append(li);
      return estimate;
    });
    const key = stops.map(stop => stop.key).join('/');
    if (!routes.has(key)) {
      routes.set(key, roadRoute(stops).catch(() => { routes.delete(key); return null; }));
    }
    routes.get(key).then(road => {
      if (renderId !== revision) return;
      const opts = {color: colors[dayIndex], weight: 4, opacity: 0.86, interactive: false};
      if (road) {
        const path = L.geoJSON(road.geometry, {style: opts, interactive: false}).addTo(lines);
        const roadBounds = path.getBounds();
        if (!visibleBounds.contains(roadBounds)) {
          visibleBounds.extend(roadBounds);
          if (map.getZoom() === fittedZoom && map.getCenter().equals(fittedCenter) && !canvas.querySelector('.leaflet-popup')) fit();
        }
        road.legs.forEach((leg, i) => {
          items[i].textContent = (leg.distance / 1000).toFixed(1) + ' 公里 · 約 ' + Math.round(leg.duration / 60) + ' 分';
        });
      } else {
        L.polyline(coords, {...opts, weight: 3, dashArray: '1 9'}).addTo(lines);
        byId('road-note').hidden = false;
        items.forEach(item => { item.textContent = '示意線 · 無法取得車程與距離'; });
        const retry = element('button', 'retry-road', '重新查詢道路');
        retry.type = 'button';
        retry.addEventListener('click', () => show(activeScope));
        list.after(retry);
      }
    });
  }

  function cableSegment(from, list) {
    const cable = trip.ropeway;
    const ends = [trip.places[from.key].coords, cable.terminal];
    L.polyline(ends, {color: colors[from.dayIndex], weight: 4, dashArray: '11 7', interactive: false}).addTo(lines);
    L.circleMarker(cable.terminal, {radius: 6, color: colors[from.dayIndex], fillColor: '#fffaf0', fillOpacity: 1})
      .bindTooltip(cable.name).addTo(markers);
    visibleBounds.extend(cable.terminal);
    const leg = element('li');
    leg.append(element('span', '', '🚠 日月潭站 ⇄ ' + cable.name),
      external('纜車單程 ' + cable.km + ' 公里 · 約 ' + cable.minutes + ' 分 ↗', cable.source, 'leg-stat'));
    list.append(leg);
  }

  function dayGuide(dayIndex, stops, guide, renderId) {
    const section = element('section', 'map-day day-' + dayIndex);
    const head = element('h3', '', trip.days[dayIndex].label);
    head.append(element('small', '', '路線與站點'));
    const stopList = element('ol', 'waypoints');
    section.append(head, stopList);
    for (const stop of stops) {
      const place = trip.places[stop.key];
      let pin = pins.get(stop.key);
      if (!pin) {
        pin = {visits: [], buttons: []};
        pins.set(stop.key, pin);
      }
      pin.visits.push(stop);
      visibleBounds.extend(place.coords);
      const item = element('li');
      const button = element('button', 'waypoint-button');
      button.type = 'button';
      button.append(element('b', 'stop-no', String(stop.number)),
        element('span', 'point-time', stop.events.map(event => event.time).join(' / ')),
        element('span', 'point-name', place.name), element('small', 'waypoint-state'));
      button.addEventListener('click', () => {
        map.setView(place.coords, 15, {animate: false});
        pin.marker.openPopup();
        frame.scrollIntoView({block: 'center'});
      });
      item.append(button);
      stopList.append(item);
      pin.buttons.push({button, stop});
    }
    const legs = element('ul', 'road-legs');
    section.append(element('h4', '', '站間交通'), legs);
    let road = [];
    for (const stop of stops) {
      if (stop.events.some(event => event.arrival === 'ropeway') && road.length) {
        roadSegment(road, legs, dayIndex, renderId);
        cableSegment(road[road.length - 1], legs);
        road = [];
        section.append(element('p', 'return-note',
          '纜車虛線連接兩端車站。九族文化村的編號標記為園區定位。若回程搭纜車，從九族文化村站搭回日月潭站，再前往停車處。實際停車位置、回程時間及接駁方式待確認。'));
      }
      road.push(stop);
    }
    roadSegment(road, legs, dayIndex, renderId);
    const unlocated = trip.days[dayIndex].events.filter(event => !event.map && !event.place);
    if (unlocated.length) {
      section.append(element('h4', '', '未指定定位的行程'));
      for (const event of unlocated) section.append(element('p', 'unlocated', event.time + '　' + event.title));
    }
    guide.append(section);
  }

  function show(scope) {
    if (!map) init();
    activeScope = scope;
    const renderId = ++revision;
    byId('road-note').hidden = true;
    pins.clear();
    markers.clearLayers();
    lines.clearLayers();
    visibleBounds = L.latLngBounds([]);
    const guide = byId('map-guide');
    const legend = element('div', 'route-legend');
    for (const [style, label] of [['road', '實線 道路'], ['cable', '虛線 纜車'], ['example', '點線 示意']]) {
      const entry = element('span', '', label);
      entry.prepend(element('i', style));
      legend.append(entry);
    }
    guide.replaceChildren(legend, element('p', 'estimate-note', '車程與里程由 OSRM 依道路估算，未計即時路況。'));
    trip.days.forEach((day, i) => {
      if (scope === 'all' || scope === i) dayGuide(i, dayStops(i), guide, renderId);
    });
    for (const [key, pin] of pins) {
      const place = trip.places[key];
      const title = pin.visits.map(s => '第 ' + (s.dayIndex + 1) + ' 天第 ' + s.number + ' 站').join('、') + ' ' + place.name;
      pin.marker = L.marker(place.coords, {icon: pinIcon(pin), title, alt: title, riseOnHover: true})
        .bindPopup(() => popup(key, pin.visits), {maxWidth: 248, minWidth: 175, autoPanPadding: [12, 12], maxHeight: Math.max(160, canvas.clientHeight - 92)})
        .addTo(markers);
    }
    updateProgress(currentEvent, nextEvent);
    fit();
  }

  return {show, updateProgress, get ready() { return !!map; }};
})();
