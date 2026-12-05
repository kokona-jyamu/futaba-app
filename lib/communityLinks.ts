/* lib/communityLinks.ts — 地域だよりのリンク集（保護者画面で使う）
 *
 * 園のまわり（千葉市緑区おゆみ野）の役所・お店のページへのリンク。中身は載せず、リンクだけを並べる。
 * 千葉市のページは「千葉市ホームページへのリンク」と明記し、アプリの中に埋め込まず別の画面で開く（千葉市のリンクの決まり）。
 * 栄養士の先生の作業をなくすため、ここで一度だけ設定する。変えるときはこのファイルを直す。
 */

export type CommunityLink = {
  label: string
  /** ひとことの説明 */
  sub: string
  url: string
  /** 出典として出す名前 */
  source: string
}

export type CommunityLinkGroup = { title: string; links: CommunityLink[] }

const CHIBA = '千葉市ホームページ'

export const COMMUNITY_LINKS: CommunityLinkGroup[] = [
  {
    title: '千葉市・緑区のお知らせ',
    links: [
      {
        label: '子育てのお知らせ',
        sub: '千葉市の子育て・子ども向けのお知らせ（新しい順）',
        url: 'https://www.city.chiba.jp/oshirase/oshirase_children.html',
        source: CHIBA,
      },
      {
        label: '緑区のお知らせ',
        sub: '緑区役所からのお知らせ（新しい順）',
        url: 'https://www.city.chiba.jp/oshirase/oshirase_midori.html',
        source: CHIBA,
      },
      {
        label: '子育て・教育',
        sub: '手当・医療費助成・健診・予防接種などの案内',
        url: 'https://www.city.chiba.jp/kosodate/',
        source: CHIBA,
      },
      {
        label: '緑区役所',
        sub: '区役所の窓口・手続きの案内',
        url: 'https://www.city.chiba.jp/midori/',
        source: CHIBA,
      },
    ],
  },
  {
    title: '近くのお店',
    links: [
      {
        label: 'イオンスタイル鎌取',
        sub: 'おゆみ野3丁目。営業時間・チラシ・イベント',
        url: 'https://www.aeon.com/store/%E3%82%A4%E3%82%AA%E3%83%B3/%E3%82%A4%E3%82%AA%E3%83%B3%E3%82%B9%E3%82%BF%E3%82%A4%E3%83%AB%E9%8E%8C%E5%8F%96/',
        source: 'イオン公式サイト',
      },
    ],
  },
]
