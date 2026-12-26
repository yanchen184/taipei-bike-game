# city Specification

## Purpose

台北東區風格的 4×4 街廓格狀城市：由 seed 決定、道路網連通、固定地標、紅綠燈、日夜循環與決定性的 NPC 交通（docs/spec/00-rules.md §1）。

## Requirements

### Requirement: Seed 決定城市

同一個 seed SHALL 產生完全相同的城市；連線房間內所有人 SHALL 共用房間的 seed。

#### Scenario: 同 seed 同城

- **WHEN** 以同一個 seed 產生兩次城市
- **THEN** 兩座城市的道路、街廓與住家完全相同

### Requirement: 道路與地標

城市 SHALL 為 4×4 街廓、東西南北各 5 條台北東區路名的道路，台北101、大安森林公園、東區商店街與文湖線高架 SHALL 在固定街廓。

#### Scenario: 101 固定位置

- **WHEN** 任意 seed 產生城市
- **THEN** 台北101 位於敦化南路與光復南路、信義路與和平東路之間的東南角街廓

### Requirement: 街道佈景

人行道中線 SHALL 每 20 m 放路燈（每條街廓邊在 10、30、50 m）；行道樹 SHALL 每 10 m 一棵（5、15 … 55 m），離路緣 0.6 m，與路燈至少相距 2 m，只畫不擋路；騎樓公寓與商店 SHALL 掛直式招牌，招牌字為原創通用店名，不出現真實商號。

#### Scenario: 行道樹數量與碰撞

- **WHEN** 以任意 seed 產生城市
- **THEN** 行道樹數量為路燈的 2 倍，離最近道路中線 6.6 m，與每盞路燈相距超過 2 m，且行道樹沒有碰撞框

### Requirement: 路邊停放的車與雜物

人行道外側 SHALL 停放成排機車、違停車、攤販車與變電箱，位置由街廓決定，並 SHALL 有碰撞框；起點周圍不停放。

#### Scenario: 撞上路邊機車

- **WHEN** 騎車撞上停在路邊的機車
- **THEN** 被擋住，撞擊速度超過 1 m/s 時摔車，不會穿過

### Requirement: 寫實街景與畫質

單人與連線房間 SHALL 預設使用寫實街景，素材進場後才下載；網址帶 `realistic=0` SHALL 使用原本的畫面且不下載素材。畫質 SHALL 有高、中、低三級與自動；自動時連續 3 秒低於 40 FPS SHALL 降一級，手動選的畫質 SHALL 存在瀏覽器。

#### Scenario: 關閉寫實街景

- **WHEN** 以 `?realistic=0` 開始單人遊戲
- **THEN** 不下載寫實素材，畫面是原本的街景

#### Scenario: 自動降級

- **WHEN** 畫質為自動、目前為高，連續 3 秒低於 40 FPS
- **THEN** 降為中

### Requirement: 路面與陰影

寫實街景的車道上 SHALL 只有標線、斑馬線與路邊紅線，沒有補丁或人孔蓋色塊；高、中畫質的即時陰影 SHALL 跟著玩家移動。

#### Scenario: 騎離起點後仍有陰影

- **WHEN** 高畫質下寫實街景換上後，玩家移動到陰影範圍外的地點
- **THEN** 陰影貼圖重畫並涵蓋玩家所在位置

### Requirement: 手機效能量測

`?bench=1` SHALL 依序量原本畫面與高、中、低三種畫質的 FPS，開始時與每量完一段各傳回一次 `/api/bench`，同一次量測只留一筆，自動化瀏覽器送的 SHALL 標 `automated`；量完 SHALL 從伺服器讀回同一筆後才顯示「已送出」與編號，讀不回來 SHALL 視為失敗；失敗時顯示原因與「再送一次」。

#### Scenario: 中途離開

- **WHEN** 量完第一段後關掉頁面
- **THEN** `/api/bench` 有這一筆，含第一段的 FPS，`complete` 為 false

#### Scenario: 某一段量不到

- **WHEN** 某一段的 3D 繪圖被瀏覽器中斷，或在前景超過 60 秒沒有量完
- **THEN** 跳過這一段並記下原因，其餘各段照常量測與送出

### Requirement: 住家門牌

每戶可拜訪住家 SHALL 有「○○路 N 號 F 樓」門牌，全城不重複，且全城至少 20 戶。

#### Scenario: 門牌唯一

- **WHEN** 列出全城可拜訪住家
- **THEN** 門牌互不重複且數量至少 20

### Requirement: 紅綠燈

每個路口 SHALL 東西向與南北向輪流綠 8 秒、黃 2 秒，兩方向不會同時綠燈或黃燈。

#### Scenario: 不同時綠

- **WHEN** 任一時刻查詢同一路口兩方向燈號
- **THEN** 不會同時為綠燈或黃燈

### Requirement: 日夜循環

遊戲一天 SHALL 等於現實 10 分鐘，開局 08:00，19:00–06:00 為夜晚且路燈與窗戶亮起。

#### Scenario: 夜晚亮燈

- **WHEN** 遊戲時間到 20:00
- **THEN** 判定為夜晚，路燈與住家窗戶亮起

### Requirement: NPC 交通

NPC 汽機車位置 SHALL 只由 seed 與經過時間決定，遇紅燈或黃燈停在停止線前，前後車至少相距 6 m。

#### Scenario: 連線一致

- **WHEN** 兩個玩家以同 seed 同時間查詢 NPC
- **THEN** 看到的 NPC 位置與朝向相同
