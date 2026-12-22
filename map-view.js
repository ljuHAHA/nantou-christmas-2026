'use strict';

window.tripMapView = (() => {
  const palette = getComputedStyle(document.documentElement);
  const colors = ['--pine', '--berry'].map(token => palette.getPropertyValue(token).trim());
  const pins = new Map();
  let map, markers, lines, visibleBounds, activeScope, revision = 0;
  let currentEvent, nextEvent, fittedCenter, fittedZoom;
  const frame = byId('map-frame');
  const canvas = byId('travel-map');

  function external(text, url, className) {
    const link = externalLabel(className, text);
    link.href = url;
    link.target = '_blank';
    link.rel = 'noopener noreferrer';
    return link;
  }

  function popup(key, visits) {
    const place = trip.places[key];
    const box = element('div', 'place-popup');
    box.append(element('h3', '', place.name));
    if (place.photo) {
      const photo = element('img', 'place-photo');
      photo.alt = place.photoLabel || place.name;
      photo.referrerPolicy = 'no-referrer';
      photo.onerror = () => photo.remove();
      photo.src = place.photo;
      box.append(photo);
      if (place.source) box.append(external('照片來源 · ' + place.credit, place.source, 'photo-credit'));
      else box.append(element('small','',place.photoLabel));
    }
    for (const stop of visits) {
      const heading = element('strong', 'popup-date', trip.days[stop.dayIndex].label + ' · 第 ' + stop.number + ' 站');
      box.append(heading);
      if (stop.returnVisit) box.append(element('div', '', scheduleLabel(stop.events[0]) + '返回' + place.name));
      stop.events.forEach(event => box.append(element('div', '', scheduleLabel(event) + '　' + event.title)));
      const first = stop.events[0];
      if (place.address || first.detail) box.append(element('small', '', place.address || first.detail));
      if (key === 'lunch') box.append(element('p', 'lunch-route', lunchChangeNote()));
      if (first.minimum) box.append(element('strong', 'meal-minimum', minimumLabel(first)));
      if (place.description) box.append(element('p', '', place.description));
      if (validAmount(first.stayMinutes)) box.append(element('p', '', '預估停留 ' + formatDuration(first.stayMinutes)));
      else if (stop.events.length > 1 && stop.events.every(event => event.time)) {
        const day = trip.days[stop.dayIndex];
        const last = stop.events[stop.events.length - 1];
        box.append(element('p', '', '同址活動間隔 ' + formatDuration((eventTime(day, last) - eventTime(day, first)) / 60000)));
      }
      const arrival = element('div', 'popup-arrival', '車程待確認');
      box.append(arrival);
      arrivalText(trip.days[stop.dayIndex], first).then(text => { arrival.textContent = '抵達交通 · ' + text; });
    }
    box.append(external('Google Maps 導航', trip.maps[key], 'place-nav'));
    return box;
  }

  function pinIcon(pin) {
    const first = pin.visits[0];
    const place = trip.places[first.key];
    const badge = element('span', 'pin-badge day-' + first.dayIndex);
    badge.append(icon(place.icon || first.events[0].icon));
    badge.append(element('b', '', pin.visits.map(stop => stop.number).join('/')));
    if (pin.visits.some(stop => stop.dayIndex !== first.dayIndex)) badge.classList.add('shared-pin');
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

  function roadSegment(stops, list, dayIndex, renderId, updateSummary, branch = false) {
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
      const opts = {dashArray: branch ? '8 6' : undefined, color: colors[dayIndex], weight: 4, opacity: 0.86, interactive: false};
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
        items.at(-1).parentElement.append(retry);
      }
      updateSummary(road?.legs || []);
    });
  }

  function referenceMarker(key, symbol, title, note) {
    const place = trip.places[key];
    const badge = element('span','aux-pin');
    badge.append(icon(symbol));
    const graphic = L.divIcon({className:'trip-pin',html:badge,iconSize:[32,32],iconAnchor:[16,16]});
    const content = element('div','place-popup');
    content.append(element('h3','',title),element('p','',note));
    if (symbol === 'train' && place.exit) content.append(pickupDetails(place));
    content.append(guideLink('開啟導航',trip.maps[key]));
    L.marker(place.coords,{icon:graphic,title,alt:title}).bindPopup(content).addTo(markers);
    visibleBounds.extend(place.coords);
  }

  function stationBranches(section, stops, day, renderId) {
    const outbound = day === 0;
    for (const [key, rides] of stationGroups(day)) {
      const station = trip.places[key].name;
      const title = station + (outbound ? '接人' : '送站');
      const notes = rides.map(ride => outbound ? pickupLabel(ride) :
        ride.driver + '車送' + ride.dropoff.passengers.join('、'));
      referenceMarker(key, 'train', title, notes.join('；') + (outbound ? '。' : '。接送時間待確認。'));
      const card = element('section', 'station-card');
      card.append(element('h4', '', title), ...notes.map(note => element('p', '', note)));
      if (outbound) card.append(pickupDetails(trip.places[key]));
      card.append(element('small', '', outbound ? '僅適用以上車輛。車站標記供參考，虛線路段另計。' :
        '僅適用以上車輛。接送時間待確認，虛線路段另計。'));
      const list = element('ul', 'road-legs');
      card.append(list);
      const via = {key};
      const branch = outbound ? [stops[0], via, stops[1]] : [stops.at(-1), via];
      roadSegment(branch, list, day, renderId, () => {}, true);
      const loan = memberAssignments.vehicleLoan;
      const returningLoan = !outbound && rides.find(ride => ride.vehicle === loan.id);
      if (returningLoan) {
        const place = trip.places[loan.exchangePlace];
        const otherCars = rides.filter(ride => ride !== returningLoan);
        if (otherCars.length) card.append(element('p', '', otherCars.map(ride => ride.driver + '車').join('、') + '送站後繼續返回高雄。'));
        card.append(element('p', '', returningLoan.driver + '車送站後開至' + place.name + '，交給' + loan.returner + '。'));
        const handoffLeg = element('ul', 'road-legs');
        card.append(handoffLeg);
        roadSegment([via, {key: loan.exchangePlace}], handoffLeg, day, renderId, () => {}, true);
        if (!pins.has(loan.exchangePlace)) referenceMarker(loan.exchangePlace, 'key', '還車交接 · ' + place.name, '車輛交接時間待確認。');
      }
      card.append(guideLink(station + '導航', trip.maps[key]));
      section.append(card);
    }
    if (outbound) {
      for (const car of memberAssignments.rides.filter(ride => ride.directTo)) {
        section.append(element('p', 'direct-route', directLunchNote(car)));
      }
      section.append(element('p', 'lunch-route', lunchChangeNote()));
    } else {
      for (const car of memberAssignments.returnRides.filter(ride => ride.earlyReturn)) {
        section.append(element('p', 'return-note', earlyReturnNote(car)));
      }
    }
  }

  function dayGuide(dayIndex, stops, guide, renderId) {
    const section = element('section', 'map-day day-' + dayIndex);
    const head = element('h3', '', trip.days[dayIndex].label);
    head.append(element('small', '', trip.days[dayIndex].theme));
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
        element('span', 'point-time', stop.events.map(event => {
          if (event === meeting) return scheduleLabel(event) + ' 集合';
          if (event === departure) return scheduleLabel(event) + ' 出發';
          return scheduleLabel(event);
        }).join(' / ')),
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
    const expected = plan.filter(part => part.mode === 'road').reduce((n, part) => n + part.stops.length - 1, 0);
    const updateSummary = (results = []) => {
      totals.push(...results.filter(leg => validAmount(leg?.distance) && validAmount(leg?.duration)));
      const metres = totals.reduce((sum, leg) => sum + leg.distance, 0);
      const seconds = totals.reduce((sum, leg) => sum + leg.duration, 0);
      const count = totals.length;
      summary.replaceChildren(element('h4', '', '每日交通摘要'), element('p', '', '已確認汽車路段 ' + expected + ' 段'), element('p', '', '已納入 ' + count + ' 段 · 總移動距離 ' + formatDistance(count ? metres : null)),
        element('p', '', '汽車 ' + totals.length + ' 段 · ' + formatDuration(totals.length ? seconds / 60 : null)));
      if (totals.length < expected || trip.days[dayIndex].events.some(event => !event.map && !event.place)) {
        summary.append(element('small', '', '部分路段尚未納入，僅加總已有距離與時間的移動。'));
      }
      summary.append(element('small', '', '以上為預估交通資訊，實際車程依當日路況為準。'));
    };
    updateSummary();
    for (const part of plan) {
      roadSegment(part.stops, legs, dayIndex, renderId, updateSummary);
    }
    section.append(summary);
    section.append(element('p', 'return-note', trip.days[dayIndex].transportNote));
    const unlocated = trip.days[dayIndex].events.filter(event => !event.map && !event.place && !event.nav);
    if (unlocated.length) {
      section.append(element('h4', '', '未指定定位的行程'));
      for (const event of unlocated) {
        const row = element('p', 'unlocated', scheduleLabel(event) + '　' + event.title);
        row.prepend(icon(event.icon === 'bus' ? 'return' : event.icon));
        section.append(row);
      }
    }
    for (const stop of stops) {
      const parking = trip.parking[stop.key];
      if (parking && parking.map !== stop.key) {
        referenceMarker(parking.map, 'parking', parking.label + '・參考停車場', trip.places[parking.map].name + ' · ' + parking.rate);
      }
    }
    stationBranches(section, stops, dayIndex, renderId);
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
    const styles = [['road', '實線 道路'], ['example', '點線 示意']];
    styles.push(['branch', '虛線 個別接送與交接']);
    for (const [style, label] of styles) {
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
