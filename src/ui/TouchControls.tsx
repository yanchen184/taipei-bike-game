import { useRef, useState, useSyncExternalStore, type PointerEvent as ReactPointerEvent } from 'react'
import { useEngine, useHudField } from '../game/EngineContext'
import { useOnline } from '../game/OnlineContext'
import type { Action } from '../game/engine'
import { NO_TOUCH, stickAxes, type Keyboard } from '../game/input'

/** 搖桿底座半徑（px） */
const STICK_RADIUS = 56

const COARSE = '(pointer: coarse)'

function subscribeCoarse(onChange: () => void): () => void {
  const query = window.matchMedia(COARSE)
  query.addEventListener('change', onChange)
  return () => query.removeEventListener('change', onChange)
}

/** 觸控裝置才顯示觸控操作（規則 §7 觸控） */
export function useCoarsePointer(): boolean {
  return useSyncExternalStore(subscribeCoarse, () => window.matchMedia(COARSE).matches, () => false)
}

type ButtonSpec = { label: string; testId: string } & ({ action: Action } | { hold: 'handbrake' })

const WALK: ButtonSpec[] = [
  { label: '互動', testId: 'touch-interact', action: 'interact' },
  { label: '叫車', testId: 'touch-call-car', action: 'callCar' },
  { label: '視角', testId: 'touch-camera', action: 'camera' },
  { label: '手冊', testId: 'touch-menu', action: 'menu' },
]
const DRIVE: ButtonSpec[] = [
  { label: '下車', testId: 'touch-interact', action: 'interact' },
  { label: '手煞', testId: 'touch-handbrake', hold: 'handbrake' },
  { label: '喇叭', testId: 'touch-horn', action: 'horn' },
  { label: '擺正', testId: 'touch-reset', action: 'reset' },
]
const BIKE: ButtonSpec[] = [
  { label: '下車', testId: 'touch-interact', action: 'interact' },
  { label: '召喚', testId: 'touch-summon', action: 'summonBike' },
  { label: '視角', testId: 'touch-camera', action: 'camera' },
  { label: '手冊', testId: 'touch-menu', action: 'menu' },
]
const RACE: ButtonSpec[] = [
  { label: '回檢查點', testId: 'touch-reset', action: 'reset' },
  { label: '視角', testId: 'touch-camera', action: 'camera' },
  { label: '選單', testId: 'touch-menu', action: 'menu' },
]

function buttonsFor(racing: boolean, mode: 'walk' | 'drive' | 'bike'): ButtonSpec[] {
  if (racing) return RACE
  return mode === 'drive' ? DRIVE : mode === 'bike' ? BIKE : WALK
}

interface Stick {
  pointerId: number
  originX: number
  originY: number
  dx: number
  dy: number
}

function Joystick({ keyboard }: { keyboard: Keyboard }) {
  const [stick, setStick] = useState<Stick | null>(null)
  const zone = useRef<HTMLDivElement>(null)

  const down = (e: ReactPointerEvent<HTMLDivElement>) => {
    if (stick) return
    e.currentTarget.setPointerCapture(e.pointerId)
    const box = e.currentTarget.getBoundingClientRect()
    setStick({ pointerId: e.pointerId, originX: e.clientX - box.left, originY: e.clientY - box.top, dx: 0, dy: 0 })
  }
  const move = (e: ReactPointerEvent<HTMLDivElement>) => {
    if (!stick || e.pointerId !== stick.pointerId) return
    const box = e.currentTarget.getBoundingClientRect()
    const dx = e.clientX - box.left - stick.originX
    const dy = e.clientY - box.top - stick.originY
    keyboard.setTouch({ ...stickAxes(dx, dy, STICK_RADIUS), handbrake: false })
    setStick({ ...stick, dx, dy })
  }
  const end = (e: ReactPointerEvent<HTMLDivElement>) => {
    if (!stick || e.pointerId !== stick.pointerId) return
    keyboard.setTouch(NO_TOUCH)
    setStick(null)
  }

  const len = stick ? Math.hypot(stick.dx, stick.dy) : 0
  const k = len > STICK_RADIUS ? STICK_RADIUS / len : 1
  return (
    <div
      ref={zone}
      data-testid="touch-stick-zone"
      className="absolute bottom-0 left-0 h-3/5 w-1/2 touch-none"
      onPointerDown={down}
      onPointerMove={move}
      onPointerUp={end}
      onPointerCancel={end}
      onLostPointerCapture={end}
    >
      {stick && (
        <div
          data-testid="touch-stick"
          className="pointer-events-none absolute rounded-full border-2 border-white/50 bg-black/30"
          style={{ width: STICK_RADIUS * 2, height: STICK_RADIUS * 2, left: stick.originX - STICK_RADIUS, top: stick.originY - STICK_RADIUS }}
        >
          <div
            className="absolute left-1/2 top-1/2 h-14 w-14 rounded-full bg-white/80 shadow-lg"
            style={{ transform: `translate(calc(-50% + ${stick.dx * k}px), calc(-50% + ${stick.dy * k}px))` }}
          />
        </div>
      )}
    </div>
  )
}

/** 手機比賽時按鈕排在路線提示下方；高手機照目標稿放大，矮手機縮小以免碰到下方的體力條 */
const RACE_BUTTON_SIZE = 'h-12 w-12 text-xs tall:h-[3.875rem] tall:w-[3.875rem] tall:text-sm sm:h-14 sm:w-14 sm:text-xs'
const RACE_COLUMN = 'mt-[12rem] gap-1.5 tall:mt-[15.375rem] tall:gap-2.5 sm:mt-0 sm:gap-2'

function ActionButton({ spec, keyboard, racing }: { spec: ButtonSpec; keyboard: Keyboard; racing: boolean }) {
  const engine = useEngine()
  const press = (e: ReactPointerEvent<HTMLButtonElement>) => {
    e.preventDefault()
    if ('action' in spec) engine.action(spec.action)
    else keyboard.setTouch({ ...NO_TOUCH, handbrake: true })
  }
  const release = () => {
    if ('hold' in spec) keyboard.setTouch(NO_TOUCH)
  }
  return (
    <button
      type="button"
      data-testid={spec.testId}
      className={`flex touch-none items-center justify-center rounded-full border border-white/30 bg-black/55 font-bold ${racing ? RACE_BUTTON_SIZE : 'h-14 w-14 text-xs'} leading-tight text-white shadow-lg transition-transform duration-100 active:scale-95 active:bg-white/30`}
      onPointerDown={press}
      onPointerUp={release}
      onPointerCancel={release}
      onPointerLeave={release}
      onContextMenu={(e) => e.preventDefault()}
    >
      {spec.label}
    </button>
  )
}

/** 觸控裝置的搖桿；桌機不渲染 */
export function TouchControls({ keyboard }: { keyboard: Keyboard }) {
  const coarse = useCoarsePointer()
  if (!coarse) return null
  return (
    <div data-testid="touch-controls" className="pointer-events-none absolute inset-0">
      <div className="pointer-events-auto">
        <Joystick keyboard={keyboard} />
      </div>
    </div>
  )
}

/**
 * 觸控裝置右側的動作按鈕，放在右上欄位裡、房間面板下面；桌機不渲染。
 * 手機比賽時房間面板收起，右上是「退出比賽」、上方中間是比賽資訊與路線提示，所以按鈕排到它們下面。
 */
export function TouchButtons({ keyboard, racing }: { keyboard: Keyboard; racing: boolean }) {
  const coarse = useCoarsePointer()
  const mode = useHudField('mode')
  const online = useOnline()
  if (!coarse) return null
  const layout = racing ? RACE_COLUMN : `gap-2 ${online ? '' : 'mt-[4.5rem]'}`
  return (
    <div className={`pointer-events-auto flex flex-col ${layout}`}>
      {buttonsFor(racing, mode).map((spec) => (
        <ActionButton key={spec.testId} spec={spec} keyboard={keyboard} racing={racing} />
      ))}
    </div>
  )
}
