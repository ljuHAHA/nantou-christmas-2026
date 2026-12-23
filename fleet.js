'use strict';

document.addEventListener('handbook-open', () => {
  const el = id => byId('fl-' + id);
  const dialog = byId('fleet-dialog');
  const board = new FleetMap();
  const show = (id, on) => { el(id).hidden = !on; };
  const say = message => { el('notice').textContent=message; show('notice',!!message); };
  const deviceKey = 'convoy.device';
  const deviceTag = tag => tag.slice(0,8).toUpperCase();
  const names = new Map(memberNames.map(n=>[fleetMemberId(n),n]));
  let credential, person, snapshot, returning, mode, requestedStage, suggested, proposal;
  let session=0, busy=false, failed=false, connected=false, stopping=false, retryStop;
  let timer, debounce, reading=false, lastRead=0, lastSuccess=0, offset=0, requestList;
  let sharing=false, watch=null, generation=0, queued=null, sending=false, lastSend=0, lastSample=0;
  const now=()=>Date.now()+offset;
  const open=()=>snapshot?.phase==='open';
  const allowed=()=>open() && ['host','share'].includes(snapshot.level);
  const stage=()=>snapshot?.stage ?? requestedStage;
  const ride=index=>rideFor(person,rideStages[index].key);
  const sync=new FleetSync(scheduleRead, value=>{ connected=value; network(); });
  const randomDevice=()=>Array.from(crypto.getRandomValues(new Uint8Array(32)),
    n=>n.toString(16).padStart(2,'0')).join('');

  el('intro').querySelector('.fl-landscape').append(document.querySelector('.fleet-scene').cloneNode(true));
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
    el('welcome').textContent='嗨，'+person+'！'+(returning?'歡迎回來。':'\n找到你的聖誕旅伴啦！');
    if (el('car-art').dataset.id!==r.vehicle) {
      el('car-art').replaceChildren(fleetCar(r.vehicle));
      el('car-art').dataset.id=r.vehicle;
    }
    el('car-label').textContent=r.driver+'車';
    el('driver').textContent='駕駛　'+r.driver+(person===r.driver?'（你）':'');
    el('friends').textContent='同車旅伴　'+(r.passengers.filter(n=>n!==person).join('、') || '只有你和駕駛');
    el('special').textContent=r.pickup?trip.places[r.pickup.place].location+' · '+
      trip.places[r.pickup.place].estimate+'接'+r.pickup.passengers.join('、'):
      r.directTo?directLunchNote(r):r.earlyReturn?earlyReturnNote(r):
      r.dropoff?'送'+r.dropoff.passengers.join('、')+'至'+trip.places[r.dropoff.place].name+'，下車記得停止分享。':'';
    el('stage').value=String(proposal ?? index);
    show('move',proposal!=null);
    if (proposal!=null) {
      const next=ride(proposal);
      const different=next.vehicle!==r.vehicle;
      el('move-text').textContent=(different?'換車囉！接下來請搭乘'+next.driver+'車。':'下一階段搭乘'+next.driver+'車。')+
        (sharing?'確認後會停止目前定位，請重新同意分享。':'請依實際行程確認。');
      el('confirm').textContent=different?'確認已換車':'確認切換階段';
    }
  }

  function approvals() {
    const host=snapshot?.level==='host';
    show('manage',host);
    if (!host) { el('list').replaceChildren(); requestList=null; return; }
    const requests=snapshot.requests;
    const serialized=JSON.stringify(requests);
    if (requestList===serialized) return;
    requestList=serialized;
    const pending=requests.filter(d=>d.level==='pending');
    el('manage-title').textContent='核准組員手機 · '+pending.length+' 筆待確認';
    el('list').replaceChildren(...requests.map(d=>{
      const row=element('div','fl-approval');
      const label=names.get(d.member)+' · '+deviceTag(d.tag);
      row.append(element('strong','',label));
      const grant=(level,text)=>actionButton(text,()=>{
        if (confirm('已核對本人和手機識別字？\n'+label+'　'+text)) act('approve',{tag:d.tag,level});
      });
      if (d.level==='pending') row.append(grant('share','可分享'),grant('view','僅查看'));
      else row.append(element('span','',d.level==='share'?'可分享':'僅查看'));
      row.append(actionButton(d.level==='pending'?'拒絕':'撤銷',()=>{
        if (confirm('移除 '+label+' 的申請或權限？')) act('revoke',{tag:d.tag});
      }));
      return row;
    }));
  }

  function render() {
    if (!dialog.open) return;
    network();
    show('test',snapshot?.scope==='test');
    show('intro',!person);
    show('person',!!person);
    show('dashboard',open());
    show('access',['locked','pending'].includes(snapshot?.phase));
    show('forget',open() || snapshot?.phase==='pending');
    show('operator',allowed() && mode==='share');
    approvals();
    if (!person) return;
    const plan=fleetSchedule(now());
    if (suggested!==plan.stage && open()) {
      suggested=plan.stage;
      if (stage()!==suggested) proposal=suggested;
    }
    info(stage());
    const pending=snapshot?.phase==='pending';
    if (!el('access').hidden) {
      el('role').textContent=pending?'手機識別字 · '+deviceTag(snapshot.tag):'第一次使用，請核准手機';
      el('help').textContent=pending?'請私訊主辦人或當面核對上方識別字。核准後自動開啟，申請有效 10 分鐘。':
        '姓名只用來查車。主辦人核對一次後，這支手機就能使用車隊地圖。';
      show('apply',!pending);
    }
    const locked=snapshot?.phase==='closed';
    show('question',!locked && snapshot?.level!=='view' && !sharing && !stopping);
    show('modes',!locked && snapshot?.level!=='view' && !sharing && !stopping);
    el('control').setAttribute('aria-pressed',mode==='share');
    el('view').setAttribute('aria-pressed',mode==='view');
    show('report',allowed());
    for (const id of ['switch','apply','start','agree','stage','confirm','forget','control','view']) {
      el(id).disabled=busy || stopping;
    }
    el('stop').disabled=stopping && busy;
    for (const b of dialog.querySelectorAll('[data-report],#fl-list button,#fl-host button')) b.disabled=busy || stopping;
    if (!open()) return;
    if (allowed()) {
      const car=snapshot.cars.find(c=>c.id===snapshot.vehicle);
      const active=car.fixed_at && fleetFreshness(car,now())==='位置分享中';
      el('owner').textContent=stopping?'已停止本機定位，正在清除雲端座標。':
        snapshot.suspect?'位置差異太大，已暫停。請確認車輛與行程階段正確後再重新分享。':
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
    detach(); sharing=false; show('consent',false);
  }
  function reset() {
    halt(); session++;
    busy=failed=connected=stopping=false;
    sync.disconnect(); clearTimeout(debounce); debounce=null;
    board.clear(); snapshot=null; person=null; credential=null; proposal=null;
    lastRead=lastSuccess=lastSend=lastSample=0;
    el('code').value=''; el('activate').open=el('manage').open=el('report').open=false;
    el('options').replaceChildren(); el('name').value='';
    say(''); render();
  }

  function payload(extra={}) {
    return {member:fleetMemberId(person),from:stage(),stage:stage(),car:ride(stage()).vehicle,...extra};
  }
  function dropDevice() {
    const saved=localRecords.get(deviceKey);
    if (saved?.device) sync.request(saved.device,'logout',{member:saved.member}).catch(()=>{});
    localRecords.set(deviceKey,null);
  }
  function identify(name) {
    reset();
    if (!name) { el('name').focus(); return; }
    const saved=localRecords.get(deviceKey);
    if (saved?.device && saved.member!==fleetMemberId(name) && saved.expires>now()) {
      if (!confirm('此瀏覽器已有其他組員的車隊授權。切換將登出原授權，確定切換？')) return;
      dropDevice();
    }
    returning=saved?.member===fleetMemberId(name) && saved.expires>now();
    credential=returning?saved.device:randomDevice();
    person=name;
    requestedStage=suggested=fleetSchedule(now()).stage;
    mode=localRecords.get('convoy.mode.'+name)==='share'?'share':'view';
    render();
    refresh();
  }

  function accept(res) {
    if (res.error) {
      if (res.error==='closed' || res.error==='mismatch' || res.error==='denied') {
        halt(); sync.disconnect(); board.clear();
        snapshot={phase:'closed'};
        say(res.error==='closed'?'目前未開放定位。正式活動為 12/25 07:00 至 12/26 23:59。':'授權或車輛已變更，請重新整理確認。');
      } else if (res.error==='day') {
        halt(); say('已跨日，請確認當天的行程階段，再開始分享。'); scheduleRead();
      } else if (res.error==='lost') {
        halt(); say('這支手機已在其他頁面操作，已停止本頁定位。'); scheduleRead();
      } else if (res.error==='slow') say('剛更新過，請稍候再試。');
      else if (res.error==='invalid') say('定位誤差過大或資料無效，請到收訊良好的地方重試。');
      else if (res.error==='bad_key') say('啟用資料不符，請核對目前測試或正式活動的憑證。');
      else if (res.error==='limit') say('申請已滿，請先聯絡主辦人核對。');
      else if (res.error==='missing') { say('這筆申請已處理或過期。'); scheduleRead(); }
      render(); return;
    }
    if (snapshot?.now && Date.parse(res.now)<Date.parse(snapshot.now)) return;
    const prior=snapshot;
    snapshot=res; offset=Date.parse(res.now)-Date.now();
    failed=false; lastSuccess=Date.now();
    if (res.phase!=='open') {
      halt(); board.clear(); sync.disconnect();
      if (prior?.phase==='open') say('本機授權已撤銷，已停止分享。');
      else if (prior?.phase==='pending' && res.phase==='locked') say('申請未核准或已逾時。');
    } else {
      if (sharing && (!res.mine || res.suspect)) {
        halt();
        say(res.suspect?'定位與同車旅伴相距太遠，請確認車輛再重新分享。':'本頁已停止分享。');
      }
      if (res.level==='view') mode='view';
      if (prior?.phase==='pending' && mode==='share' && allowed()) show('consent',true);
      if (prior?.phase!=='open') {
        if (stage()!==fleetSchedule(now()).stage && res.scope==='trip') proposal=fleetSchedule(now()).stage;
        say(res.level==='view'?'已核准查看，不需要開啟 GPS。':'');
      }
      if (!document.hidden) {
        sync.connect(res.topic);
        if (sharing && watch===null && !stopping) watchGPS();
      }
    }
    render();
  }

  function scheduleRead() {
    if (!debounce) debounce=setTimeout(()=>{debounce=null;refresh();},650);
  }
  async function refresh() {
    if (!person || !dialog.open || document.hidden || !navigator.onLine) return;
    if (stopping) { if (!busy) stop(); return; }
    if (reading || busy) { scheduleRead(); return; }
    const current=session;
    reading=true; lastRead=Date.now();
    try {
      const res=await sync.request(credential,'read',payload());
      if (current===session && !busy) accept(res);
    } catch {
      if (current===session) { failed=true; network(); }
    } finally { reading=false; }
  }

  async function act(op,extra={}) {
    if (!person || busy || !dialog.open) return;
    const current=session, device=credential, data=payload(extra);
    busy=true; render();
    try {
      const res=await sync.request(device,op,data);
      if (session!==current) {
        if (op==='start' && res.mine) sync.request(device,'stop',data).catch(()=>{});
        return;
      }
      if (['apply','host'].includes(op) && res.closes) {
        localRecords.set(deviceKey,{member:data.member,device,expires:Date.parse(res.closes)});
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
    if (!queued || sending || !sharing || document.hidden || !navigator.onLine || Date.now()-lastSend<spacing()) return;
    const pos=queued, run=generation;
    queued=null;
    if (Date.now()-pos.timestamp>20000) return;
    const {latitude,longitude,accuracy}=pos.coords;
    sending=true; lastSend=Date.now();
    try {
      const res=await sync.request(credential,'fix',payload({latitude,longitude,accuracy}));
      if (run!==generation || !sharing) return;
      const first=!snapshot.sent;
      accept(res);
      if (sharing && !res.error && first) say('太棒了！大家可以看到你的車輛位置囉！');
    } catch {
      if (run===generation) { failed=true; network(); say('暫時無法同步，連線後會重新取得位置。'); }
    } finally { sending=false; }
  }

  function sample(run,fix) {
    if (run!==generation || !sharing || document.hidden) return;
    lastSample=Date.now(); queued=fix; flush();
  }
  function gpsError(run,e) {
    if (run!==generation) return;
    if (e.code===1) stop('定位權限未開啟。仍可手動回報或查看車隊位置。');
    else say('暫時找不到車車的位置，正在等待更新。');
  }
  function watchGPS() {
    detach();
    if (!sharing || document.hidden) return;
    const run=generation;
    lastSample=Date.now();
    say('正在取得定位…');
    try {
      watch=navigator.geolocation.watchPosition(pos=>sample(run,pos),e=>gpsError(run,e),options);
    } catch { gpsError(run,{code:1}); }
  }
  function once() {
    if (!sharing || document.hidden) return;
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
      const res=await sync.request(credential,'stop',payload());
      if (current!==session) return;
      stopping=false; accept(res);
      if (!res.error) say(message);
    } catch {
      if (current===session) say('本機已停止。重新連線後將清除雲端位置。');
    } finally { if (current===session) { busy=false; render(); } }
  }

  function tick() {
    if (!dialog.open || !person || document.hidden) return;
    if (snapshot?.closes && now()>=Date.parse(snapshot.closes)) {
      accept({error:'closed'}); localRecords.set(deviceKey,null); return;
    }
    if (open()) {
      if (suggested!==fleetSchedule(now()).stage ||
          board.data && (board.plan.time!==fleetSchedule(now()).time ||
          snapshot.cars.some(c=>fleetFreshness(c,board.now)!==fleetFreshness(c,now())))) render();
      if (Date.now()-lastSuccess>60000 && !failed) { failed=true; network(); }
      if (sharing && navigator.onLine) {
        if (Date.now()-lastSample>=spacing()) once();
        flush();
      }
    }
    // An idle primary cannot send a broadcast. Re-elect as soon as its fix ages out.
    const stale=open() && snapshot.cars.some(c=>c.fixed_at && now()-Date.parse(c.fixed_at)>60000
      && now()-Date.parse(c.fixed_at)<65000);
    const delay=stale?2500:snapshot?.phase==='pending'?4500:
      snapshot?.level==='host' && el('manage').open?5500:open() && connected?42000:15000;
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
      const data=payload(), device=credential;
      retryStop=()=>sync.request(device,'stop',data).then(()=>{retryStop=null;}).catch(()=>{});
      retryStop();
    }
    clearInterval(timer); reset(); dialog.close();
    if (!unloading) { markNav('top'); syncNavigation(); maybeRemindGift(); }
  }

  function search(submit=false) {
    const q=el('name').value.trim(), found=matches(q);
    if (submit && (found.length===1 || found.includes(q))) {
      choosePerson(found.includes(q)?q:found[0]);
      return;
    }
    el('options').replaceChildren(...found.map(name=>actionButton(name,()=>choosePerson(name))));
    if (!found.length && (q || submit)) el('options').textContent='請輸入名單中的名字。';
  }
  el('name').oninput=()=>search();
  el('search').onsubmit=e=>{e.preventDefault();search(true);};
  document.addEventListener('person-chosen',()=>{ if (dialog.open) identify(selectedPerson); });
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
  el('switch').onclick=async()=>{
    if (sharing && !confirm('切換會停止本機分享，確定切換？')) return;
    if (sharing) await stop();
    if (!stopping) choosePerson(null);
  };
  el('forget').onclick=()=>{
    if (!confirm('登出車隊會停止本機分享，下次使用需重新核准。')) return;
    dropDevice(); identify(person);
  };
  el('host').onsubmit=e=>{
    e.preventDefault();
    const key=el('code').value.trim();
    el('code').value='';
    act('host',{key,stage:stage()});
  };
  el('apply').onclick=()=>act('apply',{stage:stage()});
  el('refresh').onclick=el('check').onclick=()=>{
    if (board.tiles && !el('map-note').hidden) { el('map-note').hidden=true; board.tiles.redraw(); }
    refresh();
  };
  function selectMode(value) {
    mode=value;
    localRecords.set('convoy.mode.'+person,mode);
    show('consent',allowed() && mode==='share');
    say(mode==='view'?'沒問題！你還是可以看看大家到哪裡了。':'');
    render();
    if (snapshot?.phase==='locked') act('apply',{stage:stage()});
    else if (open()) {
      board.map?.invalidateSize();
      el(mode==='view'?'dashboard':'operator').scrollIntoView({block:'center'});
    }
  }
  el('control').onclick=()=>selectMode('share');
  el('view').onclick=()=>selectMode('view');
  el('stage').onchange=()=>{
    const next=Number(el('stage').value);
    proposal=stage()===next?null:next;
    info(stage());
  };
  el('stay').onclick=()=>{ proposal=null; info(stage()); };
  el('confirm').onclick=async()=>{
    if (busy || proposal==null) return;
    const next=proposal;
    if (open()) {
      if (sharing) await stop();
      if (stopping || !open()) return;
      const response=await act('stage',{stage:next});
      if (response?.stage!==next) return;
      halt();
      say('已切換至'+ride(next).driver+'車，請重新選擇是否分享。');
    }
    requestedStage=next; proposal=null; render();
  };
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
    if (result?.mine && allowed()) {
      sharing=true; watchGPS(); render();
    }
  };
  el('stop').onclick=()=>stop();
  el('retry').onclick=watchGPS;
  el('once').onclick=()=>{ say('正在取得新位置，將依同步間隔送出。'); once(); };
  for (const button of dialog.querySelectorAll('[data-report]')) button.onclick=async()=>{
    const state=button.dataset.report;
    if ((await act('report',{state}))?.phase==='open') say('已回報 · '+fleetReports[state]);
  };
  window.addEventListener('offline',()=>{ sync.disconnect(); connected=false; failed=true; network(); });
  window.addEventListener('online',()=>{ retryStop?.(); refresh(); });
  document.addEventListener('visibilitychange',()=>{
    if (!dialog.open) return;
    if (document.hidden) { detach(); sync.disconnect(); connected=false; }
    else { tick(); refresh(); }
  });
  document.addEventListener('handbook-lock',()=>{dismiss(true);dropDevice();});
  window.addEventListener('pagehide',()=>dismiss(true));
  window.addEventListener('storage',e=>{
    if (dialog.open && credential && e.key?.endsWith(deviceKey) &&
        localRecords.get(deviceKey)?.device!==credential) dismiss(true);
  });
},{once:true});
