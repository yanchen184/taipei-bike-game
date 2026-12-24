/** 立面圖塊的窗戶（公尺，左下角為原點）；與 scripts/realistic/textures.py 的 WINDOWS 相同 */
export const FACADE_WIDTH = 12
export const FACADE_HEIGHT = 6.4
export const WINDOWS = [
  { x: 0.7, width: 2.3, y: 0.95, height: 1.55 },
  { x: 3.6, width: 0.8, y: 1.55, height: 0.7 },
  { x: 5.0, width: 2.0, y: 0.95, height: 1.55 },
  { x: 7.9, width: 0.8, y: 1.55, height: 0.7 },
  { x: 9.2, width: 2.1, y: 0.95, height: 1.55 },
] as const
