/**
 * dsh-workbench · Host 半邊
 *
 * 把工作臺要的數據變成同源 HTTP JSON（`/api/dsh-workbench/*`）；瀏覽器端只渲染與交互。
 *
 * 唯一事實源是 Obsidian vault 裡的 md 筆記：
 *   · SOP 卡直接列/讀/寫 `02 Work/01 工作SOP` 下的筆記，Obsidian 裡改完保存，工作臺下一次取數就是新內容；
 *   · 術語表落在 `02 Work/02 工作臺/術語表.md`，兩邊改的是同一個文件；
 *   · cards.json / prompts.json 留在本機工作區（不是筆記，不該進 vault）。
 *
 * 路由族（全部 loopback-only，失敗形狀統一 {ok:false, code, message}）：
 *   GET  /overview            五張卡片的聚合狀態（單卡異常寫進自己的 error，不影響別的卡）
 *   GET  /cards               卡片清單（讀 cards.json，壞則內置五卡 + warning）
 *   GET  /prompts             prompt 模板
 *   GET  /sop[?q=|?note=]     筆記列表 / 全文搜索 / 單篇正文（含 sha1，供寫回比對）
 *   POST /sop/refresh         清發現緩存重新列
 *   PUT  /sop/note            寫回單篇（帶 expectedSha1 衝突檢查）
 *   POST /sop/note            新建筆記（同名拒絕）
 *   GET  /glossary?q=         術語條目
 *   POST /glossary            新增
 *   PUT  /glossary/:id        修改
 *   DELETE /glossary/:id      刪除
 */
import { execFile } from 'node:child_process'
import { appendFile, mkdir, readFile, stat, writeFile } from 'node:fs/promises'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { homedir } from 'node:os'

import { readCards } from './lib/cards.js'
import { readPrompts } from './lib/prompts.js'
import {
  addGlossaryEntry as addGlossary,
  deleteGlossaryEntry as deleteGlossary,
  readGlossary,
  updateGlossaryEntry as updateGlossary,
} from './lib/glossary.js'
import { createVaultStore } from './lib/vault.js'
import { appendToSection, bulletLine, dailyTemplate, todayKey, toggleTaskLine } from './lib/notes.js'
import { createBookStore } from './lib/books.js'
import { createUsageReader } from './lib/usage.js'

/** 硬依賴：沒有 web 服務器就沒有路由可註冊（非 Web 組合下本插件保持未激活，符合預期）。 */
export const inject = ['webServer']

const API_PREFIX = '/api/dsh-workbench'
const USER_CONFIG_FILE = join(homedir(), '.dsh-workbench', 'config.json')

/** 同步讀用戶配置：apply 階段就要定下路徑，不能等異步。 */
function loadUserConfigSync() {
  try {
    const parsed = JSON.parse(readFileSync(USER_CONFIG_FILE, 'utf8'))
    return parsed !== null && typeof parsed === 'object' ? parsed : {}
  } catch {
    return {}
  }
}

/** 讀用戶配置（首次引導寫入的那份）；讀不到就當沒配。 */
async function readUserConfig() {
  try {
    const text = await readFile(USER_CONFIG_FILE, 'utf8')
    const parsed = JSON.parse(text)
    return parsed !== null && typeof parsed === 'object' ? parsed : {}
  } catch {
    return {}
  }
}
const MAX_BODY_BYTES = 1024 * 1024
/** 書庫匯入上限：一次上傳一本 txt（7MB 的長篇小說也夠用）。 */
const MAX_BOOK_BYTES = 64 * 1024 * 1024

const DEFAULT_CONFIG = {
  // 全部留空或取中性值：安裝後由首次引導寫入 ~/.dsh-workbench/config.json
  vaultRoot: '',
  sopDir: 'SOP',
  // 筆記：每日頁與隨手記錄，一個獨立子目錄，不和 SOP 混在一起。
  notesDir: '工作台/筆記',
  workbenchDir: 'Workbench',
  dataDir: '',
  reimbursementTemplate: '',
  cardsFile: '',
  promptsFile: '',
  glossaryFile: '',
  // 書庫：本機 txt 小說的存放目錄，留空即用 dataDir/books（~/.dsh-workbench/books）。
  booksDir: '',
  openCommand: '/usr/bin/open',
}

function resolveConfig(config, configFile = null) {
  const merged = { ...DEFAULT_CONFIG }
  if (config !== null && typeof config === 'object') {
    for (const key of Object.keys(DEFAULT_CONFIG)) {
      if (typeof config[key] === 'string') merged[key] = config[key]
    }
  }
  for (const key of Object.keys(merged)) {
    if (typeof merged[key] === 'string') merged[key] = merged[key].trim()
  }
  // 用戶配置文件的優先級介於「默認值」與「profile 配置」之間
  if (configFile !== null && typeof configFile === 'object') {
    for (const key of ['vaultRoot', 'dataDir', 'sopDir', 'notesDir', 'workbenchDir']) {
      const value = typeof configFile[key] === 'string' ? configFile[key].trim() : ''
      if (value !== '' && (merged[key] === '' || merged[key] === DEFAULT_CONFIG[key] || key === 'vaultRoot')) merged[key] = value
    }
  }
  if (merged.dataDir === '') merged.dataDir = join(homedir(), '.dsh-workbench')
  if (merged.cardsFile === '') merged.cardsFile = join(merged.dataDir, 'cards.json')
  if (merged.promptsFile === '') merged.promptsFile = join(merged.dataDir, 'prompts.json')
  if (merged.glossaryFile === '') merged.glossaryFile = join(merged.vaultRoot, merged.workbenchDir, '术语表.md')
  if (merged.booksDir === '') merged.booksDir = join(merged.dataDir, 'books')
  return merged
}

/** Loopback 圍欄：只服務本機瀏覽器（判據與 DSH 內置 Web 路由一致）。 */
function isLoopbackRequest(req) {
  const address = req.socket === undefined ? undefined : req.socket.remoteAddress
  if (address !== '127.0.0.1' && address !== '::1' && address !== '::ffff:127.0.0.1') return false
  const host = req.headers.host
  if (typeof host !== 'string') return false
  let hostUrl
  try {
    hostUrl = new URL('http://' + host)
  } catch {
    return false
  }
  const name = hostUrl.hostname
  if (name !== '127.0.0.1' && name !== 'localhost' && name !== '[::1]') return false
  if (req.headers['sec-fetch-site'] === 'cross-site') return false
  const origin = req.headers.origin
  if (origin === undefined) return true
  try {
    return new URL(origin).host === hostUrl.host
  } catch {
    return false
  }
}

function writeJson(res, status, body) {
  res.writeHead(status, {
    'content-type': 'application/json; charset=utf-8',
    'cache-control': 'no-store',
    'referrer-policy': 'no-referrer',
  })
  res.end(JSON.stringify(body))
}

function writeError(res, status, code, message) {
  writeJson(res, status, { ok: false, code, message })
}

function describe(error) {
  return error instanceof Error ? error.message : String(error)
}

async function readJsonBody(req) {
  const chunks = []
  let size = 0
  for await (const chunk of req) {
    size += chunk.length
    if (size > MAX_BODY_BYTES) throw Object.assign(new Error('請求體過大'), { code: 'too_large' })
    chunks.push(chunk)
  }
  if (size === 0) return {}
  let parsed
  try {
    parsed = JSON.parse(Buffer.concat(chunks).toString('utf8'))
  } catch {
    throw Object.assign(new Error('請求體不是合法 JSON'), { code: 'bad_json' })
  }
  if (parsed === null || typeof parsed !== 'object' || Array.isArray(parsed)) {
    throw Object.assign(new Error('請求體必須是 JSON 對象'), { code: 'bad_json' })
  }
  return parsed
}

/**
 * 術語表 / 句式庫共用的 CRUD 路由。
 * api = { read, add, update, remove, keys }，形狀與 lib/table.js 導出的函數一致。
 */
async function handleEntryTable({ req, res, url, method, route, base, file, api }) {
  if (route === base) {
    if (method === 'GET') {
      const query = (url.searchParams.get('q') ?? '').trim().toLowerCase()
      const current = await api.read(file)
      const entries = query === ''
        ? current.entries
        : current.entries.filter((entry) => api.keys.some((key) => String(entry[key] ?? '').toLowerCase().includes(query)))
      return writeJson(res, 200, {
        ok: true,
        entries,
        total: current.entries.length,
        exists: current.exists,
        warning: current.warning,
        file,
      })
    }
    if (method === 'POST') {
      const body = await readJsonBody(req)
      const result = await api.add(file, body)
      if (result.ok !== true) return writeError(res, 400, result.code ?? 'invalid_entry', result.error)
      return writeJson(res, 200, { ok: true, entry: result.entry, total: result.entries.length })
    }
    return writeError(res, 405, 'method_not_allowed', 'GET or POST')
  }

  const match = new RegExp('^' + base + '/([A-Za-z0-9]+)$').exec(route)
  if (match === null) return writeError(res, 404, 'not_found', route)
  const id = match[1]
  if (method === 'PUT') {
    const body = await readJsonBody(req)
    const result = await api.update(file, id, body)
    if (result.ok !== true) {
      const status = result.code === 'not_found' ? 404 : 400
      return writeError(res, status, result.code ?? 'invalid_entry', result.error)
    }
    return writeJson(res, 200, { ok: true, entry: result.entry, total: result.entries.length })
  }
  if (method === 'DELETE') {
    const result = await api.remove(file, id)
    if (result.ok !== true) {
      const status = result.code === 'not_found' ? 404 : 400
      return writeError(res, status, result.code ?? 'delete_failed', result.error)
    }
    return writeJson(res, 200, { ok: true, total: result.entries.length })
  }
  return writeError(res, 405, 'method_not_allowed', 'PUT or DELETE')
}

/** 讀原始字節體（音頻分片用），超過上限直接拒絕。 */
async function readRawBody(req, maxBytes, label = '音頻分片') {
  const chunks = []
  let size = 0
  for await (const chunk of req) {
    size += chunk.length
    if (size > maxBytes) throw Object.assign(new Error(label + '過大'), { code: 'too_large' })
    chunks.push(chunk)
  }
  return Buffer.concat(chunks)
}


/** 路徑存在性探測：缺文件是"卡片自己報錯"的事，不拋。 */
async function probePath(path) {
  if (typeof path !== 'string' || path === '') return { path: path ?? '', status: 'unset' }
  try {
    const info = await stat(path)
    return {
      path,
      status: 'ok',
      kind: info.isDirectory() ? 'directory' : 'file',
      size: info.isFile() ? info.size : undefined,
      mtimeMs: Math.round(info.mtimeMs),
    }
  } catch (error) {
    const code = error !== null && typeof error === 'object' ? error.code : undefined
    if (code === 'ENOENT') return { path, status: 'missing' }
    if (code === 'EPERM' || code === 'EACCES') return { path, status: 'denied' }
    return { path, status: 'error', detail: describe(error) }
  }
}

export function apply(ctx, config) {
  let settings = resolveConfig(config, loadUserConfigSync())
  let vault = createVaultStore({
    vaultRoot: settings.vaultRoot,
    sopDir: settings.sopDir,
    backupDir: join(settings.vaultRoot, settings.workbenchDir, '.backups'),
  })
  // 筆記用同一套 store，只是換一個根目錄：寫入備份、sha1 防覆蓋、路徑圍欄全部沿用。
  let notes = createVaultStore({
    vaultRoot: settings.vaultRoot,
    sopDir: settings.notesDir,
    backupDir: join(settings.vaultRoot, settings.workbenchDir, '.backups'),
  })
  // 書庫不跟 vault 綁：小說副本留在本機資料目錄，不進 Obsidian、不進 OneDrive。
  let books = createBookStore({ root: settings.booksDir, stateFile: join(settings.dataDir, 'reader.json') })

  /** 給界面用的配置狀態。 */
  function configStatus() {
    return {
      configured: settings.vaultRoot !== '',
      vaultRoot: settings.vaultRoot,
      sopDir: settings.sopDir,
      notesDir: settings.notesDir,
      workbenchDir: settings.workbenchDir,
      booksDir: settings.booksDir,
      dataDir: settings.dataDir,
      configFile: USER_CONFIG_FILE,
    }
  }

  /** 保存配置後立即重建依賴路徑的部件，用戶不用重啟。 */
  function rebuild() {
    settings = resolveConfig(config, loadUserConfigSync())
    vault = createVaultStore({
      vaultRoot: settings.vaultRoot,
      sopDir: settings.sopDir,
      backupDir: join(settings.vaultRoot, settings.workbenchDir, '.backups'),
    })
    notes = createVaultStore({
      vaultRoot: settings.vaultRoot,
      sopDir: settings.notesDir,
      backupDir: join(settings.vaultRoot, settings.workbenchDir, '.backups'),
    })
    books = createBookStore({ root: settings.booksDir, stateFile: join(settings.dataDir, 'reader.json') })
  }
  /** 用量角標：DeepSeek 餘額（Host 側緩存 5 分鐘）。 */
  const usageReader = createUsageReader()

  async function sopListing(query) {
    const found = await vault.discover()
    const matches = query === '' ? [] : await vault.search(query)
    const tree = query === '' ? await vault.tree() : null
    return {
      ok: true,
      source: found.source,
      tree,
      vaultRoot: settings.vaultRoot,
      vaultName: settings.vaultRoot.split('/').filter(Boolean).pop() ?? '',
      sopDir: settings.sopDir,
      notes: found.notes,
      matches,
      stats: {
        count: found.notes.length,
        chars: found.notes.reduce((total, note) => total + note.chars, 0),
        lastTouched: found.notes.reduce((latest, note) => Math.max(latest, note.mtimeMs), 0),
        source: found.source,
      },
    }
  }

  /** 筆記清單：每日頁與隨手記混在一起，按最近改動排前面。 */
  async function notesListing() {
    const found = await notes.discover()
    const list = found.notes
      .slice()
      .sort((left, right) => right.mtimeMs - left.mtimeMs)
      .map((note) => ({
        path: note.path,
        title: note.title,
        group: note.group,
        mtimeMs: note.mtimeMs,
        chars: note.chars,
      }))
    return {
      ok: true,
      notes: list,
      tree: await notes.tree(),
      notesDir: settings.notesDir,
      missingDir: found.missingDir,
      stats: { count: list.length },
    }
  }

  /** 今日頁：不存在就用模板建一份；存在就原樣返回，不覆蓋。 */
  async function ensureDaily(dateKey) {
    const key = /^\d{4}-\d{2}-\d{2}$/.test(String(dateKey ?? '')) ? String(dateKey) : todayKey()
    const path = settings.notesDir.replace(/^\/+|\/+$/g, '') + '/' + key + '.md'
    try {
      return { ok: true, created: false, note: await notes.readNote(path) }
    } catch (error) {
      const code = error !== null && typeof error === 'object' ? error.code : undefined
      if (code !== 'not_found') throw error
    }
    await notes.createNote(path, dailyTemplate(key))
    return { ok: true, created: true, note: await notes.readNote(path) }
  }

  /** 勾選／取消：先讀、改那一行、帶 sha1 寫回，衝突就讓界面重載。 */
  async function toggleNoteTask(body) {
    const path = typeof body.path === 'string' ? body.path : ''
    const note = await notes.readNote(path)
    if (typeof body.expectedSha1 === 'string' && body.expectedSha1 !== '' && note.sha1 !== body.expectedSha1) {
      const error = new Error('文件在別處被改過了（多半是 Obsidian 裡剛保存），已拒絕寫入')
      error.code = 'conflict'
      throw error
    }
    const result = toggleTaskLine(note.text, body.line, body.checked === true)
    if (result.changed !== true) return { ok: true, changed: false, note }
    await notes.writeNote(path, result.text, { expectedSha1: note.sha1 })
    return { ok: true, changed: true, note: await notes.readNote(path) }
  }

  /** 快速追加一行到指定章節（預設「待辦」）。 */
  async function appendNoteLine(body) {
    const path = typeof body.path === 'string' ? body.path : ''
    const note = await notes.readNote(path)
    const bullet = bulletLine(body.text, { task: body.task !== false })
    const result = appendToSection(note.text, bullet, body.section)
    await notes.writeNote(path, result.text, { expectedSha1: note.sha1 })
    return { ok: true, insertedAt: result.insertedAt, note: await notes.readNote(path) }
  }

  /** 全局搜索：筆記正文 + 術語表，混排並標註來源。 */
  async function globalSearch(rawQuery) {
    const query = String(rawQuery ?? '').trim()
    if (query === '') return { ok: true, query: '', hits: [], counts: { sop: 0, glossary: 0 } }
    const lower = query.toLowerCase()
    const hits = []
    const counts = { sop: 0, glossary: 0 }

    for (const hit of await vault.search(query, { limit: 40 })) {
      hits.push({ source: 'sop', path: hit.path, title: hit.title, group: hit.group, line: hit.line, snippet: hit.snippet })
      counts.sop += 1
    }

    const glossary = await readGlossary(settings.glossaryFile)
    for (const entry of glossary.entries) {
      if (![entry.zh, entry.en, entry.field, entry.note].some((cell) => String(cell).toLowerCase().includes(lower))) continue
      hits.push({
        source: 'glossary',
        id: entry.id,
        title: entry.zh !== '' ? entry.zh : entry.en,
        detail: [entry.en, entry.field, entry.note].filter((part) => part !== '').join(' · '),
      })
      counts.glossary += 1
    }



    return { ok: true, query, hits, counts }
  }

  /** 卡片摘要：每個 kind 一個，異常只寫進該卡片的 error。 */
  async function cardSummary(card) {
    switch (card.kind) {
      case 'sop': {
        const found = await vault.discover()
        return {
          status: 'ready',
          stats: {
            count: found.notes.length,
            chars: found.notes.reduce((total, note) => total + note.chars, 0),
            source: found.source,
            lastTouched: found.notes.reduce((latest, note) => Math.max(latest, note.mtimeMs), 0),
          },
          warning: found.source === 'spotlight' ? '目錄枚舉被系統擋住，筆記列表走 Spotlight' : undefined,
        }
      }
      case 'notes': {
        const found = await notes.discover()
        return {
          status: 'ready',
          stats: { count: found.notes.length, lastTouched: found.notes.reduce((latest, note) => Math.max(latest, note.mtimeMs), 0) },
          warning: found.missingDir !== undefined ? '筆記目錄還沒建立：' + found.missingDir : undefined,
        }
      }
      case 'glossary': {
        const current = await readGlossary(settings.glossaryFile)
        return {
          status: 'ready',
          stats: { count: current.entries.length, exists: current.exists },
          warning: current.warning,
        }
      }
      case 'reimburse': {
        const probe = await probePath(settings.reimbursementTemplate)
        return { status: probe.status === 'ok' ? 'ready' : 'idle', template: probe }
      }
      case 'prompt': {
        const prompts = await readPrompts(settings.promptsFile)
        const promptId = card.promptId ?? card.id
        const prompt = prompts.prompts[promptId]
        return prompt === undefined
          ? { status: 'error', error: { code: 'missing_prompt', message: 'prompts.json 裡沒有 ' + promptId } }
          : { status: 'ready', prompt: { promptId, title: prompt.title } }
      }
      case 'reader': {
        // 書庫清單：只報本數，正文與章節由界面按需拉。
        const shelf = await books.list()
        return {
          status: 'ready',
          stats: { books: shelf.length, chars: shelf.reduce((total, book) => total + (Number(book.chars) || 0), 0) },
          warning: shelf.length === 0 ? '書庫還是空的，切到 Reading 分頁匯入一本 txt' : undefined,
        }
      }
      default:
        // 搜索 / 查找 / 提示詞這幾類由界面自己渲染，服務端沒有可彙總的東西
        if (['search', 'find', 'prompt'].includes(card.kind)) return { status: 'ready' }
        return { status: 'unsupported', hint: '暫不支持這個卡片類型：' + card.kind }
    }
  }

  async function buildOverview() {
    const cardsResult = await readCards(settings.cardsFile)
    const warnings = []
    if (cardsResult.warning !== undefined) warnings.push(cardsResult.warning)
    const cards = []
    for (const card of cardsResult.cards) {
      try {
        cards.push({ ...card, ...(await cardSummary(card)) })
      } catch (error) {
        cards.push({ ...card, status: 'error', error: { code: 'card_failed', message: describe(error) } })
      }
    }

    const vaultName = settings.vaultRoot.split('/').filter(Boolean).pop() ?? ''
    return {
      ok: true,
      version: '0.3.0',
      generatedAt: new Date().toISOString(),
      source: cardsResult.source,
      warnings,
      vault: { root: settings.vaultRoot, sopDir: settings.sopDir, notesDir: settings.notesDir, workbenchDir: settings.workbenchDir, name: vaultName },
      dataDir: settings.dataDir,
      cards,
    }
  }

  const handler = async (req, res) => {
    if (!isLoopbackRequest(req)) {
      writeError(res, 403, 'forbidden', 'loopback-only')
      return
    }
    let url
    try {
      url = new URL(req.url ?? '/', 'http://127.0.0.1')
    } catch {
      writeError(res, 400, 'bad_request', 'invalid url')
      return
    }
    const route = url.pathname.slice(API_PREFIX.length) || '/'
    const method = req.method ?? 'GET'

    try {
      /* ---------------------------------------------------------- 首次配置 */
      if (route === '/config') {
        if (method === 'GET') return writeJson(res, 200, { ok: true, ...configStatus() })
        if (method === 'PUT') {
          const body = await readJsonBody(req)
          const vaultRoot = typeof body.vaultRoot === 'string' ? body.vaultRoot.trim() : ''
          if (vaultRoot === '') return writeError(res, 400, 'bad_request', '請填寫筆記文件夾的絕對路徑')
          // 絕對路徑的三種寫法：POSIX（/…）、Windows 盤符（D:\… 或 D:/…）、Windows UNC（\\服務器\共享）
          const isAbsolute = vaultRoot.startsWith('/') || /^[A-Za-z]:[\\/]/.test(vaultRoot) || vaultRoot.startsWith('\\\\')
          if (!isAbsolute) return writeError(res, 400, 'bad_request', '請填寫絕對路徑：macOS 以 / 開頭，Windows 形如 D:\\文件夾')
          const next = {
            vaultRoot,
            sopDir: typeof body.sopDir === 'string' && body.sopDir.trim() !== '' ? body.sopDir.trim() : 'SOP',
            notesDir: typeof body.notesDir === 'string' && body.notesDir.trim() !== '' ? body.notesDir.trim() : '工作台/筆記',
            workbenchDir: typeof body.workbenchDir === 'string' && body.workbenchDir.trim() !== '' ? body.workbenchDir.trim() : 'Workbench',
            dataDir: typeof body.dataDir === 'string' && body.dataDir.trim() !== '' ? body.dataDir.trim() : '',
          }
          await mkdir(join(homedir(), '.dsh-workbench'), { recursive: true })
          // 把該有的目錄先建出來：用戶不需要自己去 Finder 裡新建
          for (const dir of [next.sopDir, next.notesDir, next.workbenchDir]) {
            try {
              await mkdir(join(vaultRoot, dir), { recursive: true })
            } catch {
              // 建不了（權限）不影響保存，界面會提示讀不到
            }
          }
          await writeFile(USER_CONFIG_FILE, JSON.stringify(next, null, 2) + '\n', 'utf8')
          rebuild()
          return writeJson(res, 200, { ok: true, ...configStatus() })
        }
        return writeError(res, 405, 'method_not_allowed', 'GET or PUT')
      }

      // 沒配 vault 之前，除了 /config 之外一律拒絕，避免滿屏報錯
      if (settings.vaultRoot === '') return writeError(res, 409, 'not_configured', '還沒有配置 Obsidian 庫路徑')

      /* ---------------------------------------------------------- 只讀 */
      if (route === '/overview') {
        if (method !== 'GET') return writeError(res, 405, 'method_not_allowed', 'GET only')
        return writeJson(res, 200, await buildOverview())
      }
      if (route === '/cards') {
        if (method !== 'GET') return writeError(res, 405, 'method_not_allowed', 'GET only')
        return writeJson(res, 200, { ok: true, ...(await readCards(settings.cardsFile)) })
      }
      if (route === '/prompts') {
        if (method !== 'GET') return writeError(res, 405, 'method_not_allowed', 'GET only')
        return writeJson(res, 200, { ok: true, ...(await readPrompts(settings.promptsFile)) })
      }
      if (route === '/open-obsidian') {
        if (method !== 'POST') return writeError(res, 405, 'method_not_allowed', 'POST only')
        const body = await readJsonBody(req)
        if (typeof body.path !== 'string' || body.path === '') return writeError(res, 400, 'bad_request', '需要 path')
        const uri = vault.uriFor(body.path)
        await new Promise((resolve, reject) => {
          execFile(settings.openCommand, [uri], { timeout: 5000 }, (error) => {
            if (error !== null) reject(Object.assign(new Error('喚起 Obsidian 失敗：' + describe(error)), { code: 'open_failed' }))
            else resolve()
          })
        })
        return writeJson(res, 200, { ok: true, uri })
      }

      /* ------------------------------------------------------------- SOP */
      if (route === '/sop') {
        if (method !== 'GET') return writeError(res, 405, 'method_not_allowed', 'GET only')
        const notePath = url.searchParams.get('note')
        if (notePath !== null && notePath !== '') {
          return writeJson(res, 200, { ok: true, note: await vault.readNote(notePath) })
        }
        return writeJson(res, 200, await sopListing((url.searchParams.get('q') ?? '').trim()))
      }
      if (route === '/search') {
        if (method !== 'GET') return writeError(res, 405, 'method_not_allowed', 'GET only')
        return writeJson(res, 200, await globalSearch(url.searchParams.get('q') ?? ''))
      }
      if (route === '/sop/refresh') {
        if (method !== 'POST') return writeError(res, 405, 'method_not_allowed', 'POST only')
        vault.invalidate()
        return writeJson(res, 200, await sopListing((url.searchParams.get('q') ?? '').trim()))
      }
      if (route === '/sop/note') {
        if (method === 'PUT') {
          const body = await readJsonBody(req)
          if (typeof body.path !== 'string' || typeof body.text !== 'string') {
            return writeError(res, 400, 'bad_request', '需要 path 與 text')
          }
          return writeJson(res, 200, { ok: true, note: await vault.writeNote(body.path, body.text, { expectedSha1: body.expectedSha1 }) })
        }
        if (method === 'POST') {
          const body = await readJsonBody(req)
          if (typeof body.path !== 'string' || typeof body.text !== 'string') {
            return writeError(res, 400, 'bad_request', '需要 path 與 text')
          }
          return writeJson(res, 200, { ok: true, note: await vault.createNote(body.path, body.text) })
        }
        return writeError(res, 405, 'method_not_allowed', 'PUT or POST')
      }

      /* ------------------------------------------------------------ 筆記 */
      if (route === '/notes') {
        if (method !== 'GET') return writeError(res, 405, 'method_not_allowed', 'GET only')
        return writeJson(res, 200, await notesListing())
      }
      if (route === '/notes/note') {
        if (method === 'GET') {
          const notePath = url.searchParams.get('path') ?? ''
          return writeJson(res, 200, { ok: true, note: await notes.readNote(notePath) })
        }
        if (method === 'PUT') {
          const body = await readJsonBody(req)
          if (typeof body.path !== 'string' || typeof body.text !== 'string') {
            return writeError(res, 400, 'bad_request', '需要 path 與 text')
          }
          return writeJson(res, 200, { ok: true, note: await notes.writeNote(body.path, body.text, { expectedSha1: body.expectedSha1 }) })
        }
        if (method === 'POST') {
          const body = await readJsonBody(req)
          if (typeof body.path !== 'string' || typeof body.text !== 'string') {
            return writeError(res, 400, 'bad_request', '需要 path 與 text')
          }
          return writeJson(res, 200, { ok: true, note: await notes.createNote(body.path, body.text) })
        }
        return writeError(res, 405, 'method_not_allowed', 'GET, PUT or POST')
      }
      if (route === '/notes/toggle') {
        if (method !== 'POST') return writeError(res, 405, 'method_not_allowed', 'POST only')
        return writeJson(res, 200, await toggleNoteTask(await readJsonBody(req)))
      }
      if (route === '/notes/append') {
        if (method !== 'POST') return writeError(res, 405, 'method_not_allowed', 'POST only')
        return writeJson(res, 200, await appendNoteLine(await readJsonBody(req)))
      }
      if (route === '/notes/daily') {
        if (method !== 'POST') return writeError(res, 405, 'method_not_allowed', 'POST only')
        const body = await readJsonBody(req)
        return writeJson(res, 200, await ensureDaily(body.date))
      }

      if (route === '/client-log') {
        if (method !== 'POST') return writeError(res, 405, 'method_not_allowed', 'POST only')
        const body = await readJsonBody(req)
        const line = [
          new Date().toISOString(),
          String(body.where ?? 'client'),
          String(body.message ?? '').slice(0, 800),
          String(body.stack ?? '').slice(0, 2000),
        ].join(' | ')
        try {
          await appendFile(join(settings.dataDir, 'client-errors.log'), line + '\n', 'utf8')
        } catch {
          // 日誌寫不進去不影響客戶端
        }
        return writeJson(res, 200, { ok: true })
      }

      if (route === '/usage') {
        if (method !== 'GET') return writeError(res, 405, 'method_not_allowed', 'GET only')
        const force = url.searchParams.get('refresh') === '1'
        return writeJson(res, 200, { ok: true, ...(await usageReader.get(force)) })
      }

      /* -------------------------------------------------- 術語表 / 句式庫 */
      const entryTables = {
        '/glossary': {
          file: settings.glossaryFile,
          api: { read: readGlossary, add: addGlossary, update: updateGlossary, remove: deleteGlossary, keys: ['zh', 'en', 'field', 'tag', 'note'] },
        },
      }
      for (const [base, config] of Object.entries(entryTables)) {
        if (route === base || route.startsWith(base + '/')) {
          await handleEntryTable({ req, res, url, method, route, base, file: config.file, api: config.api })
          return
        }
      }

      /* ------------------------------------------------------------ 書庫 */
      if (route === '/books') {
        if (method !== 'GET') return writeError(res, 405, 'method_not_allowed', 'GET only')
        return writeJson(res, 200, { ok: true, books: await books.list(), root: books.root })
      }
      // 匯入：body 是原始位元組，檔名與（可選）編碼走 query，避免把 7MB 塞進 JSON。
      if (route === '/books/import') {
        if (method !== 'POST') return writeError(res, 405, 'method_not_allowed', 'POST only')
        const name = (url.searchParams.get('name') ?? '').trim()
        if (name === '') return writeError(res, 400, 'bad_request', '需要 name（原始檔名）')
        const encoding = (url.searchParams.get('encoding') ?? '').trim().toLowerCase()
        const bytes = await readRawBody(req, MAX_BOOK_BYTES, '檔案')
        const imported = await books.importBook({ name, bytes, encoding })
        if (imported.ok !== true) {
          const status = imported.code === 'encoding_unknown' ? 415 : 400
          return writeError(res, status, imported.code ?? 'import_failed', imported.message)
        }
        return writeJson(res, 200, { ok: true, book: imported.book })
      }
      const bookMatch = /^\/books\/([A-Za-z0-9_-]{1,64})(?:\/(chapters|chapter|progress|bookmarks)(?:\/([A-Za-z0-9_-]{1,64}))?)?$/.exec(route)
      if (bookMatch !== null) {
        const bookId = bookMatch[1]
        const action = bookMatch[2] ?? null
        const extra = bookMatch[3] ?? null
        if (action === null) {
          if (method === 'GET') {
            const found = await books.get(bookId)
            if (found.ok !== true) return writeError(res, 404, found.code ?? 'not_found', found.message)
            return writeJson(res, 200, found)
          }
          if (method === 'DELETE') {
            const removed = await books.remove(bookId)
            if (removed.ok !== true) return writeError(res, 404, removed.code ?? 'delete_failed', removed.message)
            return writeJson(res, 200, { ok: true })
          }
          return writeError(res, 405, 'method_not_allowed', 'GET or DELETE')
        }
        if (action === 'chapter') {
          if (method !== 'GET') return writeError(res, 405, 'method_not_allowed', 'GET only')
          const found = await books.chapter(bookId, url.searchParams.get('i') ?? '0')
          if (found.ok !== true) return writeError(res, 404, found.code ?? 'read_failed', found.message)
          return writeJson(res, 200, found)
        }
        // 批次取章：連續閱讀用；單章 API 行為不變，兩者並存。
        if (action === 'chapters') {
          if (method !== 'GET') return writeError(res, 405, 'method_not_allowed', 'GET only')
          const found = await books.chaptersRange(bookId, url.searchParams.get('from') ?? '0', url.searchParams.get('count') ?? '1')
          if (found.ok !== true) return writeError(res, 404, found.code ?? 'read_failed', found.message)
          return writeJson(res, 200, found)
        }
        if (action === 'progress') {
          if (method !== 'PUT') return writeError(res, 405, 'method_not_allowed', 'PUT only')
          const saved = await books.saveProgress(bookId, await readJsonBody(req))
          if (saved.ok !== true) return writeError(res, 404, saved.code ?? 'not_found', saved.message)
          return writeJson(res, 200, saved)
        }
        // bookmarks：POST 新增；DELETE /bookmarks/:bid 刪除
        if (method === 'POST' && extra === null) {
          const added = await books.addBookmark(bookId, await readJsonBody(req))
          if (added.ok !== true) return writeError(res, 404, added.code ?? 'not_found', added.message)
          return writeJson(res, 200, added)
        }
        if (method === 'DELETE' && extra !== null) {
          const removed = await books.removeBookmark(bookId, extra)
          if (removed.ok !== true) return writeError(res, 404, removed.code ?? 'not_found', removed.message)
          return writeJson(res, 200, removed)
        }
        return writeError(res, 405, 'method_not_allowed', 'POST or DELETE')
      }
      if (route === '/reader/settings') {
        if (method === 'GET') return writeJson(res, 200, await books.readSettings())
        if (method === 'PUT') return writeJson(res, 200, await books.saveSettings(await readJsonBody(req)))
        return writeError(res, 405, 'method_not_allowed', 'GET or PUT')
      }


      return writeError(res, 404, 'not_found', 'unknown route: ' + route)
    } catch (error) {
      const code = error !== null && typeof error === 'object' && typeof error.code === 'string' ? error.code : 'internal_error'
      let status = 500
      if (code === 'bad_json' || code === 'too_large' || code === 'bad_path' || code === 'bad_request' || code === 'bad_id') status = 400
      if (code === 'not_found') status = 404
      if (code === 'conflict' || code === 'exists') status = 409
      // 頂層兜底：絕不讓異常落到 webserver 的空體 400（客戶端會報"響應不是合法 JSON"並丟掉真因）。
      writeError(res, status, code, describe(error))
    }
  }

  ctx.effect(() => ctx.webServer.register({ kind: 'prefix', path: API_PREFIX, handler }))
  ctx.logger?.info?.('dsh-workbench: routes mounted at %s', API_PREFIX)
}
