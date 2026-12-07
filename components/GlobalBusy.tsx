/* components/GlobalBusy.tsx — 通信している間、画面の上に「処理中…」を出す
 *
 * ボタンを押したあと、保存・読み込みが終わるまでの間に何も変わらないと、
 * 押せたのか分かりにくい。そこで、このアプリの API と Supabase への通信が
 * 続いている間だけ、画面の上に細い帯と「処理中…」を出す。
 * 一瞬で終わる通信でちらつかないよう、少し待ってから出す。
 * layout.tsx に置いて、どの画面でも効くようにする。
 */
'use client'

import { useEffect, useState } from 'react'

/** これより早く終わる通信では出さない（ちらつき防止） */
const SHOW_AFTER_MS = 200

/** 数える通信か（このアプリの API と Supabase だけ。画面の先読みなどは数えない） */
const isTracked = (input: RequestInfo | URL): boolean => {
  const url = typeof input === 'string' ? input : input instanceof URL ? input.href : input.url
  const supabase = process.env.NEXT_PUBLIC_SUPABASE_URL
  if (supabase && url.startsWith(supabase)) return true
  try {
    const u = new URL(url, window.location.href)
    return u.origin === window.location.origin && u.pathname.startsWith('/api/')
  } catch {
    return false
  }
}

/* 通信中の数と、変わったことを知らせる先（画面全体で1つ） */
let pending = 0
const listeners = new Set<(n: number) => void>()
const emit = () => listeners.forEach((l) => l(pending))
let patched = false

/** fetch を包んで、数える通信の始まりと終わりを数える（1回だけ） */
const patchFetch = () => {
  if (patched || typeof window === 'undefined') return
  patched = true
  const original = window.fetch.bind(window)
  window.fetch = async (input, init) => {
    if (!isTracked(input)) return original(input, init)
    pending++
    emit()
    try {
      return await original(input, init)
    } finally {
      pending = Math.max(0, pending - 1)
      emit()
    }
  }
}

export default function GlobalBusy() {
  const [busy, setBusy] = useState(false)

  useEffect(() => {
    patchFetch()
    let timer: ReturnType<typeof setTimeout> | null = null
    const onChange = (n: number) => {
      if (n > 0) {
        if (!timer) timer = setTimeout(() => setBusy(true), SHOW_AFTER_MS)
      } else {
        if (timer) { clearTimeout(timer); timer = null }
        setBusy(false)
      }
    }
    listeners.add(onChange)
    return () => {
      listeners.delete(onChange)
      if (timer) clearTimeout(timer)
    }
  }, [])

  if (!busy) return null
  return (
    <div className="fa-busy fa-noprint" role="status" aria-live="polite">
      <div className="fa-busy-bar" />
      <span className="fa-busy-pill">
        <span className="fa-busy-spin" aria-hidden="true" />
        処理中…
      </span>
    </div>
  )
}
