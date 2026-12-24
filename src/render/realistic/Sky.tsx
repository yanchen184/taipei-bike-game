import { useFrame, useThree } from '@react-three/fiber'
import { useLayoutEffect, useMemo, useRef } from 'react'
import * as THREE from 'three'
import { useEngine } from '../../game/EngineContext'
import { gameHour, isNight } from '../../sim/clock'
import { duskness } from '../Atmosphere'
import { daylight } from '../daylight'
import { setNightGlow } from '../materials'
import { useRealisticKit, type RealisticKit } from './context'
import { TIER_SPECS } from './quality'

/** 天空照片裡太陽的方位（仰角 48°） */
const SUN = new THREE.Vector3(0.553, 0.743, 0.376).normalize()
const SUN_DISTANCE = 160
/** 陰影貼圖涵蓋玩家前後左右的範圍；玩家移動超過 STEP 才重畫一次 */
const SHADOW = { reach: 62, step: 9, small: 1024, smallScreen: 600 } as const
/** 低畫質沒有環境貼圖，白天改用這個強度的天光 */
const FLAT_AMBIENT = 2.6
const DAY_HAZE = new THREE.Color('#c3d0da')
const DUSK_HAZE = new THREE.Color('#d9a27c')
const NIGHT_HAZE = new THREE.Color('#141b2b')
const NIGHT_TINT = new THREE.Color('#0b1226')
const DUSK_TINT = new THREE.Color('#ffc79a')
const NOON_SUN = new THREE.Color('#fff0d9')
const LOW_SUN = new THREE.Color('#ffa25a')
const WHITE = new THREE.Color('#ffffff')
const HAZE_NEAR = 45
const HAZE_FAR = 480
const DOME_RADIUS = 1200

const vertexShader = /* glsl */ `
varying vec2 vUv;
varying float vHeight;
void main() {
  vUv = uv;
  vHeight = normalize( position ).y;
  gl_Position = projectionMatrix * modelViewMatrix * vec4( position, 1.0 );
}`

const fragmentShader = /* glsl */ `
uniform sampler2D map;
uniform vec3 tint;
uniform vec3 haze;
varying vec2 vUv;
varying float vHeight;
void main() {
  vec3 sky = texture2D( map, vec2( vUv.x + 0.5, vUv.y ) ).rgb * tint;
  gl_FragColor = vec4( mix( haze, sky, smoothstep( 0.0, 0.2, vHeight ) ), 1.0 );
  #include <colorspace_fragment>
}`

function createDome(map: THREE.Texture): THREE.Mesh<THREE.SphereGeometry, THREE.ShaderMaterial> {
  const geometry = new THREE.SphereGeometry(DOME_RADIUS, 48, 16, 0, Math.PI * 2, 0, Math.PI / 2).scale(-1, 1, 1)
  const material = new THREE.ShaderMaterial({
    uniforms: { map: { value: map }, tint: { value: new THREE.Color() }, haze: { value: new THREE.Color() } },
    vertexShader,
    fragmentShader,
    depthWrite: false,
  })
  const dome = new THREE.Mesh(geometry, material)
  dome.name = 'realistic-sky'
  dome.renderOrder = -1
  dome.frustumCulled = false
  return dome
}

function setGlow({ materials: m }: RealisticKit, dark: boolean): void {
  for (const facade of m.facades) facade.emissiveIntensity = dark ? 0.9 : 0
  m.shops.emissiveIntensity = dark ? 1.1 : 0.22
  m.signs.emissiveIntensity = dark ? 0.9 : 0
  setNightGlow(dark)
}

/** 照片天空、環境光、太陽與陰影；亮度隨世界時間變化，太陽方位固定在照片裡的位置 */
export function Sky() {
  const engine = useEngine()
  const kit = useRealisticKit()
  const { shadow, pbr } = TIER_SPECS[kit.tier]
  const { scene, gl, size } = useThree()
  const sun = useRef<THREE.DirectionalLight>(null)
  const ambient = useRef<THREE.HemisphereLight>(null)
  const dome = useMemo(() => createDome(kit.assets.textures.sky), [kit])
  const haze = useMemo(() => new THREE.Color(), [])
  const shadowAt = useRef<THREE.Vector3 | null>(null)
  const dark = useRef<boolean | null>(null)
  const mapSize = Math.min(size.width, size.height) < SHADOW.smallScreen ? Math.min(shadow, SHADOW.small) : shadow

  useLayoutEffect(() => {
    const fog = scene.fog
    scene.environment = pbr ? kit.assets.environment : null
    scene.background = null
    scene.fog = new THREE.Fog(DAY_HAZE.clone(), HAZE_NEAR, HAZE_FAR)
    gl.shadowMap.enabled = shadow > 0
    gl.shadowMap.type = THREE.PCFShadowMap
    gl.shadowMap.autoUpdate = false
    shadowAt.current = null
    return () => {
      scene.environment = null
      scene.environmentIntensity = 1
      scene.fog = fog
      gl.shadowMap.enabled = false
      dome.geometry.dispose()
      dome.material.dispose()
    }
  }, [scene, gl, kit, dome, shadow, pbr])

  useFrame(({ camera }) => {
    const hour = gameHour(engine.state.t)
    const light = daylight(hour)
    const dusk = duskness(hour)
    const p = engine.state.player.pos
    haze.copy(NIGHT_HAZE).lerp(DAY_HAZE, Math.min(1, light * 1.4)).lerp(DUSK_HAZE, dusk * light * 0.7)
    if (scene.fog instanceof THREE.Fog) scene.fog.color.copy(haze)
    const { tint, haze: domeHaze } = dome.material.uniforms
    ;(domeHaze!.value as THREE.Color).copy(haze)
    ;(tint!.value as THREE.Color).copy(NIGHT_TINT).lerp(WHITE, Math.min(1, light * 1.4)).lerp(DUSK_TINT, dusk * light * 0.6)
    dome.position.copy(camera.position)
    scene.environmentIntensity = 0.22 + 0.78 * light
    if (ambient.current) ambient.current.intensity = 1.9 * (1 - light) + (pbr ? 0 : FLAT_AMBIENT * light)
    if (sun.current) {
      sun.current.intensity = 3.6 * light
      sun.current.color.copy(NOON_SUN).lerp(LOW_SUN, dusk)
      const at = shadowAt.current
      if (!at || Math.hypot(at.x - p.x, at.z - p.z) > SHADOW.step) {
        shadowAt.current = new THREE.Vector3(p.x, 0, p.z)
        sun.current.position.copy(SUN).multiplyScalar(SUN_DISTANCE).add(shadowAt.current)
        sun.current.target.position.copy(shadowAt.current)
        sun.current.target.updateMatrixWorld()
        gl.shadowMap.needsUpdate = true
      }
    }
    const night = isNight(engine.state.t)
    if (dark.current !== night) {
      dark.current = night
      setGlow(kit, night)
    }
  })

  const r = SHADOW.reach
  return (
    <>
      <primitive object={dome} />
      <hemisphereLight ref={ambient} args={['#a9b9dc', '#55524e', 0]} />
      <directionalLight ref={sun} castShadow={shadow > 0} shadow-mapSize={[mapSize, mapSize]} shadow-bias={-0.0006} shadow-normalBias={0.05} shadow-radius={2}>
        <orthographicCamera attach="shadow-camera" args={[-r, r, r, -r, 20, 320]} />
      </directionalLight>
    </>
  )
}
