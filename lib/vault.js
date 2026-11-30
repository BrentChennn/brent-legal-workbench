/**
 * vault 直連：Obsidian 的 md 筆記就是工作臺的唯一事實源。
 *
 * 三條實測過的邊界（2026-10-25 在本機驗的，別照抄猜測）：
 *  ① 讀文件：可以；
 *  ② 寫文件 / 新建：可以（dsh-obsidian 在 vault 裡成功建過文件，本層用的是同一個 fs 通道）；
 *  ③ 列目錄（readdir）：被拒。所以發現筆記時先試 readdir，失敗退到 Spotlight（mdfind）。
 *     這條兜底不是猜測：mdfind -onlyin <dir> "kMDItemFSName == '*.md'" 在本機實測能列出全部 6 篇。
 *
 * 寫入紀律：寫前讀舊文件算 sha1，調用方帶回來的 expectedSha1 對不上就拒絕寫（Obsidian 裡
 * 剛改過 / 正在編輯），先留 .bak 再臨時文件 + rename，任何一步失敗原文件不動。
 */
import { createHash } from 'node:crypto'
import { execFile } from 'node:child_process'
import { copyFile, mkdir, readFile, readdir, rename, stat, unlink, writeFile } from 'node:fs/promises'
import { basename, dirname, isAbsolute, join, normalize, relative, sep } from 'node:path'

/** 發現緩存：mdfind 有成本，但也不能讓"剛在 Obsidian 存盤"看不見，3 秒足夠。 */
const DISCOVER_TTL_MS = 3000

/** 這些目錄/文件名一律不進筆記列表。 */
const SKIP_NAMES = new Set(['.obsidian', '.trash', '.git', 'node_modules'])

function sha1(text) {
  return createHash('sha1').update(text, 'utf8').digest('hex')
}

function describe(error) {
  return error instanceof Error ? error.message : String(error)
}

function isMarkdown(name) {
  return /\.md$/i.test(name)
}

export class VaultError extends Error {
  constructor(message, code = 'vault_error', extra = {}) {
    super(message)
    this.name = 'VaultError'
    this.code = code
    this.extra = extra
  }
}

/** 遞歸列目錄（readdir 被拒時拋錯，由上層退到 Spotlight）。 */
async function walkMarkdown(dir) {
  const files = []
  const entries = await readdir(dir, { withFileTypes: true })
  for (const entry of entries) {
    if (entry.name.startsWith('.') || SKIP_NAMES.has(entry.name)) continue
    const full = join(dir, entry.name)
    if (entry.isDirectory()) files.push(...await walkMarkdown(full))
    else if (isMarkdown(entry.name)) files.push(full)
  }
  return files
}

/** Spotlight 兜底：不依賴目錄枚舉權限。 */
function spotlightMarkdown(dir) {
  return new Promise((resolve, reject) => {
    execFile(
      '/usr/bin/mdfind',
      ['-onlyin', dir, "kMDItemFSName == '*.md'"],
      { timeout: 8000, maxBuffer: 8 * 1024 * 1024 },
      (error, stdout) => {
        if (error !== null) {
          reject(new VaultError('Spotlight 查詢失敗：' + describe(error), 'spotlight_failed'))
          return
        }
        resolve(String(stdout).split('\n').map((line) => line.trim()).filter((line) => line !== ''))
      },
    )
  })
}

/**
 * 標題 = 文件名（Obsidian 裡顯示的就是文件名，筆記正文首行往往是某個小節名，
 * 拿它當標題會把「翻譯」顯示成「Claude翻譯口令」，實機驗證過這個問題）。
 */
function titleOf(absPath) {
  return basename(absPath).replace(/\.md$/i, '')
}

/**
 * 小節切片：`# 標題` 與 `**粗體行**` 都當小節標題，切出「標題 + 起止行 + 本節正文」。
 * 第一個標題之前若有正文，單獨成一節「（開頭）」；全空白的節丟掉。
 */
/** 列表用的一句話摘要：去掉 frontmatter、標題記號與多餘空白。 */
export function previewOf(text, limit = 110) {
  let body = String(text ?? '')
  if (body.startsWith('---')) {
    const end = body.indexOf('\n---', 3)
    if (end > 0) body = body.slice(end + 4)
  }
  const flat = body
    .split(/\r?\n/)
    .map((line) => line.replace(/^\s*#{1,6}\s+/, '').replace(/^\s*[*\-·>]+\s*/, '').replace(/\*\*/g, '').trim())
    .filter((line) => line !== '')
    .join(' ')
    .replace(/\s+/g, ' ')
    .trim()
  return flat.length <= limit ? flat : flat.slice(0, limit) + '…'
}

export function sectionsOf(text) {
  const lines = String(text ?? '').split(/\r?\n/)
  const out = []
  let current = { title: '（開頭）', fromLine: 1, text: [] }
  lines.forEach((line, index) => {
    const match = line.match(/^#{1,6}\s+(.+)$/) ?? line.match(/^\*\*(.+?)\*\*\s*$/)
    if (match !== null) {
      if (current.text.some((item) => item.trim() !== '')) {
        out.push({ title: current.title, fromLine: current.fromLine, toLine: index, text: current.text.join('\n').trim() })
      }
      current = { title: String(match[1] ?? '').trim(), fromLine: index + 1, text: [line] }
      return
    }
    current.text.push(line)
  })
  if (current.text.some((item) => item.trim() !== '')) {
    out.push({ title: current.title, fromLine: current.fromLine, toLine: lines.length, text: current.text.join('\n').trim() })
  }
  return out.filter((section) => section.text !== '')
}

/** 兼容舊調用：只要標題列表。 */
export function headingsOf(text) {
  return sectionsOf(text).map((section) => ({ line: section.fromLine, text: section.title }))
}

export function createVaultStore({ vaultRoot, sopDir, backupDir = '' }) {
  const root = normalize(vaultRoot)
  const base = join(root, sopDir)
  /** 備份放工作臺目錄下的隱藏文件夾，不再散落在筆記旁邊（Obsidian 裡看得見、也很難看）。 */
  const backups = backupDir === '' ? '' : normalize(backupDir)
  let cache = { at: 0, notes: [], source: 'none' }

  /** 相對 vault 根的路徑 → 絕對路徑；越界一律拒絕（不猜、不向上逃逸）。 */
  function resolveInside(relPath, { mustBeMarkdown = true } = {}) {
    const input = String(relPath ?? '').trim()
    if (input === '') throw new VaultError('路徑為空', 'bad_path')
    if (isAbsolute(input)) throw new VaultError('只接受相對 vault 根的路徑', 'bad_path')
    const normalized = normalize(input)
    if (normalized.startsWith('..') || normalized.includes('..' + sep)) {
      throw new VaultError('路徑越出 vault 根目錄', 'bad_path')
    }
    const abs = join(root, normalized)
    if (!abs.startsWith(root + sep)) throw new VaultError('路徑越出 vault 根目錄', 'bad_path')
    if (mustBeMarkdown && !isMarkdown(abs)) throw new VaultError('只處理 .md 筆記', 'bad_path')
    return abs
  }

  function relOf(absPath) {
    return relative(root, absPath).split(sep).join('/')
  }

  /** 發現 SOP 目錄下的全部筆記；readdir 不行就走 Spotlight。 */
  async function discover({ force = false } = {}) {
    if (!force && Date.now() - cache.at < DISCOVER_TTL_MS) return cache
    let found = []
    let source = 'fs'
    try {
      found = await walkMarkdown(base)
    } catch (error) {
      // readdir 被拒（EPERM）或目錄不存在：退到 Spotlight，再不行如實報錯。
      try {
        found = await spotlightMarkdown(base)
        source = 'spotlight'
      } catch (spotlightError) {
        const code = error !== null && typeof error === 'object' ? error.code : undefined
        // 目錄還不存在（新用戶常見）：當成空目錄，別把面板打成錯誤頁
        if (code === 'ENOENT') return { notes: [], tree: [], source: 'missing', missingDir: base }
        throw new VaultError(
          '列不出 SOP 目錄，Spotlight 也沒兜住：' + describe(spotlightError),
          'list_failed',
          { fsError: String(code ?? describe(error)) },
        )
      }
    }

    const notes = []
    for (const abs of found) {
      if (!abs.startsWith(base + sep)) continue
      try {
        const info = await stat(abs)
        if (!info.isFile()) continue
        const text = await readFile(abs, 'utf8')
        const rel = relOf(abs)
        const group = dirname(relative(base, abs)) === '.' ? '' : dirname(relative(base, abs)).split(sep).join('/')
        notes.push({
          path: rel,
          title: titleOf(abs),
          group,
          chars: text.length,
          sections: sectionsOf(text).length,
          mtimeMs: Math.round(info.mtimeMs),
          size: info.size,
        })
      } catch {
        // 單篇讀不了（被刪/權限）只丟這一篇，不影響列表。
      }
    }
    notes.sort((left, right) => (left.group === right.group ? left.title.localeCompare(right.title, 'zh') : left.group.localeCompare(right.group, 'zh')))
    cache = { at: Date.now(), notes, source }
    return cache
  }

  /**
   * vault 相對路徑 → obsidian:// 深鏈。
   * 客戶端只傳路徑，URI 由 Host 拼：避免把任意 scheme 交給瀏覽器/系統去執行。
   */
  function uriFor(relPath) {
    const abs = resolveInside(relPath)
    const rel = relOf(abs)
    const vaultName = basename(root)
    // Obsidian 的 file 參數用不帶擴展名的路徑（帶 .md 多數版本也能解析，但不帶更穩）。
    const file = rel.replace(/\.md$/i, '').split('/').map((segment) => encodeURIComponent(segment)).join('/')
    return 'obsidian://open?vault=' + encodeURIComponent(vaultName) + '&file=' + file
  }

  /** 備份：優先寫到工作臺的隱藏備份目錄；沒配置備份目錄就退回同目錄 .bak。 */
  async function writeBackup(abs, text) {
    if (backups === '') {
      await copyFile(abs, abs + '.bak')
      return
    }
    await mkdir(backups, { recursive: true })
    const name = relative(root, abs).split(sep).join('__') + '.bak'
    await writeFile(join(backups, name), text, 'utf8')
  }

  /**
   * 目錄樹：按 vault 原樣列出"目錄 + md 筆記"，空目錄也保留（界面灰顯），
   * 以 . 開頭或 SKIP_NAMES 裡的一律跳過（.obsidian/.trash/.workbuddy 之類不進來）。
   */
  async function tree() {
    async function build(dir, relDir) {
      let entries
      try {
        entries = await readdir(dir, { withFileTypes: true })
      } catch (error) {
        const code = error !== null && typeof error === 'object' ? error.code : undefined
        if (code === 'ENOENT') return []
        throw new VaultError('列不出目錄：' + describe(error), 'list_failed')
      }
      const nodes = []
      for (const entry of entries) {
        if (entry.name.startsWith('.') || SKIP_NAMES.has(entry.name)) continue
        const rel = relDir === '' ? entry.name : relDir + '/' + entry.name
        if (entry.isDirectory()) {
          const children = await build(join(dir, entry.name), rel)
          nodes.push({ type: 'dir', name: entry.name, path: rel, children, count: countNotes(children) })
          continue
        }
        if (!isMarkdown(entry.name)) continue
        const abs = join(dir, entry.name)
        let preview = ''
        try {
          preview = previewOf(await readFile(abs, 'utf8'))
        } catch {
          preview = ''
        }
        nodes.push({ type: 'note', name: entry.name.replace(/\.md$/i, ''), path: relOf(abs), preview })
      }
      nodes.sort((left, right) => {
        if (left.type !== right.type) return left.type === 'dir' ? -1 : 1
        return left.name.localeCompare(right.name, 'zh')
      })
      return nodes
    }
    return build(base, '')
  }

  function countNotes(nodes) {
    let total = 0
    for (const node of nodes) total += node.type === 'note' ? 1 : countNotes(node.children)
    return total
  }

  async function readNote(relPath) {
    const abs = resolveInside(relPath)
    let info
    try {
      info = await stat(abs)
    } catch (error) {
      const code = error !== null && typeof error === 'object' ? error.code : undefined
      if (code === 'ENOENT') throw new VaultError('筆記不存在：' + relPath, 'not_found')
      throw new VaultError('讀不到筆記：' + describe(error), 'read_failed')
    }
    const text = await readFile(abs, 'utf8')
    return {
      path: relOf(abs),
      title: titleOf(abs),
      text,
      chars: text.length,
      sha1: sha1(text),
      mtimeMs: Math.round(info.mtimeMs),
      size: info.size,
      headings: headingsOf(text),
      sections: sectionsOf(text),
    }
  }

  /**
   * 寫附件：備份 → 臨時文件 → rename。
   * expectedSha1 給了就必須與當前文件一致，否則拒絕（409 conflict）。
   */
  async function writeNote(relPath, text, { expectedSha1 } = {}) {
    const abs = resolveInside(relPath)
    let current = null
    let currentMtime = null
    try {
      const info = await stat(abs)
      currentMtime = Math.round(info.mtimeMs)
      current = await readFile(abs, 'utf8')
    } catch (error) {
      const code = error !== null && typeof error === 'object' ? error.code : undefined
      if (code !== 'ENOENT') throw new VaultError('寫前讀不到現有內容：' + describe(error), 'read_failed')
    }
    if (current !== null && typeof expectedSha1 === 'string' && expectedSha1 !== '' && sha1(current) !== expectedSha1) {
      throw new VaultError('文件在別處被改過了（多半是 Obsidian 裡剛保存），已拒絕寫入', 'conflict', {
        currentSha1: sha1(current),
        currentMtimeMs: currentMtime,
      })
    }
    await mkdir(dirname(abs), { recursive: true })
    if (current !== null) {
      try {
        await writeBackup(abs, current)
      } catch (error) {
        throw new VaultError('備份失敗，已放棄寫入：' + describe(error), 'backup_failed')
      }
    }
    const temp = abs + '.tmp-' + process.pid
    try {
      await writeFile(temp, text, 'utf8')
      await rename(temp, abs)
    } catch (error) {
      try {
        await unlink(temp)
      } catch {
        // 臨時文件可能壓根沒建出來。
      }
      throw new VaultError('寫入失敗，原文件未改動：' + describe(error), 'write_failed')
    }
    cache.at = 0
    const info = await stat(abs)
    return { path: relOf(abs), sha1: sha1(text), mtimeMs: Math.round(info.mtimeMs), size: info.size }
  }

  /** 新建：已存在就拒絕（要覆蓋請走 write，並帶指紋）。 */
  async function createNote(relPath, text) {
    const abs = resolveInside(relPath)
    try {
      await stat(abs)
      throw new VaultError('同名筆記已存在：' + relPath, 'exists')
    } catch (error) {
      if (error instanceof VaultError) throw error
      const code = error !== null && typeof error === 'object' ? error.code : undefined
      if (code !== 'ENOENT') throw new VaultError('檢查同名筆記失敗：' + describe(error), 'stat_failed')
    }
    await mkdir(dirname(abs), { recursive: true })
    try {
      await writeFile(abs, text, 'utf8')
    } catch (error) {
      throw new VaultError('新建失敗：' + describe(error), 'write_failed')
    }
    cache.at = 0
    const info = await stat(abs)
    return { path: relOf(abs), sha1: sha1(text), mtimeMs: Math.round(info.mtimeMs), size: info.size }
  }

  /** 全文搜索：掃已發現的筆記（不依賴 Spotlight 索引新鮮度）。 */
  async function search(query, { limit = 60 } = {}) {
    const needle = String(query ?? '').trim().toLowerCase()
    if (needle === '') return []
    const { notes } = await discover()
    const matches = []
    for (const note of notes) {
      let text
      try {
        text = await readFile(join(root, note.path), 'utf8')
      } catch {
        continue
      }
      const lines = text.split(/\r?\n/)
      for (let index = 0; index < lines.length; index += 1) {
        if (!lines[index].toLowerCase().includes(needle)) continue
        matches.push({
          path: note.path,
          title: note.title,
          group: note.group,
          line: index + 1,
          snippet: lines[index].trim().slice(0, 220),
        })
        if (matches.length >= limit) return matches
      }
    }
    return matches
  }

  return {
    root,
    base,
    discover,
    readNote,
    writeNote,
    createNote,
    search,
    headingsOf,
    sectionsOf,
    tree,
    uriFor,
    invalidate() {
      cache.at = 0
    },
  }
}
