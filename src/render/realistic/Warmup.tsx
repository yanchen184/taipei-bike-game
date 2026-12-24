import { createPortal, useThree } from '@react-three/fiber'
import { useEffect, useMemo } from 'react'
import * as THREE from 'three'
import { RealisticContext, type RealisticKit } from './context'

interface WarmupProps {
  kit: RealisticKit
  onReady: () => void
}

function texturesOf(root: THREE.Object3D): THREE.Texture[] {
  const found = new Set<THREE.Texture>()
  root.traverse((o) => {
    if (!(o instanceof THREE.Mesh)) return
    const materials: THREE.Material[] = [o.material].flat()
    for (const m of materials) for (const value of Object.values(m)) if (value instanceof THREE.Texture) found.add(value)
  })
  return [...found]
}

const nextFrame = () => new Promise(requestAnimationFrame)

/** 一格上傳一張：貼圖第一次使用時才在主執行緒解碼與上傳，全部擠在同一格會停住 */
async function uploadTextures(gl: THREE.WebGLRenderer, textures: readonly THREE.Texture[]): Promise<void> {
  for (const texture of textures) {
    if (texture.image instanceof HTMLImageElement) await texture.image.decode()
    gl.initTexture(texture)
    await nextFrame()
  }
}

/** 在不顯示的場景先掛上整套寫實街景，著色器在背景編譯好、貼圖分批上傳完才通知可以換，畫面不會停住 */
export function Warmup({ kit, onReady }: WarmupProps) {
  const stage = useMemo(() => new THREE.Scene(), [])
  const gl = useThree((s) => s.gl)
  const scene = useThree((s) => s.scene)
  const camera = useThree((s) => s.camera)

  useEffect(() => {
    let current = true
    // 換過去之後，原本場景裡留下的物件也會改用新的光線
    Promise.all([uploadTextures(gl, texturesOf(stage)), gl.compileAsync(stage, camera), gl.compileAsync(scene, camera, stage)])
      .catch((e: unknown) => console.error('寫實街景預熱失敗，直接換上', e))
      .then(() => {
        if (current) onReady()
      })
    return () => {
      current = false
    }
  }, [gl, scene, camera, stage, onReady])

  return createPortal(
    <RealisticContext value={kit}>
      <kit.Sky />
      <kit.Street />
      <kit.Traffic />
      <kit.Taxi />
      <kit.Cyclist color="#ffffff" />
      <kit.Walker color="#ffffff" />
    </RealisticContext>,
    stage,
  )
}
