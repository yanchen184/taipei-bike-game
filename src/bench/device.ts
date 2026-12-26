import type { BenchDevice } from './report'

function rendererName(): string {
  const gl = document.createElement('canvas').getContext('webgl2')
  if (!gl) return '不支援 WebGL2'
  const info = gl.getExtension('WEBGL_debug_renderer_info')
  const name = String(gl.getParameter(info ? info.UNMASKED_RENDERER_WEBGL : gl.RENDERER) || '未提供')
  gl.getExtension('WEBGL_lose_context')?.loseContext()
  return name
}

export function readDevice(): BenchDevice {
  return {
    ua: navigator.userAgent.slice(0, 400),
    screen: [window.screen.width, window.screen.height],
    viewport: [window.innerWidth, window.innerHeight],
    dpr: window.devicePixelRatio,
    renderer: rendererName().slice(0, 200),
  }
}
