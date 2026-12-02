// 地圖集中於此。首頁集合卡會沿用第一天第一筆行程的地圖。
const trip = {
  maps: {
    church: 'https://www.google.com/maps/search/?api=1&query=福氣教會+高雄市仁武區高鐵路1088號',
    lunch: 'https://www.google.com/maps/search/?api=1&query=素萍小吃+南投縣水里鄉民族路298號',
    checheng: 'https://www.google.com/maps/search/?api=1&query=車埕老街+南投縣水里鄉',
    pier: 'https://www.google.com/maps/search/?api=1&query=伊達邵碼頭+南投縣魚池鄉',
    hotel: 'https://www.google.com/maps/search/?api=1&query=四蒔旅宿+南投縣魚池鄉有水巷40號',
    dinner: 'https://www.google.com.tw/maps?cid=15891518478588088121',
    cable: 'https://www.google.com/maps/search/?api=1&query=日月潭纜車站+南投縣魚池鄉中正路102號',
    park: 'https://www.google.com/maps/search/?api=1&query=九族文化村+南投縣魚池鄉金天巷45號'
  },

  // 貼上房間及搭車的 Google 試算表分頁網址（包含 #gid=…）。
  // 權限由 Google 試算表管理。此檔案只儲存網址。
  members: {
    rooms: 'https://docs.google.com/spreadsheets/d/18Rp2FP51-sLqKBWq1KK-ogJiOdXY5wosFSGZyBzU2VI/edit#gid=0',
    rides: 'https://docs.google.com/spreadsheets/d/18Rp2FP51-sLqKBWq1KK-ogJiOdXY5wosFSGZyBzU2VI/edit#gid=26'
  },

  days: [
    {
      date: '2026-12-25',
      label: '12/25（五）',
      events: [
        { time: '08:30', title: '高雄福氣教會出發', detail: '高雄市仁武區高鐵路1088號', icon: 'bus', map: 'church' },
        { time: '11:00', title: '午餐｜素萍小吃', detail: '南投縣水里鄉民族路298號', icon: 'meal', map: 'lunch' },
        { time: '13:00', title: '車埕老街', detail: '南投縣水里鄉', icon: 'shop', map: 'checheng' },
        { time: '15:30', title: '伊達邵碼頭', detail: '南投縣魚池鄉', icon: 'boat', map: 'pier' },
        { time: '17:30', title: '四蒔旅宿 Check-in', detail: '南投縣魚池鄉有水巷40號', icon: 'bed', map: 'hotel' },
        { time: '18:30', title: '晚餐｜131多肉花園餐廳', icon: 'meal', map: 'dinner' },
        { time: '20:00', title: '聖誕交換禮物 🎁', icon: 'gift' },
        { time: '21:00', title: '精心時刻分享', icon: 'chat' }
      ]
    },
    {
      date: '2026-12-26',
      label: '12/26（六）',
      events: [
        { time: '08:30', title: '民宿早餐', icon: 'meal' },
        { time: '09:00', title: '民宿退房', icon: 'bed' },
        { time: '10:00', title: '搭纜車前往九族 🚠', detail: '日月潭纜車站', icon: 'cable', map: 'cable', mapLabel: '🚠 前往日月潭纜車站' },
        { time: '10:30', title: '九族文化村', detail: '南投縣魚池鄉金天巷45號', icon: 'mountain', map: 'park', mapLabel: '📍 查看九族文化村' },
        { time: '12:00', title: '午餐｜園區自理', icon: 'meal' },
        { time: '17:00', title: '出發返回高雄', icon: 'bus' }
      ]
    }
  ]
};
