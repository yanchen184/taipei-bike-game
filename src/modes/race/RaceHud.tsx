import type { TurnKind } from '../../sim/course'
import type { RaceController, ResultRow } from './controller'
import { RaceMinimap } from './RaceMinimap'
import { RaceWorkshop } from './RaceWorkshop'
import { useRaceView } from './useRaceView'

/** 毫秒 → m:ss.d */
export function formatRaceTime(ms: number): string {
  const tenths = Math.floor(ms / 100)
  const minutes = Math.floor(tenths / 600)
  const seconds = Math.floor((tenths % 600) / 10)
  return `${minutes}:${String(seconds).padStart(2, '0')}.${tenths % 10}`
}

const TURN_LABEL: Record<TurnKind, string> = { left: '左轉', right: '右轉', straight: '直行', finish: '終點' }
const TURN_ICON: Record<TurnKind, string> = { left: '↰', right: '↱', straight: '↑', finish: '🏁' }

const BUTTON_BASE = 'pointer-events-auto min-h-11 rounded-lg py-2 font-bold shadow transition active:scale-[0.97]'

const RESULT_BUTTON = 'pointer-events-auto min-h-11 flex-1 rounded-xl py-2 text-xl font-bold shadow transition active:scale-[0.97] sm:w-40 sm:flex-none lg:w-[10.5rem] lg:text-2xl'

/** 直立手機貼在資訊列下方，橫放與桌機置中；z-20 蓋過觸控按鈕，成績表按鈕不被遮住 */
function Results({ rows, host, controller }: { rows: readonly ResultRow[]; host: boolean; controller: RaceController }) {
  return (
    <div
      data-testid="race-results"
      className="absolute left-1/2 top-48 z-20 w-[22rem] max-w-[calc(100vw-2rem)] -translate-x-1/2 rounded-3xl bg-white/95 px-4 pb-4 pt-3 text-stone-900 shadow-2xl sm:top-1/2 sm:-translate-y-1/2 lg:w-[32.5rem] lg:px-5 lg:pb-5"
    >
      <h2 className="mb-2 text-center text-4xl font-black lg:mb-3">比賽結果</h2>
      <table className="w-full text-left">
        <tbody>
          {rows.map((r) => (
            <tr key={r.id} data-testid="race-result-row" className="border-t border-stone-300">
              <td className="w-10 py-1.5 pl-1 lg:py-2 text-3xl font-black tabular-nums">{r.rank}</td>
              <td className="py-1.5 lg:py-2">
                <span className="block text-2xl font-bold leading-tight">{r.name}</span>
                <span data-testid="race-result-build" className="block text-xs text-stone-600 sm:text-sm lg:text-base">
                  {r.build ?? '—'}
                </span>
              </td>
              <td className="whitespace-nowrap py-1.5 pr-1 text-right lg:py-2 align-top text-2xl font-bold tabular-nums">{r.time === null ? '未完成' : formatRaceTime(r.time)}</td>
            </tr>
          ))}
        </tbody>
      </table>
      <div className="mt-3 flex justify-center gap-2 border-t border-stone-300 pt-3 sm:gap-5">
        <button type="button" data-testid="race-back" className={`${RESULT_BUTTON} bg-stone-500 text-white`} onClick={() => controller.leave()}>
          回到城市
        </button>
        {host && (
          <button type="button" data-testid="race-again" className={`${RESULT_BUTTON} bg-amber-400 text-stone-900`} onClick={() => void controller.again()}>
            再來一局
          </button>
        )}
      </div>
    </div>
  )
}

export function RaceHud({ controller }: { controller: RaceController }) {
  const v = useRaceView(controller)
  if (v.phase === 'prep') return <RaceWorkshop controller={controller} />
  return (
    <div data-testid="race-hud">
      <div className="pointer-events-none absolute inset-x-3 top-24 flex flex-col items-center gap-4 sm:inset-x-auto sm:left-1/2 sm:top-4 sm:-translate-x-1/2 sm:gap-2 lg:top-[1.125rem] lg:gap-2.5">
        <div className="flex w-full justify-around gap-3 whitespace-nowrap rounded-xl bg-black/60 px-3 py-2 text-sm text-white [@media(min-width:375px)]:text-base sm:w-auto sm:justify-start sm:gap-5 sm:px-5 lg:gap-14 lg:px-10 lg:py-2.5 lg:text-2xl">
          <span data-testid="race-cp">
            檢查點 {v.cp} / {v.cps}
          </span>
          <span data-testid="race-time" className="tabular-nums">
            {formatRaceTime(v.elapsed)}
          </span>
          <span data-testid="race-rank">
            第 {v.rank} / {v.total} 名
          </span>
        </div>
        {v.turn && (
          <div data-testid="race-turn" data-kind={v.turn} className="flex items-center gap-2 rounded-xl bg-black/60 px-8 py-2 text-2xl font-bold text-white sm:px-4 sm:py-1.5 sm:text-lg lg:px-10 lg:text-2xl">
            <span aria-hidden="true" className="text-2xl leading-none">
              {TURN_ICON[v.turn]}
            </span>
            <span>
              前方 <span className="tabular-nums">{v.turnDist}</span> m {TURN_LABEL[v.turn]}
            </span>
          </div>
        )}
        {(v.draft > 0 || v.catchup > 0) && (
          <div className="flex gap-2 text-sm font-bold text-white lg:text-base">
            {v.draft > 0 && (
              <span data-testid="race-draft" className="rounded-lg bg-sky-600/80 px-3 py-1">
                破風 {v.draft}%
              </span>
            )}
            {v.catchup > 0 && (
              <span data-testid="race-catchup" className="rounded-lg bg-orange-600/80 px-3 py-1">
                後追 {v.catchup}%
              </span>
            )}
          </div>
        )}
      </div>
      <RaceMinimap controller={controller} />
      {v.phase === 'countdown' && (
        <div data-testid="race-countdown" className="pointer-events-none absolute left-1/2 top-1/3 -translate-x-1/2 text-8xl font-black text-white drop-shadow-lg">
          {v.countdown}
        </div>
      )}
      {v.finished && v.phase !== 'over' && (
        <div data-testid="race-finished" className="pointer-events-none absolute left-1/2 top-1/3 -translate-x-1/2 rounded-xl bg-black/60 px-6 py-3 text-2xl font-bold text-white">
          完成！{formatRaceTime(v.elapsed)}，等待其他選手
        </div>
      )}
      {v.phase !== 'over' && (
        <button type="button" data-testid="race-quit" className={`${BUTTON_BASE} absolute right-2.5 top-3 bg-black/60 px-6 text-lg text-white sm:bottom-6 sm:left-4 sm:right-auto sm:top-auto sm:px-4 sm:text-base lg:bottom-16 lg:left-6 lg:px-9 lg:text-xl`} onClick={() => controller.leave()}>
          退出比賽
        </button>
      )}
      {v.results && <Results rows={v.results} host={v.host} controller={controller} />}
    </div>
  )
}
