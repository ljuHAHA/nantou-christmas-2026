'use strict';

// The two random bearer values have different lifetimes. The device survives
// logout. Only the server can activate a session after a claim or transfer.
const Boarding = (() => {
  const key='nantou.travel.v1.boarding', legacy='nantou.travel.v1.whispers.trial';
  const $=id=>document.getElementById(id);
  const names=new Map(memberNames.map(n=>[fleetMemberId(n),n]));
  const random=()=>Array.from(crypto.getRandomValues(new Uint8Array(32)),n=>n.toString(16).padStart(2,'0')).join('');
  const valid=s=>typeof s==='string' && /^[a-f0-9]{64}$/.test(s);
  const get=()=>{try{return JSON.parse(localStorage.getItem(key))||{};}catch{return {};}};
  const name=$('check-name'), pin=$('check-host'), form=$('check-form'), submit=$('check-go');
  const note=$('check-status'), again=$('check-again'), santa=$('check-santa');
  const picture=santa.getAttribute('href').split('#')[0];
  let session=get(), identity, member, ready, revoke, timer, working=false, confirming=false, replacing=false, waiting=false, enrolling=false;
  function store(v) {
    localStorage.setItem(key,JSON.stringify(v));
    session=v;
  }
  function clear(){
    if(get().token===session.token) store({device:session.device});
    identity=null; clearInterval(timer);
  }
  async function call(op,data={}) {
    const {device,token}=session;
    if(!valid(device)||!valid(token))throw Error('session');
    const ctrl=new AbortController(), timeout=setTimeout(()=>ctrl.abort(),11000);
    try {
      const res=await fetch('https://'+FleetSync.host+'/rest/v1/rpc/trip_gate',{
        method:'POST',cache:'no-store',credentials:'omit',referrerPolicy:'no-referrer',redirect:'error',
        signal:ctrl.signal,headers:{'Content-Type':'application/json',apikey:FleetSync.key},
        keepalive:['stop','leave'].includes(data.what),body:JSON.stringify({device,token,op,data})
      });
      if(!res.ok)throw Error('network');
      const v=await res.json();
      if(session.token!==token)throw Error('changed');
      if(identity && (v.error==='revoked'||v.phase==='ended')){clear();revoke();throw Error('revoked');}
      return v;
    }finally{clearTimeout(timeout);}
  }
  function show(){
    $('entry').hidden=true;
    $('checkin').hidden=false;
    window.scrollTo(0,0);
  }
  function message(text,art=4) {
    santa.setAttribute('href',picture+'#s'+art);
    note.textContent=text;
  }
  function resetName(){
    member=null;confirming=replacing=waiting=false;
    name.disabled=name.hidden=false;pin.disabled=pin.hidden=true;pin.value='';
    submit.hidden=false;submit.textContent='找到我的旅伴';
    $('check-title').textContent='你是哪位小組出遊旅伴呢？';
    $('check-help').textContent='請輸入你的名字，不用姓氏唷！';
    again.textContent='回到通關畫面';message('',2);
  }
  async function enter(value) {
    enrolling=true;
    let device=get().device;
    if(!valid(device)){
      let old;
      try{old=JSON.parse(localStorage.getItem(legacy));}catch{}
      device=valid(old?.device)?old.device:random();
    }
    // Do not expose a half-finished PIN ticket to another tab restoring a session.
    try{store({device});session={device,token:random()};}catch{return {error:'storage'};}
    return call('pin',{pin:value});
  }
  function open(v){
    identity=v; waiting=enrolling=false; clearInterval(timer);
    $('checkin').hidden=true;
    if(v.archive)store({device:session.device});
    else{
      localStorage.removeItem(legacy);
      localStorage.removeItem('nantou.travel.v1.convoy.device');
      timer=setInterval(check,20000);
    }
    ready();
  }
  function pending(v){
    show();waiting=true;enrolling=false; member=v.member;
    name.hidden=pin.hidden=submit.hidden=true;
    $('check-title').textContent=names.get(member)+'，等佳淯確認囉！';
    $('check-help').textContent='換機識別碼';
    message(v.tag.slice(0,8).toUpperCase(),11);
    again.textContent='取消申請';
    const hint=document.createElement('small');
    hint.textContent='請在 10 分鐘內當面或私訊佳淯核對識別碼，核准後會自動進入。';
    note.append(hint);
    clearInterval(timer);timer=setInterval(check,3200);
  }
  async function check(){
    if(working||enrolling||document.hidden||identity?.archive||!session.token)return;
    working=true;
    try{
      const v=await call('status');
      if(v.phase==='in' && names.has(v.member)){
        if(!identity) open(v);
        else if(identity.member!==v.member)revoke();
        else identity=v;
      }else if(v.phase==='pending'){
        if(!waiting)pending(v);
      }else if(!identity){
        clear();
        if(waiting){message('申請未核准或已逾時，請重新報到。');again.textContent='回到通關畫面';waiting=false;}
      }
    }catch{
      if(!identity&&!waiting)$('entry-feedback').textContent='暫時無法確認登入，請連網後重新整理。';
    }finally{working=false;}
  }
  form.onsubmit=async e=>{
    e.preventDefault();if(working||waiting)return;
    const who=canonicalName(name.value);
    if(!member){
      if(!memberNames.includes(who)){message('侯～～～找不到你耶！記得不用輸入姓氏唷！');return;}
      member=fleetMemberId(who);name.value=who;
      if(who==='佳淯'){
        name.hidden=name.disabled=true;pin.hidden=pin.disabled=false;
        $('check-title').textContent='佳淯，歡迎回來！';
        $('check-help').textContent='請輸入八位數主辦人 PIN';
        submit.textContent='確認主辦人身分';again.textContent='重新輸入姓名';
        message('',9);pin.focus();return;
      }
    }
    working=submit.disabled=true;
    try{
      name.disabled=true;
      const attempt=call('login',{member,pin:pin.value,confirm:confirming,replace:replacing});
      pin.value='';
      const v=await attempt;
      if(v.phase==='in'||v.phase==='pending')store(session);
      if(v.phase==='in' && names.has(v.member))return open(v);
      if(v.phase==='pending')return pending(v);
      if(v.phase==='confirm' && v.member===member && pin.hidden){
        confirming=true;name.hidden=true;
        $('check-title').textContent='確定你是'+names.get(member)+'嗎？';
        $('check-help').replaceChildren('確認後將綁定此裝置，',document.createElement('br'),'請不要使用其他旅伴的名字唷！');
        submit.textContent='沒錯，就是我！';again.textContent='重新輸入';
        message('',2);return;
      }
      if(v.error==='taken'){
        confirming=false;replacing=true;name.hidden=true;
        $('check-title').textContent='這位小組旅伴已經報到啦！';
        $('check-help').textContent='如果你換手機了，請向佳淯申請重新綁定。';
        submit.textContent='申請更換裝置';again.textContent='重新輸入姓名';
        message(pin.hidden?'':'換機請再輸入主辦人 PIN，並用原手機核准。',10);
        return;
      }
      if(v.error==='pin'){message('主辦人 PIN 不正確，請再確認。');pin.focus();return;}
      resetName();
      message(({device:'這部裝置已綁定其他旅伴。若誤綁，請先聯絡佳淯解除綁定。',ticket:'報到時間已過，請回到通關畫面。',
        limit:'嘗試次數已達上限，請等 10 分鐘再試。'})[v.error]||'請回到通關畫面重新報到。');
    }catch{resetName();message('連線中斷，請重新整理確認報到結果。');}
    finally{working=submit.disabled=false;}
  };
  again.onclick=async()=>{
    if(working)return;
    if(waiting){
      try{if((await call('cancel')).phase!=='out')return check();}
      catch{message('連線中斷，請重新整理確認申請狀態。');return;}
    }else if(member){resetName();name.focus();name.select();return;}
    clear();location.reload();
  };
  window.addEventListener('storage',e=>{
    if(e.key!==key&&e.key!==null)return;
    const current=get();
    if(enrolling&&!current.token&&current.device===session.device)return;
    if(session.token!==current.token)location.reload();
  });
  document.addEventListener('visibilitychange',check);
  window.addEventListener('online',check);
  window.addEventListener('pageshow',e=>{if(e.persisted)check();});
  return {
    get name(){return names.get(identity?.member)||null;},get host(){return !!identity?.host;},
    get stage(){return identity?.stage??0;},get archive(){return !!identity?.archive;},
    init(onOpen,onLock){ready=onOpen;revoke=onLock;return check();},
    enter, show, call, archiveBook(){open({archive:true});},
    async logout(){if(!identity.archive&&(await call('logout')).phase!=='out')throw Error('logout');clear();}
  };
})();
document.addEventListener('handbook-open',()=>{
  if(!Boarding.host)return;
  const panel=byId('boarding-admin'), body=byId('admin-body'), notice=byId('admin-note');
  const names=new Map(memberNames.map(n=>[fleetMemberId(n),n]));
  let busy=false, last='',expiry;
  panel.hidden=false;
  const button=(label,what,data={},question='',cls='')=>{
    const b=element('button',cls,label);
    b.type='button';
    b.onclick=()=>{if(!question||confirm(question))manage(what,data);};
    return b;
  };
  function render(v){
    const out=document.createDocumentFragment();
    const title=text=>out.append(element('h3','',text));
    const row=(label,...actions)=>{
      const line=element('div','admin-row');
      if(label)line.append(element('span','',label));
      line.append(...actions);out.append(line);
    };
    out.append(button('更新狀態','read'));
    title('換機申請 · '+v.pending.length);
    if(v.pending.length)out.append(element('p','','請當面或私訊本人核對識別碼，再核准裝置。'));
    for(const {id,tag,replace} of v.pending){
      const label=names.get(id)+' · '+tag.slice(0,8).toUpperCase();
      row(label,button(replace?'核准換機':'核准','approve',{tag},'已和 '+label+' 核對？'+(replace?'舊裝置將立即失效。':'')),
        button('拒絕','reject',{tag},'拒絕 '+label+' 的申請？','warn'));
    }
    title((v.trip?'正式':'測試')+'車隊階段');
    row('',...['午餐前','午餐後','回程'].map((label,stage)=>{
      const b=button(label,'stage',{stage},'確認切換至'+label+'？所有車輛需要重新同意分享定位。',stage===v.stage?'active':'');
      b.disabled=stage===v.stage;return b;
    }));
    title('測試開關');
    for(const [key,label,what] of [['gpsTest','GPS','gps'],['chatTest','悄悄話','room']]){
      const [on,available,closes]=v[key];
      const until=new Intl.DateTimeFormat('zh-TW',{timeZone:'Asia/Taipei',month:'numeric',day:'numeric',hour:'2-digit',minute:'2-digit',hour12:false}).format(new Date(closes));
      const b=button(!available?'已截止':on?'停止測試':'開放測試',what,{on:!on},on?'停止並清除本次'+label+'測試資料？':'在原期限內開放'+label+'測試？');
      b.disabled=!available;
      row(label+' · 至 '+until,b);
    }
    const count=v.roster.filter(x=>x.bound).length;
    title('已報到 '+count+' · 尚未報到 '+(v.roster.length-count)+' · 在線 '+v.roster.filter(x=>x.online).length);
    for(const {id,bound,online} of v.roster){
      const label=names.get(id);
      const unbind=button('解除綁定','unbind',{target:id},'解除 '+label+' 的裝置並撤銷登入權限？下次報到需再核准換機。','warn');
      row(label+' · '+(online?'在線':bound?'已綁定':'尚未報到'),...(bound&&label!==Boarding.name?[unbind]:[]));
    }
    title('悄悄話 · '+(!v.room?'未開放':v.posts.length+' 則'));
    if(v.posts.length)out.append(button('清空這一輪','clear',{bucket:v.bucket},'清空本輪悄悄話、投票和反應？'));
    for(const [id,m,kind,body] of v.posts){
      row(names.get(m)+' · '+(kind==='say'?body:({poll:'投票',topic:'話題',quick:'快捷語',sticker:'貼圖'})[kind]+' #'+body),
        button('刪除','remove',{id,bucket:v.bucket},'刪除這則訊息及相關互動？','warn'));
    }
    body.replaceChildren(out);
  }
  function empty(){last='';body.replaceChildren();clearTimeout(expiry);}
  async function manage(what='read',data={}){
    if(!panel.open||busy||document.hidden)return;
    busy=true;
    try{
      const v=await Boarding.call('manage',{...data,what});
      if(!panel.open||document.hidden)return;
      if(v.phase!=='admin'){
        notice.textContent=v.error==='day'?'請在 12/26 確認回程，去程只能選午餐前或午餐後。':'狀態已改變，請更新後再確認。';return;
      }
      const next=JSON.stringify({...v,now:null});
      if(next!==last){
        render(v);last=next;
        clearTimeout(expiry);
        expiry=setTimeout(empty,Math.max(0,Date.parse(v.until)-Date.parse(v.now)));
      }
      notice.textContent=what==='read'?'':'已更新。';
    }catch{notice.textContent='暫時無法確認，請重新整理後核對。';}
    finally{busy=false;}
  }
  panel.ontoggle=()=>panel.open?manage():empty();
  document.addEventListener('visibilitychange',()=>document.hidden?empty():manage());
  setInterval(()=>manage(),5500);
},{once:true});
