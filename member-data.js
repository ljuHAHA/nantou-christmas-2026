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
  ]
};
