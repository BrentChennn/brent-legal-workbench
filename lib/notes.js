/**
 * 筆記的字串層操作。
 *
 * 紀律：只做「外科手術」——改一個 checkbox 字元、插一行 bullet，
 * 其餘位元組原樣保留。不做 Markdown → AST → Markdown 的往返，
 * 否則表格對齊、callout、$$ 數學、mermaid、巢狀清單都會被重排。
 */

/** 任務清單行：`- [ ]` / `* [x]` / `1. [X]`，允許縮進與結尾空白。 */
export const TASK_LINE = /^(\s*)(?:[-*+]|\d+[.)])\s+\[([ xX])\](?=\s|$)/

/** 與文件一致的換行符：有 CRLF 就整篇用 CRLF，避免混合行尾。 */
export function detectEol(text) {
  return String(text).includes('\r\n') ? '\r\n' : '\n'
}

function fail(message, code) {
  const error = new Error(message)
  error.code = code
  return error
}

/**
 * 切換某一行的 checkbox。line 為 1 起算的行號。
 * @returns {{text: string, changed: boolean}}
 */
export function toggleTaskLine(text, line, checked) {
  const source = String(text ?? '')
  const eol = detectEol(source)
  const lines = source.split(/\r?\n/)
  const index = Number(line) - 1
  if (!Number.isInteger(index) || index < 0 || index >= lines.length) {
    throw fail('行號超出範圍：' + line, 'bad_line')
  }
  const match = TASK_LINE.exec(lines[index])
  if (match === null) throw fail('這一行不是任務清單：' + lines[index].trim().slice(0, 40), 'not_task')
  const next = checked === true ? '[x]' : '[ ]'
  const before = lines[index]
  const replaced = before.replace(/\[([ xX])\]/, next)
  lines[index] = replaced
  return { text: lines.join(eol), changed: replaced !== before }
}

/** 把使用者輸入變成清單行；已經是清單就不重複加前綴。 */
export function bulletLine(input, { task = true } = {}) {
  const text = String(input ?? '').trim()
  if (text === '') throw fail('內容為空', 'empty')
  if (/^(?:[-*+]|\d+[.)])\s+/.test(text)) return text
  if (text.startsWith('#')) return text
  return (task ? '- [ ] ' : '- ') + text
}

function headingOf(line) {
  const match = /^(#{1,6})\s+(.+?)\s*$/.exec(line)
  return match === null ? null : { level: match[1].length, title: match[2] }
}

/**
 * 在指定章節（標題文字）末尾插入一行；找不到章節就接在文末。
 * @returns {{text: string, insertedAt: number}} insertedAt 為 1 起算行號
 */
export function appendToSection(text, line, section) {
  const source = String(text ?? '')
  const eol = detectEol(source)
  const lines = source.split(/\r?\n/)
  const wanted = String(section ?? '').trim()
  const bullet = line

  if (wanted !== '') {
    for (let index = 0; index < lines.length; index += 1) {
      const heading = headingOf(lines[index])
      if (heading === null || heading.title !== wanted) continue
      let end = lines.length
      for (let cursor = index + 1; cursor < lines.length; cursor += 1) {
        const other = headingOf(lines[cursor])
        if (other !== null && other.level <= heading.level) {
          end = cursor
          break
        }
      }
      // 章節內最後一個非空行之後；整段空白就直接接在標題下面（留一個空行）。
      let insert = index + 1
      for (let cursor = index + 1; cursor < end; cursor += 1) {
        if (lines[cursor].trim() !== '') insert = cursor + 1
      }
      if (insert === index + 1) {
        lines.splice(insert, 0, '', bullet)
        return { text: lines.join(eol), insertedAt: insert + 1 }
      }
      lines.splice(insert, 0, bullet)
      return { text: lines.join(eol), insertedAt: insert + 1 }
    }
  }

  // 沒有指定章節或找不到：接在文末，前面補一個空行。
  if (lines.length > 0 && lines[lines.length - 1].trim() === '') {
    lines.splice(lines.length - 1, 0, bullet)
    return { text: lines.join(eol), insertedAt: lines.length }
  }
  const at = lines.length
  lines.push('', bullet)
  return { text: lines.join(eol), insertedAt: at + 2 }
}

const WEEKDAYS = ['日', '一', '二', '三', '四', '五', '六']

/** 本機時區的 YYYY-MM-DD。 */
export function todayKey(now = new Date()) {
  const year = now.getFullYear()
  const month = String(now.getMonth() + 1).padStart(2, '0')
  const day = String(now.getDate()).padStart(2, '0')
  return year + '-' + month + '-' + day
}

export function weekdayZh(key) {
  const [year, month, day] = String(key).split('-').map((part) => Number(part))
  if (!Number.isFinite(year) || !Number.isFinite(month) || !Number.isFinite(day)) return ''
  return '週' + WEEKDAYS[new Date(year, month - 1, day).getDay()]
}

/** 每日筆記模板：四個固定章節，之後要改只動這裡。 */
export function dailyTemplate(key) {
  return [
    '---',
    'date: ' + key,
    'tags: [日誌]',
    '---',
    '',
    '# ' + key + ' ' + weekdayZh(key),
    '',
    '## 待辦',
    '',
    '## 會議',
    '',
    '## 合約',
    '',
    '## 雜記',
    '',
  ].join('\n')
}
