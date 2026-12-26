import { expect, test, type Page } from '@playwright/test'
import type { DebugRace } from '../../src/game/debug'
import { createRoom, joinRoom, snapshot } from '../e2e/helpers'

interface Point {
  x: number
  z: number
}

/** 騎在路中央往右這麼遠（m）：汽車道與機車道之間，避開中央的捷運橋柱 */
const LANE = 4.1
/** 前視距離（m）：朝賽道上前方這麼遠的點騎 */
const LOOKAHEAD = 8
/** 提早這個距離（m）看有沒有彎 */
const BRAKE_DISTANCE = 18
/** 轉彎時高於這個速度（m/s）就先滑行 */
const TURN_SPEED = 5

/** 對騎時，領先的人在終點前這麼遠（m）等對手通過最後一個檢查點：第一名到終點 30 秒後就結算 */
const HOLD_DISTANCE = 25

// webkit 錄 trace 時每秒只能操作 2–3 次，騎不完一局
test.use({ trace: 'off' })

const wrap = (a: number) => Math.atan2(Math.sin(a), Math.cos(a))

function currentRace(page: Page): Promise<DebugRace | null> {
  return page.evaluate(() => window.__taipei!.race())
}

/** 沿折線找離 p 最近的位置，再往前 ahead 公尺；from 為目前所在路段，不會往回找 */
function pointAhead(nodes: readonly Point[], from: number, p: Point, ahead: number): { leg: number; target: Point } {
  let best = { leg: from, d: Infinity, t: 0 }
  for (let k = from; k < Math.min(from + 2, nodes.length - 1); k++) {
    const [a, b] = [nodes[k]!, nodes[k + 1]!]
    const len = Math.hypot(b.x - a.x, b.z - a.z)
    const t = Math.min(len, Math.max(0, ((p.x - a.x) * (b.x - a.x) + (p.z - a.z) * (b.z - a.z)) / len))
    const d = Math.hypot(a.x + ((b.x - a.x) * t) / len - p.x, a.z + ((b.z - a.z) * t) / len - p.z)
    if (d < best.d - 0.01) best = { leg: k, d, t }
  }
  let left = best.t + ahead
  for (let k = best.leg; ; k++) {
    const [a, b] = [nodes[k]!, nodes[k + 1]!]
    const len = Math.hypot(b.x - a.x, b.z - a.z)
    if (left <= len || k === nodes.length - 2) {
      const [dx, dz] = [(b.x - a.x) / len, (b.z - a.z) / len]
      return { leg: best.leg, target: { x: a.x + dx * left - dz * LANE, z: a.z + dz * left + dx * LANE } }
    }
    left -= len
  }
}

interface Controls {
  set(forward: number, right: number): Promise<void>
}

function keyboard(page: Page): Controls {
  const held = new Set<string>()
  const hold = async (key: string, on: boolean) => {
    if (on === held.has(key)) return
    if (on) held.add(key)
    else held.delete(key)
    await (on ? page.keyboard.down(key) : page.keyboard.up(key))
  }
  return {
    async set(forward, right) {
      await hold('w', forward > 0)
      await hold('s', forward < 0)
      await hold('d', right > 0.15)
      await hold('a', right < -0.15)
    },
  }
}

/** 手機：按住左下角搖桿區拖曳 */
async function stick(page: Page): Promise<Controls> {
  const zone = (await page.getByTestId('touch-stick-zone').boundingBox())!
  const [cx, cy] = [zone.x + zone.width / 2, zone.y + zone.height / 2]
  await page.mouse.move(cx, cy)
  await page.mouse.down()
  return { set: (forward, right) => page.mouse.move(cx + right * 45, cy - forward * 45) }
}

/** 前方煞得住的距離內有車（例如停紅燈）或另一位玩家 */
function blocked(bike: { pos: Point; heading: number; speed: number }, cars: readonly Point[]): boolean {
  const [fx, fz] = [Math.sin(bike.heading), Math.cos(bike.heading)]
  return cars.some((c) => {
    const [dx, dz] = [c.x - bike.pos.x, c.z - bike.pos.z]
    const along = dx * fx + dz * fz
    return along > 0 && along < 3.5 + bike.speed * 1.1 && Math.abs(dx * fz - dz * fx) < 1.5
  })
}

/** 只剩終點還沒到 */
const onLastLeg = (race: DebugRace) => race.view.cp >= race.checkpoints.length - 1

/** 用鍵盤或搖桿從起點騎到終點，不瞬移；有 rival 時在終點前等他 */
async function rideCourse(page: Page, controls: Controls, rival?: Page): Promise<void> {
  let leg = 0
  let stuckSince = Date.now()
  for (;;) {
    const [race, { player }, cars, rivals] = await Promise.all([
      currentRace(page),
      snapshot(page),
      page.evaluate(() => window.__taipei!.cars().map((c) => c.pos)),
      page.evaluate(() => window.__taipei!.remotes().map(({ x, z }) => ({ x, z }))),
    ])
    if (!race || race.view.finished || race.view.phase !== 'racing') return
    const bike = player.bike!
    const ahead = pointAhead(race.nodes, leg, bike.pos, LOOKAHEAD)
    leg = ahead.leg
    const { target: corner } = pointAhead(race.nodes, leg, bike.pos, BRAKE_DISTANCE)
    const bend = Math.abs(wrap(bike.heading - Math.atan2(corner.x - bike.pos.x, corner.z - bike.pos.z)))
    const turn = wrap(bike.heading - Math.atan2(ahead.target.x - bike.pos.x, ahead.target.z - bike.pos.z))
    // 只讓比自己更接近前方目標的玩家，兩人才不會互等；最後一段不讓，騎完的人會停在終點
    const toCorner = (p: Point) => Math.hypot(p.x - corner.x, p.z - corner.z)
    const wait = blocked(bike, [...cars, ...(onLastLeg(race) ? [] : rivals.filter((r) => toCorner(r) < toCorner(bike.pos)))])
    const finish = race.checkpoints.at(-1)!
    const nearFinish = onLastLeg(race) && Math.hypot(finish.x - bike.pos.x, finish.z - bike.pos.z) < HOLD_DISTANCE
    const rivalRace = nearFinish && rival ? await currentRace(rival) : null
    const hold = rivalRace !== null && !rivalRace.view.finished && !onLastLeg(rivalRace)
    const stop = wait || hold
    const forward = stop ? (bike.speed > 0.8 ? -1 : 0) : bend > 0.25 && bike.speed > TURN_SPEED ? 0 : 1
    await controls.set(forward, Math.max(-1, Math.min(1, turn * 2.2)))
    if (bike.speed > 0.5 || stop) stuckSince = Date.now()
    if (Date.now() - stuckSince > 6000) {
      await page.keyboard.press('r')
      const last = race.checkpoints[race.view.cp - 1]
      leg = last ? race.nodes.findIndex((n) => n.x === last.x && n.z === last.z) : 0
      stuckSince = Date.now()
    }
    await page.waitForTimeout(40)
  }
}

test('寫實街景：單人從起點真的騎到終點', async ({ page, isMobile }, testInfo) => {
  const errors: string[] = []
  page.on('pageerror', (e) => errors.push(e.message))
  await page.goto('./?debug=1')
  await page.getByTestId('name-input').fill('寫實試騎')
  await page.getByTestId('start-solo').click()
  await page.waitForFunction(() => window.__taipei?.hasObject('realistic-street'), null, { timeout: 60_000 })

  // 不帶 AI：第一名到終點 30 秒後就結算，等紅燈會來不及
  await page.getByTestId('race-ai-count').selectOption('0')
  await page.getByTestId('race-start').click()
  await page.getByTestId('race-go').click()
  await expect.poll(async () => (await currentRace(page))?.view.phase, { timeout: 40_000 }).toBe('racing')
  await page.screenshot({ path: testInfo.outputPath('start.png') })

  const controls = isMobile ? await stick(page) : keyboard(page)
  await rideCourse(page, controls)
  await expect(page.getByTestId('race-results')).toBeVisible({ timeout: 60_000 })
  await page.screenshot({ path: testInfo.outputPath('results.png') })
  const race = (await currentRace(page))!
  expect(race.view.cp).toBe(race.checkpoints.length)
  expect(errors).toEqual([])
})

test('寫實街景：線上房間兩個分頁對騎一局', async ({ page, context, isMobile }, testInfo) => {
  test.skip(isMobile, '桌面瀏覽器才跑雙分頁')
  const browser = context.browser()!
  const other = await browser.newContext({ baseURL: testInfo.project.use.baseURL })
  const guest = await other.newPage()
  const errors: string[] = []
  for (const p of [page, guest]) p.on('pageerror', (e) => errors.push(e.message))
  try {
    await joinRoom(guest, '來賓', await createRoom(page, '房主'))
    for (const p of [page, guest]) {
      await expect(p.getByTestId('room-player')).toHaveCount(2)
      await p.waitForFunction(() => window.__taipei?.hasObject('realistic-street'), null, { timeout: 60_000 })
    }
    await page.getByTestId('race-ai-count').selectOption('0')
    await page.getByTestId('race-start').click()
    for (const p of [page, guest]) await expect.poll(async () => (await currentRace(p))?.view.phase, { timeout: 60_000 }).toBe('racing')
    await page.screenshot({ path: testInfo.outputPath('online-start.png') })
    await Promise.all([rideCourse(page, keyboard(page), guest), rideCourse(guest, keyboard(guest), page)])
    for (const p of [page, guest]) await expect(p.getByTestId('race-results')).toBeVisible({ timeout: 60_000 })
    await guest.screenshot({ path: testInfo.outputPath('online-results.png') })
    for (const p of [page, guest]) {
      const race = (await currentRace(p))!
      expect(race.view.cp).toBe(race.checkpoints.length)
    }
    expect(errors).toEqual([])
  } finally {
    await other.close()
  }
})
