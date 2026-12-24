import { defineConfig } from 'vitest/config'
import react from '@vitejs/plugin-react'
import type { Plugin } from 'vite'

const commit = (process.env.VITE_COMMIT_SHA ??= 'dev')

/** 線上用 /version.txt 核對部署的 commit */
const versionFile: Plugin = {
  name: 'version-file',
  generateBundle() {
    this.emitFile({ type: 'asset', fileName: 'version.txt', source: `${commit}\n` })
  },
}

export default defineConfig({
  base: '/',
  plugins: [react(), versionFile],
  test: {
    include: ['src/**/*.test.{ts,tsx}', 'worker/test/**/*.test.ts'],
  },
})
