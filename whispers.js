'use strict';
(() => {
const sprite=document.currentScript.dataset.sprite;
const quick=[
  ['車隊日常','開慢一點啦！不要超速！','到了嗎？','等等我們啦！','出發了嗎？','我們快到了！','我們已經到了！','先不要走～～～','一路平安！','注意安全！'],
  ['搞笑互動','哈囉～','哈哈哈哈哈！','侯～～～','真的假的啦！','笑死我了！','有人睡著了嗎？','起床啦～～～','你確定嗎？','我不知道，我什麼都沒看到。','哪一車最吵？'],
  ['聖誕限定','聖誕快樂！','Merry Christmas！','叮叮噹～叮叮噹～','Ho Ho Ho！','禮物準備好了嗎？','噓～～～禮物是秘密！','不准偷看我的禮物！','聖誕老人來了！'],
  ['吃喝玩樂','肚子餓啦！','我要吃東西！','想上廁所！','我要喝咖啡！','拍照拍照！','幫我拍美一點！','可以休息一下嗎？','今天要玩得開心！'],
  ['信仰與暖心祝福','耶穌愛你！','感謝主！','平安喜樂！','阿們！','愛你們唷！','有你們真好！','願神保守我們一路平安！','God bless you！','Jesus loves you！']
];
const lines=quick.flatMap(group=>group.slice(1));
const topics=['今天哪一車最吵？','誰最有可能在車上睡著？','哪一車最早開始吃零食？','誰最有可能忘記帶牙刷？','誰的聖誕禮物最神秘？','如果要選一個人當聖誕老人，你會選誰？','用三個字形容你現在的心情。','如果聖誕老人現在坐在你旁邊，你想問他什麼？','今年最感謝的一件事是什麼？','今年最難忘的一個瞬間是什麼？','想對小組的大家說什麼？','分享一件今年經歷神恩典的事情。','明年最期待完成什麼事？','如果耶穌今天跟我們一起出遊，你想跟祂說什麼？','說一句想送給其他旅伴的祝福。'];
const stickers=['開慢一點啦！','哈囉～','哈哈哈！','真的嗎？','讚啦！','晚安～','肚子餓啦！','叮叮噹～','聖誕快樂！','噓～～～','到了嗎？','愛你們！','阿們！','耶！','傻眼！','嗨嗨！'];
const reactions=['哈哈','愛心','讚','傻眼','驚訝','阿們'];
const faces=[3,12,5,15,4,13];
const end=Date.parse('2026-12-26T23:59:00+08:00'), start=Date.parse('2026-12-25T07:00:00+08:00');
const format=new Intl.DateTimeFormat('zh-TW',{timeZone:'Asia/Taipei',hourCycle:'h23',hour:'2-digit',minute:'2-digit'});
const paths={
 send:'M3 3l18 9-18 9 3-9zm3 9h15',
 off:'M11 4 5 9H2v6h3l6 5zM16 9l6 6m-6 0 6-6',
 on:'M11 4 5 9H2v6h3l6 5zM15 8q4 4 0 8m3-11q7 7 0 14',
 vote:'M4 20V9h3v11zm7 0V4h3v16zm7 0v-7h3v7z',
 face:'M22 12a10 10 0 1 1-20 0 10 10 0 1 1 20 0M8 10v1m8-1v1M8 15q4 4 8 0'
};
function art(id,cls='wc-art'){
 const node=document.createElementNS('http://www.w3.org/2000/svg','svg');
 node.setAttribute('class',cls); node.setAttribute('aria-hidden','true');
 node.setAttribute('viewBox',paths[id]?'0 0 24 24':'0 0 120 128');
 const child=document.createElementNS(node.namespaceURI,paths[id]?'path':'use');
 if(paths[id])child.setAttribute('d',paths[id]);
 else child.setAttribute('href',sprite+'#s'+id);
 node.append(child);
 return node;
}
document.addEventListener('handbook-open',()=>{
 const el=id=>byId('wc-'+id), dialog=byId('whispers'), feed=el('feed'),input=el('input');
 const names=new Map(memberNames.map(n=>[fleetMemberId(n),n]));
 const polls=[
   ['今天哪一車最歡樂？',memberAssignments.rides.map(car=>car.vehicle)],
   ['誰最適合當聖誕老人？',[...names.keys()].sort((a,b)=>a-b).map(id=>names.get(id))],
   ['現在最想做什麼？',['吃東西','睡覺','拍照','唱歌','趕快到目的地']],
   ['今天的心情是幾分？',['1 分','2 分','3 分','4 分','5 分']],
   ['晚上最期待什麼活動？',['交換禮物','吃大餐','玩遊戲','聊天','好好睡覺']]
 ];
 const car=(id,step)=>memberAssignments[rideStages[step].key].find(v=>v.vehicle===id)?.driver+'車';
 const button=(label,fn,cls='',graphic)=>{
   const b=element('button',cls,label);b.type='button';b.onclick=fn;
   if(graphic)b.prepend(art(graphic));return b;
 };
 const show=(key,on)=>{el(key).hidden=!on;};
 let generation=0,scope,me,device,closing=0,skew=0,slot=null,account=null,trial=false;
 let reading=false,sending=false,offline=false,connected=false,locked=false,active=false;
 let nextRead=Infinity,stable=false,queued=false,failPacket=null,seen=new Set(),posts=[],picked=null;
 let sound=localRecords.get('whispers.sound')===true,ctx,mutedUntil=0,toastTimer,debounce,animTimer,compose=false;
 let onlineTimer=0,lastRead=0,previousRead=null;
 let follow=true,revision=0,sentRevision=0;
 const setText=(node,value)=>{if(node.textContent!==value)node.textContent=value;};
 function vehicleTag(person,id,label){
   const tag=element('span','wc-vehicle '+id,(person?person+' · ':'')+label);
   tag.dataset.vehicle=id;
   return tag;
 }
 // Read receipts never leave this page. Preserve only IDs within the current ten-minute window.
 function rememberRead(){
   if(me&&slot!==null&&seen.size)previousRead={me,scope,slot,seen:new Set(seen)};
 }
 const now=()=>Date.now()+skew;
 const sync=new FleetSync(()=>schedule(),v=>{connected=v;status()});
 const visible=()=>dialog.open&&!document.hidden;
 const mark=n=>document.querySelectorAll('a[href="#whispers"]').forEach(a=>{
   if(n>0)a.dataset.unread=n>99?'99+':String(n);else delete a.dataset.unread;
 });
 function status(){
   let msg=!navigator.onLine?'網路中斷，連線恢復後會自動更新':offline?'連線不穩，正在重新連線…':account&&!connected?'正在連接即時頻道，暫時定時更新':'';
   setText(el('hint'),msg);show('hint',!!msg);
   if(!navigator.onLine||offline)el('online').textContent='正在確認連線…';
 }
 function note(s){
   clearTimeout(toastTimer);
   if(!account){el('state').textContent=s;return;}
   el('toast').textContent=s;show('toast',true);
   toastTimer=setTimeout(()=>show('toast',false),2850);
 }
 const problems={limit:'先休息一下，過幾秒再試。',denied:'這支手機尚未綁定或授權已撤銷。',mismatch:'手機與選取的組員不符。',bad_key:'測試憑證不正確。',invalid:'請檢查內容，文字限 1～200 字。',exists:'這一輪已經有投票囉！',moved:'搭車階段已改變，請確認後重送。',expired:'這一輪已經結束，沒有送出。'};
 function setSound(){
   el('sound').replaceChildren(art(sound?'on':'off','icon'));
   el('sound').setAttribute('aria-pressed',String(sound));
   el('sound').setAttribute('aria-label',sound?'關閉音效':'開啟音效');
 }
 function beep(key){
   if(!sound||!visible())return;
   try{
     ctx??=new (window.AudioContext||window.webkitAudioContext)();
     if(ctx.state!=='running')return;
     const t=ctx.currentTime;
     (key==='clear'?[740,554]:key==='bell'?[988,1319,1568]:[784]).forEach((freq,i)=>{
       const x=ctx.createOscillator(),g=ctx.createGain(),at=t+i*.105;
       x.frequency.value=freq;g.gain.setValueAtTime(.038,at);
       g.gain.exponentialRampToValueAtTime(.0001,at+.26);
       x.connect(g);g.connect(ctx.destination);x.start(at);x.stop(at+.28);
     });
   }catch{}
 }
 function audioReady(){
   if(!sound)return;
   try{ctx??=new (window.AudioContext||window.webkitAudioContext)();ctx.resume().catch(()=>{});}catch{}
 }
 setSound();el('sound').onclick=()=>{
   sound=!sound;localRecords.set('whispers.sound',sound);setSound();audioReady();beep('bell');
 };
 function effect(key){
   if(!key||!visible()||!account||(key!=='clear'&&!atBottom())||(key!=='clear'&&Date.now()<mutedUntil))return;
   mutedUntil=Date.now()+3200;
   if(['bell','clear','sticker'].includes(key))beep(key);
   if(key==='sticker'||!navigator.onLine||matchMedia('(prefers-reduced-motion: reduce)').matches)return;
   const e=el('effect');e.replaceChildren();
   const layer=element('div','wc-fx wc-fx-'+key);
   if(key==='snow'||key==='heart'){
     for(let i=0;i<9;i++){
       const a=art(key);a.style.left=3+11*i+'%';a.style.animationDelay=(i%4)*.12+'s';layer.append(a);
     }
   }else layer.append(art(({clear:9,bell:8,peek:2,car:1,wait:11,hush:10,hungry:7,laugh:3})[key]));
   e.append(layer);clearTimeout(animTimer);animTimer=setTimeout(()=>e.replaceChildren(),1850);
 }
 const effects={20:'snow',22:'bell',23:'peek',1:'car',2:'wait',25:'hush',36:'heart',28:'hungry',11:'laugh'};
 function hidePanel(){picked=null;show('panel',false);el('options').replaceChildren();el('options').className='';el('caption').textContent='';
   dialog.querySelectorAll('[data-opt]').forEach(b=>b.setAttribute('aria-expanded','false'));}
 function failure(pkt){failPacket=pkt;show('failure',!!pkt);el('failure').firstChild.textContent=pkt?'未送出 · '+(pkt.kind==='say'?pkt.body:'互動訊息'):'';}
 function erase(keepDraft=false){
   posts=[];seen.clear();mark(0);stable=false;feed.replaceChildren();show('bottom',false);
   failure(null);hidePanel();follow=true;show('toast',false);el('effect').replaceChildren();
   if(!keepDraft){input.value='';compose=false;show('length',false);input.style.height='';}
 }
 function switchSlot(b){
   if(b===slot)return;
   const was=slot!==null&&account&&visible();
   if(previousRead?.slot!==b)previousRead=null;
   slot=b;erase(true);
   if(previousRead?.me===me&&previousRead.scope===scope)seen=new Set(previousRead.seen);
   if(was){if(navigator.onLine)emptyFeed();note('咻～～～剛剛的悄悄話都被聖誕老人帶走啦！');effect('clear');}
 }
 function disconnect(){
   clearTimeout(debounce);debounce=null;sync.disconnect();connected=false;stable=false;
 }
 function clearSession(keepDraft=false){
   rememberRead();generation++;disconnect();account=null;active=false;slot=null;nextRead=Infinity;closing=0;
   queued=reading=sending=false;device=me=scope=null;offline=false;
   erase(keepDraft);el('me').textContent='';
   el('online').textContent='';show('bar',false);show('room',false);show('join',true);status();
 }
 const rpc=(what,data={})=>Boarding.call('chat',{scope,member:me,...data,what});
 function leave(){if(account&&device)rpc('leave').catch(()=>{});}
 function schedule(){
   if(!active||locked||document.hidden||!navigator.onLine)return;
   if(reading){queued=true;return;}
   if(debounce)return;
   debounce=setTimeout(()=>{debounce=null;refresh()},Math.max(100,480-(Date.now()-lastRead)));
 }
 function loginScreen(message){
   show('join',true);show('room',false);show('bar',false);
   el('state').textContent=message;
 }
 function lockedScreen(res){
   clearSession();
   loginScreen(res.phase==='confirm'?'等待佳淯確認回程車次，稍後自動更新。':'請重新整理確認報到狀態。');
   nextRead=Date.now()+10000;
 }
 function closed(){
   clearSession();loginScreen(now()>=end?'聖誕旅程結束啦！謝謝每一位可愛的旅伴，下次再一起出遊！':
     now()<start?'正式悄悄話於 12/25 07:00 開放。':'悄悄話目前未開放。');
   if(now()<end)nextRead=Date.now()+(now()<start?Math.max(2000,Math.min(60000,start-now())):30000);
 }
 async function startSession(force=false){
   if(locked||document.hidden)return;
   clearSession(true);
   const token=generation;
   if(Boarding.archive)return closed();
   me=fleetMemberId(selectedPerson);
   loginScreen('正在核對活動授權…');
   try{
     const then=Date.now(),c=await rpc('clock');
     if(generation!==token)return;
     skew=Date.parse(c.now)-(then+Date.now())/2;
     if(!c.scope)return closed();
     scope=c.scope;trial=scope==='trial';closing=Date.parse(c.closes);
     device=true;
     active=true;await refresh();
   }catch{if(token===generation){offline=true;status();loginScreen('暫時無法確認授權，將自動重試。');nextRead=Date.now()+4200;}}
 }
 function accept(res){
   if(res.phase==='closed'||res.error==='closed')return closed();
   if(res.error==='expired'){nextRead=Date.now()+600;return;}
   if(res.phase!=='open'){lockedScreen(res);return;}
   if(res.member!==me||res.scope!==scope||res.bucket!==Math.floor(now()/600000)){
     nextRead=Date.now()+850;return;
   }
   switchSlot(res.bucket);
   if(!visible()){
     const ids=res.unread||res.posts?.filter(p=>p[1]!==me).map(p=>p[0])||[];
     mark(ids.filter(id=>!seen.has(id)).length);
   }else{
     const {posts:records,...identity}=res;
     account=identity;
     const openingRoom=el('room').hidden;
     show('join',false);show('room',true);show('bar',true);
     if(openingRoom)resizeDraft();
     setText(el('online'),'在線旅伴 '+res.online+' 人 ›');
     el('online').setAttribute('aria-label','查看在線旅伴，共 '+res.online+' 人');
     el('me').dataset.vehicle=res.vehicle;
     setText(el('me'),(trial?'測試 · ':'')+names.get(me)+'｜'+car(res.vehicle,res.stage));
     render(records||[]);
     if(picked==='me'&&el('options').dataset.roster!==rosterKey())details();
   }
   sync.connect(res.channel);
   nextRead=Date.now()+(visible()?11500:connected?44000:14000);
   status();clock();
 }
 async function refresh(){
   if(locked||document.hidden||!navigator.onLine)return;
   if(!active)return startSession(true);
   if(reading){queued=true;return;}
   reading=true;const token=generation,showing=visible();
   lastRead=Date.now();nextRead=Infinity;
   try{
     const through=showing&&posts.length?posts[posts.length-1][0]:null;
     const r=await rpc(showing?'read':'watch',through?{through}:{});
     if(token!==generation)return;
     if(showing!==visible()){queued=true;return;}
     if(r.now)skew=Date.parse(r.now)-(lastRead+Date.now())/2;
     offline=false;status();accept(r);
   }catch{if(token===generation){offline=true;stable=false;status();nextRead=Date.now()+4300;}}
   finally{if(token===generation){reading=false;if(queued){queued=false;schedule();}}}
 }
 function clock(){
   if(document.hidden||locked)return;
   const t=now();
   if(closing&&t>=closing){closed();return;}
   const current=Math.floor(t/600000);
   if(previousRead?.slot!==current)previousRead=null;
   if(slot!==null&&current!==slot){
     switchSlot(current);schedule();
   }
   if(account&&dialog.open){
     if(!trial&&account.stage!==2&&t>=Date.parse('2026-12-26T00:00:00+08:00')){
       lockedScreen({phase:'confirm'});return;
     }
     const sec=Math.ceil((Math.min(closing,(current+1)*600000)-t)/1000);
     setText(el('time'),[Math.floor(sec/60),sec%60].map(i=>String(i).padStart(2,'0')).join(':'));
     el('count').classList.toggle('soon',sec<=30);
   }
   if(Date.now()>=nextRead&&navigator.onLine&&(active||dialog.open||!Boarding.archive))refresh();
 }
function openPanel(mode,title){
   hidePanel();picked=mode;el('caption').textContent=title;
   const box=el('options');box.className='wc-'+mode;show('panel',true);
   dialog.querySelector('[data-opt="'+mode+'"]')?.setAttribute('aria-expanded','true');
   box.scrollTop=0;return box;
 }
 const rosterKey=()=>[account.stage,...(account.onlineIds||[])].join(',');
 function details(){
   if(!account)return;
   const y=el('options').scrollTop;
   const box=openPanel('me','正在聊天的旅伴 · '+account.online+' 人');
   box.dataset.roster=rosterKey();
   for(const id of account.onlineIds||[]){
     const person=names.get(id);
     const ride=rideFor(person,rideStages[account.stage].key);
     box.append(vehicleTag(person,ride.vehicle,ride.driver+'車'));
   }
   box.scrollTop=y;
 }
 function choose(mode){
   if(picked===mode)return hidePanel();
   if(mode==='me')return details();
   if(document.activeElement===input && mode==='stickers')input.blur();
   if(mode==='quick'){
     const box=openPanel(mode,'想說什麼？');
     let id=0;
     for(const [title,...items] of quick){
       box.append(element('h3','',title));
       for(const text of items){const i=++id;box.append(button(text,()=>post('quick',i)));}
     }
   }else if(mode==='topic')draw();
   else if(mode==='stickers'){
     const box=openPanel(mode,'聖誕貼圖 · 點一下就送出');
     stickers.forEach((label,i)=>box.append(button(label,()=>post('sticker',i+1),'wc-pick',i+1)));
   }else if(mode==='poll'){
     const poll=posts.find(p=>p[5]==='poll');
     if(poll){hidePanel();byId('wc-'+poll[0])?.scrollIntoView({block:'nearest'});return;}
     const box=openPanel(mode,'發起投票 · 每輪一題');
     polls.forEach(([title],i)=>box.append(button(title,()=>{
       const area=openPanel(mode,'確認題目');area.append(element('h3','',title),
         element('p','',optionsFor(i,account.stage).join('、')),
         button('重選',()=>{hidePanel();choose(mode);}),button('發起投票',()=>post('poll',i+1),'wc-go'));
     })));
   }
 }
 const optionsFor=(i,step)=>polls[i][1].map(v=>i?v:car(v,step));
 function draw(previous=-1){
   let id=Math.floor(Math.random()*(topics.length-(previous>=0?1:0)));
   if(previous>=0&&id>=previous)id++;
   const box=openPanel('topic','隨機聊聊');
   box.append(art(9),element('h3','',topics[id]),button('再抽一次',()=>draw(id)),
     button('分享到聊天室',()=>post('topic',id+1),'wc-go'));
 }
 function openReactions(id){
   if(picked==='react')return hidePanel();
   const box=openPanel('react','回應旅伴');
   reactions.forEach((label,i)=>{
     const old=posts.find(p=>p[0]===id)?.[7].some(a=>a[0]===i+1&&a[3]);
     box.append(button(label,()=>{hidePanel();write('react',{id,value:i+1,on:!old});},old?'wc-picked':'',faces[i]));
   });
 }
 function pollCard(id,i,stage,tally){
   const box=element('div','wc-ballot');
   const opts=optionsFor(i,stage);
   const votes=tally.filter(a=>a[0]===0),sum=votes.reduce((n,a)=>n+a[2],0);
   box.append(element('small','','車隊投票 · '+sum+' 票'),element('strong','',polls[i][0]));
   opts.forEach((opt,j)=>{
     const result=votes.find(a=>a[1]===j+1),qty=result?.[2]||0;
     const pct=sum?Math.round(qty*100/sum):0;
     const b=button('',()=>write('vote',{id,value:j+1}),result?.[3]?'wc-picked':'');
     if(i===0)b.dataset.vehicle=polls[i][1][j];
     b.style.setProperty('--pct',pct+'%');b.setAttribute('aria-pressed',String(!!result?.[3]));
     b.append(element('span','',(result?.[3]?'✓ ':'')+opt),element('small','',qty+' 票 · '+pct+'%'));
     box.append(b);
   });
   box.append(element('small','','每人一票，可改選。只顯示統計。'));return box;
 }
 function card([id,sender,stage,vehicle,sent,kind,body,tally],i,list){
   const row=element('article','wc-row'+(sender===me?' own':''));
   row.id='wc-'+id;
   const tag=element('div','wc-tag');
   tag.append(element('strong','',names.get(sender)),vehicleTag('',vehicle,car(vehicle,stage)),
     element('time','',format.format(new Date(sent))));
   if(grouped(list[i],list[i-1])){
     row.classList.add('continuation');tag.classList.add('sr-only');
   }
   row.append(tag);
   const num=Number(body), type=kind==='sticker';
   if(type){
     const decal=element('div','wc-decal');decal.append(art(num),element('b','',stickers[num-1]));row.append(decal);
   }else if(kind==='poll')row.append(pollCard(id,num-1,stage,tally));
   else{
     const bubble=element('div','wc-bubble'+(kind==='topic'?' wc-question':''));
     if(kind==='topic')bubble.append(art('gift'));
     bubble.append(document.createTextNode(kind==='topic'?topics[num-1]:kind==='quick'?lines[num-1]:body));
     row.append(bubble);
   }
   const footer=element('div','wc-replies');
   for(const [v,,count,mine] of tally){
     if(!v)continue;
     const b=button(String(count),()=>write('react',{id,value:v,on:!mine}),mine?'wc-picked':'',faces[v-1]);
     b.setAttribute('aria-pressed',String(mine));b.setAttribute('aria-label',reactions[v-1]+' '+count);
     footer.append(b);
   }
   const add=button('',()=>openReactions(id));add.append(art('face','icon'));add.setAttribute('aria-label','加入表情反應');
   const line=element('div','wc-line');
   line.append(row.lastElementChild,add);row.append(line);
   if(footer.childElementCount)row.append(footer);
   return row;
 }
 function emptyFeed(){
   const box=element('div','wc-empty');
   box.append(art(2),element('b','','這一輪，誰先開口？'),element('p','','選句快捷語，或送張貼圖打招呼！'));
   feed.append(box);
 }
 function endScroll(){
   follow=true;feed.scrollTop=feed.scrollHeight;setText(el('bottom'),'最新訊息 ↓');show('bottom',false);
 }
 const atBottom=()=>feed.scrollHeight-feed.scrollTop-feed.clientHeight<45;
 const grouped=(p,prev)=>!!prev&&prev[1]===p[1]&&prev[2]===p[2]&&prev[3]===p[3]&&
   Math.floor(Date.parse(prev[4])/60000)===Math.floor(Date.parse(p[4])/60000);
 // The server sends [id,tally] for immutable posts the browser already has.
 // A full snapshot still works after reconnection or a server rollback.
 function render(records){
   const old=new Map(posts.map(p=>[p[0],p]));
   const list=records.map(row=>{
     const cached=old.get(row[0]);
     if(row.length!==2)return row;
     if(!cached)return null;
     return JSON.stringify(row[1])===JSON.stringify(cached[7])?cached:[...cached.slice(0,7),row[1]];
   });
   if(list.includes(null)){posts=[];stable=false;schedule();return;}
   const added=list.filter(p=>!old.has(p[0]));
   const dirty=list.some((p,i)=>p!==posts[i]&&JSON.stringify(p)!==JSON.stringify(posts[i]));
   if(!stable||list.length!==posts.length||dirty){
     const y=feed.scrollTop,stick=follow||atBottom();
     const anchor=!stick&&Array.from(feed.children).find(item=>item.id&&item.offsetTop+item.offsetHeight>y);
     const dy=anchor?anchor.offsetTop-y:0;
     let intro=feed.querySelector('.wc-guide');
     if(!intro){
       intro=element('div','wc-guide');
       intro.append(element('strong','','駕駛請專心開車，聊天交給可愛的乘客們！'),
         element('span','','悄悄話每 10 分鐘自動清除，但仍請尊重彼此，因為其他旅伴可能截圖留存。'));
       feed.prepend(intro);
     }
     const ids=new Set(list.map(p=>p[0]));
     for(const id of old.keys())if(!ids.has(id))byId('wc-'+id)?.remove();
     feed.querySelector('.wc-empty')?.remove();
     let before=intro.nextElementSibling;
     list.forEach((p,i)=>{
       const prior=old.get(p[0]);
       let row=byId('wc-'+p[0]);
       if(!row)row=card(p,i,list);
       else if(row.classList.contains('continuation')!==grouped(p,list[i-1])||
               (p!==prior&&JSON.stringify(p)!==JSON.stringify(prior))){
         const fresh=card(p,i,list);
         row.replaceChildren(...fresh.childNodes);row.className=fresh.className;
       }
       if(row!==before)feed.insertBefore(row,before);
       before=row.nextElementSibling;
     });
     if(!list.length)emptyFeed();
     if(stick)endScroll();else{
       const keep=anchor&&byId(anchor.id);
       feed.scrollTop=keep?keep.offsetTop-dy:y;
       if(added.length)setText(el('bottom'),'有新訊息 ↓');
       show('bottom',!atBottom());
     }
     el('tools').querySelector('[data-opt="poll"]').lastChild.textContent=list.some(p=>p[5]==='poll')?'看投票':'投票';
     if(stable&&connected)for(const p of added){
       if(now()-Date.parse(p[4])>4500)continue;
       if(p[5]==='quick')effect(effects[p[6]]);
       if(p[5]==='sticker')effect('sticker');
     }
   }
   posts=list;seen=new Set(list.map(p=>p[0]));mark(0);stable=true;
 }
 function post(kind,value){
   const body=String(value).trim();
   if(!body||!account)return;
   if(sending){note('正在送出上一則，請稍候。');return;}
   if([...body].length>200){note('最多 200 字，請縮短一點。');return;}
   if(failPacket){note('請先重送或取消上一則。');return;}
   const id=crypto.randomUUID?.()||Array.from(crypto.getRandomValues(new Uint8Array(16)),
     (n,i)=>([4,6,8,10].includes(i)?'-':'')+n.toString(16).padStart(2,'0')).join('');
   if(kind==='say')sentRevision=revision;
   write('post',{id,kind,body});
 }
 async function write(op,args){
   if(!account||!visible()||sending)return;
   const b=slot,token=generation;
   if(b!==Math.floor(now()/600000)||now()>=closing){clock();return;}
   const packet={bucket:b,stage:account.stage,...args};
   if(packet.bucket!==b||packet.stage!==account.stage){failure(null);note('已換車或跨輪，請重新輸入。');return;}
   audioReady();sending=true;
   if(op==='post')hidePanel();
   try{
     if(!navigator.onLine)throw Error('offline');
     const r=await rpc(op,packet);
     if(token!==generation||b!==slot||now()>=(b+1)*600000||now()>=closing)return;
     if(r.error||!r.ack){
       if(['denied','mismatch','closed'].includes(r.error)||r.phase){accept(r);return;}
       if(r.error==='limit'&&op==='post')failure(packet);
       note(problems[r.error]||'沒有送出，請重試。');schedule();return;
     }
     if(op==='post'){
       failure(null);
       if(args.kind==='say'&&!compose&&revision===sentRevision&&input.value.trim()===args.body){
         input.value='';resizeDraft();
       }
     }
     schedule();
   }catch{
     if(token!==generation||slot!==b||!account)return;
     offline=true;status();
     if(op==='post')failure(packet);else note('網路中斷，請再點一次。');
   }finally{if(token===generation)sending=false;}
 }
 el('retry').onclick=()=>{if(failPacket)write('post',failPacket);};
 el('drop').onclick=()=>failure(null);
 el('hide').onclick=hidePanel;
 el('online').onclick=()=>choose('me');
 el('bottom').onclick=endScroll;
 feed.onscroll=()=>{
   if(!visible()||!feed.clientHeight)return;
   follow=atBottom();show('bottom',!follow);
 };
 // Text lives in the same textarea for the lifetime of the room. Do not
 // change its value while a candidate is selected or an earlier send awaits ACK.
 let imeEnd=-Infinity,sizeFrame=0;
 const nativeSizing=CSS.supports('field-sizing','content');
 function resizeDraft(){
   const n=[...input.value].length;
   show('length',n>=160);
   if(n>=160)setText(el('length'),n+'/200');
   if(nativeSizing||sizeFrame)return;
   sizeFrame=requestAnimationFrame(()=>{
     sizeFrame=0;
     if(!visible())return;
     input.style.height='auto';
     input.style.height=(input.scrollHeight+2)+'px';
   });
 }
 input.addEventListener('compositionstart',()=>{compose=true;revision++;});
 input.addEventListener('compositionend',()=>{compose=false;imeEnd=performance.now();resizeDraft();});
 input.onkeydown=e=>{
   if(e.key!=='Enter'||e.isComposing||compose||e.keyCode===229)return;
   if(performance.now()-imeEnd<100){e.preventDefault();return;}
   // Touch keyboards use Return for a new line. Desktop also supports Shift+Enter.
   if(e.shiftKey||matchMedia('(pointer:coarse)').matches)return;
   e.preventDefault();
   if(!e.repeat)post('say',input.value);
 };
 input.oninput=()=>{revision++;resizeDraft();};
 input.onfocus=()=>{hidePanel();layout();};
 input.onblur=()=>layout();
 el('form').onsubmit=e=>e.preventDefault();
 const send=el('send');
 send.type='button';
 send.addEventListener('pointerdown',e=>{
   if(document.activeElement===input)e.preventDefault();
 });
 send.onclick=()=>{if(!compose)post('say',input.value);};
 el('send').append(art('send','icon'));
 el('logo').append(art(2));el('hero').append(art(1));
 for(const [mode,id] of [['quick','face'],['topic','gift'],['poll','vote'],['stickers',3]]){
   const b=dialog.querySelector('[data-opt="'+mode+'"]');b.prepend(art(id,paths[id]?'icon':'wc-art'));b.onclick=()=>choose(mode);
 }
 [2,3,5,11,20,36].forEach(i=>el('chips').append(button(lines[i-1],()=>post('quick',i),'',({2:11,3:1,5:2,11:3,20:9,36:12})[i])));
 el('fold').onclick=()=>{
   const fold=!el('chips').hidden;show('chips',!fold);el('fold').textContent=fold?'展開':'收合';
   el('fold').setAttribute('aria-expanded',String(!fold));el('fold').setAttribute('aria-label',fold?'展開快捷語':'收合快捷語');
 };
 // Safari may pan the visual viewport without resizing the layout viewport.
 // Update both coordinates in a single frame and keep page scroll independent.
 const root=document.documentElement;
 let pageY=0,layoutFrame=0,unobscured=0;
 function fitViewport(){
   layoutFrame=0;
   if(!dialog.open)return;
   const vv=window.visualViewport;
   const height=Math.round(vv?.height||innerHeight);
   const top=Math.max(0,Math.round(vv?.offsetTop||0));
   const typing=document.activeElement===input;
   if(!typing && innerHeight-height<80)unobscured=innerHeight;
   const keyboard=Math.max(innerHeight,unobscured)-height>95 && (typing||innerHeight-height>95);
   dialog.style.setProperty('--chat-h',height+'px');
   dialog.style.setProperty('--chat-y',top+'px');
   dialog.classList.toggle('wc-small-screen',height<540);
   dialog.classList.toggle('wc-keyboard',keyboard);
   if(keyboard&&picked&&typing)hidePanel();
 }
 function layout(){
   if(!layoutFrame&&dialog.open)layoutFrame=requestAnimationFrame(fitViewport);
 }
 if(window.ResizeObserver)new ResizeObserver(()=>{
   if(visible()&&follow&&feed.clientHeight)feed.scrollTop=feed.scrollHeight;
 }).observe(feed);
 function launch(){
   if(dialog.open||locked)return;
   pageY=window.scrollY;unobscured=innerHeight;
   root.style.setProperty('--chat-page-y',-pageY+'px');
   root.classList.add('chat-open');
   audioReady();dialog.showModal();fitViewport();mark(0);startSession(true);
 }
 function dismiss(){
   if(!dialog.open)return;
   leave();dialog.close();hidePanel();
   root.classList.remove('chat-open');
   root.style.removeProperty('--chat-page-y');
   window.scrollTo({top:pageY,behavior:'instant'});
   account=null;posts=[];stable=false;feed.replaceChildren();el('effect').replaceChildren();show('toast',false);
   show('room',false);show('bar',false);show('join',true);
   if(active)schedule();
 }
 dialog.oncancel=e=>{e.preventDefault();if(picked)hidePanel();else dismiss();};
 el('close').onclick=dismiss;
 document.addEventListener('click',e=>{
   const link=e.target.closest('a[href="#whispers"]');if(!link)return;
   e.preventDefault();launch();
 });
 document.addEventListener('handbook-lock',()=>{
   locked=true;dismiss();clearSession();previousRead=null;clearInterval(onlineTimer);
 });
 byId('fleet-dialog').addEventListener('close',()=>{if(!dialog.open)startSession();});
 window.addEventListener('offline',()=>{disconnect();offline=true;status();});
 window.addEventListener('online',()=>{stable=false;clock();refresh();});
 function suspend(){
   leave();disconnect();generation++;reading=sending=false;stable=false;posts=[];feed.replaceChildren();
   el('effect').replaceChildren();show('room',false);show('bar',false);hidePanel();
 }
 function resume(){
   if(document.hidden||locked)return;
   layout();clock();
   if(active){if(dialog.open)loginScreen('正在同步最新悄悄話…');refresh();}
   else startSession();
 }
 document.addEventListener('visibilitychange',()=>document.hidden?suspend():resume());
 window.addEventListener('pagehide',suspend);
 window.addEventListener('pageshow',e=>{if(e.persisted)resume();});
 window.visualViewport?.addEventListener('resize',layout);
 window.visualViewport?.addEventListener('scroll',layout);
 window.addEventListener('resize',layout);
 onlineTimer=setInterval(clock,500);
 startSession();
},{once:true});
})();
