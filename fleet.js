'use strict';

document.addEventListener('handbook-open', () => {
  const el = id => byId('fl-' + id);
  const dialog = byId('fleet-dialog');
  const board = new FleetMap();
  const show = (id, on) => { el(id).hidden = !on; };
  const say = message => { el('notice').textContent=message; show('notice',!!message); };
  let person, snapshot, mode;
  let session=0, busy=false, failed=false, connected=false, stopping=false, retryStop;
  let timer, debounce, reading=false, lastRead=0, lastSuccess=0, offset=0;
  let sharing=false, watch=null, generation=0, queued=null, sending=false, lastSend=0, lastSample=0;
  const now=()=>Date.now()+offset;
  let consentDay, midnight, awaitingRead=false, transfer=false;
  function validToday(){
    if(!sharing || !consentDay)return true;
    if(localTime(new Date(now())).date===consentDay && now()<Date.parse(snapshot.closes))return true;
    halt();say('新的一天，請再次確認是否分享位置。');render();scheduleRead();
    return false;
  }
  const open=()=>snapshot?.phase==='open';
  const allowed=()=>open() && ['host','share'].includes(snapshot.level);
  const stage=()=>snapshot?.stage ?? Boarding.stage;
  const ride=index=>rideFor(person,rideStages[index].key);
  const sync=new FleetSync(scheduleRead, value=>{ connected=value; network(); });
  el('close').firstChild.setAttribute('viewBox','0 0 22 22');
  el('all').prepend(icon('car'));
  el('focus').prepend(icon('car'));
  el('me').prepend(icon('pin'));
  el('nav').prepend(icon('external'));
  el('stage').append(...rideStages.map((s,i)=>new Option(s.label,i)));

  function network() {
    if (!dialog.open) return;
    show('refresh',!!person);
    el('network').textContent=!navigator.onLine?'已離線 · 恢復網路後再同步':
      failed?'暫時無法同步，請重試':open()?(connected?'即時連線':'定時同步')+' · '+fleetTime(snapshot.now):
      person && !snapshot?'正在確認手機授權…':'';
    el('network').classList.toggle('fl-ready',open() && connected && !failed && navigator.onLine);
  }

  function info(index) {
    const r=ride(index);
    el('welcome').textContent='嗨，'+person+'！歡迎回來。';
    if (el('car-art').dataset.id!==r.vehicle) {
      el('car-art').replaceChildren(fleetCar(r.vehicle));
      el('car-art').dataset.id=r.vehicle;
      el('ride').dataset.vehicle=r.vehicle;
    }
    el('car-label').textContent=r.driver+'車';
    el('driver').textContent='駕駛　'+r.driver+(person===r.driver?'（你）':'');
    el('friends').textContent='同車旅伴　'+(r.passengers.filter(n=>n!==person).join('、') || '只有你和駕駛');
    el('special').textContent=r.pickup?trip.places[r.pickup.place].location+' · '+
      trip.places[r.pickup.place].estimate+'接'+r.pickup.passengers.join('、'):
      r.directTo?directLunchNote(r):r.earlyReturn?earlyReturnNote(r):
      r.dropoff?'送'+r.dropoff.passengers.join('、')+'至'+trip.places[r.dropoff.place].name+'，下車記得停止分享。':'';
    el('stage').value=String(index);
  }

  function render() {
    if (!dialog.open) return;
    network();
    show('person',!!person);
    show('dashboard',open());
    show('operator',allowed() && mode==='share');
    if (!person) return;
    info(stage());
    const locked=snapshot?.phase==='closed';
    el('control').textContent=transfer?'已換車，繼續分享位置':'我要分享車輛位置';
    el('view').textContent=transfer?'已換車，暫不分享':'先不用，我只想看看大家的位置';
    show('question',!locked && snapshot?.level!=='view' && !sharing && !stopping);
    show('modes',!locked && snapshot?.level!=='view' && !sharing && !stopping);
    el('control').setAttribute('aria-pressed',mode==='share');
    el('view').setAttribute('aria-pressed',mode==='view');
    show('report',allowed() && !TripBoard?.reportLocked());
    for (const id of ['start','agree','control','view']) {
      el(id).disabled=busy || stopping;
    }
    el('stop').disabled=stopping && busy;
    for (const b of dialog.querySelectorAll('[data-report]')) b.disabled=busy || stopping;
    if (!open()) return;
    if (allowed()) {
      const car=snapshot.cars.find(c=>c.id===snapshot.vehicle);
      const active=car.fixed_at && fleetFreshness(car,now())==='位置分享中';
      el('owner').textContent=stopping?'已停止本機定位，正在清除雲端座標。':
        snapshot.suspect?'位置差異太大，已暫停。請確認車輛與行程階段正確後再重新分享。':
        sharing && (failed||!navigator.onLine||awaitingRead)?'等待網路或車隊更新，請以最後同步時間為準。':
        sharing?(snapshot.primary?'主要定位來源':snapshot.sent?'同車備援中':'正在等待定位')+' · 離開地圖將停止分享。':
        active?'你的旅伴正在分享位置，你也可以加入備援，讓車隊定位更穩定。':'請由乘客操作，行車中請勿使用手機。';
      show('start',!sharing && !stopping && el('consent').hidden);
      show('running',sharing);
      show('stop',sharing || stopping);
      el('stop').textContent=stopping?'重試停止分享':'停止分享位置';
      el('last').textContent=snapshot.sent?'本機 GPS 同步 '+fleetTime(snapshot.sent):'';
      for (const key of ['pickup','picked']) el('report').querySelector('[data-report="'+key+'"]').hidden=!ride(stage()).pickup;
    }
    board.configure(snapshot,now(),stage());
  }

  function detach() {
    generation++;
    if (watch!==null) navigator.geolocation.clearWatch(watch);
    watch=null; queued=null;
  }
  function halt() {
    detach(); sharing=false; clearTimeout(midnight); consentDay=null; show('consent',false);
  }
  function reset() {
    halt(); session++; awaitingRead=transfer=false;
    busy=failed=connected=stopping=false;
    sync.disconnect(); clearTimeout(debounce); debounce=null;
    board.clear(); snapshot=null; person=null;
    lastRead=lastSuccess=lastSend=lastSample=0;
    el('report').open=false;
    say(''); render();
  }

  function payload(extra={}) {
    return {scope:snapshot?.scope,epoch:snapshot?.coord?.epoch,consentDay:snapshot?.coord?.day,
      round:snapshot?.coord?.round,revisionStop:TripBoard?.stopRevision(),revision:snapshot?.revision,member:fleetMemberId(person),from:stage(),stage:stage(),car:ride(stage()).vehicle,...extra};
  }
  function identify(name) {
    reset();
    if (!name) { say('旅程已結束，定位已關閉。'); return; }
    person=name;
    mode=localRecords.get('convoy.mode.'+name)==='share'?'share':'view';
    if(Boarding.controls?.gps.on===false)return accept({error:'closed'});
    render();
    refresh();
  }

  function accept(res) {
    if(res.error==='refresh'){
      queued=null;awaitingRead=true;scheduleRead();
      say('車隊資訊有更新，正在重新確認。');return;
    }
    if (res.error) {
      if (res.error==='closed' || res.error==='mismatch' || res.error==='denied') {
        halt(); sync.disconnect(); board.clear();
        clearTimeout(debounce);debounce=null;retryStop=null;stopping=false;
        snapshot={phase:'closed'};
        el('report').open=false;el('last').textContent='';
        const ended=Boarding.archive||now()>=Date.parse('2026-12-26T23:59:00+08:00');
        say(res.error==='closed'?(ended?'活動已結束，定位已關閉。':'聖誕車隊暫時休息中，等等再一起出發！'):'授權或車輛已變更，請重新整理確認。');
      } else if (res.error==='day') {
        halt(); say('已跨日，請確認當天的行程階段，再開始分享。'); scheduleRead();
      } else if (res.error==='lost') {
        halt(); say('這支手機已在其他頁面操作，已停止本頁定位。'); scheduleRead();
      } else if (res.error==='slow') say('剛更新過，請稍候再試。');
      else if (res.error==='invalid') say('定位誤差過大或資料無效，請到收訊良好的地方重試。');
      render(); return;
    }
    if (snapshot?.now && Date.parse(res.now)<Date.parse(snapshot.now)) return;
    const known=Boarding.controls?.coord;
    if(res.coord && known && (known.epoch>res.coord.epoch || known.day>res.coord.day ||
        Date.parse(res.revision)<Date.parse(Boarding.controls.gps.changed))){
      scheduleRead();return;
    }
    const prior=snapshot;
    snapshot=res; offset=Date.parse(res.now)-Date.now();
    failed=false; lastSuccess=Date.now();
    if (res.phase!=='open') {
      halt(); board.clear(); sync.disconnect();
      if (prior?.phase==='open') say('本機授權已撤銷，已停止分享。');
    } else {
      if(sharing && res.coord && (consentDay!==res.coord.day || prior.vehicle!==res.vehicle)){
        transfer=prior.vehicle!==res.vehicle;halt();
      }
      Boarding.updateCoord(res.coord);
      TripBoard?.updateGPS(res);
      if (sharing && (!res.mine || res.suspect)) {
        halt();
        say(res.suspect?'定位與同車旅伴相距太遠，請確認車輛再重新分享。':'本頁已停止分享。');
      }
      if (res.level==='view') mode='view';
      if(prior?.phase!=='open')say('');
      if(prior?.phase==='open' && prior.stage!==res.stage){
        show('consent',false);
        say(transfer?person+'，換車囉！接下來請搭乘'+ride(res.stage).driver+'車。':
          sharing?'車隊階段已更新，仍在同一輛車，位置分享繼續中。':'車隊階段已更新。');
      }
      if (!document.hidden) {
        sync.connect(res.topic);
        if (sharing && watch===null && !stopping && !awaitingRead && validToday()) watchGPS();
      }
    }
    render();
  }

  document.addEventListener('trip-coord',({detail:{meta}})=>{
    if(!dialog.open||!person)return;
    if(!open()){info(meta.stage);return;}
    if(snapshot.coord?.day!==meta.day || snapshot.coord?.epoch!==meta.epoch){
      awaitingRead=true; queued=null;
      transfer=sharing && snapshot.vehicle!==ride(meta.stage).vehicle;
      if(transfer || snapshot.coord?.day!==meta.day)halt();
      show('consent',false);info(meta.stage);scheduleRead();
    }
  });
  document.addEventListener('trip-round',()=>{
    if(!dialog.open||!person||!open())return;
    show('report',allowed() && !TripBoard.reportLocked());scheduleRead();
  });
  document.addEventListener('trip-gps',e=>{
    retryStop=null;
    if(!dialog.open||!person)return;
    // A changed revision also covers a pause and resume missed while offline.
    // Discard all requests, consent and local samples from the previous lease.
    identify(person);
    if(e.detail.on)say('定位已開放，分享位置請重新確認。');
  });

  function scheduleRead() {
    if (!debounce) debounce=setTimeout(()=>{debounce=null;refresh();},650);
  }
  async function refresh() {
    if (!person || !dialog.open || document.hidden || !navigator.onLine || Boarding.controls?.gps.on===false) return;
    if (stopping) { if (!busy) stop(); return; }
    if (reading || busy) { scheduleRead(); return; }
    const current=session;
    reading=true; lastRead=Date.now();
    try {
      const res=await sync.request('read',payload());
      if (current===session && !busy) {awaitingRead=false;accept(res);}
    } catch {
      if (current===session) { failed=true; network(); }
    } finally { reading=false; }
  }

  async function act(op,extra={}) {
    if (!person || busy || !dialog.open) return;
    const current=session, data=payload(extra);
    busy=true; render();
    try {
      const res=await sync.request(op,data);
      if (session!==current) {
        if (op==='start' && res.mine) sync.request('stop',data).catch(()=>{});
        return;
      }
      accept(res);
      return res;
    } catch {
      if (current===session) { failed=true; say('連線暫時中斷，請重新整理確認。'); }
    } finally {
      if (current===session) { busy=false; render(); }
    }
  }

  const options={enableHighAccuracy:true,maximumAge:0,timeout:15000};
  const spacing=()=>snapshot?.sent && !snapshot.primary?35000:15500;
  async function flush() {
    if (!queued || awaitingRead || !validToday() || sending || !sharing || document.hidden || !navigator.onLine || Date.now()-lastSend<spacing()) return;
    const pos=queued, run=generation;
    queued=null;
    if (Date.now()-pos.timestamp>20000) return;
    const {latitude,longitude,accuracy}=pos.coords;
    sending=true; lastSend=Date.now();
    try {
      const res=await sync.request('fix',payload({latitude,longitude,accuracy}));
      if (run!==generation || !sharing) return;
      const first=!snapshot.sent;
      accept(res);
      if (sharing && !res.error && first) say('太棒了！大家可以看到你的車輛位置囉！');
    } catch {
      if (run===generation) { failed=true; network(); say('暫時無法同步，連線後會重新取得位置。'); }
    } finally { sending=false; }
  }

  function sample(run,fix) {
    if (run!==generation || !sharing || document.hidden || awaitingRead || !validToday()) return;
    lastSample=Date.now(); queued=fix; flush();
  }
  function gpsError(run,e) {
    if (run!==generation) return;
    if (e.code===1) stop('定位權限未開啟。仍可手動回報或查看車隊位置。');
    else say('暫時找不到車車的位置，正在等待更新。');
  }
  function watchGPS() {
    detach();
    if (!sharing || document.hidden || awaitingRead || !navigator.onLine || !validToday()) return;
    const run=generation;
    lastSample=Date.now();
    say('正在取得定位…');
    try {
      watch=navigator.geolocation.watchPosition(pos=>sample(run,pos),e=>gpsError(run,e),options);
    } catch { gpsError(run,{code:1}); }
  }
  function once() {
    if (!sharing || document.hidden || awaitingRead || !navigator.onLine || !validToday()) return;
    const run=generation;
    lastSample=Date.now();
    navigator.geolocation.getCurrentPosition(pos=>sample(run,pos),e=>gpsError(run,e),options);
  }

  async function stop(message='已停止分享，謝謝你幫忙！') {
    halt();
    const current=++session;
    busy=stopping=true;
    render();
    try {
      const res=await sync.request('stop',payload());
      if (current!==session) return;
      stopping=false; accept(res);
      if (!res.error) say(message);
    } catch {
      if (current===session) say('本機已停止。重新連線後將清除雲端位置。');
    } finally { if (current===session) { busy=false; render(); } }
  }

  function tick() {
    if (!dialog.open || !person || document.hidden) return;
    if (!validToday())return;
    if (snapshot?.closes && now()>=Date.parse(snapshot.closes)) {
      accept({error:'closed'}); return;
    }
    if (open()) {
      if (board.data && (board.plan.time!==fleetSchedule(now()).time ||
          snapshot.cars.some(c=>fleetFreshness(c,board.now)!==fleetFreshness(c,now())))) render();
      if (Date.now()-lastSuccess>60000 && !failed) { failed=true; network(); }
      if (sharing && watch!==null && navigator.onLine) {
        if (Date.now()-lastSample>=spacing()) once();
        flush();
      }
    }
    // An idle primary cannot send a broadcast. Re-elect as soon as its fix ages out.
    const stale=open() && snapshot.cars.some(c=>c.fixed_at && now()-Date.parse(c.fixed_at)>60000
      && now()-Date.parse(c.fixed_at)<65000);
    const delay=stale?2500:open() && connected?42000:15000;
    if (!reading && !busy && Date.now()-lastRead>=delay && snapshot?.phase!=='closed') refresh();
  }

  function launch() {
    if (dialog.open) return;
    dialog.showModal();
    dialog.scrollTop=0;
    identify(selectedPerson);
    clearInterval(timer);
    timer=setInterval(tick,1000);
  }
  function dismiss(unloading=false) {
    if (!dialog.open) return;
    if (!unloading && (sharing || stopping) && !confirm('關閉地圖會停止本機分享。確定關閉？')) return;
    if ((sharing || stopping) && person) {
      const data=payload();
      retryStop=()=>sync.request('stop',data).then(()=>{retryStop=null;}).catch(()=>{});
      retryStop();
    }
    clearInterval(timer); reset(); dialog.close();
    if (!unloading) { markNav('top'); syncNavigation(); maybeRemindGift(); }
  }

  document.addEventListener('click',e=>{
    const link=e.target.closest('a[href="#fleet"]');
    if (!link) return;
    e.preventDefault();
    launch();
    if (person && link.dataset.mode) selectMode(link.dataset.mode);
  });
  let requested=location.hash==='#fleet';
  if (location.hash.startsWith('#fleet=')) {
    requested=true;
    history.replaceState(history.state,'',location.pathname+location.search);
  }
  function checkLink() {
    if (requested && !document.querySelector('dialog[open]')) { requested=false; launch(); }
  }
  for (const id of ['gathering-dialog','gift-dialog']) byId(id).addEventListener('close',()=>setTimeout(checkLink,0));
  window.addEventListener('hashchange',()=>{ requested=location.hash==='#fleet'; checkLink(); });
  checkLink();
  el('close').onclick=()=>dismiss();
  dialog.oncancel=e=>{e.preventDefault();dismiss();};
  el('refresh').onclick=()=>{
    if (board.tiles && !el('map-note').hidden) { el('map-note').hidden=true; board.tiles.redraw(); }
    refresh();
  };
  function selectMode(value) {
    mode=value;
    if(value==='view')transfer=false;
    localRecords.set('convoy.mode.'+person,mode);
    show('consent',allowed() && mode==='share');
    say(mode==='view'?'沒問題！你還是可以看看大家到哪裡了。':'');
    render();
    if (open()) {
      board.map?.invalidateSize();
      el(mode==='view'?'dashboard':'operator').scrollIntoView({block:'center'});
    }
  }
  el('control').onclick=()=>selectMode('share');
  el('view').onclick=()=>selectMode('view');
  el('all').onclick=()=>board.fit();
  el('focus').onclick=()=>board.focus(snapshot.vehicle);
  el('target').onclick=()=>board.focus();
  el('me').onclick=()=>{
    if (!board.map || !navigator.geolocation) return say('無法取得本機位置。');
    if (!confirm('取得一次我的位置，只在自己手機的地圖上顯示，不會上傳車隊。')) return;
    const current=session;
    navigator.geolocation.getCurrentPosition(pos=>{ if (current===session && open()) board.locate(pos); },
      ()=>{if(current===session) say('無法取得位置，仍可查看車隊。');},options);
  };
  el('start').onclick=()=>{ show('consent',true); render(); };
  el('cancel').onclick=()=>{ show('consent',false); render(); };
  el('agree').onclick=async()=>{
    if (!allowed() || busy || el('consent').hidden) return;
    if(awaitingRead||!navigator.onLine){refresh();return say('請先連線，確認最新車輛後再分享。');}
    if (!navigator.geolocation) return say('瀏覽器不支援定位，請使用手動回報。');
    if (retryStop) {
      await retryStop();
      if (retryStop) return say('請先恢復網路並確認先前的分享已停止。');
    }
    show('consent',false);
    let result=await act('start');
    if (result?.error==='busy' && confirm('另一分頁正在分享，要改由此頁接手嗎？')) {
      result=await act('start',{replace:true});
    }
    if (result?.mine && snapshot===result && allowed() && !awaitingRead && !document.hidden && navigator.onLine) {
      consentDay=result.coord?.day;
      if(consentDay){
        const until=Math.min(Date.parse(result.closes),Date.parse(consentDay+'T00:00:00+08:00')+86400000);
        if(now()>=until)return stop('已跨日，請重新確認。');
        midnight=setTimeout(validToday,until-now()+10);
      }
      sharing=true; transfer=false; watchGPS(); render();
    }
  };
  el('stop').onclick=()=>stop();
  el('retry').onclick=watchGPS;
  el('once').onclick=()=>{ say('正在取得新位置，將依同步間隔送出。'); once(); };
  for (const button of dialog.querySelectorAll('[data-report]')) button.onclick=async()=>{
    const state=button.dataset.report;
    if ((await act('report',{state}))?.phase==='open') say('已回報 · '+fleetReports[state]);
  };
  window.addEventListener('offline',()=>{ awaitingRead=true; detach();sync.disconnect(); connected=false; failed=true; render(); });
  window.addEventListener('online',()=>{ retryStop?.(); refresh(); });
  document.addEventListener('visibilitychange',()=>{
    if (!dialog.open) return;
    if (document.hidden) { awaitingRead=true; detach(); sync.disconnect(); connected=false; }
    else { tick(); refresh(); }
  });
  document.addEventListener('handbook-lock',()=>dismiss(true));
  window.addEventListener('pagehide',()=>dismiss(true));
},{once:true});
