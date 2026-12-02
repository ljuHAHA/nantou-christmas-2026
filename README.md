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
| `trip.members.rooms` | 「查房間」使用的 Google 試算表分頁網址。 |
| `trip.members.rides` | 「查搭車」使用的 Google 試算表分頁網址。 |

在 Google 試算表切到正確分頁，複製含 `gid` 的完整網址，貼入對應設定的引號中。若要讓組員免登入，在試算表的「共用 → 一般存取權」選擇「知道連結的任何人」，權限設為「檢視者」。每個入口留白時會顯示「請到小組 LINE 群組查看」。

出遊日開啟網站時，以台灣時間選取當天行程，並在集合卡顯示當天尚未過時的下一筆活動。可隨時使用日期按鈕切換。

## 發布到 GitHub Pages

1. 將解壓縮後的 `index.html`、`style.css`、`trip-data.js`、`app.js` 和整個 `assets/` 資料夾上傳至 GitHub 儲存庫的 `main` 分支根目錄，並提交變更。
2. 進入儲存庫的 **Settings → Pages**。在 **Build and deployment** 的 **Source** 選擇 **Deploy from a branch**。
3. 在 **Branch** 選擇 `main` 和 `/ (root)`，按 **Save**。
4. 等待部署完成後，在同頁點選 **Visit site**，將該網址分享到小組 LINE 群組。

之後修改行程或網址並提交至同一個分支，GitHub Pages 會重新部署。
