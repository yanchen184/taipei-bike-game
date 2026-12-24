import { useEffect, useState, type ReactNode } from 'react'
import { useEngine } from '../../game/EngineContext'
import { useOnline } from '../../game/OnlineContext'
import { TrialContext, type Trial } from './context'
import { realisticRequested } from './flag'

/** 單人模式加上 ?realistic=1 才下載寫實街景；載完之前與載入失敗時維持原本的畫面 */
export function TrialProvider({ children }: { children: ReactNode }) {
  const engine = useEngine()
  const online = useOnline()
  const enabled = !online && realisticRequested(window.location.search)
  const [trial, setTrial] = useState<Trial | null>(null)

  useEffect(() => {
    if (!enabled) return
    let current = true
    import('./load')
      .then(({ loadTrial }) => loadTrial(engine.city))
      .then(
        (loaded) => {
          if (current) setTrial(loaded)
        },
        (e: unknown) => console.error('寫實街景載入失敗，維持原本的畫面', e),
      )
    return () => {
      current = false
    }
  }, [enabled, engine])

  return <TrialContext value={trial}>{children}</TrialContext>
}
