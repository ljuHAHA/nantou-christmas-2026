# 湘涵小組・聖誕去旅行 · 3.8 視覺驗收

比較基準為已發布的 3.7（`94eae47`）。兩組畫面都從網站實際通關、切換行程及查詢組員後擷取。使用 390 × 844 CSS px、同一個台灣日期及減少動態設定。長頁面擷取操作區域，倒數球與角色保留擷取當下的狀態。

## 11 組手機畫面

每一張左側是 3.7，右側是 3.8。點圖可查看原尺寸。

| 操作畫面 | 可比較的細節 |
| --- | --- |
| [01 通關邀請卡](preview/brand-3.8/01-invitation.webp) | 奶油紙底、原創角色、繁中品牌字與四格密語欄。 |
| [02 PIN 錯誤](preview/brand-3.8/02-pin-error.webp) | 同一個錯誤情境，酒紅手寫「侯～～～」與困惑表情。 |
| [03 首頁封面](preview/brand-3.8/03-cover.webp) | 手寫主標、湖景、自行車、紅纜車、日期與旅宿。 |
| [04 獨立倒數](preview/brand-3.8/04-countdown.webp) | 比較圓潤數字、中文單位與下方雪地活動空間。 |
| [05 集合資訊](preview/brand-3.8/05-departure.webp) | 08:30、教會與導航可在同一張票卡讀到。 |
| [06 交換禮物](preview/brand-3.8/06-gift.webp) | 保密泡泡、禮物要求及個人任務共用同一張卡。 |
| [07 每日行程](preview/brand-3.8/07-itinerary.webp) | 兩天切換、進度條、時間、地點與導航。 |
| [08 台中神秘行程](preview/brand-3.8/08-secret.webp) | 手寫邀請標題、噓手勢、禮物與小麋鹿。 |
| [09 地圖模式](preview/brand-3.8/09-map.webp) | 同一天的實際底圖、路線、站點與 OpenStreetMap 來源。 |
| [10 個人旅行卡](preview/brand-3.8/10-personal.webp) | 同一位已公開組員的集合、去回程、住宿、複製與分享操作。 |
| [11 行前清單](preview/brand-3.8/11-checklist.webp) | 日期相關禮物任務、勾選區、已完成數與進度條。 |

[新版首頁 320px](preview/cover-320.webp) · [新版首頁 390px](preview/cover-390.webp) · [1200 × 630 社群分享圖](../assets/christmas/travel-invitation-2026.png)

## 這次調整的依據

3.7 已有活動正式名稱、湖畔封面和完整的角色部件。封面以外主要使用系統宋體及無襯線字，數字指定 Courier New。手寫字僅涵蓋少數封面文字。入口背景比內頁深，站點、個人卡、禮物區與控制項分別定義圓角、描邊和字型。地圖線色與 Marker 也分開指定。

市集參考的重點是米色留白、自然的標題節奏、彩色禮物與暖棕色筆觸。新版保留湘涵小組自己的湖岸、自行車道、纜車與禮物樹構圖。邀請卡和封面共用紙色與手寫字，票卡與地圖操作使用墨綠，酒紅留給交換禮物和第二天路線。[市集參考](https://fuchristmas-market2026.netlify.app/)

## 四種字體的分工

使用實際字檔排印「湘涵小組・聖誕去旅行」、「噓～～～ 你是誰？」及神秘行程標題。Yusei Magic 缺少「噓、你」，清松手寫體 4 缺少品牌間隔點「・」及範例的全形空格。芫荽完整涵蓋這組繁體字、標點，筆畫清楚，採用為全站唯一的中文手寫字。[三款字體實際排印](preview/brand-3.8/font-comparison.webp)

| 用途 | 自託管來源 | WOFF2 大小 | 使用位置 |
| --- | --- | ---: | --- |
| 中文手寫 | 芫荽 Iansui | 約 43 KiB | 品牌主標、祝福、噓、PIN 趣味文字、神秘行程標題 |
| 英文手寫 | Caveat | 約 8 KiB | 海報英文標題、Secret Christmas Gift、Coming Soon |
| 主要資訊 | Noto Sans TC | 約 172 KiB | 行程、姓名、按鈕、住宿、交通及內文 |
| 數字 | Nunito | 約 5 KiB | 時間、日期、距離、金額、百分比、PIN 數字 |

四款皆採 SIL Open Font License 1.1。原作者聲明與各自的授權文件在 `assets/fonts/`。子集使用專案內部名稱 Trip Lettering、Trip Script、Trip Text、Trip Numbers。Nunito 十個數字原始字寬皆為 600/1000 em。保留其字寬，為只有數字、標點的子集調整垂直度量，使倒數球的數字和單位有各自的行高。兩種瀏覽器引擎另以 DOM 實測十個數字同寬。[芫荽](https://github.com/ButTaiwan/iansui) · [Caveat](https://github.com/google/fonts/tree/main/ofl/caveat) · [Noto Sans TC](https://github.com/google/fonts/tree/main/ofl/notosanstc) · [Nunito](https://github.com/google/fonts/tree/main/ofl/nunito)

網站使用同站 WOFF2 與 `font-display:swap`。主要資訊子集涵蓋目前網站用字與公開名單。新增名字或自訂物品可由裝置上的完整繁中字體補字。日後新增品牌文案時，應檢查手寫子集是否涵蓋新字。四個字型均屬可選離線資源。

## 共用視覺規格

入口、主封面與手冊共用 [design-system.css](../design-system.css)。日後更換品牌色、字體、點擊高度、字級或間距，從這個檔案調整。個別場景的構圖和動作保留在對應的樣式檔。

| 用途 | 色票 |
| --- | --- |
| 紙張與卡面 | 奶油米白 `#F5EAD8`、暖雪白 `#FFF9EF` |
| 標題與內文 | 暖棕 `#704725`、深咖啡 `#49372C` |
| 操作與路線 | 墨綠 `#254C3B`、森林綠 `#527B57` |
| 提醒與節慶 | 酒紅 `#A83235`、陶土 `#AA5038` |
| 吊飾與紙邊 | 金黃 `#F2B72B`、香檳金 `#D8B879` |
| 湖岸插畫 | 湖水藍綠 `#83B4AE`、山景綠 `#A7B99C` |

`--font-*` 控制字體用途，`--text-*`、`--weight-*`、`--leading-*`、`--tracking-*` 控制閱讀層次。`--s1` 至 `--s8` 提供 4、8、12、16、20、24、32px 的間距。主要卡片圓角 18px，操作元件圓角 10px，基本點擊高度 44px。回饋與湖紋緩動使用共用時間及曲線。站間交通在手機分成起訖地點與距離／預估時間兩行。

## 插畫與動態

共用的 [cast.svg](../assets/christmas/cast.svg) 定義聖誕老人的頭、帽、眼睛、鬍子、手、靴子及同風格的小麋鹿；[lake-poster.svg](../assets/christmas/lake-poster.svg) 提供原創湖、山、木棧道、自行車、纜車與禮物樹。網站的邀請與活動場景從同一組部件組裝。社群圖從 HTML 封面匯出，只呈現活動公開資訊。

| 角色動作 | 網站實例 |
| --- | --- |
| Idle、Confused、Celebrate、Jump | PIN 待機、錯誤、成功與禮物任務完成 |
| Walk、Run、Wave | 湖畔散步、倒數雪地追逐、向訪客揮手 |
| CarryGift、DecorateTree | 搬運禮物、爬梯佈置 |
| RideBike、HideGift、Shush | 自行車踩踏、禮物藏起、保密提醒 |

湖面微波只改變位移及透明度。封面、固定禮物卡與倒數共用既有可見性觀察器。離開可視範圍或分頁隱藏時暫停這些動畫；使用者亦可使用原暫停鍵或系統減少動態設定。倒數計時由原有時鐘維護。沒有新增外部字型服務、動畫框架或計時器。

## 檔案索引

| 修改範圍 | 檔案 |
| --- | --- |
| 新增設計規格與字型 | `design-system.css`、`assets/fonts/Trip*.woff2`，以及 Iansui、NotoSansTC、Nunito 授權文件。Caveat 沿用原授權檔。 |
| 手冊與入口排版 | `index.html`、`poster.css`、`entry.css`、`activities.css`、`style.css`、`offline.html` |
| 行程與地圖的顯示 | `app.js`、`map-view.js`、`activities.js`、`personal.js`、`guide-ui.js`、`weather.js`，共用外部導航圖示 |
| 插畫、分享與快取 | `assets/christmas/park.js`、`assets/christmas/travel-invitation-2026.png`、`guide-data.js` 的版本欄、`manifest.webmanifest`、`sw.js`、`tools/release.py` |
| 驗收與交付 | `tests/brand_layout.py`、`docs/preview/`、本文件、`README.md`、`CHANGELOG.md`、`REGRESSION.md` |

## 驗證範圍

[驗證項目、執行結果與限制](../REGRESSION.md) · [本次檔案差異與版本紀錄](../CHANGELOG.md)

LINE 的分享預覽由 LINE 快取。新版 `og:image` 使用正式站的絕對網址和版本參數。實體 iPhone、Android 與群組內的實際 LINE 預覽需在對應裝置或 App 確認。
