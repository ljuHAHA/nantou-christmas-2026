'use strict';

// The roster always comes from member-data. No map coordinates are inferred for a car.
const fleetClock = new Intl.DateTimeFormat('zh-TW', {timeZone:'Asia/Taipei', hourCycle:'h23',
  hour:'2-digit',minute:'2-digit',second:'2-digit'});
const fleetTime = value => fleetClock.format(new Date(value));
const fleetReports = {ready:'尚未出發',departed:'已出發',going:'前往目的地',pickup:'前往斗六火車站',
  picked:'已接到乘客',arrived:'已抵達',home:'已安全返回高雄'};

function fleetSchedule(now) {
  const {date,time} = localTime(new Date(now));
  const day = date >= trip.days[1].date ? 1 : 0;
  const events = trip.days[day].events;
  const stage = day ? 2 : date === trip.days[0].date && time >= events.find(e => e.map === 'bike').time ? 1 : 0;
  const upcoming = events.find(e => e.time && e.time >= time && e.map);
  const next = date < trip.days[0].date ? 'church' : upcoming?.map || (!day ? 'hotel' : null);
  return {stage,next,time,day};
}

// Defaults only. The host confirms actual participants for each new stop.
function fleetExpected(destination, ride, early) {
  const branch=destination==='douliu'?memberAssignments.rides:destination==='hsr'?memberAssignments.returnRides:null;
  if(early.includes(ride.vehicle))return false;
  if(branch){
    const assigned=branch.find(r=>r.vehicle===ride.vehicle);
    return (assigned.pickup||assigned.dropoff)?.place===destination;
  }
  return !ride.earlyReturn || !['craft','green','pear'].includes(destination);
}

function fleetDestination(ride, plan, car) {
  if (plan.confirmed)return plan.expected.includes(ride.vehicle)?plan.next:null;
  if (ride.earlyReturn || car.state === 'home') return null;
  if (ride.pickup && !plan.day && plan.next === 'lunch' && !['picked','arrived'].includes(car.state)) return ride.pickup.place;
  if (ride.dropoff && plan.day && !plan.next && car.state !== 'arrived') return ride.dropoff.place;
  return plan.next;
}

function fleetFreshness(car, now) {
  if (!car.fixed_at) return car.stopped ? '已停止分享' : '尚未分享';
  const age = now - Date.parse(car.fixed_at);
  return age > 300000 ? '位置可能已過期' : age > 60000 ? '定位更新暫停' : '位置分享中';
}

function fleetCar(id) {
  const svg = document.createElementNS('http://www.w3.org/2000/svg','svg');
  svg.setAttribute('viewBox','0 0 54 40');
  svg.setAttribute('class','fl-car fl-' + id);
  svg.dataset.vehicle=id;
  svg.setAttribute('aria-hidden','true');
  svg.innerHTML = '<g stroke="#51382a" stroke-width="1.9" stroke-linejoin="round">'+
    '<path fill="#f4bf58" d="M14 5h17v8H14z"/><path d="M22 4q-9-6-6 0m7 0q8-6 6 0M22 6v6" fill="none" stroke="#a83235"/>'+
    '<path fill="currentColor" d="M4 23l6-10q1-2 5-2h16q3 0 5 3l6 7q10 1 9 9l-1 3H4Q0 28 4 23Z"/>'+
    '<path fill="#fff7de" d="M14 15h7v7H9zm11 0h7l5 7H25Z"/><circle cx="46" cy="26" r="2.5" fill="#ffdf99"/>'+
    '<g fill="#584138"><circle cx="13" cy="33" r="5"/><circle cx="39" cy="33" r="5"/></g></g>'+
    '<g fill="#fff1cd"><circle cx="13" cy="33" r="2.3"/><circle cx="39" cy="33" r="2.3"/></g>';
  return svg;
}

class FleetMap {
  constructor() {
    this.markers = new Map();
    this.cards = new Map();
    this.auto = true;
  }

  async load() {
    if (this.map || this.loading) return;
    this.loading = true;
    const hint = byId('fl-map-note');
    try {
      await Promise.all([loadMapAsset('link','./assets/leaflet/leaflet.css?v=1.9.4'),
        loadMapAsset('script','./assets/leaflet/leaflet.js?v=1.9.4')]);
      if (!this.data) return;
      const map = this.map = L.map('fl-map',{scrollWheelZoom:false,zoomControl:true,attributionControl:true});
      // Leaflet creates marker DOM only after its first view has been set.
      // Fit the incoming snapshot before adding markers, including on a cold join.
      const initial=this.data.cars.filter(car=>car.fixed_at && car.latitude!=null &&
        fleetFreshness(car,this.now)!=='位置可能已過期').map(car=>[car.latitude,car.longitude]);
      if(this.plan.next) initial.push(trip.places[this.plan.next].coords);
      if(initial.length) map.fitBounds(initial,{padding:[49,62],maxZoom:15,animate:false});
      else this.fit();
      this.tiles = L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png',{
        maxZoom:19, attribution:'&copy; <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener">OpenStreetMap</a>'
      }).addTo(map);
      this.tiles.on('tileerror', () => {
        hint.hidden=false;
        hint.textContent='部分底圖無法載入，可先看車隊動態，或重新整理。';
      });
      map.on('dragstart zoomstart popupopen', () => { this.auto=false; });
      map.on('moveend resize',()=>this.spacePins());
      this.auto=true;
      map.invalidateSize();
      this.render();
    } catch {
      hint.textContent = '地圖未載入，仍可查看車隊動態。請按重新整理再試。';
      hint.hidden=false;
    } finally { this.loading=false; }
  }

  configure(data, now, stage) {
    this.data=data;
    this.now=now;
    this.plan=fleetSchedule(now);
    const goal=typeof TripBoard!=='undefined' && TripBoard?.goal();
    if(goal)Object.assign(this.plan,goal,{confirmed:true});
    byId('fl-target').previousElementSibling.textContent=goal?'目前集合目的地':'共同下一站 · 依預定行程';
    this.stage=rideStages[stage ?? this.plan.stage];
    this.render();
    this.load();
  }

  render() {
    const {map,data,stage,plan,now}=this;
    const target=trip.places[plan.next];
    const button=byId('fl-target');
    button.textContent=target?.name || '高雄下車點依各車安排';
    button.disabled=!target;
    byId('fl-nav').hidden=!target;
    if (target) byId('fl-nav').href=trip.maps[plan.next];
    if (map && this.goal !== plan.next) {
      this.goal=plan.next;
      this.flag?.remove();
      if (target) this.flag=L.marker(target.coords,{title:target.name,icon:L.divIcon({
        className:'fl-flag',html:icon('pin'),iconSize:[32,32],iconAnchor:[16,32]
      })}).bindPopup(element('b','',(plan.confirmed?'集合目的地 · ':'預定下一站 · ')+target.name)).addTo(map);
    }
    let count=0;
    for (const ride of memberAssignments[stage.key]) {
      const id=ride.vehicle;
      const car=data.cars.find(v=>v.id===id);
      const status=fleetFreshness(car,now);
      const fresh=status==='位置分享中';
      const valid=car.fixed_at && car.latitude!=null && car.longitude!=null && status!=='位置可能已過期';
      if (fresh) count++;
      const pos=valid && [car.latitude,car.longitude];
      const key=fleetDestination(ride,plan,car);
      const destination=trip.places[key];
      const title=ride.driver+'車';
      let card=this.cards.get(id);
      if (!card) {
        card=element('article','fl-card');
        card.dataset.vehicle=id;
        const head=element('div','fl-carhead');
        const focus=element('button','','定位');
        focus.prepend(icon('pin'));
        focus.onclick=()=>this.focus(id);
        head.append(fleetCar(id),element('strong'),focus);
        const details=element('details');
        details.append(element('summary','','同車乘客'),element('p'));
        card.append(head,element('div','fl-badges'),element('p'),element('p'),details);
        byId('fl-cars').append(card);
        this.cards.set(id,card);
      }
      card.classList.toggle('fl-own',ride.vehicle===data.vehicle);
      const [head,badges,updated,dist,details]=card.children;
      head.children[1].textContent=title;
      head.lastChild.disabled=!valid || !map;
      head.lastChild.setAttribute('aria-label','聚焦'+title);
      badges.replaceChildren(element('span',fresh?'fl-live':'',status));
      if (car.state) badges.append(element('strong','',fleetReports[car.state]+' · '+fleetTime(car.reported_at)));
      updated.textContent=car.fixed_at ? 'GPS '+fleetTime(car.fixed_at)+(car.accuracy!=null ? ' · 精確度約 '+Math.ceil(car.accuracy)+' 公尺':'') : '';
      details.lastChild.textContent=ride.passengers.join('、');
      dist.textContent=car.state==='home' ? '' : destination ? (plan.confirmed?'集合 ':'預定 ')+destination.name : plan.confirmed && !plan.expected.includes(id)?'此車另有安排':'高雄下車點依各車安排';
      if (map && fresh && destination) dist.textContent+=' · 直線 '+formatDistance(map.distance(pos,destination.coords));
      let marker=this.markers.get(id);
      if (!valid || !map) {
        marker?.remove();
        this.markers.delete(id);
        continue;
      }
      if (!marker) {
        marker=L.marker(pos,{riseOnHover:true}).bindPopup('',{maxWidth:230,autoPan:false}).addTo(map);
        this.markers.set(id,marker);
      }
      const label=element('div','fl-pin'+(fresh?'':' paused'));
      label.dataset.vehicle=id;
      label.append(fleetCar(id),element('span','',title+(fresh?'':' 暫停')));
      marker.setLatLng(pos).setIcon(L.divIcon({html:label,className:'fl-mark',iconSize:[88,55],iconAnchor:[44,55],popupAnchor:[0,-54]}));
      marker.getElement().setAttribute('aria-label',title);
      const pop=element('div','fl-pop');
      pop.dataset.vehicle=id;
      pop.append(element('strong','',stage.label+' · 司機 '+ride.driver),element('p','','乘客 '+ride.passengers.join('、')),
        badges.cloneNode(true),updated.cloneNode(true),dist.cloneNode(true));
      if (destination) {
        const link=externalLabel('','Google Maps 導航');
        link.href=trip.maps[key]; link.target='_blank'; link.rel='noopener noreferrer';
        pop.append(link);
      }
      marker.setPopupContent(pop);
    }
    const empty=byId('fl-empty');
    empty.hidden=data.cars.some(c=>c.fixed_at && fleetFreshness(c,now)!=='位置可能已過期');
    empty.textContent=data.cars.some(c=>c.stopped || c.fixed_at)?'車隊定位暫停，正在等待新的位置。':'聖誕車隊還沒出發呢！';
    byId('fl-focus').disabled=!this.markers.has(data.vehicle);
    byId('fl-count').textContent=count+' / '+data.cars.length+' 輛定位更新中';
    if (map && this.auto) this.fit();
    if (map) this.spacePins();
  }

  // Keep the GPS anchor fixed. Nearby cars get separate labels with a leader
  // to the measured point, including when five passengers share a car park.
  spacePins() {
    const map=this.map;
    const size=map.getSize();
    const used=[{x:26,y:50}];
    if (this.goal) {
      const p=map.latLngToContainerPoint(this.flag.getLatLng());
      used.push({x:p.x,y:p.y-15});
    }
    for (const marker of this.markers.values()) {
      const {x,y}=map.latLngToContainerPoint(marker.getLatLng());
      const root=marker.getElement();
      if (!root) continue;
      const pin=root.querySelector('.fl-pin');
      root.querySelector('.fl-leader')?.remove();
      pin.style.transform='';
      if (x<0 || y<0 || x>size.x || y>size.y) continue;
      const offsets=[[0,-28],[0,32],[-73,-28],[73,-28],[-73,32],[73,32],[0,-88],[0,92],
        [-73,-88],[73,-88],[-73,92],[73,92],[-146,-28],[146,-28],[0,-148],[0,152]];
      const [dx,dy]=offsets.find(([a,b])=>x+a>=38 && x+a<=size.x-38 &&
        y+b>=28 && y+b<=size.y-42 && used.every(p=>Math.abs(x+a-p.x)>=72 || Math.abs(y+b-p.y)>=57)) || offsets[0];
      used.push({x:x+dx,y:y+dy});
      if (!dx && dy===-28) continue;
      pin.style.transform='translate('+dx+'px,'+(dy+28)+'px)';
      const line=element('span','fl-leader');
      line.style.width=Math.hypot(dx,dy)+'px';
      line.style.transform='rotate('+Math.atan2(dy,dx)+'rad)';
      root.prepend(line);
    }
  }

  fit() {
    if (!this.map) return;
    this.map.closePopup();
    const points=Array.from(this.markers.values(),m=>m.getLatLng());
    if (this.goal) points.push(trip.places[this.goal].coords);
    if (points.length) this.map.fitBounds(points,{padding:[49,62],maxZoom:15,animate:false});
    else this.map.fitBounds(trip.days.flatMap(day=>day.events.filter(e=>e.map).map(e=>trip.places[e.map].coords)),{animate:false});
    this.auto=true;
    this.spacePins();
  }

  focus(id) {
    const marker=id ? this.markers.get(id) : this.flag;
    if (!marker || !this.map) return;
    this.auto=false;
    byId('fl-map').scrollIntoView({block:'center'});
    this.map.setView(marker.getLatLng(),16,{animate:false});
    marker.getPopup().options.autoPan=true;
    marker.openPopup();
  }

  locate(position) {
    if (!this.map) return;
    this.auto=false;
    const coords=[position.coords.latitude,position.coords.longitude];
    this.self?.remove();
    this.self=L.circleMarker(coords,{radius:9,color:'#fff',fillColor:'#2064ac',fillOpacity:1})
      .addTo(this.map).bindTooltip('我 · 僅本機',{permanent:true});
    this.map.setView(coords,16);
  }

  clear() {
    this.auto=true;
    this.map?.remove();
    this.markers.clear(); this.cards.clear();
    this.map=this.data=this.flag=this.self=this.goal=null;
    byId('fl-cars').replaceChildren();
    byId('fl-map-note').hidden=true;
  }
}
