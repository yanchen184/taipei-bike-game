/** 寫實街景素材的作者與授權；檔案對照在 docs/realistic-assets.md */
export interface AssetCredit {
  title: string
  author: string
  url: string
  /** 用在遊戲的哪裡 */
  use: string
}

export interface CreditGroup {
  source: string
  license: string
  licenseUrl: string
  /** 授權要求註明的改動 */
  changes: string
  items: readonly AssetCredit[]
}

const sketchfab = (id: string) => `https://sketchfab.com/3d-models/${id}`
const ambient = (id: string, use: string): AssetCredit => ({ title: id, author: 'Lennart Demes', url: `https://ambientcg.com/view?id=${id}`, use })

export const ASSET_CREDITS: readonly CreditGroup[] = [
  {
    source: 'Sketchfab',
    license: 'CC BY 4.0',
    licenseUrl: 'https://creativecommons.org/licenses/by/4.0/',
    changes: '已修改：減面、合併材質、重新上色、調整尺寸',
    items: [
      { title: "Kiri '10", author: 'Daniel Zhabotinsky', url: sketchfab('7fd6e15785fa4aa9bfd6e31eb7c97ba6'), use: '轎車' },
      { title: "Urban '10", author: 'Daniel Zhabotinsky', url: sketchfab('2866efdfa943484391ef8313768e074d'), use: '休旅車' },
      { title: "Ace '11", author: 'Daniel Zhabotinsky', url: sketchfab('055ff8a21b8d4d279debca089e2fafcd'), use: '掀背車' },
      { title: 'Motorroller - Fixed', author: 'Avocat', url: sketchfab('5d2938a131b64cfab85eba2819ef218a'), use: '機車' },
      { title: 'Food Cart HD', author: 'Telric', url: sketchfab('ace3a12e26db46b88773183174e31d33'), use: '攤販車' },
      { title: 'Electrical box - FREE', author: 'Mathieu Godard', url: sketchfab('383a234d6d80421fbe67080048cbbc70'), use: '變電箱' },
      { title: 'Bicycle', author: 'AlpacPoly', url: sketchfab('f033545bb7d94595ac010d132f8761af'), use: '腳踏車' },
      { title: 'Bicycle Hat', author: 'MR.Sirapop', url: sketchfab('660183838e9f4a16b53043e639ad8609'), use: '安全帽' },
    ],
  },
  {
    source: 'Microsoft Rocketbox',
    license: 'MIT',
    licenseUrl: 'https://github.com/microsoft/Microsoft-Rocketbox/blob/master/LICENSE.md',
    changes: '已修改：減面、改畫車衣、自製騎車、踩踏、走路與站立姿勢',
    items: [
      { title: 'Sports_Male_01', author: 'Microsoft', url: 'https://github.com/microsoft/Microsoft-Rocketbox', use: '腳踏車選手、走路的人' },
      { title: 'Male_Adult_01', author: 'Microsoft', url: 'https://github.com/microsoft/Microsoft-Rocketbox', use: '機車騎士' },
    ],
  },
  {
    source: 'Poly Haven',
    license: 'CC0',
    licenseUrl: 'https://polyhaven.com/license',
    changes: '已修改：裁切、縮小、合併成圖集',
    items: [
      { title: 'Kloofendal 48d Partly Cloudy (Pure Sky)', author: 'Greg Zaal、Jarod Guest', url: 'https://polyhaven.com/a/kloofendal_48d_partly_cloudy_puresky', use: '天空與環境光' },
      { title: 'Tree Small 02', author: 'Rico Cilliers', url: 'https://polyhaven.com/a/tree_small_02', use: '行道樹' },
      { title: 'Witsand Woolshop', author: 'Jenelle van Heerden', url: 'https://polyhaven.com/a/witsand_woolshop', use: '店面' },
      { title: 'Comfy Café', author: 'Sergej Majboroda', url: 'https://polyhaven.com/a/comfy_cafe', use: '店面' },
      { title: 'Decor Shop', author: 'Sergej Majboroda', url: 'https://polyhaven.com/a/decor_shop', use: '店面' },
    ],
  },
  {
    source: 'ambientCG',
    license: 'CC0',
    licenseUrl: 'https://docs.ambientcg.com/license/',
    changes: '已修改：縮小、調色、合併成圖集',
    items: [
      ambient('Road012A', '柏油路面'),
      ambient('PavingStones128', '人行道磚'),
      ambient('Concrete034', '水泥、路緣'),
      ambient('Grass004', '公園草地'),
      ambient('Tiles133B', '磁磚外牆'),
      ambient('Facade018A', '窗戶'),
      ambient('CorrugatedSteel003', '鐵捲門'),
    ],
  },
]
