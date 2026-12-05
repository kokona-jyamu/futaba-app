/* app/food-education/page.tsx
 *
 * 予告と記録の区別は event_date で判定する。
 * status 列は使わない（切り替え忘れで予告が残る事故を防ぐため）。
 * 一覧は、ホームで読んだ控えがあればすぐ出し、そのあと最新に読み直す。
 * #event-<id> 付きで開いたときは、その食育の位置まで移る（ホームの「最近の食育活動」から）。
 */
'use client'

import { Suspense, useEffect, useState } from 'react'
import { useSearchParams } from 'next/navigation'
import { useLoadEffect, fetchJson } from '@/lib/useLoadEffect'
import type { EventLikesResponse, EventLikeResponse, EventsResponse } from '@/lib/apiTypes'
import { formatDate } from '@/lib/menu'
import { phaseOf } from '@/lib/eventStatus'
import Link from 'next/link'
import Image from 'next/image'
import Icon from '@/components/Icon'
import EventVideo from '@/components/EventVideo'
import { loadCachedEvents, saveCachedEvents } from '@/lib/eventsCache'

type Event = {
  id: string
  event_date: string
  title: string
  description: string | null
  /** 写真の表示用 URL（時間で切れる。サーバーが付けて返す） */
  photo_view_url: string | null
  recipe_title: string | null
  recipe_ingredients: string[] | null
  recipe_steps: string | null
  /** 動画の場所（あれば「動画を見る」を出す。再生はサーバーが発行する URL で行う） */
  video_path: string | null
}

/**
 * いいねの数と、自分がいいねしたイベントを読む（自分の園のイベントだけ）。
 * いいねはログインした保護者に結び付いていて、付け外しはサーバー（/api/events/likes）で行う。
 */
const requestLikes = async () => {
  /* 端末ごとのIDで数えていた頃の名残りを片付ける */
  try { window.localStorage.removeItem('visitor_id') } catch {}

  const r = await fetchJson<EventLikesResponse>('/api/events/likes')
  return r.ok ? { counts: r.json.counts, mine: new Set(r.json.mine) } : null
}

/**
 * 自分の園の食育を読む。写真は園の関係者だけが見られる場所にあるので、
 * サーバーが時間で切れる表示用の URL を付けて返す。
 */
const requestEvents = () => fetchJson<EventsResponse>('/api/events')

/** ホームで読んだ控え（あればすぐ出す） */
const requestCached = async () => loadCachedEvents()

/** 1つの食育のレシピ（記録のカードの中と、「家でやる食育」タブで使う） */
function RecipeBody({ event }: { event: Event }) {
  return (
    <>
      <p className="fa-recipe-title">{event.recipe_title}</p>
      {event.recipe_ingredients && event.recipe_ingredients.length > 0 && (
        <>
          <p className="fa-recipe-h">材料</p>
          <p className="fa-recipe-ing">{event.recipe_ingredients.join('　')}</p>
        </>
      )}
      {event.recipe_steps && (
        <div className="fa-recipe-steps">
          <p className="fa-recipe-h">作り方</p>
          <p>{event.recipe_steps}</p>
        </div>
      )}
    </>
  )
}

/* useSearchParams を使うため Suspense で囲む（静的に生成するページの決まり） */
export default function FoodEducationPage() {
  return (
    <Suspense fallback={<main className="fa-page"><p className="fa-empty">読み込んでいます…</p></main>}>
      <FoodEducation />
    </Suspense>
  )
}

function FoodEducation() {
  const searchParams = useSearchParams()
  const [events, setEvents] = useState<Event[]>([])
  const [tab, setTab] = useState<'records' | 'recipes'>(
    searchParams.get('tab') === 'recipes' ? 'recipes' : 'records'
  )
  const [likeCounts, setLikeCounts] = useState<{ [key: string]: number }>({})
  const [myLikes, setMyLikes] = useState<Set<string>>(new Set())
  /** 最新の一覧を読み終えたか（読み終えるまで「まだありません」を出さない） */
  const [loaded, setLoaded] = useState(false)
  /** これまでの記録を、すべて出すか・いいねしたものだけ出すか */
  const [pastFilter, setPastFilter] = useState<'all' | 'liked'>(
    searchParams.get('filter') === 'liked' ? 'liked' : 'all'
  )
  /** レシピを開いている食育 */
  const [openRecipes, setOpenRecipes] = useState<Set<string>>(new Set())

  useLoadEffect(requestCached, (cached) => {
    if (cached) { setEvents(cached); setLoaded(true) }
  })
  useLoadEffect(requestEvents, (r) => {
    if (r.ok) { setEvents(r.json.events); saveCachedEvents(r.json.events) }
    setLoaded(true)
  })

  /* #event-<id> 付きで開いたときは、一覧が出てからその食育まで移る */
  useEffect(() => {
    if (!loaded || !window.location.hash.startsWith('#event-')) return
    document.getElementById(window.location.hash.slice(1))?.scrollIntoView({ block: 'start' })
  }, [loaded])

  const toggleRecipe = (id: string) =>
    setOpenRecipes((prev) => {
      const next = new Set(prev)
      if (next.has(id)) next.delete(id)
      else next.add(id)
      return next
    })

  useLoadEffect(requestLikes, (r) => {
    if (!r) return
    setLikeCounts(r.counts)
    setMyLikes(r.mine)
  })

  /* いいね・取り消しを1つ切り替える */
  const flip = (set: Set<string>, eventId: string) => {
    const next = new Set(set)
    if (next.has(eventId)) next.delete(eventId)
    else next.add(eventId)
    return next
  }

  const toggleLike = async (eventId: string) => {
    const liked = myLikes.has(eventId)

    setMyLikes((prev) => flip(prev, eventId))
    setLikeCounts((prev) => ({
      ...prev,
      [eventId]: Math.max((prev[eventId] || 0) + (liked ? -1 : 1), 0),
    }))

    const r = await fetchJson<EventLikeResponse>('/api/events/likes', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ event_id: eventId, liked: !liked }),
    })

    /* 保存できたら、サーバーの数に合わせる（同時に押した人がいても正しい数になる） */
    if (r.ok) {
      setLikeCounts((prev) => ({ ...prev, [eventId]: r.json.count }))
      return
    }

    /* 保存できなかったら元に戻す */
    setMyLikes((prev) => flip(prev, eventId))
    setLikeCounts((prev) => ({
      ...prev,
      [eventId]: Math.max((prev[eventId] || 0) + (liked ? 1 : -1), 0),
    }))
  }

  /* 日付で振り分ける */
  const upcoming = events.filter((e) => phaseOf(e.event_date) === 'upcoming')
  const today = events.filter((e) => phaseOf(e.event_date) === 'today')
  const past = events.filter((e) => phaseOf(e.event_date) === 'past')
  /* 「いいねしたもの」を選んでいるときは、いいねした記録だけ */
  const likedPast = past.filter((e) => myLikes.has(e.id))
  const shownPast = pastFilter === 'liked' ? likedPast : past
  const withRecipe = events.filter((e) => e.recipe_title)

  return (
    <main className="fa-page">
      <Link href="/" className="fa-back">← 給食だよりに戻る</Link>

      <div className="fa-pagehead">
        <h1 className="fa-title">食育のあしあと</h1>
        <p className="fa-lead">ふたば保育園の食育活動の記録と、おうちで試せるレシピです。</p>
      </div>

      <nav className="fa-tabs" style={{ gridTemplateColumns: 'repeat(2, minmax(0, 1fr))' }} role="tablist">
        <button
          role="tab" aria-selected={tab === 'records'}
          className={`fa-tab${tab === 'records' ? ' is-on' : ''}`}
          onClick={() => setTab('records')}
        >
          記録・予告
        </button>
        <button
          role="tab" aria-selected={tab === 'recipes'}
          className={`fa-tab${tab === 'recipes' ? ' is-on' : ''}`}
          onClick={() => setTab('recipes')}
        >
          家でやる食育
          {withRecipe.length > 0 && <span className="fa-badge">{withRecipe.length}</span>}
        </button>
      </nav>

      <div className="fa-panel-area" style={{ marginTop: 20 }}>

        {/* ---------- 記録・予告 ---------- */}
        {tab === 'records' && (
          <>
            {/* 本日開催 */}
            {today.length > 0 && (
              <>
                <h2 className="fa-subtitle">本日の食育イベント</h2>
                <div className="fa-grid fa-grid--2">
                  {today.map((e) => (
                    <div key={e.id} className="fa-notice fa-notice--today">
                      <span className="fa-pill fa-pill--today">本日開催</span>
                      <p className="fa-notice-date">{formatDate(e.event_date)}</p>
                      <p className="fa-notice-title">{e.title}</p>
                      {e.description && <p className="fa-notice-body">{e.description}</p>}
                      {e.video_path && <EventVideo eventId={e.id} />}
                    </div>
                  ))}
                </div>
              </>
            )}

            {/* これからの予告 */}
            {upcoming.length > 0 && (
              <>
                <h2 className="fa-subtitle">次回の食育イベント</h2>
                <div className="fa-grid fa-grid--2">
                  {upcoming.map((e) => (
                    <div key={e.id} className="fa-notice">
                      <span className="fa-pill">予告</span>
                      <p className="fa-notice-date">{formatDate(e.event_date)}</p>
                      <p className="fa-notice-title">{e.title}</p>
                      {e.description && <p className="fa-notice-body">{e.description}</p>}
                    </div>
                  ))}
                </div>
              </>
            )}

            {/* これまでの記録 */}
            {past.length > 0 && (
              <>
                <h2 className="fa-subtitle">これまでの食育のあしあと</h2>
                <div className="fa-typerow" style={{ marginBottom: 12 }}>
                  <button
                    onClick={() => setPastFilter('all')}
                    className={`fa-filterbtn${pastFilter === 'all' ? ' is-on' : ''}`}
                    aria-pressed={pastFilter === 'all'}
                  >
                    すべて（{past.length}）
                  </button>
                  <button
                    onClick={() => setPastFilter('liked')}
                    className={`fa-filterbtn${pastFilter === 'liked' ? ' is-on' : ''}`}
                    aria-pressed={pastFilter === 'liked'}
                  >
                    いいねしたもの（{likedPast.length}）
                  </button>
                </div>
                {pastFilter === 'liked' && likedPast.length === 0 && (
                  <p className="fa-empty">まだいいねした記録がありません。気に入った記録のハートを押すと、ここに集まります。</p>
                )}
                <div className="fa-grid">
                  {shownPast.map((e) => (
                    <article key={e.id} id={`event-${e.id}`} className="fa-event">
                      {e.photo_view_url ? (
                        <Image
                          src={e.photo_view_url}
                          unoptimized
                          alt={e.title}
                          width={600}
                          height={400}
                          sizes="(max-width: 700px) 100vw, 400px"
                          className="fa-event-photo"
                        />
                      ) : (
                        <div className="fa-event-photo--empty">写真準備中</div>
                      )}
                      <div className="fa-event-body">
                        <p className="fa-date">{formatDate(e.event_date)}</p>
                        <p className="fa-event-title">{e.title}</p>
                        {e.description && <p className="fa-event-text">{e.description}</p>}
                        {e.video_path && <EventVideo eventId={e.id} />}

                        <div className="fa-event-foot">
                          <button
                            onClick={() => toggleLike(e.id)}
                            className={`fa-like${myLikes.has(e.id) ? ' is-on' : ''}`}
                            aria-label={myLikes.has(e.id) ? 'いいねを取り消す' : 'いいねする'}
                          >
                            <Icon name={myLikes.has(e.id) ? 'favorite' : 'favorite_border'} size={18} className="fa-like-icon" />
                            <span className="fa-like-count">{likeCounts[e.id] || 0}</span>
                          </button>

                          {e.recipe_title && (
                            <button
                              onClick={() => toggleRecipe(e.id)}
                              className="fa-textlink"
                              aria-expanded={openRecipes.has(e.id)}
                            >
                              {openRecipes.has(e.id) ? 'レシピを閉じる ▲' : '家でも作れるレシピを見る ▼'}
                            </button>
                          )}
                          {/* この食育のレシピだけを、カードの中に開く */}
                          {e.recipe_title && openRecipes.has(e.id) && (
                            <div className="fa-recipe fa-recipe--inline">
                              <RecipeBody event={e} />
                            </div>
                          )}
                        </div>
                      </div>
                    </article>
                  ))}
                </div>
              </>
            )}

            {events.length === 0 && (
              <p className="fa-empty">{loaded ? 'まだ食育の記録がありません。' : '読み込んでいます…'}</p>
            )}
          </>
        )}

        {/* ---------- 家でやる食育 ---------- */}
        {tab === 'recipes' && (
          <>
            {withRecipe.length === 0 && (
              <p className="fa-empty">{loaded ? 'まだレシピの登録がありません。' : '読み込んでいます…'}</p>
            )}
            <div className="fa-grid fa-grid--2">
              {withRecipe.map((e) => (
                <article key={e.id} className="fa-recipe">
                  <p className="fa-recipe-from">{e.title}より</p>
                  <RecipeBody event={e} />
                </article>
              ))}
            </div>
          </>
        )}
      </div>
    </main>
  )
}