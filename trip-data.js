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

  // WGS84 地點標記。來源與查核方式見 MAP-SOURCES.md。
  places: {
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
    checheng: {
      name: '車埕老街', coords: [23.8333429, 120.8651062], placeId: 'ChIJ3wUUsTQraTQRqfIoFuxOjIE',
      photo: 'https://www.welcometw.com/wp-content/uploads/2020/07/%E8%80%81%E8%A1%97-1024x682.jpg',
      credit: '@ying____jun／南投旅遊網', source: 'https://travel.nantou.gov.tw/article/車埕一日遊/'
    },
    pier: {
      name: '伊達邵碼頭', coords: [23.84974, 120.92967], placeId: 'ChIJeZCOJdjVaDQRGNYPuf8Ka-g',
      photo: 'https://www.sunmoonlake.gov.tw/fapi/Image?type=Attraction&id=3144&refid=149&l=1&w=480&h=288',
      credit: '日月潭國家風景區管理處', source: 'https://www.sunmoonlake.gov.tw/attractions/Attractions?A=20&Id=149'
    },
    hotel: {
      name: '四蒔旅宿', icon: 'bed', coords: [23.8933759, 120.9250044], placeId: 'ChIJuYEJ9_rXaDQRab3wd6XjU5Y',
      photo: 'https://lh3.googleusercontent.com/grass-cs/AABkmLcSOtQCMP62n4AnM6-KevG0Vhx7fUhKJTCyPcCNDVnaIGYVil0H5_3fG0PWk-Jh7Wuq2mRLT8PD3Chsj3oeNKTbzuufUxmyUHua3rhygk046EvG1ejdKSu1uE1IPTP9yPtZrLVH=w480-h320-p-k-no',
      credit: 'Google Maps 地點照片', source: 'https://maps.google.com/?cid=10832251828577549673'
    },
    dinner: {
      name: '131多肉花園餐廳', coords: [23.903791, 120.9280996], placeId: 'ChIJJWcsNa3XaDQROY_MAdwDitw',
      photo: 'https://lh3.googleusercontent.com/grass-cs/AABkmLcoDpTiHqeTOmyeya8lCAWgez7RlwD3NUDTpDPd8NyKJp1a1BLAl7CHV_1pYTdFLjypGUpTHzpX-RBgxk-1L7m4Xvdozg0_RyveIYR0G8kF9t9whRKNtfK_M_iYjxRm-f46vaM=w480-h320-p-k-no',
      credit: 'Google Maps 地點照片', source: 'https://maps.google.com/?cid=15891518478588088121'
    },
    cable: {
      name: '日月潭纜車站', coords: [23.85213, 120.93475], placeId: 'ChIJWWFEwXjWaDQRNSqytAMNbtQ',
      photo: 'https://www.sunmoonlake.gov.tw/fapi/Image?type=Attraction&id=246&refid=58&l=1&w=480&h=288',
      credit: '日月潭國家風景區管理處', source: 'https://www.sunmoonlake.gov.tw/attractions/Attractions?A=20&Id=58'
    },
    park: {
      name: '九族文化村', coords: [23.8653282, 120.9481868], placeId: 'ChIJB8caq4_WaDQRxkTmSZXEj1c',
      photo: 'https://www.sunmoonlake.gov.tw/fapi/Image?type=Attraction&id=69&refid=13&l=1&w=480&h=288',
      credit: '日月潭國家風景區管理處', source: 'https://www.sunmoonlake.gov.tw/attractions/Attractions?A=20&Id=13'
    }
  },

  ropeway: {
    terminal: [23.860555, 120.950744], name: '九族文化村站（觀山樓）',
    km: 1.877, minutes: 7, source: 'https://www.ropeway.com.tw/page/about/index.aspx?kind=32'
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
        { time: '08:30', title: '民宿早餐', icon: 'meal', place: 'hotel' },
        { time: '09:00', title: '民宿退房', icon: 'bed', place: 'hotel' },
        { time: '10:00', title: '搭纜車前往九族 🚠', detail: '日月潭纜車站', icon: 'cable', map: 'cable', mapLabel: '🚠 前往日月潭纜車站' },
        { time: '10:30', title: '九族文化村', detail: '南投縣魚池鄉金天巷45號', icon: 'mountain', map: 'park', arrival: 'ropeway', mapLabel: '📍 查看九族文化村' },
        { time: '12:00', title: '午餐｜園區自理', icon: 'meal', place: 'park' },
        { time: '17:00', title: '出發返回高雄', icon: 'bus' }
      ]
    }
  ]
};
