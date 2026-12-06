/* components/FloatingToast.tsx — 画面の下に浮かせて出すお知らせ
 *
 * 長い画面の下の方でボタンを押しても、結果（保存しました・保存できませんでした）が見えるようにする。
 * うまくいったお知らせは数秒で消える。失敗のお知らせは、読めるよう「閉じる」を押すまで残す。
 */
'use client'

import { useEffect } from 'react'

type Props = {
  message: string
  isError: boolean
  onClose: () => void
}

/** うまくいったお知らせを出しておく時間 */
const SUCCESS_MS = 4000

export default function FloatingToast({ message, isError, onClose }: Props) {
  useEffect(() => {
    if (!message || isError) return
    const timer = setTimeout(onClose, SUCCESS_MS)
    return () => clearTimeout(timer)
  }, [message, isError, onClose])

  if (!message) return null

  return (
    <div className={`fa-floattoast fa-noprint${isError ? ' is-error' : ''}`} role={isError ? 'alert' : 'status'}>
      <span className="fa-floattoast-text">{message}</span>
      <button type="button" onClick={onClose} className="fa-floattoast-close" aria-label="お知らせを閉じる">
        閉じる
      </button>
    </div>
  )
}
