/* app/api/community/route.ts
 *
 * 地域だよりの緊急情報。千葉市が公開している「緊急情報RSS」を読み、題名・日付・リンクだけを返す（本文は載せない）。
 * 千葉市のサーバーに負担をかけないよう、読み込んだ結果は30分使い回す。
 * 読めなかったときは空で返す（地域だより自体は表示できるように）。
 */

import { NextResponse } from 'next/server'
import { requireSchoolMember } from '@/lib/auth'
import type { CommunityResponse } from '@/lib/apiTypes'

const FEED_URL = 'https://www.city.chiba.jp/kinkyu.xml'
const MAX_ITEMS = 5

/** XML の文字の決まり（&amp; など）を元に戻す */
const unescape = (s: string) =>
  s.replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, '$1')
    .replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/&amp;/g, '&')
    .trim()

const tag = (xml: string, name: string) => {
  const m = xml.match(new RegExp(`<${name}[^>]*>([\\s\\S]*?)</${name}>`))
  return m ? unescape(m[1]) : null
}

export async function GET() {
  const member = await requireSchoolMember()
  if (member instanceof NextResponse) return member

  try {
    const res = await fetch(FEED_URL, {
      next: { revalidate: 1800 },
      signal: AbortSignal.timeout(5000),
    })
    if (!res.ok) throw new Error(String(res.status))
    const xml = await res.text()

    const items = [...xml.matchAll(/<item[\s>][\s\S]*?<\/item>/g)]
      .map((m) => ({
        title: tag(m[0], 'title') ?? '',
        url: tag(m[0], 'link') ?? '',
        date: tag(m[0], 'dc:date') ?? tag(m[0], 'pubDate'),
      }))
      /* 千葉市のページへのリンクだけを出す（念のため） */
      .filter((i) => i.title && i.url.startsWith('https://www.city.chiba.jp/'))
      .slice(0, MAX_ITEMS)

    return NextResponse.json<CommunityResponse>({ emergency: items })
  } catch {
    return NextResponse.json<CommunityResponse>({ emergency: [] })
  }
}
