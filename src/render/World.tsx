import { Canvas, useFrame } from '@react-three/fiber'
import { Suspense, use, useMemo, type ComponentType, type ReactNode } from 'react'
import type * as THREE from 'three'
import { useEngine, useHudField } from '../game/EngineContext'
import type { Keyboard } from '../game/input'
import { Atmosphere, skyBackground } from './Atmosphere'
import { CameraRig } from './CameraRig'
import { CityStatic } from './city/CityStatic'
import { InteriorView } from './InteriorView'
import { PlayerView } from './PlayerView'
import { useRealistic } from './realistic/context'
import type { Quality } from './realistic/quality'
import { dprRange, useWantedQuality } from './realistic/quality'
import { RealisticProvider } from './realistic/RealisticProvider'
import { RemotePlayers } from './RemotePlayers'
import { Signals } from './Signals'
import { loadTextures } from './textures'
import { TrafficCars } from './TrafficCars'

/** 每幀先推進遊戲狀態，再由其他元件讀 state 畫面 */
function GameLoop({ keyboard }: { keyboard: Keyboard }) {
  const engine = useEngine()
  useFrame((_, delta) => engine.update(delta, keyboard.axes()), -1)
  return null
}

/** 貼圖載入完成前不畫場景物件 */
function TexturesReady({ children }: { children: ReactNode }) {
  use(loadTextures())
  return children
}

function Outdoors() {
  const engine = useEngine()
  const kit = useRealistic()
  return (
    <>
      <CityStatic city={engine.city} realistic={kit !== null} />
      {kit && <kit.Street />}
      <Signals city={engine.city} />
      {kit ? <kit.Traffic /> : <TrafficCars />}
    </>
  )
}

/** 寫實街景只換室外的天空與光線 */
function Lighting({ indoors }: { indoors: boolean }) {
  const kit = useRealistic()
  return kit && !indoors ? <kit.Sky /> : <Atmosphere />
}

function Indoors() {
  const engine = useEngine()
  const inside = engine.interior()
  return inside ? <InteriorView room={inside.room} /> : null
}

interface WorldProps {
  keyboard: Keyboard
  ModeScene: ComponentType
  onScene: (scene: THREE.Scene) => void
  /** 指定畫質；不給時依網址與設定 */
  quality?: Quality
}

export function World({ keyboard, ModeScene, onScene, quality }: WorldProps) {
  const engine = useEngine()
  const homeId = useHudField('homeId')
  // WebGL 畫出第一幀前，畫布底下先顯示同一個天空色
  const initialSky = useMemo(() => `#${skyBackground(engine).getHexString()}`, [engine])
  return (
    // isolate：名牌的 z-index 只在畫面內比較，不會蓋住介面
    <Canvas className="isolate" camera={{ fov: 60, near: 0.1, far: 1500 }} dpr={dprRange(useWantedQuality(quality))} style={{ background: initialSky }} data-testid="world" onCreated={({ scene }) => onScene(scene)}>
      <GameLoop keyboard={keyboard} />
      <RealisticProvider quality={quality}>
        <Lighting indoors={homeId !== null} />
        <CameraRig />
        {/* 其他玩家與模式場景（AI、拱門）不用貼圖，不等貼圖載完：線上貼圖可能要 20 秒以上 */}
        <RemotePlayers />
        {!homeId && <ModeScene />}
        <Suspense fallback={null}>
          <TexturesReady>
            {homeId ? <Indoors key={homeId} /> : <Outdoors />}
            <PlayerView />
          </TexturesReady>
        </Suspense>
      </RealisticProvider>
    </Canvas>
  )
}
