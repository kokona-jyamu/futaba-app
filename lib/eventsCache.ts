/* lib/eventsCache.ts — 食育の一覧を、開いているあいだだけ手元に控える（画面で使う）
 *
 * ホームで読んだ食育の一覧を控えておき、食育の画面を開いたときにすぐ出す（そのあと最新に読み直す）。
 * 写真の表示用 URL は6時間で切れるので、控えは30分で捨てる。
 * ブラウザを閉じると消える sessionStorage に置く。読めない環境では、毎回読み直すだけ。
 */
'use client'

import type { FoodEvent } from '@/lib/apiTypes'

const KEY = 'futaba.events'
const MAX_AGE_MS = 30 * 60 * 1000

export function loadCachedEvents(): FoodEvent[] | null {
  try {
    const v = JSON.parse(sessionStorage.getItem(KEY) ?? 'null') as { at: number; events: FoodEvent[] } | null
    if (!v || Date.now() - v.at > MAX_AGE_MS || !Array.isArray(v.events)) return null
    return v.events
  } catch {
    return null
  }
}

export function saveCachedEvents(events: FoodEvent[]) {
  try { sessionStorage.setItem(KEY, JSON.stringify({ at: Date.now(), events })) } catch { /* 控えられなくても表示はできる */ }
}
