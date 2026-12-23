# 車隊定位維護

只供這趟活動的獨立 Supabase 專案使用。請先核對 Dashboard 頁首是 **nantou-christmas-2026**。已部署的專案無須重跑 `fleet.sql`。此檔只供新的空白專案初始化，沒有任何有效邀請。

## 分發

- 主辦人保管私下交付的連結檔。每人只收到自己的查看連結。每車由指定乘客保管該車操作連結，這個連結也能查看。不把整份文件、操作連結或有連結的截圖貼到 GitHub 或群組。
- 持有連結就有相應權限。邀請是 32 位元組隨機值，與公開手冊 PIN、姓名查詢無關，無須註冊。檔案中的姓名僅供分發，伺服器不存姓名。網址片段在進站後移除，僅存在分頁記憶體。請避免在共用裝置開啟。LINE 若未傳遞完整片段可複製連結，改用 Safari 或 Chrome 在「車隊」貼上。
- 分享者每頁有獨立隨機識別。關閉或切換手機前，按停止並等待清除確認。若原手機無法操作，新乘客以同車邀請選擇明確接手。接手會清除舊位置、變更操作權，原手機下次同步時便會被拒絕。GPS 拒絕時仍可回報及釋出車輛。
- 使用者操作「顯示我的位置」會另行詢問，只在該手機顯示。圖磚由 OpenStreetMap 提供，服務方可能從圖磚範圍和 IP 推知概略區域。Google 導航只連至行程地點。

## 管理者提早結束

在本專案 SQL Editor 執行以下唯一一行，**會立刻終止全團服務並清除位置、回報及所有邀請**。正常結束無須操作。

```sql
update fleet.event set enabled=false where enabled;
```

若只有單一連結外洩，可先撤銷該標籤。範例的 `view-01` 請換成主辦人檔案內的那一個標籤。

```sql
update fleet.trip_access set enabled=false where label='view-01';
```

重新發放時，在私人環境產生新的 32 位元組隨機值，將其小寫十六進位字串視為邀請。只將這個字串的 UTF-8 SHA-256 十六進位摘要存到該列的 `digest` 並恢復 `enabled`。只在私訊分享原網站網址加上 `#fleet=` 與邀請值。勿將原值放進 SQL、日誌、Issue、PR、靜態檔案或測試。

## 授權與運作方式

- `public.trip_sync` 是唯一的 POST RPC。網站內僅有 Supabase publishable key。沒有服務金鑰、使用者帳密或預置的邀請。邀請和裝置識別只在請求本文中傳遞。不要匯出使用中的網路請求。
- 私有 fleet schema 不對 Data API 開放。禁止 anon 及 authenticated 存取資料表。受限函式使用專用 NOLOGIN / NOBYPASSRLS 角色，設固定 search_path，交易中比對邀請摘要，RLS 同時限制時段、有效邀請、可寫車輛。更新鎖定單一車列，接手須符合目前版本，寫入 GPS 每車至少相隔 15 秒。手動回報不會重設定位時間。
- Supabase Realtime 訊息只有要求重讀的訊號，不送出 GPS、車號、姓名或邀請。伺服器提供隨機頻道，任何訊息都不具有授權效果。連線恢復後再次驗證，另有 45 秒定期重讀、通知離線時約 15 秒重讀、手動更新。離開頁面停止 GPS。網路斷線時本機立即停止，雲端清除要等重新連線或排程。
- 時間欄位為 timestamptz。台灣時間 2026-12-25 07:00 開放，2026-12-27 00:00 起拒絕讀寫，涵蓋 12/26 23:59 整分鐘。五分鐘無新 GPS 後地圖移除標記，每分鐘 pg_cron 清除過期座標，保留時間供辨識。活動結束的排程清空五車位置、憑證摘要及狀態並自動取消排程。僅更新五車當前資料，無軌跡表。資料列清除不代表供應商底層備份及日誌立即消失。
- 若需確認清除結果，可查下列彙總。無需顯示任何位置。

```sql
select enabled, opens, closes,
  (select count(*) from fleet.vehicles where latitude is not null) as retained,
  (select count(*) from fleet.trip_access) as invites
from fleet.event;
```

## 用量

免費組織配額為共用。依 41 小時、5 台車每 15 秒更新一次估算，連續定位最多約 49,200 次。每次發送一則廣播、20 名在線接收者，約 1,033,200 則 Realtime 訊息，未計手動操作、重連、其他專案及網路流量。實際請看 Supabase Dashboard → Usage。未啟用付費功能。
