const {test} = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const files = ['trip-data.js', 'member-data.js', 'guide-data.js', 'travel-core.js'];
const context = vm.createContext({Intl, Date});
for (const file of files) vm.runInContext(fs.readFileSync(file,'utf8'), context);
const run = code => vm.runInContext(code, context);
test('分鐘與無資料邊界，OSRM 秒只除一次', () => {
  const cases = [[0,'約 0 分鐘'],[1,'約 1 分鐘'],[7,'約 7 分鐘'],[59,'約 59 分鐘'],[60,'約 1 小時'],[61,'約 1 小時 1 分'],
    [90,'約 1 小時 30 分'],[120,'約 2 小時'],[137,'約 2 小時 17 分'],[null,'車程待確認'],[undefined,'車程待確認'],[NaN,'車程待確認'],[-1,'車程待確認']];
  for (const [input,expected] of cases) assert.equal(run('formatDuration(' + String(input) + ')'),expected);
  assert.equal(run('legText({distance:172750.9,duration:8192.6})'),'172.8 公里｜約 2 小時 17 分');
  assert.equal(run('legText({distance:null,duration:null})'),'距離待確認｜車程待確認');
});
test('依台灣集合秒數與最後一天日期切換', () => {
  for (const [time,phase] of [['2026-12-24T23:59:59Z','before'],['2026-12-25T00:00:00Z','during'],['2026-12-25T00:15:00Z','during'],
    ['2026-12-25T16:00:00Z','during'],['2026-12-26T09:00:00Z','during'],['2026-12-26T16:00:00Z','after']]) {
    assert.equal(run('scheduledProgress(new Date("' + time + '")).phase'),phase);
  }
  for (const [instant, current, next, gathering] of [
    ['2026-12-24T23:59:59Z',undefined,undefined,false],
    ['2026-12-25T00:00:00Z','08:00','08:15',true],
    ['2026-12-25T00:14:59Z','08:00','08:15',true],
    ['2026-12-25T00:15:00Z','08:15','11:00',false]
  ]) {
    const state = run('scheduledProgress(new Date("' + instant + '"))');
    assert.equal(state.start, Date.parse('2026-12-25T08:00:00+08:00'));
    assert.deepEqual([state.current?.time, state.next?.time, state.gathering], [current,next,gathering]);
  }
  assert.equal(run('dayStops(0)[0].events.map(scheduleLabel).join("/")'),'08:00/08:15');
  assert.equal(run('scheduledProgress(new Date("2026-12-25T02:00:00Z")).next.time'), '11:00');
  assert.equal(run('scheduledProgress(new Date("2026-12-25T16:01:00Z")).next.title'), '民宿悠閒早餐');
});
test('斗六東出口接人的台灣時間自成支線，主行程不繞站', () => {
  assert.equal(run('eventTime(firstDay, trip.places.douliu)'),Date.parse('2026-12-25T02:00:00Z'));
  assert.equal(run('trip.places.douliu.location'),'斗六火車站 東出口－民生路');
  assert.equal(run('trip.maps.douliu.split("query=")[1]'),'斗六火車站+東出口+民生路');
  assert.equal(run("dayStops(0).some(stop=>stop.key==='douliu')"),false);
  assert.equal(run("memberAssignments.rides.filter(r=>r.pickup).map(r=>r.driver+':'+r.pickup.passengers.join('/')).join(',')"),
    '柏致:哲宇/德琳,孟穎:昱均/以勒');
});
test('房車名單一致、沒有重複分配；地圖路段符合交通方式', () => {
  const groups = JSON.parse(run('JSON.stringify(memberAssignments)'));
  const rooms = groups.rooms.flatMap(g=>g.guests).sort();
  const cars = groups.rides.flatMap(g=>[g.driver,...g.passengers]).sort();
  assert.equal(rooms.length,new Set(rooms).size);
  assert.deepEqual(rooms,cars);
  for(const ride of groups.rides) for(const name of ride.pickup?.passengers || []) assert.ok(ride.passengers.includes(name));
  assert.equal(run('new Set(dayStops(0).map(stop=>stop.key)).size'),5);
  assert.deepEqual(JSON.parse(run('JSON.stringify(travelSections(dayStops(1))[0].stops.map(s=>s.key))')),['hotel','craft','green','pear']);
});

test('去回程依方向核對名單、換車、下車及統計', () => {
  const check = expression => JSON.parse(run('JSON.stringify(' + expression + ')'));
  const roster = check('memberAssignments.rooms.flatMap(r=>r.guests)');
  const outbound = check('memberAssignments.rides.flatMap(occupants)');
  const returning = check('memberAssignments.returnRides.flatMap(occupants)');
  assert.deepEqual(outbound.slice().sort(),roster.slice().sort());
  assert.equal(new Set(returning).size,returning.length);
  assert.ok(returning.every(name=>roster.includes(name)));
  assert.deepEqual(returning.slice().sort(),roster.slice().sort());
  assert.deepEqual(check("rideStats('rides')"),{cars:5,drivers:5,passengers:15,total:20});
  assert.deepEqual(check("rideStats('returnRides')"),{cars:5,drivers:5,passengers:15,total:20});
  const flows = check('returnFlows()');
  assert.deepEqual(flows.station,['昱均','哲宇','德琳']);
  assert.deepEqual(flows.early,['孟穎','柏致']);
  assert.equal(flows.afterDinner.length,15);
  assert.deepEqual(Object.values(flows).flat().sort(),roster.slice().sort());
  assert.deepEqual(check("rideFor('昱均','returnRides').dropoff.passengers"),['昱均']);
  assert.deepEqual(check("rideFor('長樂','returnRides').passengers"),['哲宇','德琳','千瑜','怡約']);
  assert.deepEqual(check("memberAssignments.returnRides.flatMap(occupants).filter(n=>rideFor(n,'afterLunchRides').driver!==rideFor(n,'returnRides').driver)").sort(),
    ['柏致','千瑜','哲宇','德琳','長樂','怡約','昱均'].sort());
});
test('三階段房車名單、車站與借用車交接', () => {
  const roster = code => JSON.parse(run('JSON.stringify(' + code + ')'));
  const expected = {
    rides: ['霈洵 佳淯 若茵 小嫻','嘉駿 力葳 湘涵 輝雄','柏致 鎬宇 長樂 哲宇 德琳','宗育 雅芳','孟穎 千瑜 怡約 昱均 以勒'],
    afterLunchRides: ['霈洵 佳淯 若茵 小嫻','嘉駿 力葳 湘涵 輝雄','柏致 長樂 哲宇 德琳','宗育 雅芳 鎬宇 以勒','孟穎 千瑜 怡約 昱均'],
    returnRides: ['霈洵 佳淯 若茵 小嫻','嘉駿 力葳 湘涵 輝雄 昱均','長樂 哲宇 德琳 千瑜 怡約','宗育 雅芳 鎬宇 以勒','孟穎 柏致']
  };
  for (const [key,cars] of Object.entries(expected)) {
    assert.deepEqual(roster('rideStats("' + key + '")'), {cars:5,drivers:5,passengers:15,total:20});
    assert.deepEqual(roster('memberAssignments.' + key + '.flatMap(occupants)').sort(),
      roster('memberAssignments.rooms.flatMap(r=>r.guests)').sort());
    assert.deepEqual(roster('memberAssignments.' + key + '.map(occupants)'), cars.map(car => car.split(' ')));
  }
  assert.deepEqual(roster('lunchChanges()'), [{name:'鎬宇',from:'柏致',to:'宗育'}, {name:'以勒',from:'孟穎',to:'宗育'}]);
  assert.deepEqual(roster("memberAssignments.rides.flatMap(occupants).filter(n=>rideFor(n,'rides').driver!==rideFor(n,'afterLunchRides').driver)"), ['鎬宇','以勒']);
  assert.deepEqual(roster("memberAssignments.rooms.find(r=>r.guests.includes('雅芳'))"),
    {number:'3-3',type:'四人房',guests:['佳淯','霈洵','若茵','雅芳']});
  assert.deepEqual(roster("[...stationGroups(0).get('douliu')].map(r=>[r.driver,...r.pickup.passengers])"),
    [['柏致','哲宇','德琳'],['孟穎','昱均','以勒']]);
  assert.deepEqual(roster("[...stationGroups(1).get('hsr')].map(r=>[r.driver,...r.dropoff.passengers])"),
    [['嘉駿','昱均'],['長樂','哲宇','德琳']]);
  assert.deepEqual(roster("memberAssignments.rides.flatMap(occupants).filter(name=>personalLoanNotes(name).length)").sort(),
    ['宗育','鎬宇','柏致','長樂'].sort());
  assert.deepEqual(roster("guide.packing.flatMap(g=>g.items).filter(([id])=>id==='daypack')"),[['daypack','小背包（自行車活動使用）']]);
});
test('新版行程的時間、地點與統計斷點', async () => {
  assert.equal(run('trip.days.map(d=>d.events.length).join("/")'),'8/8');
  assert.equal(run('dayStops(0).map(s=>s.key).join("/")'),'church/lunch/bike/hotel/dinner/hotel');
  assert.equal(run('dayStops(1).map(s=>s.key).join("/")'),'hotel/craft/green/pear');
  assert.deepEqual(JSON.parse(run('JSON.stringify(travelSections(dayStops(0)).map(part=>part.stops.map(s=>s.key)))')),
    [['church','lunch','bike','hotel','dinner'],['dinner','hotel']]);
  assert.equal(run('dayStops(0).at(-1).events.map(scheduleLabel).join("/")'),'晚餐後/晚間');
  assert.equal(run('dayStops(0).at(-1).events.every(e => venueLabel(e) === "活動地點：四蒔旅宿" && eventTime(trip.days[0],e) === null)'),true);
  assert.equal(await run('arrivalText(trip.days[0],trip.days[0].events.at(-1))'),'同一地點');
  assert.equal(run('trip.days[1].events[6].minimum'),500);
  for (const [instant, current, next] of [
    ['2026-12-25T19:00:00+08:00','晚餐｜131多肉花園餐廳','聖誕交換禮物'],
    ['2026-12-26T13:30:00+08:00','刻一棵自己的聖誕樹','出發勤美遛一遛'],
    ['2026-12-26T18:00:00+08:00','晚餐｜梨子咖啡 崇德店','出發返回高雄']
  ]) {
    const state=run('scheduledProgress(new Date("'+instant+'"))');
    assert.equal(state.current.title,current);
    assert.equal(state.next.title,next);
    assert.equal(run('eventTime(trip.days[0],trip.days[0].events.at(-2))'),null);
  }
});
test('台灣日曆日提醒、三日前視窗與晚餐後停止催促', () => {
  for (const [day,stage,remind] of [[10,'find',false],[11,'find',false],[12,'think',false],[18,'think',false],
    [19,'wrap',false],[21,'wrap',false],[22,'wrap',true],[23,'soon',true],[24,'soon',true],[25,'today',true],[26,'quiet',false]]) {
    const result=run('giftTiming(new Date("2026-12-'+day+'T00:01:00+08:00"))');
    assert.equal(result.stage,stage); assert.equal(result.remind,remind);
  }
  assert.equal(run('giftTiming(new Date("2026-12-25T11:00:00Z")).stage'),'quiet');
});
