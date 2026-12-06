/* lib/apiTypes.ts — API ルートが返す JSON の形（API 側と画面側で共用する）
 *
 * テーブルの列は DB から生成した型（lib/database.types.ts）から取り出す。
 * DB を変えたら npm run gen:types で型を作り直すと、食い違いが型エラーで分かる。
 *
 * API 側：NextResponse.json<型>(...) で返す
 * 画面側：fetchJson<型>(...) で受け取る
 */

import type { Tables } from '@/lib/database.types'
import type { AllergenMap } from '@/lib/allergens'
import type { PhotoKind } from '@/lib/menuPhotos'

/** どの API も、失敗したときは error を返す */
export type ApiError = { error: string }

/* ================================================================
   職員向け
   ================================================================ */

/* ---------- /api/admin/attendance：食数と欠席・遅刻 ---------- */

export type AllergenTag = { key: string; label: string }

/** 食数画面に並べる園児 */
export type AttendanceChild = {
  id: string
  name: string
  class_name: string | null
  meal_type_id: string | null
  meal_type_name: string | null
  /** 除去の対象（確認待ちのときは変更前と変更後の両方） */
  allergens: AllergenTag[]
  /** 保護者が変更し、職員がまだ確認していない */
  allergy_pending: boolean
}

type AttendanceRow = Tables<'attendances'>

export type AbsentChild = AttendanceChild &
  Pick<AttendanceRow, 'reason_type' | 'reason' | 'temperature' | 'symptoms' | 'created_at'>

export type LateChild = AttendanceChild &
  Pick<AttendanceRow, 'arrival_time' | 'needs_lunch' | 'reason_type' | 'reason' | 'temperature'>

/** 食事区分ごとの食数。free は除去食の内訳 */
export type MealCount = {
  id: string
  name: string
  is_baby: boolean
  count: number
  free: { keys: string[]; label: string; count: number }[]
}

export type AttendanceSummary = {
  date: string
  mealTypes: Tables<'meal_types'>[]
  counts: MealCount[]
  total: number
  enrolled: number
  absent: AbsentChild[]
  late: LateChild[]
  noReport: AttendanceChild[]
  allergyCounts: (AllergenTag & { count: number })[]
  allergyChildren: AttendanceChild[]
  feverCount: number
  deadline: string
  labelFormat: string
  showInCounts: boolean
  commonFree: AllergenMap
}

/* ---------- /api/admin/children/list：園児一覧 ---------- */

export type ChildListItem = {
  id: string
  login_no: string
  name: string
  class_name: string | null
  has_account: boolean
  last_seen_at: string | null
  allergens: AllergenMap
  /** 職員が最後に確認した内容 */
  allergens_confirmed: AllergenMap
  allergens_updated_at: string | null
  allergens_updated_by_role: 'guardian' | 'staff' | null
  /** ログインの仕組み。new＝新しい仕組み（6桁）、legacy＝旧方式（4桁）のまま、none＝アカウントなし */
  pin_status: 'new' | 'legacy' | 'none'
  /** ログインのロック。hard＝園の再発行までロック、temp＝15分のロック中 */
  lock: 'hard' | 'temp' | null
}

export type ChildrenListResponse = {
  children: ChildListItem[]
  /** 旧方式（4桁）でログインできる最後の日 */
  legacy_until: string
}

/* ---------- /api/admin/children/bulk：名簿からの一括登録 ---------- */

export type BulkChildResult =
  | { ok: true; login_no: string; name: string; class_name: string | null; pin: string }
  | { ok: false; login_no: string; name: string; error: string }

/** 写真のアップロード先（1回だけ使える URL） */
export type PhotoUploadUrlResponse = {
  path: string
  token: string
  /** アップロード後に表示に使う URL（非公開の場所に入れたときは null） */
  publicUrl: string | null
}

/** 地域だより：千葉市の緊急情報（題名・日付・リンクだけ） */
export type CommunityResponse = {
  emergency: { title: string; url: string; date: string | null }[]
}

/** 食育の動画のアップロード先（1回だけ使える URL） */
export type VideoUploadUrlResponse = { path: string; token: string }

/** 食育の動画の再生用 URL（時間で切れる） */
export type VideoUrlResponse = { url: string }

/** 使われていない写真（片付けの前の確認） */
export type PhotoCleanupResponse = {
  count: number
  /** 合計の大きさ（バイト） */
  bytes: number
  /** アップロードしてからこの日数がたっていない写真は対象にしない */
  graceDays: number
  /** 見本（新しいものから最大12枚） */
  samples: { url: string; created_at: string | null }[]
}

export type PhotoCleanupDoneResponse = { deleted: number }

/** 月間献立の一括登録の結果 */
export type MenusBulkResponse = {
  inserted: number
  /** すでに献立があったため登録しなかった日 */
  skippedDates: string[]
  /** 新しく登録した料理の数 */
  newDishes: number
}

export type ChildrenBulkResponse = {
  results: BulkChildResult[]
  succeeded: number
  failed: number
}

/* ---------- /api/admin/children/allergens：アレルギーの確認待ち ---------- */

export type AllergyPendingChild = {
  id: string
  login_no: string
  name: string
  class_name: string | null
  added: string[]
  removed: string[]
}

export type AllergyPendingResponse = { pending: AllergyPendingChild[] }

/** 編集・確認のあとに返る、その園児のアレルギー情報 */
export type AllergyUpdateResponse = {
  child: Pick<
    ChildListItem,
    'id' | 'allergens' | 'allergens_confirmed' | 'allergens_updated_at' | 'allergens_updated_by_role'
  >
}

/* ---------- /api/admin/classes：クラスと所属 ---------- */

export type ClassChild = Pick<
  Tables<'children'>,
  'id' | 'login_no' | 'name' | 'class_name' | 'is_active' | 'graduated_at'
> & {
  /** 今日時点の所属 */
  class_id: string | null
  /** 所属の履歴（新しい順） */
  history: Tables<'child_classes'>[]
}

export type ClassesResponse = {
  classes: Tables<'classes'>[]
  children: ClassChild[]
}

/* ---------- /api/admin/meal-types：食事区分と割り当て ---------- */

export type MealTypeChild = Pick<Tables<'children'>, 'id' | 'login_no' | 'name' | 'class_name'> & {
  /** 今日時点の区分と、その開始日 */
  meal_type_id: string | null
  start_date: string | null
}

export type MealTypesResponse = {
  mealTypes: Tables<'meal_types'>[]
  children: MealTypeChild[]
  history: Tables<'child_meal_types'>[]
}

/* ---------- /api/admin/settings：園の設定 ---------- */

export type SchoolSettings = Pick<
  Tables<'schools'>,
  'id' | 'name' | 'attendance_deadline' | 'allergy_label_format' | 'show_allergy_in_counts' | 'phone'
> & { common_free_allergens: AllergenMap }

export type EnrolledAllergen = {
  key: string
  count: number
  children: { name: string; class_name: string | null }[]
}

export type SettingsResponse = {
  settings: SchoolSettings
  enrolledAllergens: EnrolledAllergen[]
}

/* ---------- /api/admin/photo-kinds：写真の種類 ---------- */

export type PhotoKindsResponse = {
  kinds: PhotoKind[]
  /** 使える種類の数（使う設定にできる数）の上限 */
  limit: number
}

export type PhotoKindResponse = { kind: PhotoKind }

/* ---------- /api/admin/events・/api/admin/menus/list ---------- */

/** 食育。写真は非公開の場所にあるので、表示には photo_view_url（時間で切れる URL）を使う */
export type FoodEvent = Tables<'food_education_events'> & { photo_view_url: string | null }
export type EventsResponse = { events: FoodEvent[] }

/** 食育の古い写真を、園の関係者だけが見られる場所へ移した結果 */
export type MoveEventPhotosResponse = { moved: number; failed: number }

export type Menu = Tables<'menus'>

/* ---------- 料理とレシピ ---------- */

/** 保護者向けのレシピ（家庭で作れる分量） */
export type Recipe = {
  /** 何人分（例：大人2人・子ども2人分） */
  servings: string | null
  ingredients: { name: string; amount: string }[]
  /** 作り方（手順ごと） */
  steps: string[]
  /** ひとことポイント */
  tip: string | null
}

/** 料理の一覧の1件（料理を選ぶ欄で使う） */
export type DishSummary = {
  id: string
  kind_id: string
  name: string
  has_recipe: boolean
  /** 前回出したときの写真（「前回の写真を使う」用） */
  last_photo_url: string | null
  last_served_date: string | null
  times_served: number
}

export type DishesResponse = { dishes: DishSummary[] }

/** 料理1件とレシピ（レシピの編集で使う） */
export type DishDetail = { id: string; kind_id: string; name: string; recipe: Recipe }
export type DishResponse = { dish: DishDetail }

/** その日の献立に入っている料理（その日の写真つき） */
export type MenuDish = {
  id: string
  dish_id: string
  photo_url: string | null
  sort_order: number
  dish: { id: string; kind_id: string; name: string }
}

/** 管理画面の献立（入っている料理も一緒に返す） */
export type AdminMenu = Menu & { menu_dishes: MenuDish[] }
export type MenusResponse = { menus: AdminMenu[] }

/* ---------- /api/admin/replies：保護者からの質問 ---------- */

export type Reply = Pick<Tables<'messages'>, 'id' | 'body' | 'created_at' | 'replied_to'>

export type AdminQuestion = Tables<'messages'> & {
  menus: Pick<Menu, 'title' | 'served_date' | 'school_id'>
  replies: Reply[]
}

export type RepliesResponse = { messages: AdminQuestion[] }

/* ================================================================
   保護者向け
   ================================================================ */

/* ---------- /api/attendance：自分の子の出欠 ---------- */

export type Attendance = Tables<'attendances'>
export type AttendanceListResponse = {
  attendances: Attendance[]
  deadline: string
  /** 園の電話番号（締め切りを過ぎたときに「電話する」を出す）。未設定なら null */
  phone: string | null
}

/* ---------- /api/guardian/favorites：お気に入り ---------- */

export type Favorite = {
  menu_id: string
  served_date: string
  title: string | null
  /** 小さい写真（お盆全体 → 主菜 → 他の料理）。なければ null */
  photo_url: string | null
}

export type FavoritesResponse = { favorites: Favorite[] }

/* ---------- /api/guardian/today-menu：保護者のホームに出す今日の給食 ---------- */

export type TodayMenuResponse = {
  /** 今日の公開済みの献立。まだ無ければ null */
  menu: { id: string; title: string; photo_url: string | null } | null
}

/* ---------- /api/events/likes：食育イベントのいいね ---------- */

export type EventLikesResponse = {
  /** イベントごとのいいねの数（自分の園のイベントだけ） */
  counts: Record<string, number>
  /** 自分がいいねしたイベントのID */
  mine: string[]
}

export type EventLikeResponse = { event_id: string; liked: boolean; count: number }

/* ---------- /api/passkeys：生体認証で使う端末 ---------- */

export type PasskeyItem = {
  id: string
  device_name: string | null
  created_at: string
  last_used_at: string | null
}

export type PasskeysResponse = { passkeys: PasskeyItem[] }

/* ---------- /api/questions：自分の質問と返信 ---------- */

export type GuardianQuestion = Pick<Tables<'messages'>, 'id' | 'menu_id' | 'body' | 'created_at'> & {
  menus: Pick<Menu, 'title' | 'served_date'> | null
  replies: (Reply & Pick<Tables<'messages'>, 'sender_name'>)[]
}

export type QuestionsResponse = {
  used: number
  limit: number
  remaining: number
  questions: GuardianQuestion[]
}
