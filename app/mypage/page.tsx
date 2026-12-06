/* app/mypage/page.tsx — 保護者のマイページ */
'use client'

import { useState, useEffect, useCallback } from 'react'
import { useLoadEffect, fetchJson } from '@/lib/useLoadEffect'
import type { Favorite, FavoritesResponse, GuardianQuestion, QuestionsResponse, EventsResponse, EventLikesResponse, FoodEvent } from '@/lib/apiTypes'
import AdminImg from '@/components/AdminImg'
import { useRouter } from 'next/navigation'
import Link from 'next/link'
import Image from 'next/image'
import { supabase } from '@/lib/supabase'
import { useGuardian } from '@/lib/useGuardian'
import { formatDate, initialOf } from '@/lib/guardian'
import { THEMES, DEFAULT_THEME, applyTheme, saveThemeLocal, themeOfSettings, type ThemeKey } from '@/lib/theme'
import AllergenPicker from '@/components/AllergenPicker'
import PasskeySettings from '@/components/PasskeySettings'
import FloatingToast from '@/components/FloatingToast'
import { isAllergyPending, toAllergenMap } from '@/lib/allergens'

type Tab = 'menu' | 'child' | 'allergy' | 'favorites' | 'questions' | 'settings'

/** マイページの入口（開いたときに並べるボタン） */
const MY_MENU: { key: Exclude<Tab, 'menu'>; label: string; sub: string }[] = [
  { key: 'child', label: '園児', sub: 'お子さまの情報（クラス・番号）' },
  { key: 'allergy', label: 'アレルギー', sub: 'アレルギー情報の確認・変更' },
  { key: 'favorites', label: 'お気に入り', sub: 'お気に入りの献立・いいねした食育' },
  { key: 'questions', label: '質問', sub: '栄養士に送った質問と返信' },
  { key: 'settings', label: '設定', sub: '画面の色・ログインの方法・ログアウト' },
]

export default function MyPage() {
  const router = useRouter()
  const { loading, guardian, child, signedOut, reload } = useGuardian()
  const [tab, setTab] = useState<Tab>('menu')
  const [message, setMessage] = useState('')
  const [isError, setIsError] = useState(false)
  const [saving, setSaving] = useState(false)

  const [allergens, setAllergens] = useState<Record<string, boolean>>({})
  const [favorites, setFavorites] = useState<Favorite[]>([])
  /** いいねした食育（新しい順） */
  const [likedEvents, setLikedEvents] = useState<FoodEvent[]>([])
  const [questions, setQuestions] = useState<GuardianQuestion[]>([])

  const notify = (text: string, error = false) => {
    setMessage(text)
    setIsError(error)
  }
  const closeMessage = useCallback(() => setMessage(''), [])

  /** マイページの中の画面を切り替える（上から表示する） */
  const go = (next: Tab) => {
    setTab(next)
    window.scrollTo({ top: 0 })
  }

  useEffect(() => {
    if (signedOut) router.push('/login')
  }, [signedOut, router])

  /* 園児の情報が読み込まれたら（読み直されたら）、編集欄をその内容に合わせる */
  const [syncedChild, setSyncedChild] = useState(child)
  if (child !== syncedChild) {
    setSyncedChild(child)
    setAllergens(toAllergenMap(child?.allergens))
  }

  /* ---------------- お気に入り・送った質問（タブを開いたときに読む） ---------------- */

  const requestTab = useCallback(async () => {
    if (!guardian) return null

    /* 小さい写真（お盆全体 → 主菜 → 他の料理）はサーバー側で選んで返す */
    if (tab === 'favorites') {
      /* 献立のお気に入りと、いいねした食育を一緒に読む */
      const [fav, events, likes] = await Promise.all([
        fetchJson<FavoritesResponse>('/api/guardian/favorites'),
        fetchJson<EventsResponse>('/api/events'),
        fetchJson<EventLikesResponse>('/api/events/likes'),
      ])
      const mine = new Set(likes.ok ? likes.json.mine : [])
      return {
        kind: 'favorites' as const,
        list: fav.ok ? fav.json.favorites : [],
        liked: events.ok ? events.json.events.filter((e) => mine.has(e.id)) : [],
      }
    }

    /* 自分の質問と、それへの返信（replied_to で紐づくもの）だけを API から取る */
    if (tab === 'questions') {
      const r = await fetchJson<QuestionsResponse>('/api/questions')
      return { kind: 'questions' as const, list: r.ok ? r.json.questions : [] }
    }

    return null
  }, [guardian, tab])

  const applyTab = (r: Awaited<ReturnType<typeof requestTab>>) => {
    if (r?.kind === 'favorites') { setFavorites(r.list); setLikedEvents(r.liked) }
    if (r?.kind === 'questions') setQuestions(r.list)
  }
  useLoadEffect(requestTab, applyTab)
  /* お気に入りを外したあとに取り直す */
  const fetchFavorites = () => requestTab().then(applyTab)

  /* ---------------- 保存 ---------------- */

  const saveAllergens = async () => {
    if (!child) return
    setSaving(true)
    const res = await fetch('/api/guardian', {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ allergens }),
    })
    const json = await res.json()
    setSaving(false)

    if (!res.ok) { notify('保存できませんでした。' + json.error, true); return }
    notify('アレルギー情報を保存しました。')
    reload()
  }

  const changeTheme = async (key: ThemeKey) => {
    applyTheme(key)
    saveThemeLocal(key)
    if (!guardian) return
    await fetch('/api/guardian', {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ theme: key }),
    })
    reload()
  }

  const removeFavorite = async (menuId: string) => {
    if (!guardian) return
    await supabase
      .from('favorites')
      .delete()
      .eq('guardian_id', guardian.id)
      .eq('menu_id', menuId)
    fetchFavorites()
  }

  const handleLogout = async () => {
    await supabase.auth.signOut({ scope: 'local' })
    router.push('/login')
    router.refresh()
  }

  /* ---------------- 描画 ---------------- */

  if (loading) {
    return (
      <main className="fa-page">
        <p className="fa-empty">読み込んでいます…</p>
      </main>
    )
  }

if (!guardian || !child) {
    return (
      <main className="fa-page">
        <section className="fa-card" style={{ maxWidth: 480, marginTop: '10vh' }}>
          <h1 className="fa-cardtitle">別のアカウントでログイン中です</h1>
          <p className="fa-note" style={{ marginTop: 10 }}>
            このページは保護者の方向けです。栄養士・園担当者の方は管理画面をご利用ください。
            保護者としてご覧になる場合は、いったんログアウトしてください。
          </p>
          <div className="fa-btnrow">
            <Link href="/admin" className="fa-link" style={{ flex: 1 }}>
              <button className="fa-btn fa-btn--sky" style={{ width: '100%' }}>
                管理画面へ
              </button>
            </Link>
            <button onClick={handleLogout} className="fa-btn fa-btn--ghost">
              ログアウト
            </button>
          </div>
        </section>
      </main>
    )
  }

  const currentTheme = themeOfSettings(guardian.settings) ?? DEFAULT_THEME

  return (
    <main className="fa-page">
      <Link href="/" className="fa-back">← 給食だよりに戻る</Link>

      <header className="fa-myhead">
        <span className="fa-avatar fa-avatar--lg">{initialOf(child.name)}</span>
        <div style={{ minWidth: 0 }}>
          <p className="fa-date">
            {child.class_name ?? 'クラス未設定'}　No.{child.login_no}
          </p>
          <h1 className="fa-title" style={{ fontSize: 20 }}>{child.name} さん</h1>
        </div>
      </header>

      {/* 開いたときは入口のボタンを並べる。各画面からは「マイページに戻る」で戻る */}
      {tab === 'menu' ? (
        <div className="fa-pmenu fa-mymenu">
          {MY_MENU.map((m) => (
            <button key={m.key} type="button" onClick={() => go(m.key)} className="fa-pmenu-item">
              <span className="fa-pmenu-label">
                {m.label}
                {m.key === 'allergy' && isAllergyPending(child.allergens, child.allergens_confirmed) && (
                  <span className="fa-badge">確認中</span>
                )}
              </span>
              <span className="fa-pmenu-sub">{m.sub}</span>
            </button>
          ))}
        </div>
      ) : (
        <button type="button" onClick={() => go('menu')} className="fa-backbtn">
          ← マイページに戻る
        </button>
      )}

      <FloatingToast message={message} isError={isError} onClose={closeMessage} />

      <div className="fa-panel-area">

        {/* ---------- 園児情報 ---------- */}
        {tab === 'child' && (
          <section className="fa-card" style={{ maxWidth: 520 }}>
            <h2 className="fa-cardtitle">お子さまの情報</h2>
            <dl className="fa-deflist">
              <dt>お名前</dt><dd>{child.name}</dd>
              <dt>クラス</dt><dd>{child.class_name ?? '未設定'}</dd>
              <dt>出席番号</dt><dd>{child.login_no}</dd>
            </dl>
            <p className="fa-note">
              内容に誤りがある場合は、担任または園にお知らせください。
              こちらの画面からは変更できません。
            </p>
          </section>
        )}

        {/* ---------- アレルギー ---------- */}
        {tab === 'allergy' && (
          <section className="fa-card" style={{ maxWidth: 620 }}>
            <h2 className="fa-cardtitle">うちの子のアレルギー</h2>
            <p className="fa-note" style={{ marginTop: 8 }}>
              登録すると、該当する食材を含む献立に印がつきます。
              この情報はご家庭と園だけが見られます。
            </p>

            {isAllergyPending(child.allergens, child.allergens_confirmed) && (
              <p className="fa-toast" role="status" style={{ marginTop: 12, marginBottom: 0 }}>
                変更した内容を、いま園で確認しています。
                確認が済むまでは、変更前と変更後の両方に気をつけて給食を用意します。
              </p>
            )}

            <div className="fa-tint fa-tint--apricot">
              <h3 className="fa-tinttitle fa-tinttitle--apricot">
                当てはまるものをえらぶ<span className="fa-hint">タップで切り替え</span>
              </h3>
              <AllergenPicker
                value={allergens}
                onToggle={(key) =>
                  setAllergens((a) => ({ ...a, [key]: !a[key] }))
                }
              />
            </div>

            <div className="fa-actions" style={{ display: 'block' }}>
              <button
                onClick={saveAllergens}
                disabled={saving}
                className="fa-btn fa-btn--primary"
                style={{ width: '100%' }}
              >
                {saving ? '保存中…' : '保存する'}
              </button>
            </div>

            <p className="fa-note" style={{ marginTop: 14 }}>
              重いアレルギーがある場合は、この登録だけに頼らず、
              必ず園にも直接お伝えください。
            </p>
          </section>
        )}

        {/* ---------- お気に入り ---------- */}
        {tab === 'favorites' && (
          <>
            <h2 className="fa-subtitle" style={{ marginTop: 0 }}>お気に入りの献立</h2>
            {favorites.length === 0 && (
              <p className="fa-empty">
                まだお気に入りがありません。献立の詳細で「お気に入りに登録する」を押すと、ここに集まります。
              </p>
            )}
            <div className="fa-grid">
              {favorites.map((f) => (
                <article key={f.menu_id} className="fa-card">
                  {f.photo_url && (
                    <Image
                      src={f.photo_url}
                      alt=""
                      width={600}
                      height={400}
                      sizes="(max-width: 700px) 100vw, 400px"
                      className="fa-thumb"
                    />
                  )}
                  <p className="fa-date">{formatDate(f.served_date)}</p>
                  <p className="fa-menuname">{f.title}</p>
                  <div className="fa-btnrow">
                    <Link href={`/menu/${f.menu_id}`} className="fa-link" style={{ flex: 1 }}>
                      <button className="fa-btn fa-btn--sky" style={{ width: '100%' }}>
                        見る
                      </button>
                    </Link>
                    <button
                      onClick={() => removeFavorite(f.menu_id)}
                      className="fa-btn fa-btn--ghost"
                    >
                      はずす
                    </button>
                  </div>
                </article>
              ))}
            </div>

            {/* いいねした食育：押すと食育の画面のその記録に移る */}
            <h2 className="fa-subtitle">いいねした食育</h2>
            {likedEvents.length === 0 ? (
              <p className="fa-empty">
                まだいいねした食育がありません。食育のあしあとでハートを押すと、ここに集まります。
              </p>
            ) : (
              <>
                <div className="fa-likedlist">
                  {likedEvents.map((e) => (
                    <Link key={e.id} href={`/food-education#event-${e.id}`} className="fa-likeditem">
                      {e.photo_view_url ? (
                        <AdminImg src={e.photo_view_url} alt="" loading="lazy" className="fa-likeditem-photo" />
                      ) : (
                        <span className="fa-likeditem-photo is-empty">写真なし</span>
                      )}
                      <span style={{ minWidth: 0 }}>
                        <span className="fa-date">{formatDate(e.event_date)}</span>
                        <span className="fa-likeditem-title">{e.title}</span>
                      </span>
                    </Link>
                  ))}
                </div>
                <Link href="/food-education?filter=liked" className="fa-link">
                  <p className="fa-more" style={{ marginTop: 10 }}>食育のあしあとで見る →</p>
                </Link>
              </>
            )}
          </>
        )}

        {/* ---------- 送った質問 ---------- */}
        {tab === 'questions' && (
          <>
            {questions.length === 0 && (
              <p className="fa-empty">
                まだ質問を送っていません。献立の詳細から栄養士さんに聞けます。
              </p>
            )}
            <div className="fa-grid fa-grid--2">
              {questions.map((q) => (
                <article key={q.id} className="fa-card">
                  <p className="fa-date">
                    {formatDate(q.menus?.served_date)}　{q.menus?.title}
                  </p>

                  <div className="fa-bubble fa-bubble--mine">
                    <p className="fa-sender">わたしの質問</p>
                    <p className="fa-body">{q.body}</p>
                  </div>

                  {q.replies.length === 0 ? (
                    <p className="fa-note" style={{ marginTop: 10 }}>
                      栄養士さんからの返信を待っています。
                    </p>
                  ) : (
                    q.replies.map((r) => (
                      <div key={r.id} className="fa-bubble fa-bubble--reply">
                        <p className="fa-sender">栄養士より</p>
                        <p className="fa-body">{r.body}</p>
                      </div>
                    ))
                  )}
                </article>
              ))}
            </div>
          </>
        )}

        {/* ---------- 設定 ---------- */}
        {tab === 'settings' && (
          <section className="fa-card" style={{ maxWidth: 620 }}>
            <h2 className="fa-cardtitle">画面の色</h2>
            <p className="fa-note" style={{ marginTop: 8 }}>
              お好みの色を選べます。この端末とアカウントに保存されます。
            </p>

            <div className="fa-themes">
              {THEMES.map((t) => (
                <button
                  key={t.key}
                  onClick={() => changeTheme(t.key)}
                  className={`fa-theme${currentTheme === t.key ? ' is-on' : ''}`}
                  aria-pressed={currentTheme === t.key}
                >
                  <span className="fa-theme-dot" style={{ background: t.swatch }} />
                  <span className="fa-theme-label">{t.label}</span>
                </button>
              ))}
            </div>

            <PasskeySettings onNotify={notify} />

            <div style={{ marginTop: 28, paddingTop: 20, borderTop: '1px solid var(--fa-line)' }}>
              <h2 className="fa-cardtitle">アカウント</h2>
              <p className="fa-note" style={{ marginTop: 8, marginBottom: 14 }}>
                PINを忘れた場合は、園で再発行できます。担任にお声がけください。
              </p>
              <button onClick={handleLogout} className="fa-btn fa-btn--ghost">
                ログアウト
              </button>
            </div>
          </section>
        )}
      </div>
    </main>
  )
}