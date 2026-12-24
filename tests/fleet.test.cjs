const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const vm=require('node:vm');
const context=vm.createContext({Date,Intl});
const run=src=>vm.runInContext(src,context);
for(const f of ['trip-data','member-data','travel-core','fleet-map']) run(fs.readFileSync(f+'.js','utf8'));

test('五台車使用固定識別，借車更換駕駛不增加車數',()=>{
  for (const k of ['rides','afterLunchRides','returnRides']) {
    assert.equal(run("memberAssignments."+k+".map(r=>r.vehicle).sort().join()"),'bell,loan,pine,snow,star');
  }
  assert.equal(run("rideStages.map(({key})=>memberAssignments[key].find(r=>r.vehicle==='loan').driver).join()"),'柏致,柏致,長樂');
});
test('車隊依台灣時間和午餐後首筆行程預選名單，使用者可另行選擇',()=>{
  const plan = s=>run("fleetSchedule(Date.parse('2026-12-"+s+"+08:00'))");
  assert.equal(plan('25T12:59:59').stage,0);
  assert.equal(plan('25T13:00:00').stage,1);
  assert.equal(plan('26T00:00:00').stage,2);
  assert.equal(plan('25T08:10:00').next,'church');
  assert.equal(plan('26T21:00:00').next,null);
  assert.equal(run("fleetDestination(rideFor('以勒','rides'),{day:0,next:'lunch'},{})"),'douliu');
  assert.equal(run("fleetDestination(rideFor('昱均','rides'),{day:0,next:'lunch'},{state:'picked'})"),'lunch');
  assert.equal(run("fleetDestination(rideFor('宗育','rides'),{day:0,next:'lunch'},{})"),'lunch');
  assert.equal(run("fleetDestination(rideFor('長樂','returnRides'),{day:1,next:null},{})"),'hsr');
  assert.equal(run("fleetDestination(rideFor('孟穎','returnRides'),{day:1,next:'pear'},{})"),null);
});
test('暫停、過期、未取得及停止均不當成即時 GPS',()=>{
  for (const [ms,expected] of [[60000,'位置分享中'],[60001,'定位更新暫停'],[300000,'定位更新暫停'],[300001,'位置可能已過期']]) {
    assert.equal(run("fleetFreshness({fixed_at:'1970-01-01T00:00:00Z'},"+ms+")"),expected);
  }
  assert.equal(run("fleetFreshness({},0)"),'尚未分享');
  assert.equal(run("fleetFreshness({stopped:true},0)"),'已停止分享');
});

test('all 20 names match their three server-enforced vehicle assignments',()=>{
  const roster=run('memberAssignments.rooms.flatMap(r=>r.guests)');
  assert.equal(roster.length,20);
  const ids=new Set();
  const sql=fs.readFileSync('supabase/convoy.sql','utf8');
  for (const name of roster) {
    context.name=name;
    const id=run('fleetMemberId(name)');
    ids.add(id);
    const cars=run("rideStages.map(({key})=>rideFor(name,key).vehicle)");
    assert.ok(sql.includes("("+id+",array['"+cars.join("','")+"'])"),name);
  }
  assert.equal(ids.size,20);
  const generated=require('node:child_process').execFileSync(process.execPath,['tools/fleet-roster.cjs'],{encoding:'utf8'});
  assert.ok(sql.includes(generated));
});
test('報到及查詢共用 20 個唯一身分，別名和空白不增加組員',()=>{
  assert.equal(run("memberNames.length"),20);
  assert.equal(run("new Set(memberNames.map(fleetMemberId)).size"),20);
  assert.equal(run("memberNames.every(n=>canonicalName(' '+n+' ' )===n)"),true);
  assert.equal(run("canonicalName(' 宜嫻 ')"),'小嫻');
  assert.equal(run("fleetMemberId('宜嫻')===fleetMemberId('小嫻')"),true);
  assert.equal(run("fleetMemberId('佳淯')"),658652);
});

test('集合任務從既有接送來源預選車輛，已提前返程者不列入後續等待',()=>{
  const expected=(key,destination,early=[])=>run(
    'memberAssignments.'+key+'.filter(r=>fleetExpected("'+destination+'",r,'+JSON.stringify(early)+')).map(r=>r.vehicle).join()');
  assert.equal(expected('rides','douliu'),'loan,snow');
  assert.equal(expected('rides','lunch'),'pine,star,loan,bell,snow');
  assert.equal(expected('afterLunchRides','bike'),'pine,star,loan,bell,snow');
  assert.equal(expected('returnRides','hsr'),'star,loan');
  for(const goal of ['craft','green','pear'])assert.equal(expected('returnRides',goal),'pine,star,loan,bell');
  assert.equal(expected('returnRides','church',['snow']),'pine,star,loan,bell');
});

test('集合目的地優先於時間推算，支線不套用至其他車輛',()=>{
  assert.equal(run("fleetDestination(memberAssignments.rides[0],{confirmed:true,expected:['loan','snow'],next:'douliu'},{})"),null);
  assert.equal(run("fleetDestination(memberAssignments.rides[2],{confirmed:true,expected:['loan','snow'],next:'douliu'},{})"),'douliu');
});
