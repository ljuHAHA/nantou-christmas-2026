// The three approved rides come from the same file as the handbook. No names in SQL.
const fs = require('node:fs');
const vm = require('node:vm');
const src = fs.readFileSync('member-data.js', 'utf8');
const rows = vm.runInNewContext(src + `
  memberAssignments.rooms.flatMap(r => r.guests).map(name =>
    [fleetMemberId(name), rideStages.map(({key}) => rideFor(name, key).vehicle)])
`);
if (rows.length !== 20 || new Set(rows.map(r=>r[0])).size !== rows.length) throw Error('Check roster');
const values=rows.map(([id,cars])=>{
  if (!Number.isInteger(id) || !cars.every(c=>/^[a-z]+$/.test(c))) throw Error('Invalid roster');
  return '('+id+",array['"+cars.join("','")+"'])";
});
console.log('insert into convoy.roster(member, cars) values\n'+values.join(',\n')+';');
