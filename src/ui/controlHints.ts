/** 畫面上的操作提示：鍵盤顯示按鍵，觸控顯示右側按鈕名稱 */
export function interactHint(action: string, touch: boolean): string {
  return touch ? `點「互動」${action}` : `按 E ${action}`
}

export function summonLabel(touch: boolean): string {
  return touch ? '召喚腳踏車' : '召喚腳踏車 (B)'
}

export function bookCloseHint(touch: boolean): string {
  return touch ? '點手冊外的地方關閉' : '按 M 或 Esc 關閉'
}
