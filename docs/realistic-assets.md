# 寫實街景素材

單人與連線房間進場後才下載；`?realistic=0`（或標題頁取消「寫實街景」）時不下載，檔案在 `src/assets/realistic/`。遊戲內「素材來源」頁的資料在 `src/ui/creditList.ts`。

## Sketchfab（[CC BY 4.0](https://creativecommons.org/licenses/by/4.0/)）

已修改：減面、合併材質、重新上色、調整尺寸。

| 遊戲檔案 | 用途 | 作品 | 作者 | 網址 |
|---|---|---|---|---|
| car-sedan.glb | 轎車 | Kiri '10 | Daniel Zhabotinsky | https://sketchfab.com/3d-models/7fd6e15785fa4aa9bfd6e31eb7c97ba6 |
| car-suv.glb | 休旅車 | Urban '10 | Daniel Zhabotinsky | https://sketchfab.com/3d-models/2866efdfa943484391ef8313768e074d |
| car-hatch.glb | 掀背車 | Ace '11 | Daniel Zhabotinsky | https://sketchfab.com/3d-models/055ff8a21b8d4d279debca089e2fafcd |
| scooter.glb | 機車 | Motorroller - Fixed | Avocat | https://sketchfab.com/3d-models/5d2938a131b64cfab85eba2819ef218a |
| food-cart.glb | 攤販車 | Food Cart HD | Telric | https://sketchfab.com/3d-models/ace3a12e26db46b88773183174e31d33 |
| electric-box.glb | 變電箱 | Electrical box - FREE | Mathieu Godard | https://sketchfab.com/3d-models/383a234d6d80421fbe67080048cbbc70 |
| bicycle.glb | 腳踏車 | Bicycle | AlpacPoly | https://sketchfab.com/3d-models/f033545bb7d94595ac010d132f8761af |
| helmet.glb | 安全帽 | Bicycle Hat | MR.Sirapop | https://sketchfab.com/3d-models/660183838e9f4a16b53043e639ad8609 |

## Microsoft Rocketbox（[MIT](https://github.com/microsoft/Microsoft-Rocketbox/blob/master/LICENSE.md)）

已修改：減面、改畫車衣、自製騎車、踩踏、走路與站立姿勢。

| 遊戲檔案 | 用途 | 作品 | 作者 | 網址 |
|---|---|---|---|---|
| rider.glb、rider-color.webp、rider-mask.webp | 腳踏車選手 | Sports_Male_01 | Microsoft | https://github.com/microsoft/Microsoft-Rocketbox |
| walker.glb（貼圖共用 rider-color.webp、rider-mask.webp） | 下車走路的人 | Sports_Male_01 | Microsoft | https://github.com/microsoft/Microsoft-Rocketbox |
| scooter-rider.glb、scooter-rider-color.webp | 機車騎士 | Male_Adult_01 | Microsoft | https://github.com/microsoft/Microsoft-Rocketbox |

## Poly Haven（[CC0](https://polyhaven.com/license)）

已修改：裁切、縮小、合併成圖集。

| 遊戲檔案 | 用途 | 作品 | 作者 | 網址 |
|---|---|---|---|---|
| sky.webp、env.hdr | 天空與環境光 | Kloofendal 48d Partly Cloudy (Pure Sky) | Greg Zaal、Jarod Guest | https://polyhaven.com/a/kloofendal_48d_partly_cloudy_puresky |
| tree.glb、leaves-color.webp、leaves-alpha.webp、bark-color.webp | 行道樹 | Tree Small 02 | Rico Cilliers | https://polyhaven.com/a/tree_small_02 |
| shops-color.webp、shops-orm.webp | 店面 | Witsand Woolshop | Jenelle van Heerden | https://polyhaven.com/a/witsand_woolshop |
| shops-color.webp、shops-orm.webp | 店面 | Comfy Café | Sergej Majboroda | https://polyhaven.com/a/comfy_cafe |
| shops-color.webp、shops-orm.webp | 店面 | Decor Shop | Sergej Majboroda | https://polyhaven.com/a/decor_shop |

## ambientCG（[CC0](https://docs.ambientcg.com/license/)）

已修改：縮小、調色、合併成圖集。

| 遊戲檔案 | 用途 | 作品 | 作者 | 網址 |
|---|---|---|---|---|
| asphalt-color／-normal／-orm.webp | 柏油路面 | Road012A | Lennart Demes | https://ambientcg.com/view?id=Road012A |
| paving-color／-normal／-orm.webp | 人行道磚 | PavingStones128 | Lennart Demes | https://ambientcg.com/view?id=PavingStones128 |
| concrete-color／-normal／-orm.webp、facade-plaster-color／-normal／-orm.webp | 水泥、路緣 | Concrete034 | Lennart Demes | https://ambientcg.com/view?id=Concrete034 |
| grass-color／-normal／-orm.webp | 公園草地 | Grass004 | Lennart Demes | https://ambientcg.com/view?id=Grass004 |
| facade-tile-color／-normal／-orm.webp | 磁磚外牆 | Tiles133B | Lennart Demes | https://ambientcg.com/view?id=Tiles133B |
| facade-tile-*.webp、facade-plaster-*.webp | 窗戶 | Facade018A | Lennart Demes | https://ambientcg.com/view?id=Facade018A |
| shops-color.webp、shops-orm.webp | 鐵捲門 | CorrugatedSteel003 | Lennart Demes | https://ambientcg.com/view?id=CorrugatedSteel003 |

## 自製

| 遊戲檔案 | 內容 |
|---|---|
| air-conditioner.webp、grille.webp、paint-wear.webp | 冷氣室外機、鐵窗、標線磨損，由 `scripts/realistic/textures.py` 畫出 |
| 招牌 | 執行時用 canvas 畫，店名都是通用名稱，沒有真實品牌 |

## 重新產生

| 腳本 | 產出 |
|---|---|
| `python scripts/realistic/textures.py <原始檔資料夾> <輸出資料夾>` | 所有 webp 貼圖與 env.hdr |
| `node scripts/realistic/bake.mjs <tree\|rider> <原始檔資料夾> <輸出資料夾>` | 樹與騎士的姿勢（輸入給 models.mjs） |
| `node scripts/realistic/bake.mjs <kit\|walk> <原始檔資料夾> <輸出資料夾>` | 車衣貼圖與遮罩、走路的 13 個姿勢（輸入給 walker.mjs） |
| `node scripts/realistic/walker.mjs <walker-raw.glb> <輸出資料夾> <node_modules>` | walker.glb |
| `node scripts/realistic/models.mjs <原始檔資料夾> <輸出資料夾> <node_modules>` | 所有 glb；`<node_modules>` 需裝 @gltf-transform、sharp、meshoptimizer |
