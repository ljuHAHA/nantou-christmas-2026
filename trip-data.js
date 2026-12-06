// 地圖集中於此。首頁集合卡會沿用第一天第一筆行程的地圖。
const trip = {
  maps: {
    bike: 'https://maps.app.goo.gl/e8tEWtEx5CigUJ8k6?g_st=ic',
    pear: 'https://maps.app.goo.gl/Ky1RFCyMcwF39EzK8?g_st=ic',
    church: 'https://www.google.com/maps/search/?api=1&query=福氣教會+高雄市仁武區高鐵路1088號',
    lunch: 'https://www.google.com/maps/search/?api=1&query=素萍小吃+南投縣水里鄉民族路298號',
    hotel: 'https://www.google.com/maps/search/?api=1&query=四蒔旅宿+南投縣魚池鄉有水巷40號',
    dinner: 'https://maps.app.goo.gl/qQZPMcvLq65ax7Fi7?g_st=ic',
  },

  // WGS84 地點標記。來源與查核方式見 MAP-SOURCES.md。
  places: {
    bike: {
      name: '捷安特日月潭站', address: '南投縣魚池鄉中山路163號 B1', icon: 'bike',
      coords: [23.8662042, 120.9109611], placeId: 'ChIJCayW2BHWaDQR3wdgnOUbTG8', photo: './assets/lakeside.webp',
      photoLabel: '向山自行車道風景', credit: '陳春寶／日月潭國家風景區管理處',
      source: 'https://media.taiwan.net.tw/zh-tw/portal/media/collection/42454_ph_20230705'
    },
    pear: {
      name: '梨子 崇德店', address: '臺中市北屯區崇德路三段1號', coords: [24.1818373, 120.685714], placeId: 'ChIJFZ4u98AXaTQRjOTmlvr9XDs',
      photo: 'https://taichung.travel/content/images/shops/1612/640x480_Filedata635177009145312343.jpg',
      credit: '臺中市政府觀光旅遊局', source: 'https://www.taichung.travel/zh-tw/shop/consume/3705'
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

  days: [
    {
      date: '2026-12-25', label: '12/25（五）', theme: '日月潭聖誕漫遊',
      transportNote: '自行車路線、租車費用與里程待確認。晚餐後返回四蒔旅宿的交通安排待確認。',
      events: [
        {time: '08:30', title: '高雄福氣教會出發', detail: '高雄市仁武區高鐵路1088號', icon: 'bus', map: 'church'},
        {time: '11:00', title: '午餐｜素萍小吃', detail: '南投縣水里鄉民族路298號', icon: 'meal', map: 'lunch'},
        {time: '13:00', tentative: true, title: '日月潭自行車環湖', feature: 'bike', icon: 'bike', map: 'bike'},
        {time: '17:30', title: '四蒔旅宿 Check-in', detail: '南投縣魚池鄉有水巷40號', icon: 'bed', map: 'hotel'},
        {time: '19:00', meal: '晚餐', icon: 'meal', map: 'dinner'},
        {period: '晚餐後', session: '晚間', title: '聖誕交換禮物', icon: 'gift'},
        {period: '晚間', title: '精心時刻分享', icon: 'chat'}
      ]
    },
    {
      date: '2026-12-26', label: '12/26（六）', theme: '台中聖誕驚喜之旅',
      transportNote: '部分行程尚未公布，目前僅統計已確認路段。',
      events: [
        {period: '早上', title: '民宿悠閒早餐', icon: 'meal', place: 'hotel'},
        {time: '10:30', title: '四蒔旅宿 Check-out', icon: 'bed', map: 'hotel'},
        {time: '11:00', tentative: true, title: '出發前往台中', icon: 'bus'},
        {period: '中午至下午', title: '台中聖誕驚喜行程・敬請期待', feature: 'surprise', icon: 'gift'},
        {time: '18:00', meal: '晚餐', minimum: 500, map: 'pear', icon: 'meal'},
        {period: '晚餐後', title: '返回高雄', icon: 'bus'}
      ]
    }
  ]
};

// 各介面從同一筆餐廳資料取得晚餐名稱。
for (const day of trip.days) {
  for (const event of day.events) {
    if (event.meal) event.title = event.meal + '｜' + trip.places[event.map].name;
  }
}
