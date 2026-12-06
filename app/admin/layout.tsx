/* app/admin/layout.tsx — 管理画面（職員用）の共通設定
 *
 * ホーム画面に追加・アプリとして入れたときに、保護者の画面ではなく管理画面から開くよう、
 * 職員用のアプリ設定（public/admin.webmanifest：開く場所は /admin）に差し替える。
 * 未ログインなら proxy.ts がログイン画面（/admin/login）へ移す。
 */

import type { Metadata } from 'next'

export const metadata: Metadata = {
  title: 'ふたば保育園 給食管理',
  manifest: '/admin.webmanifest',
  /* iPhone でホーム画面に追加したときの名前 */
  appleWebApp: { title: '給食管理' },
}

export default function AdminLayout({ children }: { children: React.ReactNode }) {
  return children
}
