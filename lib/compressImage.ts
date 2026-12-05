/* lib/compressImage.ts — 写真をアップロードする前に小さくする（画面で使う）
 *
 * スマホで撮った写真は 3〜5MB あり、保護者の画面で表示されるまで時間がかかる。
 * 長い辺を MAX_SIDE までに縮め、JPEG にしてから送る。
 * 縮められない形式（端末によっては HEIC など）や、もともと小さい写真はそのまま送る。
 */
'use client'

const MAX_SIDE = 1600
const QUALITY = 0.85
/** これより小さいファイルは縮めない */
const SKIP_BYTES = 400 * 1024

export async function compressImage(file: File): Promise<File> {
  if (file.size <= SKIP_BYTES || file.type === 'image/gif') return file
  try {
    const bitmap = await createImageBitmap(file, { imageOrientation: 'from-image' })
    const scale = Math.min(1, MAX_SIDE / Math.max(bitmap.width, bitmap.height))
    const canvas = document.createElement('canvas')
    canvas.width = Math.round(bitmap.width * scale)
    canvas.height = Math.round(bitmap.height * scale)
    canvas.getContext('2d')?.drawImage(bitmap, 0, 0, canvas.width, canvas.height)
    bitmap.close()

    const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, 'image/jpeg', QUALITY))
    if (!blob || blob.size >= file.size) return file
    const name = file.name.replace(/\.[^.]+$/, '') + '.jpg'
    return new File([blob], name, { type: 'image/jpeg' })
  } catch {
    /* この端末では読めない形式。元のまま送る */
    return file
  }
}
