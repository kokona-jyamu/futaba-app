/* components/RecipeEditor.tsx — 料理の名前とレシピの編集（管理画面）
 *
 * レシピは料理に付くので、直すとその料理を使ったすべての日に反映される。
 * 移し替えで仮に付けた料理名（例：「さばの味噌煮定食」）も、ここで直せる。
 * kinds を渡したときは、料理の種類（主食・主菜 など）も変えられる（料理の一覧画面で使う）。
 * 材料は、レシピサイトなどからコピーした一覧をまとめて貼り付けると、材料と分量に分けて入る。
 */
'use client'

import { useCallback, useState } from 'react'
import { useLoadEffect, fetchJson } from '@/lib/useLoadEffect'
import type { DishResponse } from '@/lib/apiTypes'
import { sortKinds, type PhotoKind } from '@/lib/menuPhotos'
import { parseIngredients } from '@/lib/parseIngredients'

type Props = {
  dishId: string
  onNotify: (msg: string, isError?: boolean) => void
  /** 保存したあと（料理名の変更を一覧に反映するため） */
  onSaved: (dish: DishResponse['dish']) => void
  onClose: () => void
  /** 渡すと、料理の種類も変えられる */
  kinds?: PhotoKind[]
}

type Draft = {
  name: string
  kindId: string
  servings: string
  ingredients: { name: string; amount: string }[]
  /** 作り方は1行に1手順で入力する */
  stepsText: string
  tip: string
}

export default function RecipeEditor({ dishId, onNotify, onSaved, onClose, kinds }: Props) {
  const [draft, setDraft] = useState<Draft | null>(null)
  const [saving, setSaving] = useState(false)
  /** 材料をまとめて貼り付ける欄 */
  const [pasteOpen, setPasteOpen] = useState(false)
  const [pasteText, setPasteText] = useState('')

  const request = useCallback(() => fetchJson<DishResponse>(`/api/admin/dishes/${dishId}`), [dishId])
  useLoadEffect(request, (r) => {
    if (!r.ok) { onNotify(r.json.error, true); return }
    const { name, kind_id, recipe } = r.json.dish
    setDraft({
      name,
      kindId: kind_id,
      servings: recipe.servings ?? '',
      ingredients: recipe.ingredients.length > 0 ? recipe.ingredients : [{ name: '', amount: '' }],
      stepsText: recipe.steps.join('\n'),
      tip: recipe.tip ?? '',
    })
  })

  if (!draft) return <p className="fa-note" style={{ marginTop: 8 }}>読み込んでいます…</p>

  const setIng = (i: number, key: 'name' | 'amount', value: string) =>
    setDraft({ ...draft, ingredients: draft.ingredients.map((x, j) => (j === i ? { ...x, [key]: value } : x)) })

  /**
   * 貼り付けた材料の一覧を読み取って入れる。
   * at を渡したときはその行に、渡さないときは今の材料の後ろに入れる（空の行は捨てる）。
   * 「材料【4人分】」のような見出しがあり、何人分がまだ空なら、そこにも入れる。
   */
  const addPasted = (text: string, at?: number): boolean => {
    const parsed = parseIngredients(text)
    if (parsed.ingredients.length === 0) {
      onNotify('材料を読み取れませんでした。1行に1つずつ、材料と分量が並んだ文章を貼り付けてください。', true)
      return false
    }
    const keep = (x: { name: string; amount: string }) => !!(x.name.trim() || x.amount.trim())
    const ingredients = at === undefined
      ? [...draft.ingredients.filter(keep), ...parsed.ingredients]
      : [
          ...draft.ingredients.slice(0, at).filter(keep),
          ...parsed.ingredients,
          ...draft.ingredients.slice(at + 1).filter(keep),
        ]
    setDraft({ ...draft, ingredients, servings: draft.servings || parsed.servings || '' })
    onNotify(`材料を${parsed.ingredients.length}件入れました。分かれ方がおかしい行は直してください。`)
    return true
  }

  const save = async () => {
    setSaving(true)
    const r = await fetchJson<DishResponse>('/api/admin/dishes', {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        id: dishId,
        name: draft.name,
        ...(kinds ? { kind_id: draft.kindId } : {}),
        recipe: {
          servings: draft.servings,
          ingredients: draft.ingredients,
          steps: draft.stepsText.split('\n'),
          tip: draft.tip,
        },
      }),
    })
    setSaving(false)
    if (!r.ok) { onNotify(r.json.error, true); return }
    onNotify(`「${r.json.dish.name}」のレシピを保存しました。`)
    onSaved(r.json.dish)
    onClose()
  }

  return (
    <div className="fa-recipeedit">
      <p className="fa-note">
        保護者向け（ご家庭で作れる分量）のレシピです。直すと、この料理を出したすべての日に反映されます。
      </p>

      <label className="fa-label">料理名</label>
      <input
        type="text" value={draft.name} maxLength={60}
        onChange={(e) => setDraft({ ...draft, name: e.target.value })}
        className="fa-input"
      />

      {kinds && (
        <>
          <label className="fa-label">種類</label>
          <select
            value={draft.kindId}
            onChange={(e) => setDraft({ ...draft, kindId: e.target.value })}
            className="fa-input"
          >
            {sortKinds(kinds).map((k) => (
              <option key={k.id} value={k.id}>
                {k.label}{k.is_active ? '' : '（使っていない種類）'}
              </option>
            ))}
          </select>
          <p className="fa-note" style={{ marginTop: 4 }}>
            種類を変えると、この料理を出した過去の日の表示も変わります。
          </p>
        </>
      )}

      <label className="fa-label">何人分</label>
      <input
        type="text" value={draft.servings} maxLength={40}
        onChange={(e) => setDraft({ ...draft, servings: e.target.value })}
        placeholder="例：大人2人・子ども2人分"
        className="fa-input"
      />

      <label className="fa-label">材料</label>
      <p className="fa-note" style={{ marginTop: 0 }}>
        レシピサイトなどの材料の一覧をコピーして、下の材料の欄に貼り付けると、材料と分量に分けて入ります。
      </p>
      {draft.ingredients.map((x, i) => (
        <div key={i} className="fa-recipeedit-ing">
          <input
            type="text" value={x.name} placeholder="材料（例：さば）"
            onChange={(e) => setIng(i, 'name', e.target.value)}
            onPaste={(e) => {
              /* 何行もある文章（材料の一覧）を貼り付けたときは、読み取って行に分ける */
              const text = e.clipboardData.getData('text')
              if (!/[\n\t]/.test(text.trim())) return
              e.preventDefault()
              addPasted(text, i)
            }}
            className="fa-input fa-input--sm"
          />
          <input
            type="text" value={x.amount} placeholder="分量（例：2切れ）"
            onChange={(e) => setIng(i, 'amount', e.target.value)}
            className="fa-input fa-input--sm"
          />
          <button
            type="button" aria-label="この材料を消す" className="fa-filterbtn"
            onClick={() => setDraft({ ...draft, ingredients: draft.ingredients.filter((_, j) => j !== i) })}
          >
            ✕
          </button>
        </div>
      ))}
      <button
        type="button" className="fa-filterbtn" style={{ marginTop: 6 }}
        onClick={() => setDraft({ ...draft, ingredients: [...draft.ingredients, { name: '', amount: '' }] })}
      >
        ＋ 材料を足す
      </button>
      <button
        type="button" className={`fa-filterbtn${pasteOpen ? ' is-on' : ''}`} style={{ marginTop: 6, marginLeft: 6 }}
        onClick={() => setPasteOpen(!pasteOpen)}
      >
        まとめて貼り付ける
      </button>
      {pasteOpen && (
        <div style={{ marginTop: 8 }}>
          <textarea
            value={pasteText} rows={6}
            onChange={(e) => setPasteText(e.target.value)}
            placeholder={'材料【4人分】\nひじき(乾燥)\n20g\n油揚げ\n1/2枚(10g)\n…'}
            className="fa-input fa-textarea"
          />
          <div className="fa-btnrow">
            <button
              type="button" className="fa-btn fa-btn--sky" disabled={!pasteText.trim()}
              onClick={() => { if (addPasted(pasteText)) { setPasteText(''); setPasteOpen(false) } }}
            >
              材料に入れる
            </button>
          </div>
        </div>
      )}

      <label className="fa-label">作り方（1行に1つずつ）</label>
      <textarea
        value={draft.stepsText} rows={5}
        onChange={(e) => setDraft({ ...draft, stepsText: e.target.value })}
        placeholder={'さばに塩をふって10分おく\n鍋にみそ・砂糖・水を入れて煮立てる'}
        className="fa-input fa-textarea"
      />

      <label className="fa-label">ひとことポイント</label>
      <textarea
        value={draft.tip} rows={2} maxLength={400}
        onChange={(e) => setDraft({ ...draft, tip: e.target.value })}
        placeholder="例：しょうがを入れると魚のにおいがやわらぎます"
        className="fa-input fa-textarea"
      />

      <div className="fa-btnrow">
        <button type="button" onClick={save} disabled={saving} className="fa-btn fa-btn--primary">
          {saving ? '保存中…' : 'レシピを保存する'}
        </button>
        <button type="button" onClick={onClose} className="fa-btn fa-btn--ghost">やめる</button>
      </div>
    </div>
  )
}
