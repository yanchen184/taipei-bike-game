import { useFrame, useThree } from '@react-three/fiber'
import { useEffect, useMemo, useState, type ReactNode } from 'react'
import { useEngine } from '../../game/EngineContext'
import { RealisticContext, type RealisticKit } from './context'
import { realisticRequested } from './flag'
import { FpsWatch, TIER_SPECS, quality, useQuality, type Quality } from './quality'

/** 原本的畫面使用的像素比上限 */
const CLASSIC_DPR = 2

/** 自動模式：實測 FPS 太低就降一級 */
function AutoDegrade() {
  const watch = useMemo(() => new FpsWatch(), [])
  useFrame((_, delta) => {
    if (watch.push(delta)) quality.degrade()
  })
  return null
}

interface RealisticProviderProps {
  children: ReactNode
  /** 指定畫質；不給時依網址與設定 */
  quality?: Quality
}

/** 載完之前與載入失敗時維持原本的畫面；換畫質時舊的畫到新的準備好為止 */
export function RealisticProvider({ children, quality: fixed }: RealisticProviderProps) {
  const engine = useEngine()
  const { setting, tier } = useQuality()
  const wanted: Quality = fixed ?? (realisticRequested(window.location.search) ? tier : 'off')
  const setDpr = useThree((s) => s.setDpr)
  const [kit, setKit] = useState<RealisticKit | null>(null)
  const shown = wanted === 'off' ? null : kit

  useEffect(() => {
    if (wanted === 'off') return
    let current = true
    import('./load')
      .then(({ loadKit }) => loadKit(engine.city, wanted))
      .then(
        (loaded) => {
          if (current) setKit(loaded)
        },
        (e: unknown) => console.error('寫實街景載入失敗，維持原本的畫面', e),
      )
    return () => {
      current = false
    }
  }, [wanted, engine])

  useEffect(() => () => kit?.dispose(), [kit])

  useEffect(() => {
    setDpr(Math.min(window.devicePixelRatio, shown ? TIER_SPECS[shown.tier].dpr : CLASSIC_DPR))
  }, [shown, setDpr])

  return (
    <RealisticContext value={shown}>
      {children}
      {!fixed && setting === 'auto' && shown && <AutoDegrade key={shown.tier} />}
    </RealisticContext>
  )
}
