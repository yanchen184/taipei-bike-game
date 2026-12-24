import { useSyncExternalStore } from 'react'
import { realisticRequested } from './flag'

export const TIERS = ['high', 'medium', 'low'] as const
export type Tier = (typeof TIERS)[number]
/** off 為原本的畫面 */
export type Quality = 'off' | Tier
/** auto：由裝置決定從哪一級開始，跑不動時自動往下降 */
export type QualitySetting = 'auto' | Tier

export interface TierSpec {
  /** 裝置像素比上限 */
  dpr: number
  /** 陰影貼圖邊長；0 = 不畫陰影 */
  shadow: number
  /** 法線貼圖 */
  normals: boolean
  /** 依實體的光線計算；否則用便宜的 Lambert */
  pbr: boolean
  /** 鐵窗與冷氣 */
  details: boolean
  /** 車輛與機車在這個距離（m）內用高面數版本 */
  near: number
  /** 街道物件與車流畫到多遠（m） */
  far: number
}

export const TIER_SPECS: Readonly<Record<Tier, TierSpec>> = {
  high: { dpr: 2, shadow: 2048, normals: true, pbr: true, details: true, near: 38, far: 190 },
  medium: { dpr: 1.5, shadow: 1024, normals: false, pbr: true, details: true, near: 22, far: 140 },
  low: { dpr: 1, shadow: 0, normals: false, pbr: false, details: false, near: 20, far: 95 },
}

/** 低於這個 FPS 算跑不動 */
export const SLOW_FPS = 40
/** 連續這麼多秒都跑不動就降一級 */
export const SLOW_SECONDS = 3
/** 影格間隔超過這個值（秒）代表畫面曾停下（切到背景、載入素材），重新計算 */
const PAUSE = 0.5

/** 每秒算一次 FPS；連續 SLOW_SECONDS 秒低於 SLOW_FPS 時 push 回傳 true，之後重新計算 */
export class FpsWatch {
  private elapsed = 0
  private frames = 0
  private slow = 0

  push(delta: number): boolean {
    if (delta > PAUSE) {
      this.reset()
      return false
    }
    this.elapsed += delta
    this.frames++
    if (this.elapsed < 1) return false
    this.slow = this.frames / this.elapsed < SLOW_FPS ? this.slow + 1 : 0
    this.elapsed = this.frames = 0
    if (this.slow < SLOW_SECONDS) return false
    this.slow = 0
    return true
  }

  reset(): void {
    this.elapsed = this.frames = this.slow = 0
  }
}

interface QualityState {
  setting: QualitySetting
  /** 現在用的畫質；auto 時會往下降並記住 */
  tier: Tier
}

const KEY = 'taipei-bike-quality'
const isTier = (v: unknown): v is Tier => TIERS.includes(v as Tier)

/** 手機與平板從中畫質開始 */
function startingTier(): Tier {
  return window.matchMedia?.('(pointer: coarse)').matches ? 'medium' : 'high'
}

function read(): QualityState {
  try {
    const saved: unknown = JSON.parse(localStorage.getItem(KEY) ?? 'null')
    if (saved !== null && typeof saved === 'object') {
      const { setting, tier } = saved as Record<string, unknown>
      if (isTier(setting)) return { setting, tier: setting }
      if (setting === 'auto' && isTier(tier)) return { setting, tier }
    }
  } catch (e) {
    console.warn('畫質設定讀取失敗，改用自動', e)
  }
  return { setting: 'auto', tier: startingTier() }
}

let state: QualityState | null = null
const listeners = new Set<() => void>()

function update(next: QualityState): void {
  state = next
  try {
    localStorage.setItem(KEY, JSON.stringify(next))
  } catch (e) {
    console.warn('畫質設定沒有存下來', e)
  }
  listeners.forEach((l) => l())
}

export const quality = {
  get: (): QualityState => (state ??= read()),
  /** 選 auto 時從裝置的起始畫質重新開始 */
  choose: (setting: QualitySetting): void => update({ setting, tier: setting === 'auto' ? startingTier() : setting }),
  /** 自動模式降一級；已經最低或手動指定時不變 */
  degrade(): void {
    const { setting, tier } = quality.get()
    const lower = TIERS[TIERS.indexOf(tier) + 1]
    if (setting === 'auto' && lower) update({ setting, tier: lower })
  },
  subscribe(listener: () => void): () => void {
    listeners.add(listener)
    return () => listeners.delete(listener)
  },
  /** 重新從 localStorage 讀取 */
  reload(): void {
    state = null
  },
}

export function useQuality(): QualityState {
  return useSyncExternalStore(quality.subscribe, quality.get)
}

/** 要畫哪一種：有指定就照指定，否則依網址與設定 */
export function useWantedQuality(fixed?: Quality): Quality {
  const { tier } = useQuality()
  return fixed ?? (realisticRequested(window.location.search) ? tier : 'off')
}

/** 原本的畫面使用的像素比上限 */
const CLASSIC_DPR = 2

/** 給 Canvas 的像素比範圍 */
export function dprRange(wanted: Quality): [number, number] {
  return [1, wanted === 'off' ? CLASSIC_DPR : TIER_SPECS[wanted].dpr]
}
