/** 網址參數：?realistic=1 開啟寫實街景試做 */
export const REALISTIC_PARAM = 'realistic'

export function realisticRequested(search: string): boolean {
  return new URLSearchParams(search).get(REALISTIC_PARAM) === '1'
}

/** 保留其他網址參數，只切換寫實街景 */
export function realisticHref(search: string, on: boolean): string {
  const params = new URLSearchParams(search)
  if (on) params.set(REALISTIC_PARAM, '1')
  else params.delete(REALISTIC_PARAM)
  const query = params.toString()
  return query ? `?${query}` : './'
}
