/**
 * 通用「一張 Markdown 表格」的解析 / 校驗 / 備份 / 原子寫。
 *
 * 術語表（中文｜英文｜領域｜標籤｜備註）和句式庫（英文句式｜中文處理｜場合｜標籤｜備註）
 * 共用這套存儲：列名、字段名、主鍵字段由 createTable 傳入，寫盤紀律完全一致。
 *
 * 寫入紀律（這是"寫盤失敗不留半截文件"的唯一實現）：
 *   ① 先解析現有文件；解析不了就**拒絕寫入**，原文件一個字不動；
 *   ② 現有字節複製到 `<file>.bak`（上一版永遠可回滾）；
 *   ③ 新內容寫同目錄臨時文件，再 rename 覆蓋目標（rename 是原子的）；
 *   ④ 任何一步失敗：刪臨時文件、拋錯，原文件仍是舊內容。
 *
 * id = sha1(主鍵字段用 \0 連接).slice(0, 12)。改主鍵字段即換了 key，按"刪了舊的、加了新的"處理。
 */
import { createHash } from 'node:crypto'
import { readFile, writeFile, rename, unlink, copyFile, mkdir } from 'node:fs/promises'
import { dirname } from 'node:path'

const SEPARATOR = /^:?-{2,}:?$/
const MAX_FIELD = 200
const ID_LENGTH = 12

/** 輸入校驗失敗（路由層映射成 400）。 */
export class TableValidationError extends Error {
  constructor(message, code = 'invalid_table') {
    super(message)
    this.name = 'TableValidationError'
    this.code = code
  }
}

/** 一行的字段（缺列補空串）。 */
function cellsOf(line) {
  const trimmed = line.trim()
  if (!trimmed.startsWith('|')) return null
  const inner = trimmed.replace(/^\|/, '').replace(/\|$/, '')
  return inner.split('|').map((cell) => cell.trim())
}

function describe(error) {
  return error instanceof Error ? error.message : String(error)
}

/** 單字段校驗：禁豎線/換行/製表符，長度上限。 */
function validateField(name, value) {
  const text = String(value ?? '').trim()
  if (text.includes('|')) throw new TableValidationError(name + ' 不能含豎線（|），會破壞表格')
  if (/[\r\n\t]/.test(text)) throw new TableValidationError(name + ' 不能含換行或製表符')
  if (text.length > MAX_FIELD) throw new TableValidationError(name + ' 超過 ' + MAX_FIELD + ' 字')
  return text
}

/**
 * 建一張表。
 * @param {object} config
 * @param {string[]} config.header  表頭文字（寫盤用）
 * @param {string[]} config.keys    字段名，與 header 一一對應
 * @param {string[]} config.idKeys  組成 id 的字段
 * @param {{index:number}} [config.legacy]  老版本少一列時，在該下標補空串
 * @param {string} [config.heading]  文件首行標題
 * @param {string} [config.intro]    標題下的說明段
 * @param {string} [config.label]    報錯裡顯示的字段名（如"英文句式"）
 */
export function createTable(config) {
  const { header, keys, idKeys, legacy = null, heading = '', intro = '', label = '' } = config
  if (!Array.isArray(header) || !Array.isArray(keys) || header.length !== keys.length) {
    throw new Error('createTable：header 與 keys 必須等長')
  }
  const labelOf = (key) => header[keys.indexOf(key)] ?? key
  const prefix = label === '' ? '' : label + ' '

  function idOf(values) {
    const source = idKeys.map((key) => String(values?.[key] ?? '')).join('\u0000')
    return createHash('sha1').update(source).digest('hex').slice(0, ID_LENGTH)
  }

  /** 解析 Markdown 表格 → 條目數組。解析不出任何條目也不算失敗（新建空表）。 */
  function parse(text) {
    const entries = []
    const seen = new Set()
    for (const line of String(text ?? '').split(/\r?\n/)) {
      const cells = cellsOf(line)
      if (cells === null || cells.length === 0) continue
      if (cells.every((cell) => SEPARATOR.test(cell))) continue
      if (cells[0] === header[0] && cells[1] === header[1]) continue
      const row = cells.slice(0, header.length)
      while (row.length < header.length) row.push('')
      if (legacy !== null && cells.length === header.length - 1) {
        row.splice(legacy.index, 0, '')
      }
      const entry = {}
      keys.forEach((key, index) => { entry[key] = row[index] ?? '' })
      if (idKeys.every((key) => entry[key] === '')) continue
      const id = idOf(entry)
      if (seen.has(id)) continue
      seen.add(id)
      entries.push({ id, ...entry })
    }
    return entries
  }

  /** 條目數組 → Markdown 全文（唯一的序列化口徑）。 */
  function serialize(entries) {
    const lines = []
    if (heading !== '') lines.push(heading, '')
    if (intro !== '') lines.push(intro, '')
    lines.push('| ' + header.join(' | ') + ' |')
    lines.push('| ' + header.map(() => '---').join(' | ') + ' |')
    for (const entry of entries) {
      lines.push('| ' + keys.map((key) => String(entry?.[key] ?? '')).join(' | ') + ' |')
    }
    lines.push('')
    return lines.join('\n')
  }

  /** 新增/修改都走這裡：歸一 + 主鍵字段不能全空。 */
  function normalize(input, { selfId = null } = {}) {
    const value = {}
    for (const key of keys) value[key] = validateField(prefix + labelOf(key), input?.[key])
    if (idKeys.every((key) => value[key] === '')) {
      throw new TableValidationError(prefix + idKeys.map(labelOf).join('和') + '至少要填一個')
    }
    return { id: idOf(value), ...value, selfId }
  }

  /** 讀文件：不存在返回空表 + exists:false；讀失敗不報錯，帶 warning。 */
  async function read(file) {
    let text
    try {
      text = await readFile(file, 'utf8')
    } catch (error) {
      const code = error !== null && typeof error === 'object' ? error.code : undefined
      if (code === 'ENOENT') return { entries: [], exists: false }
      return { entries: [], exists: false, warning: '讀取失敗：' + describe(error) }
    }
    return { entries: parse(text), exists: true }
  }

  /** 原子寫：備份 → 臨時文件 → rename。 */
  async function writeEntries(file, entries) {
    const next = serialize(entries)
    try {
      await mkdir(dirname(file), { recursive: true })
    } catch (error) {
      return { ok: false, error: '目錄不可寫：' + describe(error), code: 'write_failed' }
    }
    try {
      await copyFile(file, file + '.bak')
    } catch (error) {
      const code = error !== null && typeof error === 'object' ? error.code : undefined
      if (code !== 'ENOENT') {
        return { ok: false, error: '備份失敗，已放棄寫入（原文件未改動）：' + describe(error), code: 'backup_failed' }
      }
    }
    const temp = file + '.tmp-' + process.pid
    try {
      await writeFile(temp, next, 'utf8')
      await rename(temp, file)
    } catch (error) {
      try { await unlink(temp) } catch { /* 臨時文件可能根本沒創建成功 */ }
      return { ok: false, error: '寫入失敗，原文件未改動：' + describe(error), code: 'write_failed' }
    }
    return { ok: true, entries }
  }

  async function add(file, input) {
    const current = await read(file)
    if (current.warning !== undefined) return { ok: false, error: current.warning, code: 'read_failed' }
    let normalized
    try {
      normalized = normalize(input)
    } catch (error) {
      if (error instanceof TableValidationError) return { ok: false, error: error.message, code: error.code }
      throw error
    }
    if (current.entries.some((entry) => entry.id === normalized.id)) {
      return { ok: false, error: '已經有同一條（主鍵相同）', code: 'duplicate' }
    }
    const { selfId, ...fields } = normalized
    const entry = { id: normalized.id, ...fields }
    const written = await writeEntries(file, [...current.entries, entry])
    return written.ok === true ? { ok: true, entry, entries: written.entries } : written
  }

  async function update(file, id, input) {
    const current = await read(file)
    if (current.warning !== undefined) return { ok: false, error: current.warning, code: 'read_failed' }
    const index = current.entries.findIndex((entry) => entry.id === id)
    if (index < 0) return { ok: false, error: '找不到這條（可能已被刪除或改過）', code: 'not_found' }
    let normalized
    try {
      normalized = normalize(input)
    } catch (error) {
      if (error instanceof TableValidationError) return { ok: false, error: error.message, code: error.code }
      throw error
    }
    const collision = current.entries.some((entry, position) => position !== index && entry.id === normalized.id)
    if (collision) return { ok: false, error: '改完之後與另一條完全相同', code: 'duplicate' }
    const { selfId, ...fields } = normalized
    const entry = { id: normalized.id, ...fields }
    const entries = current.entries.slice()
    entries[index] = entry
    const written = await writeEntries(file, entries)
    return written.ok === true ? { ok: true, entry, entries: written.entries } : written
  }

  async function remove(file, id) {
    const current = await read(file)
    if (current.warning !== undefined) return { ok: false, error: current.warning, code: 'read_failed' }
    if (!current.entries.some((entry) => entry.id === id)) {
      return { ok: false, error: '找不到這條（可能已被刪除）', code: 'not_found' }
    }
    const entries = current.entries.filter((entry) => entry.id !== id)
    const written = await writeEntries(file, entries)
    return written.ok === true ? { ok: true, entries } : written
  }

  return { header, keys, idOf, parse, serialize, normalize, read, add, update, remove }
}
