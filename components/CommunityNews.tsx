/* components/CommunityNews.tsx — 保護者画面「地域だより」
 *
 *  - 千葉市の緊急情報：出ているときだけ、いちばん上に題名とリンクを出す（自動）
 *  - リンク集：千葉市・緑区のお知らせ、近くのお店（lib/communityLinks.ts で設定）
 * 中身は載せず、元のページを別の画面で開く。栄養士の先生の作業はない。
 */
'use client'

import { useState } from 'react'
import { useLoadEffect, fetchJson } from '@/lib/useLoadEffect'
import { COMMUNITY_LINKS } from '@/lib/communityLinks'
import Icon from '@/components/Icon'
import type { CommunityResponse } from '@/lib/apiTypes'

const request = () => fetchJson<CommunityResponse>('/api/community')

const formatDay = (iso: string | null) => {
  if (!iso) return ''
  const d = new Date(iso)
  return Number.isNaN(d.getTime()) ? '' : d.toLocaleDateString('ja-JP', { month: 'long', day: 'numeric' })
}

export default function CommunityNews() {
  const [emergency, setEmergency] = useState<CommunityResponse['emergency']>([])

  useLoadEffect(request, (r) => { if (r.ok) setEmergency(r.json.emergency) })

  return (
    <div>
      {emergency.length > 0 && (
        <section className="fa-warnbox" style={{ marginBottom: 20 }}>
          <p className="fa-warntitle">千葉市からの緊急情報</p>
          <ul className="fa-cnews-emg">
            {emergency.map((e) => (
              <li key={e.url}>
                <a href={e.url} target="_blank" rel="noopener noreferrer">{e.title}</a>
                {e.date && <span>{formatDay(e.date)}</span>}
              </li>
            ))}
          </ul>
          <p className="fa-warntext">千葉市ホームページの「緊急情報」より</p>
        </section>
      )}

      {COMMUNITY_LINKS.map((g) => (
        <section key={g.title} style={{ marginBottom: 20 }}>
          <h2 className="fa-subtitle">{g.title}</h2>
          <div className="fa-cnews">
            {g.links.map((l) => (
              <a key={l.url} href={l.url} target="_blank" rel="noopener noreferrer" className="fa-cnews-item">
                <span style={{ minWidth: 0, flex: 1 }}>
                  <span className="fa-cnews-label">{l.label}</span>
                  <span className="fa-cnews-sub">{l.sub}</span>
                  <span className="fa-cnews-src">{l.source}へのリンク</span>
                </span>
                <Icon name="chevron_right" size={20} className="fa-cnews-arrow" />
              </a>
            ))}
          </div>
        </section>
      ))}

      <p className="fa-note">
        押すと、それぞれのホームページが別の画面で開きます。内容や最新の情報は、各ページでご確認ください。
      </p>
    </div>
  )
}
