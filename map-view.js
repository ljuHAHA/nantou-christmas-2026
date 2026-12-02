'use strict';

window.tripMapView = (() => {
  const colors = ['#205441', '#993b47'];
  const pins = new Map();
  let map, markers, lines, visibleBounds, activeScope, revision = 0;
  let currentEvent, nextEvent, fittedCenter, fittedZoom;
  const frame = byId('map-frame');
  const canvas = byId('travel-map');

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
      const first = stop.events[0];
      if (first.detail) box.append(element('small', '', first.detail));
      if (place.description) box.append(element('p', '', place.description));
      if (validAmount(first.stayMinutes)) box.append(element('p', '', '預估停留 ' + formatDuration(first.stayMinutes)));
      else if (stop.events.length > 1) {
        const day = trip.days[stop.dayIndex];
        const last = stop.events[stop.events.length - 1];
        box.append(element('p', '', '同址活動間隔 ' + formatDuration((eventTime(day, last) - eventTime(day, first)) / 60000)));
      }
      const arrival = element('div', 'popup-arrival', '車程待確認');
      box.append(arrival);
      arrivalText(trip.days[stop.dayIndex], first).then(text => { arrival.textContent = '抵達交通 · ' + text; });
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
    byId('tile-retry').addEventListener('click', () => tiles.redraw());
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

  function roadSegment(stops, list, dayIndex, renderId, updateSummary) {
    if (stops.length < 2) return;
    const coords = stops.map(stop => trip.places[stop.key].coords);
    const items = stops.slice(1).map((to, i) => {
      const li = element('li');
      const estimate = element('span', 'leg-stat', '查詢道路中…');
      estimate.prepend(icon('car'));
      li.append(element('span', 'leg-name', trip.places[stops[i].key].name + ' → ' + trip.places[to.key].name), estimate);
      list.append(li);
      return estimate;
    });
    getRoad(stops).then(road => {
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
          items[i].replaceChildren(icon('car'), document.createTextNode(legText(leg)));
        });
      } else {
        L.polyline(coords, {...opts, weight: 3, dashArray: '1 9'}).addTo(lines);
        byId('road-note').hidden = false;
        items.forEach(item => { item.replaceChildren(icon('car'), document.createTextNode(legText(null) + '（示意線）')); });
        const retry = element('button', 'retry-road', '重新查詢道路');
        retry.type = 'button';
        retry.addEventListener('click', () => { clearFailedRoad(stops); show(activeScope); });
        list.after(retry);
      }
      updateSummary(road?.legs || []);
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
    const stat = external(formatDistance(cable.km * 1000, 3) + '｜' + formatDuration(cable.minutes) + ' ↗', cable.source, 'leg-stat');
    stat.prepend(icon('cable'));
    leg.append(element('span', 'leg-name', '日月潭站 → ' + cable.name), stat);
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
    const summary = element('div', 'transport-summary');
    const totals = [];
    const plan = travelSections(stops);
    const cables = plan.filter(part => part.mode === 'ropeway');
    const expected = plan.filter(part => part.mode === 'road').reduce((n, part) => n + part.stops.length - 1, 0);
    const updateSummary = (results = []) => {
      totals.push(...results.filter(leg => validAmount(leg?.distance) && validAmount(leg?.duration)));
      const metres = totals.reduce((sum, leg) => sum + leg.distance, 0) + cables.length * trip.ropeway.km * 1000;
      const seconds = totals.reduce((sum, leg) => sum + leg.duration, 0);
      const count = totals.length + cables.length;
      summary.replaceChildren(element('h4', '', '每日交通摘要'), element('p', '', '已納入 ' + count + ' 段 · 總移動距離 ' + formatDistance(count ? metres : null)),
        element('p', '', '汽車 ' + totals.length + ' 段 · ' + formatDuration(totals.length ? seconds / 60 : null)));
      if (cables.length) summary.append(element('p', '', '纜車去程 · ' + formatDistance(trip.ropeway.km * 1000, 3) + '｜' + formatDuration(trip.ropeway.minutes)));
      if (totals.length < expected || trip.days[dayIndex].events.some(event => !event.map && !event.place)) {
        summary.append(element('small', '', '部分路段尚未納入，僅加總已有距離與時間的移動。'));
      }
      summary.append(element('small', '', '以上為預估交通資訊，實際車程依當日路況為準。'));
    };
    updateSummary();
    for (const part of plan) {
      if (part.mode === 'road') roadSegment(part.stops, legs, dayIndex, renderId, updateSummary);
      else cableSegment(part.stops[0], legs);
    }
    section.append(summary);
    if (cables.length) section.append(element('p', 'return-note',
      '纜車虛線連接兩端車站。若回程搭纜車，從九族文化村站搭回日月潭站，再前往停車處。停車位置、回程時間及接駁方式待確認。'));
    const unlocated = trip.days[dayIndex].events.filter(event => !event.map && !event.place);
    if (unlocated.length) {
      section.append(element('h4', '', '未指定定位的行程'));
      for (const event of unlocated) {
        const row = element('p', 'unlocated', event.time + '　' + event.title);
        row.prepend(icon(event.icon === 'bus' ? 'return' : event.icon));
        section.append(row);
      }
    }
    if (section.querySelector('.return-note')) section.querySelector('.return-note').prepend(icon('parking'));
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

  function focusEvent(event) {
    const key = event.map || event.place;
    const pin = pins.get(key);
    if (!pin) return;
    map.setView(trip.places[key].coords, 15, {animate: false});
    pin.marker.openPopup();
  }

  return {show, updateProgress, focusEvent, get ready() { return !!map; }};
})();
