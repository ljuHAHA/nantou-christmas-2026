'use strict';

(() => {
  // Fragments are never sent to Pages. Keep the capability only in this document.
  const extract = value => value.trim().match(/(?:^|#fleet=)([0-9a-f]{64})$/)?.[1];
  let token = extract(location.hash);
  let requested = token || location.hash === '#fleet';
  function scrub() {
    history.replaceState(history.state, '', location.pathname + location.search);
  }
  if (requested) scrub();
  document.addEventListener('handbook-open', initialize, {once:true});

  function initialize() {
    const el = name => byId('fl-' + name);
    const dialog = byId('fleet-dialog');
    const board = new FleetMap();
    let snapshot, offset=0, connected=false, failed=false, mode=false, stage=null;
    let updating=false, pending=false, session=0, busy=false, lease=false, stopping=false;
    let stopRetry=null;
    let watch=null, sharing=false, generation=0, lastSend=0, queued, sending=false;
    let pulse, debounce, lastRead=0, lastFrame='', lastSuccess=0;
    const now = () => Date.now()+offset;
    const vehicle = () => snapshot?.vehicle;
    const show = (id, visible) => { el(id).hidden=!visible; };
    const say = text => { el('notice').textContent=text; show('notice',!!text); };
    const sync = new FleetSync(() => {
      if (!debounce) debounce=setTimeout(() => { debounce=null; refresh(); },700);
    }, value => { connected=value; network(); });

    el('intro').querySelector('.fl-landscape').append(document.querySelector('.fleet-scene').cloneNode(true));
    el('close').firstChild.setAttribute('viewBox','0 0 22 22');
    el('all').prepend(icon('car'));
    el('me').prepend(icon('pin'));
    el('nav').prepend(icon('external'));
    el('stage').append(new Option('依行程自動切換',''),...rideStages.map((s,i)=>new Option(s.label,i)));

    function network() {
      if (!dialog.open) return;
      const active=snapshot?.phase==='open';
      show('refresh',!!token);
      let text='';
      if (!navigator.onLine) text='已離線 · 恢復網路後再同步';
      else if (failed) text='暫時無法同步，請重新整理';
      else if (active) text=(connected?'即時連線':'定時同步')+' · 最後同步 '+fleetTime(snapshot.now);
      else if (snapshot) text='邀請已確認 · 尚未開放定位';
      else if (token) text='正在確認邀請…';
      el('network').textContent=text;
      el('network').classList.toggle('fl-ready',connected && !failed && navigator.onLine);
    }

    function controls() {
      const active=snapshot?.phase==='open';
      const allowed=active && mode && !!vehicle();
      show('intro',!active);
      show('pass',snapshot?.phase==='waiting');
      if (snapshot?.phase==='waiting') {
        const drivers=rideStages.map(s=>memberAssignments[s.key].find(r=>r.vehicle===vehicle())?.driver);
        const label=drivers[0]===drivers[2] ? drivers[0]+'車' : drivers[0]+'車（回程 '+drivers[2]+'車）';
        el('role').textContent=vehicle()?label+' · 可操作與查看':'組員邀請 · 僅供查看';
        el('instruction').textContent=vehicle()
          ? '活動開始後，請由指定乘客開啟這份邀請，選擇分享位置或手動回報。'
          : '活動開始後重新開啟這份邀請，即可查看五台車的動態。不需開啟 GPS。';
      }
      show('access',!token || (mode && !!snapshot && !vehicle()));
      show('operator',allowed);
      show('quick-stop',active && !mode && (sharing || lease || stopping));
      el('quick-stop').textContent=stopping?'重試停止分享':sharing?'停止分享位置':'結束操作並釋出車輛';
      show('dashboard',active);
      show('forget',!!token);
      el('view').setAttribute('aria-pressed',!mode);
      el('control').setAttribute('aria-pressed',mode);
      el('help').textContent=mode?'請向主辦人索取該車操作連結。一般組員只能查看。':'請使用主辦人發給你的連結。查看不需 GPS 權限，重整後請重新開啟邀請。';
      network();
      if (!active) return;
      el('stage').options[0].textContent='自動 · '+rideStages[fleetSchedule(now()).stage].label;
      const roster=memberAssignments[rideStages[stage ?? fleetSchedule(now()).stage].key];
      const car=snapshot.cars.find(v=>v.id===vehicle());
      if (car) {
        const selected=el('vehicle');
        if (selected.dataset.label!==el('stage').options[0].textContent+stage || selected.value!==vehicle()) {
          selected.replaceChildren(...roster.map(r=>{
            const opt=new Option(r.driver+'車', r.vehicle);
            opt.disabled=r.vehicle!==vehicle();
            return opt;
          }));
          selected.value=vehicle();
          selected.dataset.label=el('stage').options[0].textContent+stage;
        }
        el('owner').textContent=stopping?'本機已停止。連線後將清除雲端位置。':
          sharing?'正在分享 · 離開此地圖將停止定位。':
          car.occupied && !car.mine?'已有乘客負責這台車。接手前請先與對方確認。':
          '請由乘客操作，手動回報不需定位。';
        el('last').textContent=car.fixed_at?'上次 GPS 同步 '+fleetTime(car.fixed_at):'尚無定位資料';
        show('running',sharing);
        show('start',!sharing && !stopping && el('consent').hidden);
        show('stop',sharing || lease || stopping);
        el('stop').textContent=stopping?'重試停止分享':sharing?'停止分享位置':'結束操作並釋出車輛';
        for (const btn of el('operator').querySelectorAll('button:not(#fl-stop)')) btn.disabled=busy || stopping;
        const ride=roster.find(r=>r.vehicle===vehicle());
        for (const key of ['pickup','picked']) el('operator').querySelector('[data-report="'+key+'"]').hidden=!ride.pickup;
      }
      if (sharing || lease || stopping) {
        el('view').textContent='查看車隊位置';
        el('control').textContent='管理分享與回報';
      } else el('control').textContent='分享我的車輛位置';
    }

    function render() {
      if (!dialog.open || !snapshot) return;
      controls();
      if (snapshot.phase !== 'open') return;
      board.configure(snapshot, now(),stage);
      lastFrame=frameKey();
    }

    function frameKey() {
      return localTime(new Date(now())).time + snapshot.cars.map(c=>fleetFreshness(c,now())).join();
    }

    function detach() {
      generation++;
      if (watch!==null) navigator.geolocation.clearWatch(watch);
      watch=null; queued=null;
    }

    function clearData() {
      detach();
      sharing=lease=busy=connected=failed=false;
      session++;
      sync.disconnect();
      clearTimeout(debounce);
      debounce=null;
      board.clear();
      snapshot=null;
      stage=null;
      el('stage').value='';
      el('vehicle').replaceChildren();
      el('code').value='';
      show('consent',false);
      controls();
    }

    function forget(message) {
      token=null;
      stopping=false;
      clearData();
      say(message);
    }

    function accept(result) {
      if (result.error==='closed' || result.error==='denied') {
        forget(result.error==='closed'?'車隊定位已關閉。':'邀請無效或已撤銷，請向主辦人確認。');
        return;
      }
      if (result.error) return;
      if (snapshot && Date.parse(result.now)<Date.parse(snapshot.now)) return;
      offset=Date.parse(result.now)-Date.now();
      snapshot=result;
      lastSuccess=Date.now();
      failed=false;
      if (result.phase==='open') {
        if (lease && !result.cars.some(v=>v.mine) && !stopping) {
          detach(); sharing=lease=false;
          say('這台車已由其他乘客接手，本機已停止定位。');
        }
        if (!document.hidden) {
          sync.connect(result.topic);
          if (sharing && lease && watch===null) watchGPS();
        }
      }
      render();
    }

    async function refresh() {
      if (!token || !dialog.open || document.hidden || !navigator.onLine) return;
      if (stopping) { if (!busy) stop(); return; }
      if (updating) { pending=true; return; }
      updating=true;
      const current=session;
      lastRead=Date.now();
      try {
        const result=await sync.request(token);
        if (current===session) accept(result);
      } catch {
        if (current===session) { failed=true; network(); }
      } finally {
        updating=false;
        if (pending) { pending=false; refresh(); }
      }
    }

    async function command(action,data={}) {
      const current=session;
      const result=await sync.request(token,action,vehicle(),data);
      if (current!==session || stopping) return null;
      if (result.error==='lost') {
        detach(); sharing=lease=false;
        say('操作權已移交，已停止本機定位。');
        refresh();
        return null;
      }
      if (result.error==='slow') {
        if (action==='fix') lastSend=Date.now();
        else say('剛剛已回報，請稍候再試。');
        return null;
      }
      if (result.error==='invalid') { say('無法使用這筆資料，請重新取得定位。'); return null; }
      accept(result);
      return result.error && result.error!=='busy'?null:result;
    }

    async function manage(action) {
      if (busy || stopping || !vehicle() || !dialog.open) return;
      const id=vehicle(), key=token, current=session;
      busy=true; controls();
      try {
        if (!lease) {
          let claimed=await command('claim');
          if (claimed?.error==='busy') {
            if (!confirm('已有其他乘客操作。確定接手這台車？原手機會停止更新，舊座標將清除。')) return;
            claimed=await command('claim',{takeover:claimed.revision});
          }
          if (current!==session || stopping) {
            if (key) sync.request(key,'stop',id).catch(()=>{});
            return;
          }
          if (!claimed?.cars?.some(v=>v.mine)) {
            if (claimed) say('操作權已變動，請再試一次。');
            return;
          }
          lease=true;
        }
        await action();
      } catch {
        if (current===session) { failed=true; say('連線中斷，請重新整理後確認最新狀態。'); }
      } finally {
        if (current===session) { busy=false; controls(); }
      }
    }

    // A single in-memory queue holds only the newest fix. Never replay an old fix.
    async function flush() {
      if (!queued || sending || !sharing || !lease || document.hidden || !navigator.onLine || Date.now()-lastSend<15500) return;
      const fix=queued;
      queued=null;
      if (Date.now()-fix.timestamp>20000) return;
      const run=generation;
      sending=true; lastSend=Date.now();
      try {
        const {latitude,longitude,accuracy}=fix.coords;
        const result=await command('fix',{latitude,longitude,accuracy});
        if (result && run===generation) say('定位已同步。');
      } catch {
        if (run===generation) { failed=true; network(); say('未能同步這筆定位，將等待新位置。'); }
      } finally { sending=false; }
    }

    const options={enableHighAccuracy:true,maximumAge:0,timeout:15000};
    function gpsError(error) {
      if (error.code===1) {
        detach(); sharing=false;
        say('定位權限未開啟。仍可手動回報或查看車隊位置。');
      } else say('暫時收不到定位，可重新取得或手動回報。');
      controls();
    }
    function sample(run,fix) {
      if (run!==generation || !sharing || document.hidden) return;
      queued=fix;
      flush();
    }
    function watchGPS() {
      detach();
      if (!sharing || document.hidden) return;
      const run=generation;
      say('正在取得定位…');
      try {
        watch=navigator.geolocation.watchPosition(fix=>sample(run,fix),
          e=>{ if (run===generation) gpsError(e); },options);
      } catch { gpsError({code:1}); }
    }

    async function stop() {
      detach(); sharing=false; lease=false;
      show('consent',false);
      if (!vehicle() || busy && stopping) return;
      lastRead=Date.now();
      const current=++session;
      busy=stopping=true;
      controls();
      try {
        const result=await sync.request(token,'stop',vehicle());
        if (current!==session) return;
        if (result.error && result.error!=='lost') { accept(result); return; }
        stopping=false;
        say('已停止分享，本機不再取得定位。');
        if (!result.error) accept(result);
        else refresh();
      } catch {
        say('已停止本機 GPS，尚未清除雲端座標。請恢復網路後重試。');
      } finally { if (current===session) { busy=false; controls(); } }
    }

    function tick() {
      if (document.hidden || !dialog.open || !token) return;
      if (snapshot && now() >= Date.parse(snapshot.closes)) return forget('活動已結束，車隊定位已關閉。');
      if (snapshot?.phase==='open') {
        if (frameKey()!==lastFrame) render();
        if (Date.now()-lastSuccess>60000 && !failed) { failed=true; network(); }
        flush();
      }
      const waiting=snapshot?.phase==='waiting';
      const delay=waiting && now()<Date.parse(snapshot.opens)?300000:connected?45000:15000;
      if (!updating && navigator.onLine && (Date.now()-lastRead>=delay || (waiting && now()>=Date.parse(snapshot.opens) && Date.now()-lastRead>5000))) refresh();
    }

    function open() {
      if (dialog.open) return;
      requested=false;
      dialog.showModal();
      dialog.scrollTop=0;
      say('');
      controls();
      if (token) refresh();
      clearInterval(pulse);
      pulse=setInterval(tick,1000);
    }
    function dismiss() {
      if ((sharing || lease || busy) && !confirm('關閉地圖會停止分享並釋出車輛。確定關閉？')) return;
      if ((lease || busy || stopping) && vehicle()) {
        const id=vehicle(), key=token;
        stopRetry=()=>sync.request(key,'stop',id).then(()=>{stopRetry=null;}).catch(()=>{});
        stopRetry();
        stopping=false;
      }
      clearInterval(pulse);
      clearData();
      dialog.close();
      markNav('top'); syncNavigation();
      maybeRemindGift();
    }
    function inviteOpen() {
      if (requested && !document.querySelector('dialog[open]')) open();
    }
    document.addEventListener('click',e=>{
      if (!e.target.closest('a[href="#fleet"]')) return;
      e.preventDefault();
      open();
    });
    window.addEventListener('hashchange',()=>{
      const next=extract(location.hash);
      if (!next && location.hash!=='#fleet') return;
      scrub();
      if (next && next!==token) {
        if (lease || busy || stopping) {
          say('請先停止分享並釋出車輛，再開啟另一份邀請。');
          return;
        }
        clearData(); token=next;
        if (dialog.open) { controls(); refresh(); return; }
      }
      requested=true;
      inviteOpen();
    });
    for (const id of ['gathering-dialog','gift-dialog']) byId(id).addEventListener('close',()=>setTimeout(inviteOpen,0));
    setTimeout(inviteOpen,0);
    el('close').onclick=dismiss;
    dialog.oncancel=e=>{e.preventDefault();dismiss();};
    el('view').onclick=()=>{ mode=false; show('consent',false); controls(); board.map?.invalidateSize(); };
    el('control').onclick=()=>{ mode=true; controls(); };
    el('access').onsubmit=e=>{
      e.preventDefault();
      const next=extract(el('code').value);
      if (!next) return say('請貼上主辦人提供的完整車隊邀請連結。');
      clearData(); token=next; say(''); controls(); refresh();
    };
    el('forget').onclick=async()=>{
      if (busy) return;
      if (lease || stopping) await stop();
      if (!stopping) forget('已清除本頁邀請。');
    };
    el('refresh').onclick=()=>{
      if (!stopping) say('');
      if (board.tiles && !el('map-note').hidden) { el('map-note').hidden=true; board.tiles.redraw(); }
      refresh();
    };
    el('stage').onchange=e=>{ stage=e.target.value===''?null:Number(e.target.value); render(); };
    el('all').onclick=()=>board.fit();
    el('target').onclick=()=>board.focus();
    el('me').onclick=()=>{
      if (!board.map || !navigator.geolocation) return say('無法取得本機位置。');
      if (!confirm('取得一次我的位置，只在自己手機的地圖上顯示，不會上傳車隊。')) return;
      const current=session;
      navigator.geolocation.getCurrentPosition(pos=>{ if (current===session) board.locate(pos); },
        ()=>{if(current===session) say('無法取得位置，仍可查看車隊。');},options);
    };
    el('start').onclick=()=>{ show('consent',true); controls(); };
    el('cancel').onclick=()=>{ show('consent',false); controls(); };
    el('agree').onclick=()=>{
      show('consent',false);
      if (!navigator.geolocation) { controls(); return say('瀏覽器不支援定位，請使用手動回報。'); }
      manage(()=>{ sharing=true; watchGPS(); });
    };
    el('quick-stop').onclick=el('stop').onclick=stop;
    el('retry').onclick=watchGPS;
    el('once').onclick=()=>{
      const run=generation;
      say('正在取得新位置，兩次同步至少相隔 15 秒。');
      navigator.geolocation.getCurrentPosition(fix=>sample(run,fix),e=>{if(run===generation)gpsError(e);},options);
    };
    for (const button of dialog.querySelectorAll('[data-report]')) button.onclick=()=>manage(async()=>{
      const state=button.dataset.report;
      if (await command('report',{state})) say('已回報 · '+fleetReports[state]);
    });
    window.addEventListener('offline',()=>{ sync.disconnect();connected=false;failed=true;network(); });
    window.addEventListener('online',()=>{ stopRetry?.(); if(dialog.open) refresh(); });
    document.addEventListener('visibilitychange',async()=>{
      if (!dialog.open) return;
      if (document.hidden) { detach(); sync.disconnect(); connected=false; }
      else {
        await refresh();
        tick();
      }
    });
    window.addEventListener('pagehide',()=>{
      if (dialog.open && (lease || stopping || busy) && vehicle()) sync.request(token,'stop',vehicle()).catch(()=>{});
      clearInterval(pulse);
      clearData();
      token=null;
      if (dialog.open) dialog.close();
    });
  }
})();
