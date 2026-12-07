# 3.10 去回程分流與晚餐電子菜單

本頁記錄歷史版本。出遊請使用 [最新版搭車與住宿](https://ljuhaha.github.io/nantou-christmas-2026/#member-links)。

2026 年 12 月 6 日更新。[開啟旅行手冊](https://ljuhaha.github.io/nantou-christmas-2026/)

## 手機畫面

下表為 390 × 844px 瀏覽器中實際操作的區塊截圖，左側拍攝自 3.9，右側為本次版本。

| 畫面 | 更新前 | 更新後 |
| --- | --- | --- |
| 去程查搭車 | [3.9 去程](preview/trip-3.10/before-rides.webp) | [3.10 去程看板](preview/trip-3.10/after-rides.webp) |
| 回程查搭車 | [3.9 回程](preview/trip-3.10/before-returnRides.webp) | [3.10 回程看板與分流](preview/trip-3.10/after-returnRides.webp) |

![梨子咖啡晚餐卡，電子菜單、官網及導航入口](preview/trip-3.10/pear-dinner.webp)

[PIN 邀請卡英文經文手機畫面](preview/trip-3.10/entry-verse.webp)

## 交通與行程

- 去程、回程均為五台車、五位司機、十四位乘客，共十九位同行。原有住宿分配沿用。
- 宗育送哲宇、德琳、昱均到高鐵台中站。宗育與鎬宇繼續往高雄。
- 孟穎載柏致提前直接返回高雄，柏致需參加好友婚禮，時間依個別安排。晚餐後返回高雄十四人，兩批合計十六人。手作及晚餐出席人數另依活動安排。
- 第一天下午已確認 13:00 從旅人租車水社店出發騎車。兩天晚餐分別為 12/25 19:00 的 131 多肉花園餐廳、12/26 18:00 的梨子咖啡崇德店。梨子每人低消 NT$500，出遊前會再提醒點餐。

## 菜單及離線

兩份電子菜單皆取自主辦人本次提供的檔案。131 多肉收錄八張原始 JPG，依單點、合菜與宴席分類。梨子咖啡依 PDF 原順序收錄十七頁，並附完整 PDF 和餐廳官方菜單網址。卡片直接提供餐廳官網、餐廳導航、停車場導航及停車費率。

調整分類與外部連結請修改 `trip-data.js` 的 `menus`，更換各頁圖片或 PDF 請更新 `assets/menus/`，再執行 `python tools/release.py` 產生新的快取版本。圖片只在翻閱該頁時下載；離線可重讀已存入當前版本快取的頁面。

## 分車資料維護

修改 `member-data.js` 的 `rides` 或 `returnRides`。乘客名單不含司機。車站下車人員記於 `dropoff.passengers`，整車提前離隊的說明記於 `earlyReturn`。統計、個人卡、查搭車與油資預填均使用這些資料。

[實際測試與限制](../REGRESSION.md)
