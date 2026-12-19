# 專案開發紀錄（PROJECT_LOG.md）

## 專案資訊
- **專案名稱**：頌主聖誕2026｜魔法拍貼 × 點亮聖誕樹（頌主堂教會版）
- **GitHub 倉庫**：https://github.com/praiselordchurch-pixel/praiselord-christmas-2026
- **延伸來源**：複製自 `praiselordchurch-pixel/heping-christmas-2026`，獨立建立 GitHub、Neon、Vercel 專案以完全隔離資料與後續微調。
- **技術架構**：Next.js 16（App Router, TypeScript）＋ Tailwind CSS ＋ Neon PostgreSQL（`@neondatabase/serverless`）＋ Vercel 託管

---

## 教會版重點微調決策紀錄

1. **主題名稱與溫馨教會福音版文案**
   - 預設活動名稱定為 **`頌主聖誕2026`**，結語改為溫暖教會祝福。
   - 全面移除國小校園字眼（和平實小、校門口、班級、低年級、家長手機等），調整為適合教會弟兄姊妹、家庭與社區新朋友共樂的親切語氣，預設暱稱改為「**平安天使**」。
   - 可愛角色新增「👼 **報佳音天使**」為預設角色；吊飾名稱融入「⭐ **伯利恆之星**」、「🎁 **恩典禮物**」；拍立得貼紙新增「`✨以馬內利✨`」、「`❤️平安喜樂❤️`」、「`👼 小天使`」、「`🌟 伯利恆之星`」；預設祝福語與相框小語融入以馬內利、平安喜樂、上帝賜福與主恩滿溢等福音祝福。
2. **「聖誕小禮物兌換券」預設關閉，並保留後台手動開關**
   - `event_settings` 新增 `enable_gift_voucher BOOLEAN NOT NULL DEFAULT FALSE` 欄位（`ensureSchema()` 含自動建表與 `ADD COLUMN IF NOT EXISTS` 相容升級）。
   - 預設關閉時：首頁步驟三顯示「`3. 點亮完成`」、隱藏兌換券區塊、現場立牌海報印製溫馨以馬內利祝福標語、後台清單隱藏個別核銷鈕。
   - 同工於 `/admin` 手動點擊「**🎁 開啟兌換券**」後：前後端與立牌海報即時連動啟用核銷流程，保留完整彈性！
3. **保留全部既有高規格互動體驗**
   - 四種零隱私壓力參與方式（可愛角色、真人拍立得含隱私不公開開關、手指塗鴉、10 秒純祝福）、LINE 瀏覽器防雷提示、360+ 防重疊聖誕樹座標、`100dvh` 一屏全覽直立／橫式響應式佈局、5 秒公平洗牌袋隨機輪播＋新掛飾即時插播＋聚光燈搜尋、一鍵全螢幕、活動結束前後端雙重鎖定回憶模式。

---

## 已完成清單
- [x] 建立獨立 GitHub 倉庫 `praiselordchurch-pixel/praiselord-christmas-2026`
- [x] 複製 `heping-christmas-2026` 最新完整版本（含 5 秒洗牌袋隨機輪播與 100dvh 全覽佈局）
- [x] 新增 `enable_gift_voucher` 資料庫欄位、API 與 `/admin` 手動開關（預設關閉）
- [x] 全面調整為「頌主聖誕2026」溫馨教會福音版文案、角色、貼紙、祝福語與立牌海報
- [x] 更新 `.env.example`、`README.md`、`SETUP_GUIDE.md`（附 Neon 與 Vercel 專屬直達連結）
- [x] `/tree` 大螢幕頁新增「左上角固定高對比 QR Code（預設關閉不佔手機版面，點右上角 QR 按鈕後開啟）＋點擊全場放大檢視」（活動結束時自動隱藏）
- [x] 完成 100+ 人同時上線抗壓升級（Vercel Edge CDN 3 秒共用快取與圖片永久 CDN 快取、`?lite=1` 極簡輪詢省 99% 流量、背景分頁自動停查、防冷啟動 DDL 互鎖、15 秒上傳逾時降級保護、524 槽位零重疊與 5 級自適應吊飾密度）
- [x] 將 `/tree` 右上角「🎄 掛吊飾」按鈕改為直接連結至拍立得首頁（`/`），方便手機版使用者一鍵進入拍立得或 10 秒快速掛樹
- [x] 通過 `npm run lint` 與 `npm run build` 驗證並推送至 GitHub

---

## 下一步待辦（給使用者上線用）
- [ ] 至 Neon 建立獨立免費專案 `praiselord-christmas-2026` 並取得 `DATABASE_URL`
- [ ] 至 Vercel 匯入 `praiselord-christmas-2026`，填入 `DATABASE_URL` 與 `ADMIN_PIN` 完成部署
- [ ] 進入 `/admin` 確認兌換券開關設定、下載教會立牌 QR Code 海報並彩排測試
- [ ] 彩排結束後於 `/admin` 輸入「歸零」清空測試資料，正式開跑！
