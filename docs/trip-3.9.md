# 3.9 旅人租車、木雕與回程交通

本頁記錄歷史版本。出遊請使用 [最新版搭車與住宿](https://ljuhaha.github.io/nantou-christmas-2026/#member-links)。

3.9 版歷史紀錄。現行分車與騎車時間請見 [3.10 更新](trip-3.10.md)。

2026 年 12 月 6 日更新。[開啟旅行手冊](https://ljuhaha.github.io/nantou-christmas-2026/)

## 兩天行程

| 12/25（五）日月潭 | 12/26（六）台中 |
| --- | --- |
| 08:30 高雄福氣教會出發 | 早上 民宿悠閒早餐 |
| 11:00 素萍小吃午餐 | 10:30 四蒔旅宿退房 |
| 13:00（暫定）從旅人租車水社店出發環湖，租車點設有停車場 | 10:45 往台中出發 |
| 17:30 四蒔旅宿 Check-in | 10:45～12:50 午餐自理，含前往台中的交通時間 |
| 19:00 131多肉花園餐廳晚餐 | 12:50 刻一棵自己的聖誕樹 |
| 晚餐後 聖誕交換禮物 | 15:30 出發勤美遛一遛 |
| 晚間 精心時刻分享 | 18:00 梨子咖啡 崇德店，每人低消 NT$500 |
| | 20:00 出發返回高雄，宗育車先送三位組員到高鐵台中站 |

## 手機畫面

下列圖片擷取自 390px 寬瀏覽器的實際操作。點選可查看各區塊原尺寸。

| 首頁與頁尾 | 日月潭自行車 | 台中與交通 |
| --- | --- | --- |
| [新版封面](preview/trip-3.9/cover.webp) | [租車指南](preview/trip-3.9/rental.webp) | [木雕作品與手作卡](preview/trip-3.9/craft.webp) |
| [英文經文](preview/trip-3.9/verse.webp) | [九項租車價格](preview/trip-3.9/prices.webp) | [四處停車資訊](preview/trip-3.9/parking.webp) |
| | [環湖圖放大預覽](preview/trip-3.9/cycling-map.webp) | [高鐵台中站接送卡](preview/trip-3.9/station.webp) |

## 人數與分車核對

| 方向 | 車輛與司機 | 乘客 | 出發人數 | 高鐵台中站下車 | 續往高雄 |
| --- | ---: | ---: | ---: | ---: | ---: |
| 去程 | 5 | 14 | 19 | — | — |
| 回程 | 4 | 13 | 17 | 3 | 14 |

住房與去程各有相同的 19 位組員，各方向均無重複分配。回程 17 位都在現有組員名單內。柏致、孟穎顯示「回程安排待確認」。現有專案以房車名單建立姓名索引，沒有另外提供可獨立核對的報名人數。長樂回程擔任司機；千瑜、以勒、輝雄、長樂、怡約與昱均的旅行卡均會依兩份分配自動顯示變動。宗育車的哲宇、德琳及昱均在高鐵台中站下車，宗育、鎬宇續往高雄。

## 來源與待確認事項

- 水社店地址為南投縣魚池鄉水社村中山路108號。店家海報標示免費停車，實際停放位置與適用條件以現場公告為準。實際騎乘路線、里程與原路返回或異店還車安排待確認。[租車店定位](https://maps.app.goo.gl/mb5nEWLnYFTgHMV58?g_st=il)
- 手作照片完整保留原木紋、綠樹、紅色裝飾與白色十字架。雕刻是在木板上完成。教室名稱依主辦人提供的地圖定位，活動卡不額外設定課程費用、材料或尺寸。[課程影片](https://www.instagram.com/reel/DgbxEVrxyio/?dmpr=MXUzZjloa2JhbXBjaw==)
- 兩天的共同汽車路線分別有四段、三段。三處台中停車場供選用，宗育車的餐廳至高鐵路段另外查詢 OSRM。草悟道採區域參考位置，詳細集合點、晚餐後高雄終點、高鐵班次與接送時間仍依主辦人或當日安排。[地圖來源](../MAP-SOURCES.md)
- 梨子咖啡菜單直接連到餐廳 PDF，提前點餐方式及期限待公布。餐廳低消、店家租車費及交換禮物預算分開顯示。[梨子咖啡菜單](https://www.pearcafe.com.tw/_getfs.php?tb=menu&id=17&fs=fs1)
- 主辦人已確認木雕實照與三張租車海報可刊登。外部影片、餐廳 PDF、Google Maps、圖磚與路由服務需連網。各車油資由同車成員協調，可在計算器調整實際人數。

## 維護檔案

| 內容 | 檔案 |
| --- | --- |
| 行程、地點、價格、停車、路段與 Leaflet 地圖 | `trip-data.js`、`travel-core.js`、`map-view.js` |
| 分車、換車、個人卡、油資 | `member-data.js`、`app.js`、`personal.js`、`guide-ui.js` |
| 活動卡、租車指南、放大圖片、手作插畫 | `field-guide.js`、`activities.js`、`activities.css`、`index.html`、`assets/guide/` |
| 封面、頁尾、字型、分享圖與入口文案 | `poster.css`、`style.css`、`design-system.css`、`entry.js`、`assets/fonts/`、`assets/christmas/travel-invitation-2026.png`、`tools/export_cover.py` |
| 更新與離線資料 | `guide-data.js`、`sw.js`、`offline.html`、`tools/release.py` |
| 文件、截圖與測試 | `README.md`、`CHANGELOG.md`、`MAP-SOURCES.md`、`REGRESSION.md`、本頁、`docs/preview/trip-3.9/`、`tests/` |

[回歸測試結果](../REGRESSION.md) · [版本紀錄](../CHANGELOG.md)
