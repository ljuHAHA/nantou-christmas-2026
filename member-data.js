// 同一位組員在房間與車輛分配中使用相同名字，方便搜尋。
const memberAssignments = {
  rooms: [
    { number: '2-1', type: '雙人房', guests: ['哲宇', '德琳'] },
    { number: '2-2', type: '四人房', guests: ['柏致', '宗育', '嘉駿', '鎬宇'] },
    { number: '2-3', type: '四人房', guests: ['怡約', '以勒', '長樂', '輝雄'] },
    { number: '3-1', type: '雙人房', guests: ['力葳', '湘涵'] },
    { number: '3-2', type: '四人房', guests: ['千瑜', '孟穎', '小嫻', '昱均'] },
    { number: '3-3', type: '四人房', guests: ['佳淯', '霈洵', '若茵', '雅芳'] }
  ],
  rides: [
    { driver: '霈洵', passengers: ['佳淯', '若茵', '小嫻'] },
    { driver: '嘉駿', passengers: ['力葳', '湘涵', '輝雄'] },
    { driver: '柏致', vehicle: 'loan', passengers: ['長樂', '哲宇', '德琳'],
      pickup: { place: 'douliu', passengers: ['哲宇', '德琳'] } },
    { driver: '宗育', passengers: ['雅芳', '鎬宇', '以勒'] },
    { driver: '孟穎', passengers: ['千瑜', '怡約', '昱均'],
      pickup: { place: 'douliu', passengers: ['昱均'] } }
  ],
  returnRides: [
    { driver: '霈洵', passengers: ['佳淯', '若茵', '小嫻'] },
    { driver: '嘉駿', passengers: ['力葳', '湘涵', '輝雄', '昱均'],
      dropoff: { place: 'hsr', passengers: ['昱均'] } },
    { driver: '長樂', vehicle: 'loan', passengers: ['哲宇', '德琳', '千瑜', '怡約'],
      dropoff: { place: 'hsr', passengers: ['哲宇', '德琳'] } },
    { driver: '宗育', passengers: ['雅芳', '鎬宇', '以勒'] },
    { driver: '孟穎', passengers: ['柏致'], earlyReturn: {reason: '柏致需參加好友婚禮。'} }
  ],
  vehicleLoan: { id: 'loan', owner: '宗育', collector: '鎬宇', returner: '鎬宇', exchangePlace: 'church' }
};

function occupants(ride) { return [ride.driver, ...ride.passengers]; }
function rideFor(name, direction) {
  return memberAssignments[direction].find(ride => occupants(ride).includes(name));
}
function rideStats(direction) {
  const cars = memberAssignments[direction];
  const passengers = cars.reduce((sum, ride) => sum + ride.passengers.length, 0);
  return {cars: cars.length, drivers: cars.length, passengers, total: passengers + cars.length};
}

function returnFlows() {
  const station = [], early = [], afterDinner = [];
  for (const ride of memberAssignments.returnRides) {
    for (const name of occupants(ride)) {
      if (ride.dropoff?.passengers.includes(name)) station.push(name);
      else if (ride.earlyReturn) early.push(name);
      else afterDinner.push(name);
    }
  }
  return {station, early, afterDinner};
}

function earlyReturnNote(ride) {
  return ride.driver + '載' + ride.passengers.join('、') + '直接返回高雄。' +
    ride.earlyReturn.reason + '返程時間依個別安排。';
}

// 取還車任務與正式座車分開。司機及車站一律從該方向的借用車輛取得。
function loanSteps() {
  const {id, owner, collector, returner, exchangePlace} = memberAssignments.vehicleLoan;
  const outbound = memberAssignments.rides.find(ride => ride.vehicle === id);
  const returning = memberAssignments.returnRides.find(ride => ride.vehicle === id);
  const church = trip.places[exchangePlace].name;
  const stationStep = returning.dropoff ? [{roles: [returning.driver],
    text: returning.driver + '駕駛借用車輛，先送' + returning.dropoff.passengers.join('、') + '至' + trip.places[returning.dropoff.place].name + '。'}] : [];
  return [
    [
      {roles: [collector, owner], text: collector + '至' + owner + '家取車。'},
      {roles: [collector, outbound.driver, owner], text: collector + '開至' + church + '，交給' + outbound.driver + '駕駛去程。'}
    ],
    [
      ...stationStep,
      {roles: [returning.driver, returner, owner], text: returning.driver + '將借用車輛開回' + church + '，交給' + returner + '。'},
      {roles: [returner, owner], text: returner + '將車開回' + owner + '家歸還。'}
    ]
  ];
}

function personalLoanNotes(name) {
  return loanSteps().flatMap((steps, day) => {
    const tasks = steps.filter(step => step.roles.includes(name));
    return tasks.length ? [[day === 0 ? '去程交接' : '回程交接', tasks.map(step => step.text).join('')]] : [];
  });
}

function stationGroups(day) {
  const groups = new Map();
  const rides = day === 0 ? memberAssignments.rides : memberAssignments.returnRides;
  for (const ride of rides) {
    const stop = ride.pickup || ride.dropoff;
    if (!stop) continue;
    if (!groups.has(stop.place)) groups.set(stop.place, []);
    groups.get(stop.place).push(ride);
  }
  return groups;
}
