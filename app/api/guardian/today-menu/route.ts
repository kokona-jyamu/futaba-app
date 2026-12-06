/* app/api/guardian/today-menu/route.ts
 *
 * 保護者のホームに出す「今日の給食」。公開済みの献立と、大きく出す1枚の写真を返す。
 * 写真は「お盆全体 → 主菜 → 他の料理」の順で選ぶ（献立の詳細と同じ）。
 * 料理ごとの写真（menu_dishes）と写真の種類はブラウザから読めないため、ここで決めて返す。
 */

import { NextResponse } from 'next/server'
import { requireGuardian } from '@/lib/auth'
import { supabaseAdmin } from '@/lib/supabaseAdmin'
import { getPhotoKinds } from '@/lib/photoKinds'
import { mainPhotoOf } from '@/lib/menuPhotos'
import { todayStr } from '@/lib/date'
import type { TodayMenuResponse } from '@/lib/apiTypes'

export async function GET() {
  const guardian = await requireGuardian()
  if (guardian instanceof NextResponse) return guardian

  const { data: m, error } = await supabaseAdmin
    .from('menus')
    /* 1つの文字列のまま書く（連結すると Supabase が結果の型を推論できなくなる） */
    .select('id, title, tray_photo_url, menu_dishes(photo_url, sort_order, dishes(kind_id))')
    .eq('school_id', guardian.school_id)
    .eq('served_date', todayStr())
    .eq('is_published', true)
    .maybeSingle()

  if (error) return NextResponse.json({ error: error.message }, { status: 400 })
  if (!m) return NextResponse.json<TodayMenuResponse>({ menu: null })

  const kinds = await getPhotoKinds(guardian.school_id)
  const photo = mainPhotoOf(
    m.tray_photo_url,
    m.menu_dishes.flatMap((d) =>
      d.dishes ? [{ kind_id: d.dishes.kind_id, photo_url: d.photo_url, sort_order: d.sort_order }] : []
    ),
    kinds
  )

  return NextResponse.json<TodayMenuResponse>({
    menu: { id: m.id, title: m.title ?? '今日の給食', photo_url: photo?.url ?? null },
  })
}
