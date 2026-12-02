# 🎄 湘涵組｜南投聖誕遊 🎁

2026/12/25～12/26 小組旅行手冊。使用 HTML、CSS 與 JavaScript，圖片隨專案提供。

## 本機預覽

將所有檔案解壓縮至同一個資料夾，保留 `assets/` 資料夾，使用瀏覽器開啟 `index.html` 即可。

如果電腦已有 Python 3，也可以在包含 `index.html` 的資料夾執行以下指令，接著在瀏覽器開啟 `http://localhost:3000/`。在終端機按 Ctrl+C 結束預覽。

```sh
python3 -m http.server 3000 --bind 127.0.0.1
```

## 修改資料

開啟 `trip-data.js`。

| 設定 | 用途 |
| --- | --- |
| `trip.days` | 每日日期、顯示名稱及依時間排序的行程。每筆含時間、活動名稱，可另外填寫地點說明與地圖代號。 |
| `trip.maps` | 八個 Google Maps 網址。更新一個代號，所有使用該代號的按鈕會一起更新。首頁集合卡沿用第一天第一筆行程。 |

## 組員查詢

點「查房間」可查看房號、房型與入住組員，點「查搭車」可查看駕駛與乘客。在「搜尋組員名字」輸入名字可篩選分配。切換查詢時會保留輸入的名字，清空搜尋即可查看全部。

`member-data.js` 中的 `memberAssignments.rooms` 儲存房間與入住組員，`memberAssignments.rides` 儲存駕駛與乘客。兩個清單中的名字請使用相同寫法，以便從房間切換到搭車查詢。需要車站接送的車輛可在 `pickup` 填入等候地點與該車要接的乘客。網頁直接載入這個檔案，分配與接送資訊均可公開查閱。

出遊日開啟網站時，以台灣時間選取當天行程，並在集合卡顯示當天尚未過時的下一筆活動。可隨時使用日期按鈕切換。

## 發布到 GitHub Pages

1. 將解壓縮後的 `index.html`、`style.css`、`trip-data.js`、`member-data.js`、`app.js` 和整個 `assets/` 資料夾上傳至 GitHub 儲存庫的 `main` 分支根目錄，並提交變更。
2. 進入儲存庫的 **Settings → Pages**。在 **Build and deployment** 的 **Source** 選擇 **Deploy from a branch**。
3. 在 **Branch** 選擇 `main` 和 `/ (root)`，按 **Save**。
4. 等待部署完成後，在同頁點選 **Visit site**，將該網址分享到小組 LINE 群組。

之後修改行程或網址並提交至同一個分支，GitHub Pages 會重新部署。

若更改 CSS 或 JavaScript，請一併更新 `index.html` 裡對應網址的 `?v=` 版本值，讓已開過網站的手機載入新檔。
