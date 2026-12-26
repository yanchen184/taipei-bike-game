import type { Quality } from '../render/realistic/quality'

export interface Phase {
  id: string
  label: string
  quality: Quality
}

export const PHASES: readonly Phase[] = [
  { id: 'classic', label: '原本的畫面', quality: 'off' },
  { id: 'high', label: '寫實街景・高', quality: 'high' },
  { id: 'medium', label: '寫實街景・中', quality: 'medium' },
  { id: 'low', label: '寫實街景・低', quality: 'low' },
]

/** 每種畫面都從起點騎同一段路這麼多秒；?lap= 可改短，供本機反覆量測 */
export const LAP_SECONDS = Number(new URLSearchParams(window.location.search).get('lap')) || 15
