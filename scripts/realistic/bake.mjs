// 在瀏覽器裡執行 tree.html、kit.html、rider.html 或 walk.html 的烘焙。
// 用法：node scripts/realistic/bake.mjs <tree|kit|rider|walk> <原始檔資料夾> <暫存輸出資料夾>
import fs from 'node:fs'
import http from 'node:http'
import path from 'node:path'
import { chromium } from '@playwright/test'

const [, , page, src, out] = process.argv
const roots = { nm: 'node_modules', src, out, page: import.meta.dirname, kit: path.join(import.meta.dirname, '../../src/assets/realistic') }
const types = { '.js': 'text/javascript', '.html': 'text/html' }
fs.mkdirSync(out, { recursive: true })
const server = http
  .createServer((req, res) => {
    const [, root, ...rest] = decodeURIComponent(req.url.split('?')[0]).split('/')
    const file = path.join(roots[root] ?? 'missing', ...rest)
    if (req.method === 'POST') return void req.pipe(fs.createWriteStream(file)).on('finish', () => res.end())
    fs.readFile(file, (error, body) => {
      res.writeHead(error ? 404 : 200, { 'content-type': types[path.extname(file)] ?? 'application/octet-stream' })
      res.end(body)
    })
  })
  .listen(0, '127.0.0.1')
await new Promise((resolve) => server.once('listening', resolve))
const browser = await chromium.launch({ args: ['--use-angle=d3d11', '--enable-gpu', '--ignore-gpu-blocklist'] })
const tab = await browser.newPage({ viewport: { width: 1200, height: 1100 } })
tab.on('pageerror', (e) => console.error('頁面錯誤', e.message))
tab.on('console', (m) => m.type() === 'error' && console.error(m.text()))
await tab.goto(`http://127.0.0.1:${server.address().port}/page/${page}.html`)
await tab.waitForFunction(() => window.done, null, { timeout: 60_000 })
console.log(await tab.evaluate(() => window.done))
await tab.screenshot({ path: path.join(out, `${page}.png`) })
await browser.close()
server.close()
