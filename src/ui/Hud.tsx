import { useHud } from '../game/EngineContext'

/** 右下角的速度表與體力條；比賽騎車時右下角是小地圖，寬螢幕放在它左邊，窄螢幕疊在它上面 */
/** 比賽時速度、體力疊在小地圖上方（手機）或左邊（sm 以上），尺寸照比賽目標稿 */
const SPEED_POS = {
  free: 'bottom-6 right-6 px-5 py-3',
  riding:
    'bottom-[9.5rem] right-3 px-4 py-2 tall:bottom-[12.5rem] tall:w-[8.75rem] tall:py-3 sm:bottom-6 sm:right-[13rem] sm:px-5 sm:py-3 short:right-[9rem] lg:bottom-[5.625rem] lg:right-[15.5rem] lg:w-[14.25rem] lg:py-4',
}
const STAMINA_POS = {
  free: 'bottom-28 right-6 w-40 px-3 py-2 lg:w-44',
  riding:
    'bottom-[13.5rem] right-3 w-40 px-3 py-2 tall:bottom-[17.25rem] tall:w-[9.625rem] sm:bottom-28 sm:right-[13rem] sm:w-40 short:right-[9rem] lg:bottom-[11.625rem] lg:right-[15.5rem] lg:w-[14.25rem] lg:px-4 lg:py-3',
}
const CLOCK_POS = {
  free: 'left-4 top-4 space-y-1 px-4 py-3',
  riding: 'left-3.5 top-3 px-3 py-2 sm:left-4 sm:top-4 sm:space-y-1 sm:px-4 sm:py-3 lg:left-5 lg:px-5',
}

const MODE_LABEL = { walk: '步行', drive: '開車', bike: '騎車' } as const

const CONTROLS = 'WASD 移動　Shift 跑　E 上下車／進門　Q 叫車　B 召喚腳踏車　R 扶正　C 視角　H 喇叭　M 手冊　拖曳滑鼠轉視角'
/** 規則 §2-9 自由騎車 */
const BIKE_CONTROLS = 'W 踩踏　S 煞車／倒退　A／D 轉向　E 下車收車　B 重新召喚　C 視角　M 手冊　拖曳滑鼠轉視角'
/** 規則 §7「比賽騎車」那一欄 */
const RACE_CONTROLS = 'W 踩踏　S 煞車／倒退　A／D 轉向　R 回檢查點　C 視角　M 選單　拖曳滑鼠轉視角'

export function Hud({ racing }: { racing: boolean }) {
  const hud = useHud()
  const riding = racing && hud.mode === 'bike'
  const pos = riding ? 'riding' : 'free'
  return (
    <>
      <div className={`pointer-events-none absolute rounded-xl bg-black/55 text-white ${CLOCK_POS[pos]}`}>
        <div data-testid="clock" className={`text-2xl font-bold tabular-nums ${riding ? 'lg:text-4xl' : ''}`}>
          {hud.clock} {hud.night ? '🌙' : '☀️'}
        </div>
        <div data-testid="mode" className={riding ? 'lg:text-xl' : undefined}>{hud.placeLabel ?? MODE_LABEL[hud.mode]}</div>
        {!riding && <div data-testid="visited">已拜訪 {hud.visited} 戶</div>}
      </div>
      {hud.mode !== 'walk' && (
        <div data-testid="speed" className={`pointer-events-none absolute rounded-xl bg-black/55 text-right text-white ${SPEED_POS[pos]}`}>
          <span className={`text-4xl font-black tabular-nums ${riding ? 'lg:text-5xl' : ''}`}>{hud.speedKmh}</span>
          <span className={`ml-1 text-sm ${riding ? 'tall:text-base lg:text-2xl' : 'lg:text-base'}`}>km/h</span>
        </div>
      )}
      {hud.stamina !== null && (
        <div
          data-testid="stamina"
          data-value={hud.stamina}
          className={`pointer-events-none absolute rounded-xl bg-black/55 text-white ${STAMINA_POS[pos]}`}
        >
          <div className={`mb-1 flex justify-between text-xs ${riding ? 'tall:text-sm lg:mb-2 lg:text-xl' : 'lg:text-sm'}`}>
            <span>體力</span>
            {hud.spent && <span data-testid="spent" className="font-bold text-red-400">沒力了</span>}
          </div>
          <div className={`h-2 overflow-hidden rounded bg-white/20 ${riding ? 'tall:h-2.5 lg:h-4' : ''}`}>
            <div className={`h-full ${hud.spent ? 'bg-red-500' : hud.stamina < 30 ? 'bg-amber-400' : 'bg-emerald-400'}`} style={{ width: `${hud.stamina}%` }} />
          </div>
        </div>
      )}
      {hud.fallen && (
        <div data-testid="fallen" className="pointer-events-none absolute left-1/2 top-1/3 -translate-x-1/2 rounded-xl bg-red-600/85 px-6 py-3 text-3xl font-black text-white">
          摔車了！
        </div>
      )}
      <div data-testid="controls" className={`pointer-events-none absolute bottom-2 left-1/2 hidden -translate-x-1/2 whitespace-nowrap rounded bg-black/40 px-3 py-1 text-xs text-white/90 sm:block ${riding ? 'short:hidden lg:bottom-5 lg:rounded-lg lg:px-8 lg:text-[21px] lg:leading-7' : 'lg:text-sm'}`}>
        {riding ? RACE_CONTROLS : hud.mode === 'bike' ? BIKE_CONTROLS : CONTROLS}
      </div>
    </>
  )
}
