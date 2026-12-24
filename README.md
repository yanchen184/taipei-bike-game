# 台北狂騎

在台北東區路網騎腳踏車：自由騎、改裝、和電腦或其他玩家比賽。

資料流：game.yanchen.app 大廳登入 → bike.yanchen.app（Vite 靜態站，GitHub Pages）→ Firebase Realtime Database（連線比賽）＋ Cloudflare Worker（`worker/`，雲端存檔 API）

![雙人比賽結算畫面](docs/images/session/1440-06-results.png)

- 遊玩：https://bike.yanchen.app

## 影片

驗收片（雙人連線，從大廳登入到結算）與宣傳片：https://html.yanchen.app/taipei-bike-videos/

## 開發

1. 安裝依賴
   ```bash
   npm ci
   ```
2. 單元測試
   ```bash
   npm test
   ```
3. 建置（輸出到 `dist/`）
   ```bash
   npm run build
   ```
4. 本機預覽建置結果
   ```bash
   npx vite preview --port 4173
   ```

## 部署

| 觸發 | `.github/workflows/deploy.yml` 執行內容 |
|------|------|
| pull request | build：`npm ci`、`npm test`、`npm run build` |
| push 到 main | build 完成後，worker（wrangler 部署存檔 API＋冒煙測試）與 deploy（GitHub Pages）各自執行 |

## 寫實街景

單人與連線房間預設都是寫實街景。標題頁取消「寫實街景」，或網址加 `?realistic=0`，回到原本的畫面，不下載素材。

畫質在標題頁或遊戲選單的「畫質」選，設定存在瀏覽器：

| 畫質 | 內容 |
|------|------|
| 自動 | 滑鼠裝置從高、觸控裝置從中開始；連續 3 秒低於 40 FPS 降一級 |
| 高 | 即時陰影、法線貼圖、環境反射 |
| 中 | 較小的陰影、環境反射，沒有法線貼圖 |
| 低 | 簡化光照，沒有即時陰影 |

| 項目 | 位置 |
|------|------|
| 程式 | `src/render/realistic/` |
| 畫質設定 | `src/render/realistic/quality.ts` |
| 路邊停車的位置與碰撞框 | `src/sim/parked.ts` |
| 素材 | `src/assets/realistic/` |
| 來源、作者、授權 | [docs/realistic-assets.md](docs/realistic-assets.md)，遊戲標題頁「素材來源」 |
| 整局騎完的驗收 | `npx playwright test --config playwright.live.config.ts realistic` |

![寫實街景前後對照](docs/images/realistic-full/compare-1440.webp)

## 手機效能量測

手機打開 `https://bike.yanchen.app/?bench=1`，放著約 2 分鐘：自動騎固定路線，原本畫面與高、中、低三種畫質各量一次 → POST `/api/bench` → 畫面顯示「已送出」與數字。

結果：`https://bike-api.yanchen.app/api/bench`（JSON，保留最近 100 筆，不存 IP 與帳號）。

本機量測：`node scripts/bench-run.mjs <網址> <CPU 節流倍數> <輪數>`，不會送出結果。

## 部署核對

`https://bike.yanchen.app/version.txt` 是線上版本的 commit SHA。

## 畫面紀錄

比賽中 HUD（上：調整前，下：調整後，桌機寬度字級放大）

![HUD 調整前後](docs/images/hud-before-after.png)
