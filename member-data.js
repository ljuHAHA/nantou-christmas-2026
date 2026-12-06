// 同一位組員在房間與車輛分配中使用相同名字，方便搜尋。
const memberAssignments = {
  rooms: [
    { number: '2-1', type: '雙人房', guests: ['哲宇', '德琳'] },
    { number: '2-2', type: '四人房', guests: ['柏致', '宗育', '嘉駿', '鎬宇'] },
    { number: '2-3', type: '四人房', guests: ['怡約', '以勒', '長樂', '輝雄'] },
    { number: '3-1', type: '雙人房', guests: ['力葳', '湘涵'] },
    { number: '3-2', type: '四人房', guests: ['千瑜', '孟穎', '小嫻', '昱均'] },
    { number: '3-3', type: '四人房', guests: ['佳淯', '霈洵', '若茵'] }
  ],
  rides: [
    { driver: '霈洵', passengers: ['佳淯', '若茵', '小嫻'] },
    { driver: '嘉駿', passengers: ['力葳', '湘涵'] },
    { driver: '柏致', passengers: ['以勒', '輝雄', '長樂'] },
    {
      driver: '宗育', passengers: ['鎬宇', '哲宇', '德琳'],
      pickup: { place: '斗六火車站', passengers: ['哲宇', '德琳'] }
    },
    {
      driver: '孟穎', passengers: ['千瑜', '怡約', '昱均'],
      pickup: { place: '斗六火車站', passengers: ['昱均'] }
    }
  ],
  returnRides: [
    { driver: '霈洵', passengers: ['佳淯', '若茵', '小嫻'] },
    { driver: '嘉駿', passengers: ['力葳', '湘涵', '千瑜'] },
    { driver: '長樂', passengers: ['輝雄', '怡約', '以勒'] },
    { driver: '宗育', passengers: ['鎬宇', '哲宇', '德琳', '昱均'],
      dropoff: { place: 'hsr', passengers: ['哲宇', '德琳', '昱均'] } }
  ]
};

function occupants(ride) { return [ride.driver, ...ride.passengers]; }
function rideFor(name, direction) {
  return memberAssignments[direction].find(ride => occupants(ride).includes(name));
}
function rideStats(direction) {
  const cars = memberAssignments[direction];
  const passengers = cars.reduce((sum, ride) => sum + ride.passengers.length, 0);
  const dropped = cars.reduce((sum, ride) => sum + (ride.dropoff?.passengers.length || 0), 0);
  const total = passengers + cars.length;
  return {cars: cars.length, drivers: cars.length, passengers, total, dropped, continuing: total - dropped};
}
