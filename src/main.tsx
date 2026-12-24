import { StrictMode, Suspense, lazy } from 'react'
import { createRoot } from 'react-dom/client'
import App from './App'
import './index.css'

const BenchApp = lazy(() => import('./bench/BenchApp'))

const root = document.getElementById('root')
if (!root) throw new Error('#root not found')

/** ?bench=1：手機效能量測，不進遊戲 */
const bench = new URLSearchParams(window.location.search).get('bench') === '1'

createRoot(root).render(
  <StrictMode>
    {bench ? (
      <Suspense fallback={null}>
        <BenchApp />
      </Suspense>
    ) : (
      <App />
    )}
  </StrictMode>,
)
