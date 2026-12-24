/** 網址參數：?realistic=0 回到原本的畫面 */
export const REALISTIC_PARAM = 'realistic'

export function realisticRequested(search: string): boolean {
  return new URLSearchParams(search).get(REALISTIC_PARAM) !== '0'
}

/** 保留其他網址參數，只切換寫實街景 */
export function realisticHref(search: string, on: boolean): string {
  const params = new URLSearchParams(search)
  if (on) params.delete(REALISTIC_PARAM)
  else params.set(REALISTIC_PARAM, '0')
  const query = params.toString()
  return query ? `?${query}` : './'
}
