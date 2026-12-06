/* app/admin/page.tsx
 *
 * RLS 対応版。menus / messages への書き込みはすべて
 * /api/admin/menus と /api/admin/replies を経由する。
 * 献立の読み取りも、下書きを含めるため API 経由にしている。
 */
'use client'

import { useState, useCallback } from 'react'
import { useRouter } from 'next/navigation'
import { supabase } from '@/lib/supabase'
import { uploadPhoto as uploadPhotoFile } from '@/lib/uploadPhoto'
import { useLoadEffect, fetchJson, type FetchResult } from '@/lib/useLoadEffect'
import type {
  AdminMenu, MenusResponse, AdminQuestion, RepliesResponse,
  AllergyPendingChild, AllergyPendingResponse, PhotoKindsResponse,
  DishSummary, DishesResponse,
} from '@/lib/apiTypes'
import {
  NUTRIENTS, num, formatDate,
  parseIngredients, formatIngredients,
} from '@/lib/menu'
import { emptyAllergenState, usedAllergens, toAllergenMap, type AllergenMap } from '@/lib/allergens'
import { todayStr } from '@/lib/date'
import AllergenPicker from '@/components/AllergenPicker'
import ChildrenPanel from '@/components/ChildrenPanel'
import MenuPicker from '@/components/MenuPicker'
import MessagesPanel from '@/components/MessagesPanel'
import MenuBulkPanel from '@/components/MenuBulkPanel'
import FloatingToast from '@/components/FloatingToast'
import AdminHome, { type AdminTab } from '@/components/AdminHome'
import MenuPrintPanel from '@/components/MenuPrintPanel'
import DishesPanel from '@/components/DishesPanel'
import TodayDraft from '@/components/TodayDraft'
import EventsPanel from '@/components/EventsPanel'
import AttendancePanel from '@/components/AttendancePanel'
import MealTypePanel from '@/components/MealTypePanel'
import ClassPanel from '@/components/ClassPanel'
import SettingsPanel from '@/components/SettingsPanel'
import AdminImg from '@/components/AdminImg'
import MenuDishesEditor, { fromMenuDishes, toApiDishes, type EditorDish } from '@/components/MenuDishesEditor'
import { mainPhotoOf, type PhotoKind } from '@/lib/menuPhotos'

const emptyForm = () => ({
  served_date: '',
  title: '',
  ingredient: '',
  nutritionist_comment: '',
  why_eat_note: '',
  kcal: '', carb: '', protein: '', fat: '', salt: '', calcium: '',
  allergens: emptyAllergenState(),
  allergen_checked: false,
  tray_photo_url: null as string | null,
  dishes: [] as EditorDish[],
})

type MenuForm = ReturnType<typeof emptyForm>

type NutrientKey = (typeof NUTRIENTS)[number]['name']

/** 編集中の献立。栄養価は入力中の文字列も入る */
type EditForm = Omit<AdminMenu, 'allergens' | 'menu_dishes' | NutrientKey> &
  Record<NutrientKey, string | number | null> & {
    ingredient: string
    allergens: AllergenMap
    dishes: EditorDish[]
  }

/* 画面を開いたときに読むもの（取得だけ。画面への反映は各 apply で行う） */
const requestMessages = () => fetchJson<RepliesResponse>('/api/admin/replies')
/* 下書きを含めるため API 経由で取得する */
const requestMenus = () => fetchJson<MenusResponse>('/api/admin/menus/list')
/* 保護者が変更し、まだ職員が確認していないアレルギー情報 */
const requestAllergyPending = () => fetchJson<AllergyPendingResponse>('/api/admin/children/allergens')
/* 写真の種類（主食・汁物・主菜・副菜 など。園ごとに設定） */
const requestPhotoKinds = () => fetchJson<PhotoKindsResponse>('/api/admin/photo-kinds')
/* 園の料理の一覧（料理を選ぶ欄で使う） */
const requestDishes = () => fetchJson<DishesResponse>('/api/admin/dishes')

export default function AdminPage() {
  const [activeTab, setActiveTab] =
    useState<AdminTab>('home')
  const [loading, setLoading] = useState(false)
  const [message, setMessage] = useState('')
  const [isError, setIsError] = useState(false)

  const [form, setForm] = useState<MenuForm>(emptyForm())
  const [copiedFrom, setCopiedFrom] = useState<string | null>(null)

  const [allMenus, setAllMenus] = useState<AdminMenu[]>([])
  const [editingId, setEditingId] = useState<string | null>(null)
  const [editForm, setEditForm] = useState<Partial<EditForm>>({})
  const [listFilter, setListFilter] = useState<'all' | 'draft' | 'unchecked'>('all')

  const [messages, setMessages] = useState<AdminQuestion[]>([])
  const [allergyPending, setAllergyPending] = useState<AllergyPendingChild[]>([])
  const [photoKinds, setPhotoKinds] = useState<PhotoKind[]>([])
  const [dishLibrary, setDishLibrary] = useState<DishSummary[]>([])

  const router = useRouter()

  /** ログアウトして、管理者ログイン画面に戻る（この端末だけ。ほかの端末のログインはそのまま） */
  const handleLogout = async () => {
    await supabase.auth.signOut({ scope: 'local' })
    router.replace('/admin/login')
    router.refresh()
  }

  /* 各パネルに渡すので作り直さない（作り直すとパネルが毎回データを取り直す） */
  const notify = useCallback((text: string, error = false) => {
    setMessage(text)
    setIsError(error)
  }, [])
  const closeMessage = useCallback(() => setMessage(''), [])

  /* ---------------- データ取得 ---------------- */

  const applyMessages = useCallback((r: FetchResult<RepliesResponse>) => { if (r.ok) setMessages(r.json.messages) }, [])
  const applyMenus = useCallback((r: FetchResult<MenusResponse>) => { if (r.ok) setAllMenus(r.json.menus) }, [])
  const applyAllergyPending = useCallback((r: FetchResult<AllergyPendingResponse>) => { if (r.ok) setAllergyPending(r.json.pending) }, [])

  useLoadEffect(requestMessages, applyMessages)
  useLoadEffect(requestMenus, applyMenus)
  const applyPhotoKinds = useCallback((r: FetchResult<PhotoKindsResponse>) => { if (r.ok) setPhotoKinds(r.json.kinds) }, [])

  useLoadEffect(requestAllergyPending, applyAllergyPending)
  useLoadEffect(requestPhotoKinds, applyPhotoKinds)
  const applyDishes = useCallback((r: FetchResult<DishesResponse>) => { if (r.ok) setDishLibrary(r.json.dishes) }, [])
  useLoadEffect(requestDishes, applyDishes)

  /* 保存や返信のあとに取り直す */
  const fetchMessages = useCallback(() => requestMessages().then(applyMessages), [applyMessages])
  const fetchMenus = useCallback(() => requestMenus().then(applyMenus), [applyMenus])
  const fetchAllergyPending = useCallback(
    () => requestAllergyPending().then(applyAllergyPending),
    [applyAllergyPending]
  )
  /* 設定画面で写真の種類を変えたあとに取り直す */
  const fetchPhotoKinds = useCallback(() => requestPhotoKinds().then(applyPhotoKinds), [applyPhotoKinds])
  /* 料理を登録・変更したあと、献立を保存したあと（前回の写真・回数が変わる）に取り直す */
  const fetchDishes = useCallback(() => requestDishes().then(applyDishes), [applyDishes])

  const uncheckedMenus = allMenus.filter((m) => !m.allergen_checked)
  const draftMenus = allMenus.filter((m) => !m.is_published)
  const openCount = messages.filter((m) => m.replies.length === 0).length

  /* 今日ぶんの下書き（複数あれば全部出す） */
  const todayDrafts = allMenus.filter(
    (m) => !m.is_published && m.served_date === todayStr()
  )

  const shownMenus =
    listFilter === 'draft' ? draftMenus
    : listFilter === 'unchecked' ? uncheckedMenus
    : allMenus

  /* ---------------- 写真 ---------------- */

  /** 一覧に出す写真（お盆全体 → 主菜 → 他の料理）。なければ null */
  const listPhotoOf = (menu: AdminMenu) =>
    mainPhotoOf(
      menu.tray_photo_url,
      menu.menu_dishes.map((d) => ({ kind_id: d.dish.kind_id, photo_url: d.photo_url, sort_order: d.sort_order })),
      photoKinds
    )?.url ?? null


  const uploadPhoto = async (file: File): Promise<string | null> => {
    const r = await uploadPhotoFile(file)
    if (!r.ok) {
      notify('写真をアップロードできませんでした。' + r.error, true)
      return null
    }
    return r.url
  }

  /* ---------------- 下書きの公開 ---------------- */

  const publishDraft = async (
    id: string,
    patch: { nutritionist_comment: string; why_eat_note: string; tray_photo_url: string | null; dishes: { dish_id: string; photo_url: string | null }[] }
  ): Promise<boolean> => {
    const res = await fetch('/api/admin/menus', {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ id, partial: true, ...patch, is_published: true }),
    })
    const json = await res.json()

    if (!res.ok) {
      notify('公開できませんでした。' + json.error, true)
      return false
    }

    notify('保護者に公開しました。')
    fetchMenus()
    fetchDishes()
    return true
  }

  /* 一覧からの公開・非公開の切り替え */
  const togglePublish = async (menu: AdminMenu) => {
    const next = !menu.is_published
    if (!next && !confirm('保護者に見えなくなります。よろしいですか。')) return

    const res = await fetch('/api/admin/menus', {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ id: menu.id, partial: true, is_published: next }),
    })
    const json = await res.json()

    if (!res.ok) { notify('変更できませんでした。' + json.error, true); return }

    notify(next ? '公開しました。' : '下書きに戻しました。')
    fetchMenus()
  }

  /* ---------------- 投稿 ---------------- */

  const handleChange = (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) =>
    setForm({ ...form, [e.target.name]: e.target.value })

  const toggleAllergen = (key: string) =>
    setForm((f) => ({
      ...f,
      allergens: { ...f.allergens, [key]: !f.allergens[key] },
      allergen_checked: true,
    }))

  const declareNone = () =>
    setForm((f) => ({
      ...f,
      allergens: emptyAllergenState(),
      allergen_checked: true,
    }))

  const copyFromMenu = (menu: AdminMenu) => {
    setForm({
      served_date: todayStr(),
      title: menu.title ?? '',
      ingredient: formatIngredients(menu.ingredients),
      nutritionist_comment: '',
      why_eat_note: '',
      kcal: menu.kcal?.toString() ?? '',
      carb: menu.carb?.toString() ?? '',
      protein: menu.protein?.toString() ?? '',
      fat: menu.fat?.toString() ?? '',
      salt: menu.salt?.toString() ?? '',
      calcium: menu.calcium?.toString() ?? '',
      allergens: { ...emptyAllergenState(), ...toAllergenMap(menu.allergens) },
      allergen_checked: menu.allergen_checked ?? false,
      /* 写真はその日ごとに入れ直す */
      tray_photo_url: null,
      /* 料理（とレシピ）は引き継ぎ、写真はその日ごとに入れ直す */
      dishes: fromMenuDishes(menu.menu_dishes).map((d) => ({ ...d, photo_url: null })),
    })
    setCopiedFrom(menu.title)
    setMessage('')
  }

  /** 1日ずつの献立を保存する。publish が false なら下書き（保護者にはまだ見えない） */
  const handleSubmit = async (publish: boolean) => {
    if (!form.served_date || !form.title) {
      notify('日付と献立名を入力してください。', true)
      return
    }
    if (!form.allergen_checked) {
      notify('アレルギーを確認してください。使っている食材を選ぶか「該当なし」を押してください。', true)
      return
    }

    setLoading(true)
    setMessage('')

    const res = await fetch('/api/admin/menus', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        served_date: form.served_date,
        title: form.title,
        ingredients: parseIngredients(form.ingredient),
        nutritionist_comment: form.nutritionist_comment,
        why_eat_note: form.why_eat_note,
        kcal: num(form.kcal), carb: num(form.carb), protein: num(form.protein),
        fat: num(form.fat), salt: num(form.salt), calcium: num(form.calcium),
        allergens: form.allergens,
        allergen_checked: true,
        is_published: publish,
        tray_photo_url: form.tray_photo_url,
        dishes: toApiDishes(form.dishes),
      }),
    })
    const json = await res.json()
    setLoading(false)

    if (!res.ok) { notify('保存できませんでした。' + json.error, true); return }

    notify(publish ? '献立を公開しました。' : '下書きとして保存しました。保護者にはまだ見えません。')
    fetchDishes()
    setForm(emptyForm())
    setCopiedFrom(null)
    fetchMenus()
  }

  /* ---------------- 編集 ---------------- */

  const startEdit = (menu: AdminMenu) => {
    setEditingId(menu.id)
    setEditForm({
      ...menu,
      ingredient: formatIngredients(menu.ingredients),
      allergens: { ...emptyAllergenState(), ...toAllergenMap(menu.allergens) },
      allergen_checked: menu.allergen_checked ?? false,
      dishes: fromMenuDishes(menu.menu_dishes),
    })
  }

  const cancelEdit = () => {
    setEditingId(null)
    setEditForm({})
  }

  const toggleEditAllergen = (key: string) =>
    setEditForm((f) => ({
      ...f,
      allergens: { ...f.allergens, [key]: !f.allergens?.[key] },
      allergen_checked: true,
    }))

  const declareNoneEdit = () =>
    setEditForm((f) => ({
      ...f,
      allergens: emptyAllergenState(),
      allergen_checked: true,
    }))

  const saveEdit = async () => {
    if (!editForm.allergen_checked) {
      notify('アレルギーを確認してください。使っている食材を選ぶか「該当なし」を押してください。', true)
      return
    }

    setLoading(true)

    const res = await fetch('/api/admin/menus', {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        id: editingId,
        served_date: editForm.served_date,
        title: editForm.title,
        ingredients: parseIngredients(editForm.ingredient ?? ''),
        nutritionist_comment: editForm.nutritionist_comment,
        why_eat_note: editForm.why_eat_note,
        kcal: num(editForm.kcal), carb: num(editForm.carb), protein: num(editForm.protein),
        fat: num(editForm.fat), salt: num(editForm.salt), calcium: num(editForm.calcium),
        allergens: editForm.allergens,
        allergen_checked: true,
        is_published: editForm.is_published !== false,
        tray_photo_url: editForm.tray_photo_url ?? null,
        dishes: toApiDishes(editForm.dishes ?? []),
      }),
    })
    const json = await res.json()
    setLoading(false)

    if (!res.ok) { notify('保存できませんでした。' + json.error, true); return }

    setAllMenus((prev) => prev.map((m) => (m.id === editingId ? json.menu : m)))
    notify(`「${json.menu?.title ?? editForm.title}」を変更しました。`)
    fetchDishes()
    cancelEdit()
  }

  const deleteMenu = async (id: string) => {
    if (!confirm('この献立を削除します。元に戻せません。')) return

    const res = await fetch('/api/admin/menus', {
      method: 'DELETE',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ id }),
    })
    const json = await res.json()

    if (!res.ok) { notify('削除できませんでした。' + json.error, true); return }

    setAllMenus((prev) => prev.filter((m) => m.id !== id))
    notify('献立を削除しました。')
  }

  /* ---------------- 返信 ---------------- */

  const handleReply = async (
    menuId: string,
    questionId: string,
    body: string
  ): Promise<boolean> => {
    const res = await fetch('/api/admin/replies', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ menu_id: menuId, question_id: questionId, body }),
    })
    const json = await res.json()

    if (!res.ok) {
      notify('返信を送れませんでした。' + json.error, true)
      return false
    }

    notify('返信を送りました。')
    fetchMessages()
    return true
  }

  /* ---------------- 描画 ---------------- */

  return (
    <main className="fa-page">
      <header className="fa-head fa-head--admin fa-noprint">
        <div className="fa-headrow">
          <div>
            <p className="fa-eyebrow">栄養士専用</p>
            {/* 見出しを押すとホームに戻る */}
            <h1 className="fa-title">
              <button
                type="button"
                className="fa-titlebtn"
                onClick={() => { setActiveTab('home'); window.scrollTo({ top: 0 }) }}
              >
                給食管理
              </button>
            </h1>
          </div>
          <button type="button" onClick={handleLogout} className="fa-btn fa-btn--ghost fa-logoutbtn">
            ログアウト
          </button>
        </div>
        {/* ホームでは、メニューから各画面へ入るのでタブを出さない */}
        {activeTab !== 'home' && (
        <nav className="fa-tabs fa-tabs--6" role="tablist">
          <button
            role="tab" aria-selected={false}
            className="fa-tab"
            onClick={() => setActiveTab('home')}
          >
            ホーム
          </button>
          <button
            role="tab" aria-selected={activeTab === 'meals'}
            className={`fa-tab${activeTab === 'meals' ? ' is-on' : ''}`}
            onClick={() => setActiveTab('meals')}
          >
            食数
          </button>
          <button
            role="tab" aria-selected={activeTab === 'post'}
            className={`fa-tab${activeTab === 'post' ? ' is-on' : ''}`}
            onClick={() => setActiveTab('post')}
          >
            1日ずつ
          </button>
          <button
            role="tab" aria-selected={activeTab === 'bulk'}
            className={`fa-tab${activeTab === 'bulk' ? ' is-on' : ''}`}
            onClick={() => setActiveTab('bulk')}
          >
            献立月間登録
          </button>
          <button
            role="tab" aria-selected={activeTab === 'edit'}
            className={`fa-tab${activeTab === 'edit' ? ' is-on' : ''}`}
            onClick={() => setActiveTab('edit')}
          >
            献立編集
            {draftMenus.length > 0 && <span className="fa-badge">{draftMenus.length}</span>}
          </button>
          <button
            role="tab" aria-selected={activeTab === 'print'}
            className={`fa-tab${activeTab === 'print' ? ' is-on' : ''}`}
            onClick={() => setActiveTab('print')}
          >
            献立表作成
          </button>
          <button
            role="tab" aria-selected={activeTab === 'dishes'}
            className={`fa-tab${activeTab === 'dishes' ? ' is-on' : ''}`}
            onClick={() => setActiveTab('dishes')}
          >
            レシピ一覧
          </button>
          <button
            role="tab" aria-selected={activeTab === 'events'}
            className={`fa-tab${activeTab === 'events' ? ' is-on' : ''}`}
            onClick={() => setActiveTab('events')}
          >
            食育活動
          </button>
          <button
            role="tab" aria-selected={activeTab === 'messages'}
            className={`fa-tab${activeTab === 'messages' ? ' is-on' : ''}`}
            onClick={() => setActiveTab('messages')}
          >
            質問
            {openCount > 0 && <span className="fa-badge">{openCount}</span>}
          </button>
          <button
            role="tab" aria-selected={activeTab === 'children'}
            className={`fa-tab${activeTab === 'children' ? ' is-on' : ''}`}
            onClick={() => setActiveTab('children')}
          >
            園児
            {allergyPending.length > 0 && <span className="fa-badge">{allergyPending.length}</span>}
          </button>
          

          <button
            role="tab" aria-selected={activeTab === 'settings'}
            className={`fa-tab${activeTab === 'settings' ? ' is-on' : ''}`}
            onClick={() => setActiveTab('settings')}
          >
            設定
          </button>
        </nav>
        )}
      </header>

      {/* 結果のお知らせ：画面の下に浮かせて、どこでボタンを押しても見えるようにする */}
      <FloatingToast message={message} isError={isError} onClose={closeMessage} />

      {/* 今日の下書き：どのタブにいても最上部に出す */}
      {activeTab !== 'print' && activeTab !== 'home' && todayDrafts.map((m) => (
        <TodayDraft
          key={m.id}
          menu={m}
          photoKinds={photoKinds}
          library={dishLibrary}
          onPublish={publishDraft}
          onUploadPhoto={uploadPhoto}
          onNotify={notify}
          onLibraryChange={fetchDishes}
        />
      ))}

      {allergyPending.length > 0 && activeTab !== 'children' && activeTab !== 'print' && activeTab !== 'home' && (
        <div className="fa-warnbox fa-noprint" style={{ marginBottom: 18 }}>
          <p className="fa-warntitle">
            保護者が変更したアレルギー情報が{allergyPending.length}件あります（未確認）
          </p>
          <p className="fa-warntext">
            {allergyPending.slice(0, 3).map((c) => `${c.name}さん`).join('、')}
            {allergyPending.length > 3 && ` ほか${allergyPending.length - 3}名`}
            。確認が済むまで、食数では変更前と変更後の両方を除去の対象にしています。
          </p>
          <button
            onClick={() => setActiveTab('children')}
            className="fa-btn fa-btn--sky"
            style={{ marginTop: 10, flex: '0 0 auto' }}
          >
            園児タブで確認する
          </button>
        </div>
      )}

      {uncheckedMenus.length > 0 && activeTab !== 'edit' && activeTab !== 'print' && activeTab !== 'home' && (
        <div className="fa-warnbox" style={{ marginBottom: 18 }}>
          <p className="fa-warntitle">
            アレルギー情報が未確認の献立が{uncheckedMenus.length}件あります
          </p>
          <p className="fa-warntext">
            保護者の絞り込み画面では「判断できません」と表示されます。
            「献立編集」から順に登録してください。
          </p>
          <button
            onClick={() => { setActiveTab('edit'); setListFilter('unchecked') }}
            className="fa-btn fa-btn--sky"
            style={{ marginTop: 10, flex: '0 0 auto' }}
          >
            未確認の献立を見る
          </button>
        </div>
      )}

      <div className="fa-panel-area">
        {activeTab === 'home' && (
          <AdminHome
            menus={allMenus}
            openQuestions={openCount}
            allergyPending={allergyPending.length}
            uncheckedMenus={uncheckedMenus.length}
            todayDraft={todayDrafts.map((m) => (
              <TodayDraft
                key={m.id}
                menu={m}
                photoKinds={photoKinds}
                library={dishLibrary}
                onPublish={publishDraft}
                onUploadPhoto={uploadPhoto}
                onNotify={notify}
                onLibraryChange={fetchDishes}
              />
            ))}
            onGo={(tab, opts) => {
              if (opts?.filter) setListFilter(opts.filter)
              setActiveTab(tab)
              window.scrollTo({ top: 0 })
            }}
          />
        )}

        {activeTab === 'meals' && (
          <AttendancePanel onNotify={notify} />
        )}

        {/* ---------- 1日ずつ投稿 ---------- */}
        {activeTab === 'post' && (
          <>
            <MenuPicker menus={allMenus} kinds={photoKinds} onPick={copyFromMenu} />

            {copiedFrom && (
              <p className="fa-copied">
                「{copiedFrom}」から栄養価とアレルギーを引き継ぎました。
                日付を確認し、写真とコメントを入力してください。
              </p>
            )}

            <div className="fa-cols">
              <section className="fa-card">
                <h2 className="fa-cardtitle">今日の献立</h2>

                <label className="fa-label" htmlFor="served_date">
                  日付 <span className="fa-req">必須</span>
                </label>
                <input id="served_date" type="date" name="served_date"
                  value={form.served_date} onChange={handleChange} className="fa-input" />

                <label className="fa-label" htmlFor="title">
                  献立名 <span className="fa-req">必須</span>
                </label>
                <input id="title" type="text" name="title" value={form.title}
                  onChange={handleChange} placeholder="例：さばの味噌煮定食" className="fa-input" />
                {form.dishes.length > 0 && (
                  <button type="button" className="fa-filterbtn" style={{ marginTop: 6 }}
                    onClick={() => setForm((f) => ({ ...f, title: f.dishes.map((d) => d.name).join('・') }))}>
                    料理名から献立名を入れる
                  </button>
                )}

                <label className="fa-label" htmlFor="ingredient">主な食材</label>
                <textarea id="ingredient" name="ingredient" value={form.ingredient}
                  onChange={handleChange} rows={2}
                  placeholder="さば、みそ、しょうが、にんじん（読点か改行で区切ってください）"
                  className="fa-input fa-textarea" />

                <label className="fa-label">料理と写真</label>
                <MenuDishesEditor
                  kinds={photoKinds}
                  library={dishLibrary}
                  value={{ tray: form.tray_photo_url, items: form.dishes }}
                  onChange={(v) => setForm((f) => ({ ...f, tray_photo_url: v.tray, dishes: v.items }))}
                  onUpload={uploadPhoto}
                  onNotify={notify}
                  onLibraryChange={fetchDishes}
                  idPrefix="post-photo"
                />
              </section>

              <section className="fa-card">
                <div className="fa-tint fa-tint--soft">
                  <h2 className="fa-tinttitle">栄養価</h2>
                  <div className="fa-nutri">
                    {NUTRIENTS.map((f) => (
                      <div key={f.name}>
                        <label className="fa-mini" htmlFor={`post-${f.name}`}>
                          {f.label}<span className="fa-unit">{f.unit}</span>
                        </label>
                        <input id={`post-${f.name}`} type="number" inputMode="decimal"
                          name={f.name} value={form[f.name as keyof MenuForm] as string}
                          onChange={handleChange} placeholder="0"
                          className="fa-input fa-input--sm" />
                      </div>
                    ))}
                  </div>
                </div>

                <div className="fa-tint fa-tint--apricot">
                  <h2 className="fa-tinttitle fa-tinttitle--apricot">
                    アレルギー<span className="fa-req">必須</span>
                  </h2>
                  <AllergenPicker
                    value={form.allergens}
                    onToggle={toggleAllergen}
                    onDeclareNone={declareNone}
                    checked={form.allergen_checked}
                  />
                </div>

                <label className="fa-label" htmlFor="nutritionist_comment">栄養士コメント</label>
                <textarea id="nutritionist_comment" name="nutritionist_comment"
                  value={form.nutritionist_comment} onChange={handleChange} rows={3}
                  placeholder="今日の給食のポイントを書いてください"
                  className="fa-input fa-textarea" />

                <label className="fa-label" htmlFor="why_eat_note">今日の食べっぷり</label>
                <textarea id="why_eat_note" name="why_eat_note"
                  value={form.why_eat_note} onChange={handleChange} rows={3}
                  placeholder="子どもたちの様子を書いてください"
                  className="fa-input fa-textarea" />

                <div className="fa-actions">
                  <button onClick={() => handleSubmit(true)} disabled={loading} className="fa-btn fa-btn--primary">
                    {loading ? '保存中…' : '献立を公開する'}
                  </button>
                  <button onClick={() => handleSubmit(false)} disabled={loading} className="fa-btn fa-btn--ghost">
                    下書きとして保存
                  </button>
                </div>
              </section>
            </div>
          </>
        )}

        {/* ---------- 月間まとめて登録 ---------- */}
        {activeTab === 'bulk' && (
          <MenuBulkPanel
            kinds={photoKinds}
            library={dishLibrary}
            onNotify={notify}
            onDone={() => { fetchMenus(); fetchDishes() }}
          />
        )}

        {/* ---------- 編集 ---------- */}
        {activeTab === 'edit' && (
          <section>
            <div className="fa-listhead">
              <h2 className="fa-sectiontitle" style={{ marginBottom: 0 }}>
                投稿済みの献立
              </h2>
              <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
                <button
                  className={`fa-filterbtn${listFilter === 'all' ? ' is-on' : ''}`}
                  onClick={() => setListFilter('all')}
                >
                  すべて（{allMenus.length}）
                </button>
                {draftMenus.length > 0 && (
                  <button
                    className={`fa-filterbtn${listFilter === 'draft' ? ' is-on' : ''}`}
                    onClick={() => setListFilter('draft')}
                  >
                    下書き（{draftMenus.length}）
                  </button>
                )}
                {uncheckedMenus.length > 0 && (
                  <button
                    className={`fa-filterbtn${listFilter === 'unchecked' ? ' is-on' : ''}`}
                    onClick={() => setListFilter('unchecked')}
                  >
                    アレルギー未確認（{uncheckedMenus.length}）
                  </button>
                )}
              </div>
            </div>

            {shownMenus.length === 0 && (
              <p className="fa-empty">
                {listFilter === 'all'
                  ? 'まだ献立がありません。「1日ずつ」か「献立月間登録」から追加してください。'
                  : '該当する献立はありません。'}
              </p>
            )}

            <div className="fa-grid">
              {shownMenus.map((menu) => (
                <article key={menu.id}
                  className={`fa-card${editingId === menu.id ? ' fa-span-all' : ''}`}>
                  {editingId === menu.id ? (
                    <>
                      <div className="fa-cols">
                        <div>
                          <label className="fa-label">日付</label>
                          <input type="date" value={editForm.served_date || ''}
                            onChange={(e) => setEditForm({ ...editForm, served_date: e.target.value })}
                            className="fa-input" />

                          <label className="fa-label">献立名</label>
                          <input type="text" value={editForm.title || ''}
                            onChange={(e) => setEditForm({ ...editForm, title: e.target.value })}
                            className="fa-input" />
                          {(editForm.dishes ?? []).length > 0 && (
                            <button type="button" className="fa-filterbtn" style={{ marginTop: 6 }}
                              onClick={() => setEditForm((f) => ({ ...f, title: (f.dishes ?? []).map((d) => d.name).join('・') }))}>
                              料理名から献立名を入れる
                            </button>
                          )}

                          <label className="fa-label">主な食材</label>
                          <textarea value={editForm.ingredient || ''} rows={2}
                            onChange={(e) => setEditForm({ ...editForm, ingredient: e.target.value })}
                            placeholder="読点か改行で区切ってください"
                            className="fa-input fa-textarea" />

                          <label className="fa-label">料理と写真</label>
                          <MenuDishesEditor
                            kinds={photoKinds}
                            library={dishLibrary}
                            value={{ tray: editForm.tray_photo_url ?? null, items: editForm.dishes ?? [] }}
                            onChange={(v) => setEditForm((f) => ({ ...f, tray_photo_url: v.tray, dishes: v.items }))}
                            onUpload={uploadPhoto}
                            onNotify={notify}
                            onLibraryChange={fetchDishes}
                            idPrefix={`edit-photo-${menu.id}`}
                          />
                        </div>

                        <div>
                          <div className="fa-tint fa-tint--soft">
                            <h3 className="fa-tinttitle">栄養価</h3>
                            <div className="fa-nutri">
                              {NUTRIENTS.map((f) => (
                                <div key={f.name}>
                                  <label className="fa-mini">
                                    {f.label}<span className="fa-unit">{f.unit}</span>
                                  </label>
                                  <input type="number" inputMode="decimal"
                                    value={editForm[f.name] ?? ''}
                                    onChange={(e) => setEditForm({ ...editForm, [f.name]: e.target.value })}
                                    className="fa-input fa-input--sm" />
                                </div>
                              ))}
                            </div>
                          </div>

                          <div className="fa-tint fa-tint--apricot">
                            <h3 className="fa-tinttitle fa-tinttitle--apricot">
                              アレルギー<span className="fa-req">必須</span>
                            </h3>
                            <AllergenPicker
                              value={editForm.allergens || {}}
                              onToggle={toggleEditAllergen}
                              onDeclareNone={declareNoneEdit}
                              checked={editForm.allergen_checked}
                            />
                          </div>

                          <label className="fa-label">栄養士コメント</label>
                          <textarea value={editForm.nutritionist_comment || ''} rows={2}
                            onChange={(e) => setEditForm({ ...editForm, nutritionist_comment: e.target.value })}
                            className="fa-input fa-textarea" />

                          <label className="fa-label">今日の食べっぷり</label>
                          <textarea value={editForm.why_eat_note || ''} rows={2}
                            onChange={(e) => setEditForm({ ...editForm, why_eat_note: e.target.value })}
                            className="fa-input fa-textarea" />
                        </div>
                      </div>

                      <div className="fa-btnrow">
                        <button onClick={saveEdit} disabled={loading} className="fa-btn fa-btn--primary">
                          {loading ? '保存中…' : '変更を保存する'}
                        </button>
                        <button onClick={cancelEdit} className="fa-btn fa-btn--ghost">やめる</button>
                      </div>
                    </>
                  ) : (
                    <>
                      {listPhotoOf(menu) && <AdminImg src={listPhotoOf(menu)!} alt="" className="fa-thumb" />}

                      <p className="fa-date">
                        {formatDate(menu.served_date)}
                        {!menu.is_published && <span className="fa-draftbadge" style={{ marginLeft: 8 }}>下書き</span>}
                      </p>
                      <p className="fa-menuname">{menu.title}</p>

                      <div className="fa-tagrow">
                        {!menu.allergen_checked ? (
                          <span className="fa-tag fa-tag--unknown">？ アレルギー未確認</span>
                        ) : usedAllergens(menu.allergens).length === 0 ? (
                          <span className="fa-tag fa-tag--none">✓ 該当なし</span>
                        ) : (
                          usedAllergens(menu.allergens).map((a) => (
                            <span key={a.key} className="fa-tag">{a.label}</span>
                          ))
                        )}
                      </div>

                      <div className="fa-btnrow">
                        <button
                          onClick={() => togglePublish(menu)}
                          className={`fa-btn ${menu.is_published ? 'fa-btn--ghost' : 'fa-btn--primary'}`}
                          style={{ padding: 10, fontSize: 13, width: 'auto' }}
                        >
                          {menu.is_published ? '下書きに戻す' : '公開する'}
                        </button>
                        <button onClick={() => startEdit(menu)} className="fa-btn fa-btn--sky">編集</button>
                        <button onClick={() => deleteMenu(menu.id)} className="fa-btn fa-btn--rose">削除</button>
                      </div>
                    </>
                  )}
                </article>
              ))}
            </div>
          </section>
        )}

        {/* ---------- 献立表（印刷・PDF） ---------- */}
        {activeTab === 'print' && (
          <MenuPrintPanel menus={allMenus} />
        )}

        {/* ---------- 料理（種類・料理名・レシピ） ---------- */}
        {activeTab === 'dishes' && (
          <DishesPanel kinds={photoKinds} library={dishLibrary} onNotify={notify} onChange={fetchDishes} />
        )}

        {activeTab === 'events' && (
          <EventsPanel onNotify={notify} />
        )}

        {/* ---------- 質問 ---------- */}
        {activeTab === 'messages' && (
          <MessagesPanel messages={messages} onReply={handleReply} />
        )}

        {/* ---------- 園児・PIN ---------- */}
        {activeTab === 'children' && (
          <>
            <ClassPanel onNotify={notify} />
            <div style={{ marginTop: 32, paddingTop: 24, borderTop: '1px solid var(--fa-line)' }}>
              <MealTypePanel onNotify={notify} />
            </div>
            <div style={{ marginTop: 32, paddingTop: 24, borderTop: '1px solid var(--fa-line)' }}>
              <ChildrenPanel onNotify={notify} onAllergyChange={fetchAllergyPending} />
            </div>
          </>
        )}

        {/* ---------- 設定 ---------- */}
        {activeTab === 'settings' && (
          <SettingsPanel onNotify={notify} onPhotoKindsChange={fetchPhotoKinds} />
        )}
      </div>
    </main>
  )
}