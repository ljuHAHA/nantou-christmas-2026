'use strict';

// Shared transport: Boarding already authenticates and refreshes status over
// the switch channel. Read the private board only on version changes/recovery.
let TripBoard;
document.addEventListener('handbook-open',()=>{
  if(!Boarding.controls?.coord || !Boarding.name)return;
  const $=id=>byId('trip-'+id), admin=Boarding.host, name=Boarding.name;
  const names=new Map(memberNames.map(n=>[fleetMemberId(n),n]));
  const kinds=['集合通知','行程變更','換車提醒','出發通知','交通及停車','用餐通知','交換禮物','其他提醒'];
  const templates=[
    [0,'大家準備集合囉！'],[3,'請各車確認乘客是否到齊。'],[3,'我們即將出發，請不要遲到。'],
    [2,'午餐後請確認自己的車輛。'],[1,'下一站集合時間有調整，請注意！'],[4,'請大家確認停車位置。'],
    [5,'晚餐時間快到了！'],[6,'交換禮物時間到啦！'],[6,'禮物千萬要包好，不要被別人發現！！'],[0,'請大家平安抵達後回報。']
  ];
  const places=['church','douliu','lunch','bike','hotel','dinner','craft','green','pear','hsr','home'];
  const place=id=>id==='home'?'返回高雄':trip.places[id]?.name;
  const fmt=t=>{const {date,time}=localTime(new Date(t));return date.slice(5).replace('-','/')+' '+time;};
  const inputTime=t=>{const {date,time}=localTime(new Date(t));return date+'T'+time;};
  const text=(tag,label,cls='')=>element(tag,cls,label);
  const button=(label,handler,cls='')=>{
    const b=text('button',label,cls);b.type='button';b.onclick=handler;return b;
  };
  function row(...items){
    const line=element('div','trip-buttons');line.append(...items);return line;
  }
  function put(node,...content){
    node.hidden=!content.length;
    node.replaceChildren(...content);
  }
  const caches=new WeakMap();
  function changed(node,key){
    if(caches.get(node)===key)return false;
    caches.set(node,key);return true;
  }
  const editor=$('editor'), fields=editor.elements, goal=$('goal'), menu=goal.elements.destination;
  const flash=element('div','trip-flash');
  flash.setAttribute('role','status');flash.hidden=true;
  let meta=Boarding.controls.coord, board, offset=0, reading=null, queued=false, locked=false;
  let timer, flashTimer, editing, lastRound, transfer, needDay=false, lastGps=0;
  const now=()=>Date.now()+offset;
  const rides=()=>memberAssignments[rideStages[meta.stage].key];
  const ride=()=>rideFor(name,rideStages[meta.stage].key);
  const driver=id=>rides().find(r=>r.vehicle===id)?.driver+'車';
  const mine=()=>board?.stops.find(s=>s.car===ride().vehicle);
  const complete=s=>['arrived','home'].includes(s.progress);
  const included=s=>!['early','skip'].includes(s.progress);
  const fresh=()=>board && board.meta.round===meta.round && board.meta.epoch===meta.epoch;
  const nearDeadline=()=>now()>=Date.parse(Boarding.controls?.until);
  const ownNotice=n=>n.mine && Date.parse(n.expires)>now();
  const errors={
    network:'網路無法連線，請恢復連線後再核對。',
    timeout:'請求逾時，請先核對最新狀態再重試。',
    denied:'沒有操作權限，請確認登入身分。',
    session:'登入授權已失效，請重新確認身分。',
    ended:'活動已結束，已停止互動服務。',
    invalid:'請檢查內容、車輛及有效時間。',
    stale:'資料版本已變更，請核對最新狀態再操作。',
    backend:'伺服器執行失敗，請稍後再試。',
    response:'尚未收到完整回應，請先核對最新狀態。',
    day:'請在 12/26 確認回程。'
  };
  const saving=new Set(), pending=new Map();
  function failure(code,what){
    if(code==='invalid' && what==='save')return '請檢查公告標題、內容、對象及有效時間。';
    if(['denied','session','revoked','changed'].includes(code) && admin)return '無法確認主辦人權限，請檢查登入狀態。';
    return errors[code]||errors.backend;
  }
  const submissionId=()=>crypto.randomUUID?.() ||
    'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g,letter=>{
      const n=crypto.getRandomValues(new Uint8Array(1))[0];
      return (letter==='x'?n&15:(n&3)|8).toString(16);
    });
  TripBoard={
    updateGPS(data){
      if(!fresh() || !meta.round || meta.round!==data.coord?.round)return;
      for(const s of board.stops){
        const vehicle=data.cars.find(c=>c.id===s.car);
        s.fix=vehicle?.fixed_at;
        s.stopped=vehicle?.stopped;
      }
      paintStops();
    },
    stopRevision:()=>fresh()?mine()?.revision:null,
    reportLocked:()=>!!meta.round && (!fresh()||!mine()||!included(mine())||complete(mine())),
    goal:()=>fresh() && board.destination && {next:board.destination,expected:board.stops.filter(included).map(s=>s.car)}
  };
  function show(message){
    const parent=byId('fleet-dialog').open?byId('fleet-dialog'):document.body;
    parent.append(flash); flash.textContent=message;flash.hidden=false;clearTimeout(flashTimer);
    flashTimer=setTimeout(()=>{flash.hidden=true;},3800);
  }
  // Keep the original id and concurrency guards until a signed read
  // settles an ambiguous write. Recovery never sends another mutation.
  async function act(what,args={},op='coord'){
    if(locked||saving.has(what))return false;
    if(nearDeadline()){show(errors.ended);return false;}
    if(!navigator.onLine){show(errors.network);return false;}
    const receipt=what==='save'?'lastSave':what==='destination'?'lastGoal':null;
    saving.add(what);
    try{
      if(receipt){
        const prior=pending.get(what);
        const signature=JSON.stringify({...args,round:null,catalog:null});
        if(prior){
          const latest=await read(true);
          if(!latest){show(prior.completed?'操作已完成，畫面尚未同步，請稍後核對。':errors.response);return false;}
          if(latest[receipt]===prior.args.submission || prior.completed){
            pending.delete(what);
            if(prior.signature===signature)return true;
            show('上次操作已完成，請核對後再送出修改。');return false;
          }
          if(latest.catalog!==args.catalog && what==='save' || latest.meta.round!==args.round && what==='destination'){
            pending.delete(what);show(errors.stale);return false;
          }
        }
        args=prior?.signature===signature?prior.args:{...args,submission:submissionId()};
        pending.set(what,{args,signature});
      }
      let result,problem;
      try{
        result=await Boarding.call(op,{what,...args});
        if(result.controls)Boarding.updateControls(result.controls);
        if(result.error)problem=result.error;
        else if(!result.ok && result.phase!=='admin')problem='response';
      }catch(error){problem=error.message;}
      if(locked)return false;
      if(!receipt){
        read();
        if(problem)show(failure(problem,what));
        return !problem;
      }
      if(!problem)pending.get(what).completed=true;
      const latest=await read(true);
      if(locked)return false;
      if(latest?.[receipt]===args.submission){
        pending.delete(what);return true;
      }
      if(!problem){
        show('操作已完成，畫面尚未同步，請稍後核對。');return false;
      }
      if(['stale','invalid','denied','session','ended'].includes(problem))pending.delete(what);
      show(failure(problem,what));return false;
    }finally{saving.delete(what);}
  }

  async function read(afterWrite=false){
    if(locked||document.hidden||!navigator.onLine||nearDeadline())return null;
    if(reading){
      if(!afterWrite){queued=true;return reading;}
      // A poll started before a POST cannot confirm that POST.
      await reading;
      return read(true);
    }
    reading=fetchBoard();
    try{return await reading;}
    finally{
      reading=null;
      if(queued){queued=false;read();}
    }
  }
  async function fetchBoard(){
    try{
      const next=await Boarding.call('coord',{what:'read'});
      if(locked||next.meta?.version<meta.version)return null;
      if(!next.meta || !Array.isArray(next.stops) || !Array.isArray(next.notices))throw Error(next.error||'response');
      const earlyChanged=admin && JSON.stringify(board?.early)!==JSON.stringify(next.early);
      board=next;
      if(earlyChanged)defaults();
      lastGps=Date.now();
      Boarding.updateCoord(next.meta);
      paint();
      const key=[meta.round,meta.epoch,mine()?.revision].join('/');
      if(lastRound!==key){
        lastRound=key;document.dispatchEvent(new Event('trip-round'));
      }
      return next;
    }catch(error){
      if(!locked&&!saving.size&&admin&&byId('boarding-admin').open)show(failure(error.message,'read'));
      return null;
    }
  }
  const reminderDue=()=>admin && meta.next!=null && now()>=Date.parse(meta.remind);
  function sync({detail:{meta:next}}){
    if(locked)return;
    const was=ride();
    const old=meta;
    meta=next;
    offset=Date.parse(meta.now)-Date.now();
    if(old.day!==meta.day || !lastRound)needDay=meta.day==='2026-12-26' && !dismissed('day');
    if(!Boarding.controls.gps.on)needDay=false;
    if(old.epoch!==meta.epoch || !lastRound){
      const r=ride();
      if(old.epoch!==meta.epoch){
        transfer=r.vehicle!==was.vehicle;
        if(transfer)show(name+'，換車囉！接下來請搭乘'+r.driver+'車。');
        const badge=document.querySelector('#personal-card .personal-fleet');
        if(badge)badge.dataset.vehicle=r.vehicle;
      }else transfer=meta.stage===1 && r.vehicle!==rideFor(name,'rides').vehicle;
      if(admin)setupVehicles();
    }
    headers();
    if(!board||board.meta.version!==meta.version)read();
    else if(admin && byId('boarding-admin').open && byId('admin-stops').open &&
      meta.round && Date.now()-lastGps>15000)read();
  }
  function dismissKey(key){return 'trip326.'+fleetMemberId(name)+'.'+key;}
  function dismissed(key){try{return sessionStorage.getItem(dismissKey(key));}catch{return false;}}
  function dismiss(key){try{sessionStorage.setItem(dismissKey(key),'1');}catch{}}
  function times(){
    clearTimeout(timer);
    if(locked)return;
    const dates=[Boarding.controls.until,meta.remind,...(board?.notices||[]).flatMap(n=>[n.starts,n.expires])];
    const next=Math.min(...dates.filter(Boolean).map(Date.parse).filter(t=>t>now()));
    if(!Number.isFinite(next))return;
    timer=setTimeout(()=>{
      if(nearDeadline()){clear();return;}
      headers();paint();read();
    },Math.max(40,next-now()+30));
  }
  function stageTo(stage,ask=true){
    const label=rideStages[stage].label;
    if(!ask||confirm('確認切換至'+label+'？換車者將停止原車定位。')){
      act('stage',{stage,epoch:meta.epoch},'manage').then(ok=>{if(ok)show('已切換至'+label+'。');});
    }
  }
  function headers(){
    const area=$('heads-up');
    const due=reminderDue(), key='move.'+meta.epoch;
    const showMove=transfer&&!dismissed(key);
    const car=ride();
    if(changed(area,[due,meta.next,meta.remind,showMove,needDay,car.driver,Boarding.controls.gps.on].join('/'))){
      const children=[];
      if(due){
        const lunch=meta.next===1;
        const b=button(lunch?'確認換車，切換至午餐後':'確認切換至回程',()=>stageTo(meta.next,false));
        children.push(text('h3',lunch?'大家午餐吃飽了嗎？':'準備前往台中囉！'),
          text('p',lunch?'接下來'+lunchChanges().map(c=>c.name).join('與')+'需要換車，是否切換至午餐後的車隊分配？':'是否切換至第二天的車隊分配？'),
          row(b,button('再等一下',()=>act('later',{next:meta.next,remind:meta.remind}),'light')));
        if(!dismissed('due.'+meta.remind)){show('車隊階段提醒已在首頁，請佳淯確認。');dismiss('due.'+meta.remind);}
      }
      if(showMove){
        children.push(row(fleetCar(car.vehicle),text('strong',name+'，換車囉！接下來請搭乘'+car.driver+'車。')),
          button('我知道了',()=>{dismiss(key);headers();},'light'));
      }
      if(needDay){
        const link=text('a','開始分享');link.href='#fleet';link.dataset.mode='share';
        const hide=()=>{needDay=false;dismiss('day');headers();};
        link.addEventListener('click',hide);
        children.push(text('p','今天準備好出發了嗎？要繼續分享車車的位置嗎？'),row(link,button('先不用',hide,'light')));
      }
      put(area,...children);
    }
    if(admin){
      const stage=byId('admin-stage');
      if(changed(stage,[meta.epoch,meta.day,meta.remind].join('/'))){
        const actions=['午餐前','午餐後','回程'].map((label,i)=>{
          const b=button(label,()=>stageTo(i),i===meta.stage?'':'light');
          b.disabled=i===meta.stage;return b;
        });
        put(stage,text('strong','目前 · '+rideStages[meta.stage].label),row(...actions),
          text('p',meta.next==null?'已切換至回程':fmt(meta.remind)+' 提醒確認「'+rideStages[meta.next].label+'」'),
          text('small','同日同車延續分享。換車者與隔日出發需重新同意。'));
      }
    }
    times();
  }

  // Notices keep a publication-time audience. A disclosure reads, never acknowledges.
  function news(list){
    const box=$('news'), visible=list.filter(ownNotice);
    if(!changed(box,JSON.stringify(visible.map(n=>[n.revision,n.viewed,n.ack]))))return;
    const open=new Set([...box.querySelectorAll('details[open]')].map(n=>n.dataset.key));
    if(!visible.length){put(box);return;}
    const title=text('h3','佳淯・主辦人公告');
    title.prepend(icon('book'));
    const cards=visible.map(n=>{
      const item=element('details','trip-post');
      const key=n.id+'.'+n.edition, ref={id:n.id,edition:n.edition};
      const summary=element('summary');
      item.dataset.key=key;
      item.classList.toggle('marked',n.important);
      summary.append(text('small',[n.pinned?'置頂':'',n.important?'重要':'',kinds[n.kind],n.ack?'已收到':n.viewed?'已查看':'未讀'].filter(Boolean).join(' · ')),
        text('strong',n.title));
      item.append(summary,text('p',n.body),text('small',fmt(n.starts)+' 發布'));
      if(n.ask&&!n.ack)item.append(button('收到！',()=>act('ack',ref)));
      item.open=open.has(key);
      item.ontoggle=()=>{if(item.isConnected && item.open && !n.viewed)act('view',ref);};
      return item;
    });
    put(box,title,...cards);
    const important=visible.find(n=>n.important&&!n.viewed&&!dismissed(n.id+'.'+n.edition));
    if(important){
      const k=important.id+'.'+important.edition;
      dismiss(k);
      const x=button('×',()=>{alert.remove();flash.hidden=true;},'light');x.setAttribute('aria-label','關閉重要提醒');
      const alert=row(text('strong','重要公告，請點開閱讀'),x);
      box.prepend(alert);
      show('佳淯發布了重要公告，請查看首頁。');
    }
  }
  function manageNews(list){
    const area=byId('admin-news');
    if(!changed(area,JSON.stringify(list)))return;
    const open=new Set([...area.querySelectorAll('details[open]')].map(n=>n.dataset.key));
    const cards=list.map(n=>{
      const item=element('details','trip-post'), ref={id:n.id,revision:n.revision};
      item.dataset.key=n.id;item.open=open.has(n.id);
      const delivered=n.audience||[], yes=[], no=[];
      for(const [id,,ack] of delivered)(ack?yes:no).push(names.get(id));
      const summary=element('summary');
      summary.append(text('strong',(n.pinned?'置頂 · ':'')+n.title),
        text('small',(n.published?delivered.filter(x=>x[1]).length+' / '+delivered.length+' 人已查看'+
          (n.ask?' · 已確認 '+yes.length+' / '+delivered.length+' 人':''):'排程 · '+fmt(n.starts))+' · 第 '+n.edition+' 版'));
      item.append(summary,text('p',n.body),text('small',fmt(n.starts)+' 至 '+fmt(n.expires)));
      if(n.published && n.ask)item.append(text('p','已確認 · '+(yes.join('、')||'尚無')),
        text('p','尚未確認 '+no.length+' 人 · '+(no.join('、')||'無')));
      item.append(row(button('編輯',()=>edit(n),'light'),button(n.pinned?'取消置頂':'置頂',()=>act('pin',ref),'light'),
        button('撤下',()=>{if(confirm('要撤下這則公告？'))act('withdraw',ref);},'light')));
      return item;
    });
    put(area,text('h3','目前公告 · '+list.length),...cards);
  }
  function draft(i){
    const [kind,body]=templates[i];
    fields.kind.value=kind;fields.headline.value=kinds[kind];fields.message.value=body;
  }
  function edit(n){
    editor.reset();
    editing=n;
    fields.kind.value=n.kind;fields.headline.value=n.title;fields.message.value=n.body;
    fields.audience.value=n.target;
    fields.starts.value=n.published?'':inputTime(n.starts);fields.starts.disabled=n.published;
    fields.expires.value=inputTime(n.expires);
    for(const k of ['important','pinned','ask'])fields[k].checked=n[k];
    editor.querySelector('button[type=submit]').textContent='確認更新';
    editor.scrollIntoView({block:'center'});
  }
  function setupVehicles(){
    const prev=fields.audience.value;
    fields.audience.replaceChildren(new Option('全體組員','all'),...rides().map(r=>new Option(r.driver+'車',r.vehicle)));
    fields.audience.value=prev||'all';
    defaults();
  }
  function setupAdmin(){
    const choices=$('template');
    choices.add(new Option('選擇常用文案…',''));
    templates.forEach(([,label],i)=>choices.add(new Option(label,i)));
    kinds.forEach((kind,i)=>fields.kind.add(new Option(kind,i)));
    choices.onchange=()=>{if(choices.value!=='')draft(+choices.value);};
    fields.expires.defaultValue=inputTime(Boarding.controls.until);
    editor.onreset=()=>{
      editing=null;fields.starts.disabled=false;
      editor.querySelector('button[type=submit]').textContent='確認發布';
    };
    editor.onsubmit=async e=>{
      e.preventDefault();
      if(saving.has('save'))return;
      if(!board && !await read(true))return show(navigator.onLine?errors.response:errors.network);
      if(!confirm(editing?'確認更新？變更內容或對象會重新統計收到人數。':'確認向所選旅伴發布公告？'))return;
      const draft=()=>JSON.stringify([...new FormData(editor).entries()]);
      const before=draft();
      const taipei=value=>value?value.slice(0,16)+':00+08:00':null;
      const args={title:fields.headline.value.trim(),body:fields.message.value.trim(),target:fields.audience.value,
        epoch:meta.epoch,catalog:board.catalog,kind:+fields.kind.value,important:fields.important.checked,
        ask:fields.ask.checked,pinned:fields.pinned.checked,starts:taipei(fields.starts.value),
        expires:taipei(fields.expires.value),id:editing?.id,revision:editing?.revision};
      if(!args.title||!args.body||Date.parse(args.expires)<=Math.max(now(),Date.parse(args.starts)||0))
        return show(failure('invalid','save'));
      if(await act('save',args)){
        if(draft()===before && editing?.id===args.id)editor.reset();
        show('公告已儲存。');
      }
    };
    places.forEach(id=>menu.add(new Option(place(id),id)));
    menu.onchange=defaults;
    goal.onsubmit=async e=>{
      e.preventDefault();
      if(saving.has('destination'))return;
      if(!fresh())return show(navigator.onLine?'請等候最新車隊資料。':errors.network);
      const cars=[...goal.querySelectorAll('input:checked')].map(b=>b.value);
      if(!cars.length)return show('請選擇至少一輛車。');
      if(board.destination===menu.value && !pending.has('destination') &&
        board.stops.every(s=>included(s)===cars.includes(s.car)))return show('已是這一站，保留目前抵達回報。');
      if(!confirm('改為「'+place(menu.value)+'」集合？這一站將重新統計。'))return;
      if(await act('destination',{round:meta.round,epoch:meta.epoch,cars,destination:menu.value}))show('已建立新的集合任務。');
    };
    byId('admin-stops').addEventListener('toggle',()=>{if(byId('admin-stops').open)read();});
  }
  // Station branches and early returns come from the same rides as the map.
  function defaults(){
    const id=menu.value;
    const expectations=rides().map(r=>{
      const ck=element('input');ck.type='checkbox';ck.value=r.vehicle;
      ck.checked=fleetExpected(id,r,board?.early||[]);
      const label=element('label');label.append(ck,r.driver+'車');return label;
    });
    $('expected').replaceChildren(...expectations);
  }
  function setProgress(s,progress){
    const label={waiting:'重設為尚未回報',arrived:'由主辦人確認抵達',early:'標記提前返程，後續預設不計入',skip:'不參與此站'}[progress];
    if(confirm(driver(s.car)+' · '+label+'？'))act('correct',{...reference(s),progress});
  }
  const reference=s=>({car:s.car,round:meta.round,epoch:meta.epoch,revision:s.revision});
  function stopLine(s,manage){
    const early=s.progress==='skip' && rides().find(r=>r.vehicle===s.car)?.earlyReturn;
    const status=early?'提前返程':{waiting:'尚未回報',skip:'不參與此站',early:'提前返程',...fleetReports}[s.progress];
    const box=element('div','trip-stop');
    const label=element('div');
    const gps=!Boarding.controls.gps.on?'暫停開放':fleetFreshness({fixed_at:s.fix,stopped:s.stopped},now());
    const title=row(fleetCar(s.car),text('strong',driver(s.car)),text('span',status,complete(s)?'done':''));
    title.dataset.vehicle=s.car;
    label.append(title,text('small',(s.manual?'主辦人手動回報 · ':'')+
      (s.reported?fleetTime(s.reported)+' · ':'')+'GPS '+gps));
    box.append(label);
    if(manage){
      const actions=element('details');
      actions.append(text('summary','調整'),row(...[['arrived','確認抵達'],['waiting','重設回報'],['early','提前返程'],['skip','不參與此站']]
        .filter(([v])=>v!==s.progress).map(([v,title])=>button(title,()=>setProgress(s,v),'light'))));
      box.append(actions);
    }
    return box;
  }
  function arrival(){
    const s=mine();
    if(!s||!included(s))return text('p',s?.progress==='early'?'這輛車已提前返程。':'這輛車不參與此站。');
    if(complete(s))return text('p',s.by_host?'主辦人已確認你的車輛抵達。':'你的車輛已由旅伴完成抵達回報。','done');
    const args=reference(s);
    return button('我們到了！',async()=>{
      if(await act('arrive',args))show(driver(s.car)+'已回報抵達。');
    });
  }
  function departures(){
    editor.closest('details').open=true;
    editor.reset();$('template').value='2';draft(2);editor.scrollIntoView({block:'center'});
  }
  function paint(){
    if(!fresh()||locked)return;
    const list=board.notices.filter(n=>Date.parse(n.expires)>now());
    news(list);
    if(admin)manageNews(list);
    paintStops();
  }
  function paintStops(){
    if(!board.destination){
      if(admin)put(byId('admin-arrivals'),text('p','請選擇集合地點和這一站要到的車輛。'));
      return;
    }
    const stop=place(board.destination), expected=board.stops.filter(included), done=expected.filter(complete).length;
    const count=done+' / '+expected.length+' 輛車已抵達';
    const all=expected.length && done===expected.length;
    const id=[meta.round,meta.epoch,done,expected.length,mine()?.revision].join('/');
    if(changed($('summary'),id)){
      const link=text('a','查看車隊');link.href='#fleet';
      put($('summary'),text('small','目前集合目的地'),text('h3',stop),row(text('strong',count),link));
      put($('personal'),row(fleetCar(ride().vehicle),text('strong',driver(ride().vehicle)+' · '+stop)),arrival());
    }
    const dataKey=[id,Boarding.controls.gps.on,...board.stops.map(s=>s.revision+fleetFreshness({fixed_at:s.fix,stopped:s.stopped},now()))].join('/');
    for(const manage of admin?[true,false]:[false]){
      const area=manage?byId('admin-arrivals'):$('fleet');
      if(!changed(area,dataKey))continue;
      const content=[text('small','車隊抵達總覽'),text('h3',stop),text('strong',count+' · '+(expected.length-done)+' 輛待回報')];
      if(!manage)content.push(arrival());
      if(all){
        const hooray=row(fleetCar(ride().vehicle),text('strong','太棒啦！車隊全部到齊囉！'));
        hooray.classList.add('trip-cheer');content.push(hooray);
        if(manage)content.push(button('發布出發通知',departures));
      }
      const expanded=[...area.querySelectorAll('.trip-stop details')].map(el=>el.open);
      const lines=rides().map((r,i)=>{
        const line=stopLine(board.stops.find(s=>s.car===r.vehicle),manage);
        if(expanded[i])line.querySelector('details').open=true;
        return line;
      });
      content.push(...lines,text('small','依各車回報統計，乘客是否到齊請另行確認。未分享 GPS 也能回報。'));
      put(area,...content);
    }
  }
  function clear(){
    locked=true;board=null;clearTimeout(timer);clearTimeout(flashTimer);flash.remove();
    for(const id of ['heads-up','summary','personal','news','fleet'])put($(id));
    if(admin){editor.reset();byId('boarding-admin').hidden=true;}
  }
  if(admin)setupAdmin();
  document.addEventListener('handbook-lock',clear,{once:true});
  document.addEventListener('trip-coord',sync);
  document.addEventListener('trip-gps',({detail})=>{
    if(locked)return;
    needDay=detail.on && meta.day==='2026-12-26' && !dismissed('day');
    lastGps=0;headers();read();
  });
  sync({detail:{meta}});
},{once:true});
