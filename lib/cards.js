/**
 * cards.json：工作臺的唯一卡片清單。
 *
 * 紀律：
 *  · 文件不存在 → 用內置五卡（不報錯，卡片照常可用）；
 *  · 文件損壞 / 結構不對 → 內置五卡 + warning（界面顯示警告條，不靜默回落）；
 *  · 單條壞卡片只丟這一條，其餘照常渲染；
 *  · 未知 kind 不當錯誤，交給界面渲染「暫不支持」佔位。
 */
import { readFile } from 'node:fs/promises'

/** 內置五卡：文件缺失或損壞時的回退清單（與設計稿一致）。 */
export const BUILTIN_CARDS = [
  { id: 'sop', kind: 'sop', title: '筆記 / SOP', order: 10 },
  // 筆記：每日頁與隨手記，寫回同一個 Obsidian vault。
  { id: 'notes', kind: 'notes', title: '筆記', order: 15 },
  // Reading：本機 txt 小說，橫排閱讀；排在筆記之後。
  { id: 'reader', kind: 'reader', title: 'Reading', order: 20 },
  { id: 'glossary', kind: 'glossary', title: '術語表', order: 30 },
  { id: 'search', kind: 'search', title: '全局搜索', order: 40 },
]

const ID_PATTERN = /^[A-Za-z0-9._-]{1,64}$/

/** 單條卡片歸一；返回 null 表示這條不能用（丟掉，不影響其餘）。 */
function normalizeCard(raw, seen) {
  if (raw === null || typeof raw !== 'object') return null
  const id = typeof raw.id === 'string' ? raw.id.trim() : ''
  const kind = typeof raw.kind === 'string' ? raw.kind.trim() : ''
  if (id === '' || kind === '') return null
  if (!ID_PATTERN.test(id) || seen.has(id)) return null
  seen.add(id)
  const card = { id, kind }
  card.title = typeof raw.title === 'string' && raw.title.trim() !== '' ? raw.title.trim() : id
  if (Number.isFinite(raw.order)) card.order = raw.order
  if (typeof raw.promptId === 'string' && raw.promptId.trim() !== '') card.promptId = raw.promptId.trim()
  if (typeof raw.note === 'string' && raw.note.trim() !== '') card.note = raw.note.trim()
  // placement: "strip" = 不佔 tab，渲染成標題下方的狀態條（未知值一律按 tab 處理）。
  if (raw.placement === 'strip' || raw.placement === 'tab') card.placement = raw.placement
  return card
}

/**
 * 讀 cards.json。
 * @returns {{cards: object[], source: 'file'|'builtin', warning?: string}}
 */
export async function readCards(cardsFile) {
  let text
  try {
    text = await readFile(cardsFile, 'utf8')
  } catch (error) {
    const code = error !== null && typeof error === 'object' ? error.code : undefined
    if (code === 'ENOENT') {
      // 首次運行沒有 cards.json 是正常狀態，不彈警告
      return { cards: BUILTIN_CARDS, source: 'builtin' }
    }
    return { cards: BUILTIN_CARDS, source: 'builtin', warning: 'cards.json 讀取失敗，已用內置五卡：' + describe(error) }
  }

  let parsed
  try {
    parsed = JSON.parse(text)
  } catch {
    return { cards: BUILTIN_CARDS, source: 'builtin', warning: 'cards.json 不是合法 JSON，已用內置五卡；改好後刷新即可恢復' }
  }

  const list = parsed !== null && typeof parsed === 'object' && Array.isArray(parsed.cards) ? parsed.cards : null
  if (list === null) {
    return { cards: BUILTIN_CARDS, source: 'builtin', warning: 'cards.json 缺少 cards 數組，已用內置五卡' }
  }

  const seen = new Set()
  const cards = []
  for (const item of list) {
    const card = normalizeCard(item, seen)
    if (card !== null) cards.push(card)
  }
  if (cards.length === 0) {
    return { cards: BUILTIN_CARDS, source: 'builtin', warning: 'cards.json 裡沒有一條可用卡片，已用內置五卡' }
  }
  cards.sort((left, right) => (left.order ?? 0) - (right.order ?? 0))
  const warning = cards.length < list.length ? `cards.json 有 ${list.length - cards.length} 條卡片不合法已跳過` : undefined
  return warning === undefined ? { cards, source: 'file' } : { cards, source: 'file', warning }
}

function describe(error) {
  return error instanceof Error ? error.message : String(error)
}
