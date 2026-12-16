// 地圖集中於此。集合卡沿用 meeting 行程的地圖。
// 站點為既有車站參考座標。東出口以主辦人提供的路名搜尋。
const douliu = {
  name: '斗六火車站', coords: [23.711917,120.541194],
  exit: '東出口－民生路', time: '10:00',
  note: '請於東出口等候，實際抵達時間依當日路況及群組通知為準。',
  get location() { return this.name + ' ' + this.exit; },
  get estimate() { return this.time + ' 左右'; }
};

const trip = {
  maps: {
    bike: 'https://maps.app.goo.gl/mb5nEWLnYFTgHMV58?g_st=il',
    craft: 'https://maps.app.goo.gl/56uV7WQkdVV3ZZB46?g_st=ic',
    green: 'https://www.google.com/maps/search/?api=1&query=台中草悟道',
    craftPark: 'https://maps.app.goo.gl/nEu3ic35MmgjWyBM6?g_st=il',
    greenPark: 'https://maps.app.goo.gl/NZKcHLdQKqAVgcPx8?g_st=il',
    pearPark: 'https://maps.app.goo.gl/mCtCSbaKSMGyjXdb9?g_st=il',
    douliu: 'https://www.google.com/maps/search/?api=1&query=' + douliu.location.replace(/[ －]/g, '+'),
    hsr: 'https://www.google.com/maps/search/?api=1&query=高鐵台中站',
    pear: 'https://maps.app.goo.gl/Ky1RFCyMcwF39EzK8?g_st=ic',
    church: 'https://www.google.com/maps/search/?api=1&query=福氣教會+高雄市仁武區高鐵路1088號',
    lunch: 'https://www.google.com/maps/search/?api=1&query=素萍小吃+南投縣水里鄉民族路298號',
    hotel: 'https://www.google.com/maps/search/?api=1&query=四蒔旅宿+南投縣魚池鄉有水巷40號',
    dinner: 'https://maps.app.goo.gl/qQZPMcvLq65ax7Fi7?g_st=ic',
  },

  // WGS84 地點標記。來源與查核方式見 MAP-SOURCES.md。
  places: {
    bike: {
      name: '旅人租車（水社店）', address: '南投縣魚池鄉水社村中山路108號', icon: 'bike',
      coords: [23.865853, 120.9122621], photo: './assets/lakeside.webp',
      photoLabel: '向山自行車道風景', credit: '陳春寶／日月潭國家風景區管理處',
      source: 'https://media.taiwan.net.tw/zh-tw/portal/media/collection/42454_ph_20230705'
    },
    craft: {name: '手作教室・基督教宣道會 臺中堂', address: '臺中市北區漢陽街54號', coords: [24.1683149,120.671599],
      photo: './assets/guide/christmas-tree-wood-carving.webp', photoLabel: '聖誕樹手作作品參考', credit: '主辦人提供', icon: 'tree'},
    green: {name: '勤美・草悟道', coords: [24.14841,120.66478], description: '散步區域參考點，實際集合位置依當日安排。', icon: 'tree'},
    craftPark: {name: '城市車旅停車場・武漢一站', coords: [24.1679239,120.671951]},
    greenPark: {name: '雙龍停車場', coords: [24.1495636,120.6671776]},
    pearPark: {name: '臺中市北屯國民運動暨兒童運動中心停車場', coords: [24.1834186,120.6854602]},
    douliu,
    hsr: {name: '高鐵台中站', coords: [24.11167,120.61583]},
    pear: {
      name: '梨子咖啡 崇德店', address: '臺中市北屯區崇德路三段1號', coords: [24.1818373, 120.685714], placeId: 'ChIJFZ4u98AXaTQRjOTmlvr9XDs'
    },
    church: {
      name: '高雄福氣教會', coords: [22.69453, 120.3207384], placeId: 'ChIJ6_i3DBwFbjQR_BjyjCRTK7s',
      photo: 'https://lh3.googleusercontent.com/grass-cs/AABkmLdCiTlvc7fiHwzlp-g6tFxvP97qqzjx6IK0QLtWaqxLx0_mrTPVMtKSM6d11UBG1HyclL-M9mh84KN8SI5mukHG5i-c71lHzuF49y0qAgQttJ65DYYAYWL2FkJqAByvWW8Sqv5aXTBnyzEq=w480-h320-p-k-no',
      credit: 'Google Maps 地點照片', source: 'https://maps.google.com/?cid=13486964925539686652'
    },
    lunch: {
      name: '素萍小吃', coords: [23.8126362, 120.8550248], placeId: 'ChIJz93BeuMqaTQRQ7EDPgMizIo',
      photo: 'https://lh3.googleusercontent.com/grass-cs/AABkmLfiFVXcwQHJlZYo4Mp73I5w3IxsoIWtsATuMMcLKXBP05y7xEebOkyC1TyUci1ON5Eu3vhnyer1U_XxoG1eqdD26INjd4y35oa01MaQaX2ehOR116SBKDNnVB5K2mgH8Z-fXRe8=w900-h900-p-k-no',
      credit: 'Google Maps 地點照片', source: 'https://maps.google.com/?cid=10001406269803704643'
    },
    hotel: {
      name: '四蒔旅宿', icon: 'bed', coords: [23.8933759, 120.9250044], placeId: 'ChIJuYEJ9_rXaDQRab3wd6XjU5Y',
      photo: 'https://lh3.googleusercontent.com/grass-cs/AABkmLcSOtQCMP62n4AnM6-KevG0Vhx7fUhKJTCyPcCNDVnaIGYVil0H5_3fG0PWk-Jh7Wuq2mRLT8PD3Chsj3oeNKTbzuufUxmyUHua3rhygk046EvG1ejdKSu1uE1IPTP9yPtZrLVH=w480-h320-p-k-no',
      credit: 'Google Maps 地點照片', source: 'https://maps.google.com/?cid=10832251828577549673'
    },
    dinner: {
      name: '131多肉花園餐廳', address: '南投縣魚池鄉魚池街798-1號', coords: [23.903791, 120.9280996], placeId: 'ChIJJWcsNa3XaDQROY_MAdwDitw',
      photo: 'https://lh3.googleusercontent.com/grass-cs/AABkmLcoDpTiHqeTOmyeya8lCAWgez7RlwD3NUDTpDPd8NyKJp1a1BLAl7CHV_1pYTdFLjypGUpTHzpX-RBgxk-1L7m4Xvdozg0_RyveIYR0G8kF9t9whRKNtfK_M_iYjxRm-f46vaM=w480-h320-p-k-no',
      credit: 'Google Maps 地點照片', source: 'https://maps.google.com/?cid=15891518478588088121'
    },
  },

  parking: {
    bike: {label: '水社店租車點', rate: '設有停車場，海報標示免費停車。', note: '停放位置與適用條件以店家當日公告為準。', map: 'bike'},
    craft: {label: '手作教室附近', rate: 'NT$60／小時，當日最高 NT$200', map: 'craftPark'},
    green: {label: '勤美附近', rate: 'NT$30／小時', map: 'greenPark'},
    pear: {label: '梨子咖啡附近', rate: 'NT$10／半小時', note: '松竹路也有很多停車格可停哦！', map: 'pearPark'}
  },
  courseVideo: 'https://www.instagram.com/reel/DgbxEVrxyio/?dmpr=MXUzZjloa2JhbXBjaw==',
  menus: {
    dinner: {
      folder: 'garden-131', extension: 'jpg',
      categories: [
        ['單點', ['招牌菜・風味菜', '炸物・烘蛋・青菜', '主食・湯品・素食']],
        ['合菜與宴席', ['雙人套餐・四至六人合菜', '八人合菜', '十人合菜', '五福・七福合菜', '龍躍盛宴']]
      ]
    },
    lunch: {
      folder: 'suping', extension: 'jpg', phone: '0975-294007',
      categories: [['點菜單', ['素萍小吃點菜單']]],
      prices: [
        ['飯類', [['雞肉飯','大 60／小 45'],['滷肉飯','大 60／小 45'],['綜合飯','大 60／小 45'],['雞肉便當','90'],['滷肉便當','90'],['燒肉飯','70']]],
        ['麵類', [['擔仔麵（乾、湯；黃、意、陽）','40'],['酢醬麵','45'],['炒麵','大 35／小 25']]],
        ['湯類', [['虱目魚肚湯','80'],['虱目魚丸湯','30'],['紫菜蛋花湯','30'],['貢丸湯','20'],['豆腐湯','20'],['綜合湯','20'],['苦瓜湯','30']]],
        ['小菜類', [['豆干','20／份'],['滷蛋','15／份'],['油豆腐','15／份'],['滷豆腐','15／份'],['荷包蛋','15／顆'],['海帶','20／份'],['滷筍干','40／份'],['燙青菜（地、大、空）','40／份']]]
      ]
    },
    pear: {
      folder: 'pear-cafe', extension: 'jpg', website: 'https://www.pearcafe.com.tw',
      categories: [
        ['主餐與蔬食', ['梨子饗宴 · p.9','清爽蔬食 · p.13','燉飯、焗烤 · p.15','義大利麵 · p.17','時尚好蔬 · p.19','功夫飯 · p.21','秘製鍋物 · p.23']],
        ['單點、甜點與飲品', ['單點／炸物 · p.27','甜點時光 · p.29','飲品 · p.31']],
        ['獨立套餐單', ['湯品、麵包、主餐與飲品']]
      ]
    }
  },
  stationNote: '班次與接送時間待確認，依當日晚餐及高鐵班次安排。',
  rental: {
    secondShop: '南投縣魚池鄉日月村中正路305-1號',
    phones: ['0930-931210', '0906-297881'],
    services: [['return','甲租乙還'],['cal','租車不限時間'],['parking','免費停車'],['check','客戶保險'],['bike','道路救援']],
    photoDirectory: './assets/guide/rental-20261207/',
    categories: {classic: '一般自行車', assist: '電輔自行車', electric: '電動車', family: '親子及兒童車', special: '雙人及特殊車款'},
    models: [
      {photo: '01', name: '電輔登山自行車', price: 350, categories: ['assist']},
      {photo: '02', name: '電輔淑女自行車', price: 350, categories: ['assist']},
      {photo: '03', name: '電輔小折自行車', price: 350, categories: ['assist']},
      {photo: '04', name: '特殊款電動車', variant: 'A', price: 700, categories: ['electric','special']},
      {photo: '05', name: '特殊款電動車', variant: 'B', price: 700, categories: ['electric','special']},
      {photo: '06', name: '特殊款電動車', variant: 'C', price: 700, categories: ['electric','special']},
      {photo: '07', name: '特殊款電動車', variant: 'D', price: 700, categories: ['electric','special']},
      {photo: '08', name: '單人越野電動車', price: 700, categories: ['electric']},
      {photo: '09', name: '雙人協力電動車', price: 700, categories: ['electric','special']},
      {photo: '10', name: '親子雙人電動車', price: 500, categories: ['electric','family','special']},
      {photo: '11', name: '捷安特登山車', price: 200, categories: ['classic']},
      {photo: '12', name: '捷安特淑女車', price: 200, categories: ['classic']},
      {photo: '13', name: '電動單人／雙人', price: 350, categories: ['electric','special']},
      {photo: '14', name: '雙人電動協力車', price: 700, categories: ['electric','special']},
      {photo: '15', name: '20吋小童自行車', price: 200, categories: ['classic','family']},
      {photo: '16', name: '24吋大童自行車', price: 200, categories: ['classic','family']},
      {photo: '17', name: '捷安特牛奶車', price: 200, categories: ['classic']}
    ],
    routePoster: ['日月潭環湖導覽圖','./assets/guide/traveler-bike-cycling-map.webp',448,772]
  },
  days: [
    {
      date: '2026-12-25', label: '12/25（五）', theme: '日月潭聖誕漫遊',
      transportNote: '自行車實際路線與里程依當日安排。',
      events: [
        {kind: 'meeting', time: '08:00', title: '高雄福氣教會集合', detail: '高雄市仁武區高鐵路1088號', icon: 'pin', map: 'church'},
        {kind: 'departure', time: '08:15', title: '高雄福氣教會準時出發', icon: 'bus', map: 'church'},
        {time: '11:00', title: '午餐｜素萍小吃', mapLabel: '餐廳導航', detail: '南投縣水里鄉民族路298號', icon: 'meal', map: 'lunch'},
        {time: '13:00', title: '日月潭自行車環湖', feature: 'bike', icon: 'bike', map: 'bike'},
        {time: '17:30', title: '四蒔旅宿 Check-in', detail: '南投縣魚池鄉有水巷40號', icon: 'bed', map: 'hotel'},
        {time: '19:00', meal: '晚餐', icon: 'meal', map: 'dinner'},
        {period: '晚餐後', session: '晚間', title: '聖誕交換禮物', icon: 'gift', map: 'hotel', showVenue: true},
        {period: '晚間', title: '精心時刻分享', icon: 'chat', map: 'hotel', showVenue: true}
      ]
    },
    {
      date: '2026-12-26', label: '12/26（六）', theme: '台中・刻出屬於自己的聖誕回憶', english: 'MAKE YOUR OWN CHRISTMAS MEMORIES',
      transportNote: '草悟道以區域參考點估算。自由午餐、選用停車場與各車分流另計；一般回程高雄下車點待確認。',
      events: [
        {period: '早上', title: '民宿悠閒早餐', icon: 'meal', place: 'hotel'},
        {time: '10:30', title: '四蒔旅宿 Check-out', icon: 'bed', map: 'hotel'},
        {time: '10:45', title: '往台中出發', nav: 'craft', transit: true, icon: 'bus'},
        {betweenStops: true, title: '午餐自理', transit: true, icon: 'meal', detail: '含前往台中的交通時間。可路上解決，也可事先抵達手作課程地點，再走路至漢口路覓食。'},
        {time: '12:50', title: '刻一棵自己的聖誕樹', feature: 'craft', map: 'craft', icon: 'tree'},
        {time: '15:30', title: '出發勤美遛一遛', map: 'green', icon: 'bus', detail: '出發前往台中勤美、草悟道周邊散步。'},
        {time: '18:00', meal: '晚餐', minimum: 500, map: 'pear', icon: 'meal'},
        {time: '20:00', title: '出發返回高雄', icon: 'return'}
      ]
    }
  ]
};

// 各介面從同一筆餐廳資料取得晚餐名稱。
for (const day of trip.days) {
  for (const [index, event] of day.events.entries()) {
    if (event.betweenStops) {
      event.time = day.events[index - 1]?.time;
      event.until = day.events[index + 1]?.time;
    }
    if (event.meal) event.title = event.meal + '｜' + trip.places[event.map].name;
  }
}
