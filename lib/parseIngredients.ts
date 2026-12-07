/* lib/parseIngredients.ts — レシピの材料を、貼り付けた文章から読み取る（画面で使う）
 *
 * レシピサイトや Word・Excel からコピーした材料の一覧を、{ 材料, 分量 } の並びにする。
 * 次のどの形でも読めるようにする。
 *   - 1行に「材料<タブ>分量」（表や Excel からのコピー）
 *   - 1行に「材料　分量」（空白で区切る。分量らしい部分が後ろにあるとき）
 *   - 材料と分量が1行ずつ交互（レシピサイトの一覧をそのままコピーしたとき）
 * 「材料【4人分】」のような見出しからは何人分かを読み取る。
 * 「☆調味料」のような分量のない行は、そのまま見出しとして残す（分量は空）。
 */

export type ParsedIngredient = { name: string; amount: string }

export type ParsedIngredients = {
  ingredients: ParsedIngredient[]
  /** 見出しから読み取った何人分（例：4人分）。無ければ null */
  servings: string | null
}

/** 分量らしい書き方か（数字・分数・大さじ・少々 などで始まる） */
const AMOUNT_RE =
  /^(約|各|お好みで|好みで)?\s*([0-9０-９½⅓⅔¼¾⅛.．\/／～〜~\-－]|大さじ|小さじ|大匙|小匙|カップ|少々|少量|適量|適宜|ひとつまみ|ひとつかみ|ひとかけ|ひと口|一つまみ|半分|半個|半本|1\/)/

export const isAmount = (s: string): boolean => AMOUNT_RE.test(s.trim())

/** 「材料【4人分】」「材料（2〜3人分）」などの見出し */
const HEADER_RE = /^(材料|ざいりょう)\s*[【（(\[［]?\s*([^】）)\]］]*)\s*[】）)\]］]?\s*[:：]?$/

/** 行の先頭の「・」「-」などの記号を取る（☆★◎●■◆ などの印は見出し・合わせ調味料の印なので残す） */
const cleanName = (s: string) => s.replace(/^[・\-－‐*＊]\s*/, '').trim()

/** 1行を「材料」と「分量」に分ける。分けられなければ null */
const splitLine = (line: string): ParsedIngredient | null => {
  /* タブ・2つ以上の空白・全角空白・「…」「‥」で区切られている */
  const parts = line.split(/\t+|[ 　]{2,}|　|…+|‥+|\.{3,}/).map((p) => p.trim()).filter(Boolean)
  if (parts.length >= 2) {
    const amount = parts[parts.length - 1]
    return { name: cleanName(parts.slice(0, -1).join(' ')), amount }
  }
  /* 半角空白1つ：後ろが分量らしいときだけ分ける（「ひじき 20g」など） */
  const m = line.match(/^(.+?)\s+(\S+)$/)
  if (m && isAmount(m[2])) return { name: cleanName(m[1]), amount: m[2] }
  /* 「：」で区切られている（「砂糖：大さじ1」） */
  const c = line.match(/^(.+?)[:：]\s*(.+)$/)
  if (c && isAmount(c[2])) return { name: cleanName(c[1]), amount: c[2].trim() }
  return null
}

export function parseIngredients(text: string): ParsedIngredients {
  const lines = text
    .replace(/\r\n?/g, '\n')
    .split('\n')
    .map((l) => l.trim())
    .filter(Boolean)

  const ingredients: ParsedIngredient[] = []
  let servings: string | null = null

  for (const line of lines) {
    /* 見出し「材料【4人分】」：何人分だけ取り出して、材料には入れない */
    const h = line.match(HEADER_RE)
    if (h) {
      if (h[2]?.trim()) servings = h[2].trim()
      continue
    }

    const pair = splitLine(line)
    if (pair && pair.name) { ingredients.push(pair); continue }

    /* 分量だけの行：直前の材料に分量が無ければ、その分量にする（材料と分量が1行ずつのとき） */
    const last = ingredients[ingredients.length - 1]
    if (isAmount(line) && last && !last.amount) {
      last.amount = line
      continue
    }

    /* それ以外は材料名（または「☆調味料」のような見出し）として入れる */
    ingredients.push({ name: cleanName(line), amount: '' })
  }

  return { ingredients: ingredients.filter((x) => x.name), servings }
}
