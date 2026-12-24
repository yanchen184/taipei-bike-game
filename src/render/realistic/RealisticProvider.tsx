import { useFrame } from '@react-three/fiber'
import { useCallback, useEffect, useMemo, useState, type ReactNode } from 'react'
import { useEngine } from '../../game/EngineContext'
import { RealisticContext, type RealisticKit } from './context'
import { Warmup } from './Warmup'
import { FpsWatch, quality, useQuality, useWantedQuality, type Quality } from './quality'

/** 自動模式：實測 FPS 太低就降一級 */
function AutoDegrade() {
  const watch = useMemo(() => new FpsWatch(), [])
  useFrame((_, delta) => {
    if (watch.push(delta)) quality.degrade()
  })
  return null
}

/** 換上新街景後，預熱用的場景再保留多久 */
const WARM_KEEP_MS = 1000

interface RealisticProviderProps {
  children: ReactNode
  /** 指定畫質；不給時依網址與設定 */
  quality?: Quality
}

/** 載完之前與載入失敗時維持原本的畫面；換畫質時舊的畫到新的準備好為止 */
export function RealisticProvider({ children, quality: fixed }: RealisticProviderProps) {
  const engine = useEngine()
  const { setting } = useQuality()
  const wanted = useWantedQuality(fixed)
  const [loaded, setLoaded] = useState<RealisticKit | null>(null)
  const [kit, setKit] = useState<RealisticKit | null>(null)
  const [warm, setWarm] = useState<RealisticKit | null>(null)
  const shown = wanted === 'off' ? null : kit

  useEffect(() => {
    if (wanted === 'off') return
    let current = true
    import('./load')
      .then(({ loadKit }) => loadKit(engine.city, wanted))
      .then(
        (next) => {
          if (current) setLoaded(next)
          else next.dispose()
        },
        (e: unknown) => console.error('寫實街景載入失敗，維持原本的畫面', e),
      )
    return () => {
      current = false
    }
  }, [wanted, engine])

  useEffect(() => () => kit?.dispose(), [kit])

  const show = useCallback(() => setKit(loaded), [loaded])
  // 換上後再留一下：預熱場景先拆掉的話，編好的著色器會跟著被釋放
  useEffect(() => {
    if (!kit) return
    const timer = setTimeout(() => setWarm(kit), WARM_KEEP_MS)
    return () => clearTimeout(timer)
  }, [kit])

  return (
    <RealisticContext value={shown}>
      {children}
      {wanted !== 'off' && loaded && loaded !== warm && <Warmup key={loaded.tier} kit={loaded} onReady={show} />}
      {!fixed && setting === 'auto' && shown && <AutoDegrade key={shown.tier} />}
    </RealisticContext>
  )
}
