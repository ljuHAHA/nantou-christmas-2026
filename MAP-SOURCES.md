# 景點定位與路線來源

2026-12-02 依行程原有的 Google Maps 搜尋名稱、地址或餐廳 CID，逐筆核對地點名稱、地點標記與 Place ID。下表座標採 WGS84，順序為緯度、經度。園區、碼頭、旅宿及教會的標記代表該場所。主辦人指定的停車格或會合入口應另外核對。

| 地點 | 地點標記 | 核對定位 |
| --- | --- | --- |
| 高雄福氣教會 | 22.6945300, 120.3207384 | [Google Maps](https://maps.google.com/?cid=13486964925539686652) · [教會場地圖](https://www.blessing.org.tw/教會場地圖) |
| 素萍小吃 | 23.8126362, 120.8550248 | [Google Maps](https://maps.google.com/?cid=10001406269803704643) |
| 車埕老街 | 23.8333429, 120.8651062 | [Google Maps](https://maps.google.com/?cid=9334922903523226281) |
| 伊達邵碼頭 | 23.8497400, 120.9296700 | [Google Maps](https://maps.google.com/?cid=16747491732745082392) · [日月潭國家風景區管理處](https://www.sunmoonlake.gov.tw/attractions/Attractions?A=20&Id=149) |
| 四蒔旅宿 | 23.8933759, 120.9250044 | [Google Maps](https://maps.google.com/?cid=10832251828577549673) · [旅宿交通](https://www.fourth.com.tw/traffic.html) |
| 131多肉花園餐廳 | 23.9037910, 120.9280996 | [主辦人提供的 Google Maps CID](https://www.google.com.tw/maps?cid=15891518478588088121) |
| 日月潭纜車站 | 23.8521300, 120.9347500 | [Google Maps](https://maps.google.com/?cid=15307186493046532661) · [日月潭國家風景區管理處](https://www.sunmoonlake.gov.tw/attractions/Attractions?A=20&Id=58) |
| 九族文化村 | 23.8653282, 120.9481868 | [Google Maps](https://maps.google.com/?cid=6309477748438353094) · [日月潭國家風景區管理處](https://www.sunmoonlake.gov.tw/attractions/Attractions?A=20&Id=13) |
| 九族文化村站（觀山樓） | 23.8605550, 120.9507440 | [Google Maps 纜車端站](https://maps.google.com/?cid=15234924419794872342) |

## 交通資料

- 道路使用 OSRM 的 driving 服務，以各站的座標依序取得道路幾何、每段距離（公尺）與時間（秒）。畫面顯示公里及約略分鐘，未含停留、塞車或各車接送的繞行。地點標記維持原位，道路端點則使用服務找到的可行駛道路。[OSRM 文件](https://project-osrm.org/docs/v5.24.0/api/#route-service)
- 纜車虛線連接日月潭站與九族文化村站。業者公布單程全長 1,877 公尺，日月潭國家風景區管理處列單程約 7 分鐘。虛線呈現兩端關係，未逐一標繪支柱。園區定位另以編號標記呈現。[纜車介紹](https://www.ropeway.com.tw/page/about/index.aspx?kind=32) · [管理處交通資訊](https://www.sunmoonlake.gov.tw/zh-tw/explore/ArticlesCollapsed?a=52)
- 回程若搭纜車，可循原線回日月潭站。停車處、回程時間、接駁方式及返回高雄的實際終點仍待主辦人確認，網站未估算這些路段。
- 底圖由 OpenStreetMap 提供。地圖支援套件 Leaflet 1.9.4 隨專案提供。[OpenStreetMap 版權](https://www.openstreetmap.org/copyright) · [Leaflet 授權](assets/leaflet/LICENSE)

## 照片

照片按標記開啟時才向來源網站讀取。教會、素萍小吃、四蒔旅宿與 131多肉花園餐廳採各自 Google Maps 地點照片。車埕老街採南投旅遊網文章所列 @ying____jun 照片。伊達邵碼頭、日月潭纜車與九族文化村使用日月潭國家風景區管理處各景點照片。每個彈窗保留來源連結，原圖網址及署名集中在 `trip.places`。[車埕一日遊](https://travel.nantou.gov.tw/article/車埕一日遊/)
