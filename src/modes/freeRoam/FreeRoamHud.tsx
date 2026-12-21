import { useState } from 'react'
import { useEngine, useHud } from '../../game/EngineContext'
import { Shop } from './Shop'
import { interactHint, summonLabel } from '../../ui/controlHints'
import { useCoarsePointer } from '../../ui/TouchControls'

export function FreeRoamHud() {
  const engine = useEngine()
  const hud = useHud()
  const [shopOpen, setShopOpen] = useState(false)
  const touch = useCoarsePointer()
  const canSummon = hud.mode !== 'drive' && hud.homeId === null
  return (
    <>
      {hud.prompt && (
        <div data-testid="prompt" className="absolute bottom-[13rem] left-1/2 sm:bottom-28 -translate-x-1/2 rounded-lg bg-black/70 px-4 py-2 text-lg text-white">
          {interactHint(hud.prompt, touch)}
        </div>
      )}
      {hud.greeting && (
        <div data-testid="greeting" className="absolute top-24 left-1/2 -translate-x-1/2 rounded-2xl bg-white/90 px-5 py-3 text-lg text-stone-800 shadow">
          {hud.greeting}
        </div>
      )}
      <div className="absolute left-4 top-32 flex flex-col gap-2">
        <button
          type="button"
          data-testid="open-shop"
          className="min-h-11 rounded-xl bg-amber-400 px-4 py-2 font-bold text-stone-900 shadow transition active:scale-[0.97]"
          onClick={() => setShopOpen(true)}
        >
          進入商店
        </button>
        <button
          type="button"
          data-testid="summon-bike"
          disabled={!canSummon}
          className="min-h-11 rounded-xl bg-emerald-500 px-4 py-2 font-bold text-white shadow disabled:cursor-not-allowed disabled:opacity-40"
          onClick={(e) => {
            engine.action('summonBike')
            e.currentTarget.blur()
          }}
        >
          {summonLabel(touch)}
        </button>
      </div>
      {shopOpen && <Shop onClose={() => setShopOpen(false)} />}
    </>
  )
}
