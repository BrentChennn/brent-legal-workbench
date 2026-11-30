/**
 * 書庫：本機 txt 小說的匯入、編碼偵測、章節切分、單章讀取、進度與書籤。
 *
 * 位置紀律：
 *   · 書庫在 dataDir/books/<bookId>/（預設 ~/.dsh-workbench/books），不進 Obsidian vault、不進 OneDrive；
 *   · 匯入是「複製」：原檔一個位元組都不動，書庫裡放正規化後的 UTF-8 副本；
 *   · 進度與書籤放 dataDir/reader.json，寫盤走「臨時檔 + rename」，不會留半截檔案。
 *
 * 每本書一個目錄：
 *   content.txt     正規化後（去 BOM、\r\n→\n）的 UTF-8 正文
 *   meta.json       { id, title, sourceName, encoding, size, chars, chapters, addedAt }
 *   chapters.json   [{ title, start, end }]；start/end 是字元位移，key 一律用陣列索引
 *
 * 章節 key 用陣列索引而不是章號：「第二章（上）」與「第二章（中）」章號相同，用章號當 key 會撞。
 */
import { readFile, readdir, rename, rm, stat, writeFile, mkdir } from 'node:fs/promises'
import { dirname, join, resolve, sep } from 'node:path'

const ID_PATTERN = /^[A-Za-z0-9_-]{1,64}$/
const MAX_TITLE_CHARS = 40
const MAX_STATE_BYTES = 8 * 1024 * 1024
/** 批次取章一次最多幾章：連續閱讀一次補 2 章，上限留給手動探測。 */
const MAX_CHAPTER_BATCH = 12

/** 常用漢字：只用來給「非 UTF-8」的候選編碼打分，不影響解碼本身。 */
const COMMON_HAN =
  '的一是不了在人有我他這個們中來上大為和國地到以說時就要出會可也你對生能而子那得於著下自之年過發後作裡用道行所然家種事成方多經麼去法學如都同現當沒動面起看定天分還進好小部其些主樣理心她本前開但因只從想實日軍者意無力它與長把機十民第公此已工使情明性知全三又關點正業外將兩高間由問很最重並物手應戰向頭文體政美相見被利什二等產或新己制身果加西斯月話合回特代內信表化老給世位次度門任常先海通教兒原東聲提立及比員解水名真論處走義各入幾口認條平系氣題活更別打女變四神總何電數安少報才結反受目太量再感建務做接必場件計管期市直德資命山金指克許統區保至隊形社便空決治展馬科司五基眼書非則聽白卻界達光放強即像難且權思王象完設式色路記南品住告類求據程北邊死張該交規萬取拉格望覺術領共確傳師觀清今切院讓識候帶導爭運笑飛風步改收根造言聯持組每濟車親極林服快辦議往元英士證近失轉夫令準布始怎呢存未遠叫台單影具羅字愛擊流備兵連調深商算質團集百需價花黨華城石級整府離況亞請技際約示復病息究線似官火斷精滿支視消越器容照須九增研寫稱企八功嗎包片史委乎查輕早曾除農找裝廣顯吧阿李標談吃圖念六引歷首醫局突專費號盡另周較注語僅考落青隨選列武紅響雖推勢參希古眾構房半節土投某案黑維革劃敵致陳律足態護七興派孩驗責營星夠章音跟志底站嚴巴例防族供效續施留講型料終答緊黃絕奇察母京段依批群項故按河米圍江織害鬥雙境客紀採舉殺攻父蘇密低朝友訴止細願千值仍男錢破網熱助倒育屬坐帝限船臉職速刻樂否剛威毛狀率甚獨球般普怕彈校苦創假久錯承印晚蘭試股拿腦預誰益陽若哪微尼繼送急血驚傷素藥適波夜省初喜衛源食險待述陸習置居勞財環排福納歡雷警獲模充負雲停木游龍樹疑層冷洲沖射略範竟句室異激漢村哈策演簡卡罪判擔州靜退既衣您宗積餘痛檢差富靈協角占配征修皮揮勝降階審沉堅善媽劉讀超免壓'
const COMMON_SET = new Set(COMMON_HAN)

/** 章節標題的三組樣式；一律要求「整行都符合」且行長度受限，避免把正文裡的「第一章」切開。 */
const CHAPTER_PATTERNS = [
  /^第\s*[0-9０-９〇零一二三四五六七八九十百千兩两萬万]{1,12}\s*[章回節节卷集部篇](?:[（(][上中下][）)])?(?:[\s:：、.．\-—·].*)?$/,
  /^(?:楔子|引子|序章|序言|序|前言|後記|后记|尾聲|尾声|終章|终章|番外(?:篇)?)(?:[\s:：、.．\-—·].*)?$/,
  /^(?:Chapter|CHAPTER|chapter)\s+(?:[0-9]{1,4}|[IVXLCDM]{1,10}|[A-Za-z]{2,12})(?:[\s:：、.．\-—.].*)?$/,
]

function describe(error) {
  return error instanceof Error ? error.message : String(error)
}

function codeOf(error) {
  return error !== null && typeof error === 'object' ? error.code : undefined
}

/** 原子寫：先寫同目錄臨時檔，再 rename 覆蓋（rename 在 Windows 同磁碟是原子的）。 */
async function writeFileAtomic(file, data) {
  await mkdir(dirname(file), { recursive: true })
  const temp = file + '.tmp-' + process.pid
  try {
    await writeFile(temp, data)
    await rename(temp, file)
  } catch (error) {
    try {
      await rm(temp, { force: true })
    } catch {
      // 臨時檔可能根本沒建立成功。
    }
    throw error
  }
}

/* ------------------------------------------------------------------ 解碼 */

/**
 * 用指定編碼嚴格解一次；解不開回 null（不會回半截亂碼）。
 * fatal:true 是關鍵：整檔驗證，不是只取樣前段，避免切斷多位元組字元誤判。
 */
function decodeWith(bytes, encoding) {
  try {
    return new TextDecoder(encoding, { fatal: true }).decode(bytes)
  } catch {
    return null
  }
}

/** 常用字命中率打分：GB18030 幾乎不會解失敗，所以不能只看「有沒有解成功」。 */
function scoreText(text) {
  const sample = text.length > 300000 ? text.slice(0, 300000) : text
  if (sample === '') return 0
  let common = 0
  let han = 0
  let bad = 0
  let ascii = 0
  for (const ch of sample) {
    const code = ch.codePointAt(0)
    if (code < 0x80) {
      ascii += 1
      continue
    }
    if (code === 0xfffd) {
      bad += 1
      continue
    }
    if (code >= 0x4e00 && code <= 0x9fff) {
      han += 1
      if (COMMON_SET.has(ch)) common += 1
      continue
    }
    if (code >= 0xe000 && code <= 0xf8ff) {
      bad += 1
      continue
    }
    // 中文標點、全形字元不計分也不算錯
    if (code >= 0x3000 && code <= 0x303f) continue
    if (code >= 0xff00 && code <= 0xffef) continue
  }
  const total = ascii + han + bad + 1
  return (common * 4 + han) / total - (bad / total) * 30
}

/**
 * 判斷編碼並解碼。
 * 順序：使用者指定 → BOM → 整檔 UTF-8 → GB18030 / Big5（用常用字命中率挑）。
 * @param {Buffer} bytes
 * @param {string} [forced] 使用者手動指定（utf-8 / gb18030 / big5 / utf-16le）
 * @returns {{ok:true,text:string,encoding:string}|{ok:false,code:string,message:string}}
 */
export function decodeText(bytes, forced) {
  if (typeof forced === 'string' && forced !== '') {
    const text = decodeWith(bytes, forced)
    if (text === null) {
      return { ok: false, code: 'decode_failed', message: '用 ' + forced + ' 解不開這個檔案，換一個編碼再試' }
    }
    return { ok: true, text, encoding: forced }
  }
  if (bytes.length >= 3 && bytes[0] === 0xef && bytes[1] === 0xbb && bytes[2] === 0xbf) {
    const text = decodeWith(bytes, 'utf-8')
    if (text !== null) return { ok: true, text, encoding: 'utf-8' }
  }
  if (bytes.length >= 2 && bytes[0] === 0xff && bytes[1] === 0xfe) {
    const text = decodeWith(bytes, 'utf-16le')
    if (text !== null) return { ok: true, text, encoding: 'utf-16le' }
  }
  if (bytes.length >= 2 && bytes[0] === 0xfe && bytes[1] === 0xff) {
    const text = decodeWith(bytes, 'utf-16be')
    if (text !== null) return { ok: true, text, encoding: 'utf-16be' }
  }
  const utf8 = decodeWith(bytes, 'utf-8')
  if (utf8 !== null) return { ok: true, text: utf8, encoding: 'utf-8' }

  const candidates = []
  for (const encoding of ['gb18030', 'big5']) {
    const text = decodeWith(bytes, encoding)
    if (text !== null) candidates.push({ encoding, text, score: scoreText(text) })
  }
  if (candidates.length === 0) {
    return { ok: false, code: 'encoding_unknown', message: '認不出這個檔案的編碼，請手動指定 UTF-8 / GB18030 / Big5' }
  }
  candidates.sort((left, right) => right.score - left.score)
  return { ok: true, text: candidates[0].text, encoding: candidates[0].encoding }
}

/** 正規化：去 BOM、統一換行、連續空行收斂到兩行、去控制字元（保留 \n \t）。 */
export function normalizeText(text) {
  return String(text)
    .replace(/^\uFEFF/, '')
    .replace(/\r\n?/g, '\n')
    .replace(/\n{3,}/g, '\n\n')
    .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F]/g, '')
}

/* ------------------------------------------------------------------ 章節 */

function isChapterTitle(line) {
  if (line.length > MAX_TITLE_CHARS) return false
  for (const pattern of CHAPTER_PATTERNS) {
    if (pattern.test(line)) return true
  }
  return false
}

/**
 * 切章節：回傳 [{ title, start, end }]，位移以「字元」計。
 * 切不出來就整本當一章（title 用「全文」）。
 */
export function splitChapters(text) {
  const chapters = []
  let offset = 0
  for (const line of text.split('\n')) {
    const trimmed = line.trim()
    if (trimmed !== '' && isChapterTitle(trimmed)) chapters.push({ title: trimmed, start: offset })
    offset += line.length + 1
  }
  if (chapters.length === 0) return [{ title: '全文', start: 0, end: text.length }]
  // 第一章之前的書名 / 作者 / 簡介併進第一章，不另開一段
  chapters[0].start = 0
  for (let index = 0; index < chapters.length; index += 1) {
    chapters[index].end = index + 1 < chapters.length ? chapters[index + 1].start : text.length
  }
  return chapters
}

function countChars(text) {
  return text.replace(/\s/g, '').length
}

/** 檔名轉書名：去掉副檔名、開頭的《、【，並在遇到 》】 時截斷（常見的「《書名》【網站】.txt」）。 */
function titleFromName(name) {
  const base = String(name ?? '').replace(/^.*[\\/]/, '').replace(/\.[^.]+$/, '').trim()
  const head = base.replace(/^[《【\[(（\s]+/, '')
  const cleaned = head.split(/[》】\]]/)[0].replace(/\s+/g, ' ').trim()
  if (cleaned !== '') return cleaned
  return base === '' ? '未命名' : base
}

function newId() {
  return 'b' + Date.now().toString(36) + Math.random().toString(36).slice(2, 8)
}

function emptyState() {
  return { settings: {}, progress: {}, bookmarks: {} }
}

/* ------------------------------------------------------------------ 書庫 */

/**
 * @param {object} options
 * @param {string} options.root       書庫根目錄（~/.dsh-workbench/books）
 * @param {string} options.stateFile  進度與書籤檔（~/.dsh-workbench/reader.json）
 */
export function createBookStore({ root, stateFile }) {
  const bookRoot = root
  const statePath = stateFile
  /** 單本快取：換章時不必重讀 7MB 檔案（只留最近一本）。 */
  let cache = { id: null, text: '' }

  /** 路徑白名單：id 必須符合字元集，且解析後仍在本書庫之下（擋 ../ 逃逸）。 */
  function dirOf(id) {
    if (typeof id !== 'string' || !ID_PATTERN.test(id)) return null
    const base = resolve(bookRoot)
    const target = resolve(bookRoot, id)
    if (target !== base && target.slice(0, base.length + 1) !== base + sep) return null
    return target
  }

  async function readState() {
    let text
    try {
      text = await readFile(statePath, 'utf8')
    } catch (error) {
      if (codeOf(error) === 'ENOENT') return emptyState()
      throw error
    }
    if (text.length > MAX_STATE_BYTES) return emptyState()
    let parsed
    try {
      parsed = JSON.parse(text)
    } catch {
      return emptyState()
    }
    if (parsed === null || typeof parsed !== 'object') return emptyState()
    const state = emptyState()
    if (parsed.settings !== null && typeof parsed.settings === 'object') state.settings = parsed.settings
    if (parsed.progress !== null && typeof parsed.progress === 'object') state.progress = parsed.progress
    if (parsed.bookmarks !== null && typeof parsed.bookmarks === 'object') state.bookmarks = parsed.bookmarks
    return state
  }

  async function writeState(state) {
    await writeFileAtomic(statePath, JSON.stringify(state, null, 2) + '\n')
  }

  async function readMeta(id) {
    const dir = dirOf(id)
    if (dir === null) return null
    try {
      const parsed = JSON.parse(await readFile(join(dir, 'meta.json'), 'utf8'))
      if (parsed === null || typeof parsed !== 'object' || typeof parsed.id !== 'string') return null
      return parsed
    } catch {
      return null
    }
  }

  async function contentOf(id) {
    if (cache.id === id) return cache.text
    const dir = dirOf(id)
    if (dir === null) throw Object.assign(new Error('書本 id 不合法'), { code: 'bad_id' })
    const text = await readFile(join(dir, 'content.txt'), 'utf8')
    cache = { id, text }
    return text
  }

  /** 讀章節索引；chapters.json 不在或壞掉就從正文重切一次並寫回。 */
  async function chaptersOf(id, meta) {
    const dir = dirOf(id)
    if (dir === null) return null
    try {
      const parsed = JSON.parse(await readFile(join(dir, 'chapters.json'), 'utf8'))
      if (Array.isArray(parsed) && parsed.length > 0) return parsed
    } catch {
      // 落到重切
    }
    const chapters = splitChapters(await contentOf(id))
    try {
      await writeFileAtomic(join(dir, 'chapters.json'), JSON.stringify(chapters))
    } catch {
      // 寫不回索引不影響這次閱讀，下次再重切。
    }
    return chapters
  }

  async function list() {
    let entries
    try {
      entries = await readdir(bookRoot, { withFileTypes: true })
    } catch (error) {
      if (codeOf(error) === 'ENOENT') return []
      throw error
    }
    const state = await readState()
    const books = []
    for (const entry of entries) {
      if (!entry.isDirectory() || !ID_PATTERN.test(entry.name)) continue
      const meta = await readMeta(entry.name)
      if (meta === null) continue
      books.push({ ...meta, progress: state.progress[meta.id] ?? null })
    }
    books.sort((left, right) => String(right.addedAt ?? '').localeCompare(String(left.addedAt ?? '')))
    return books
  }

  /**
   * 匯入：解碼 → 正規化 → 切章 → 落盤。原檔不動。
   * @param {{name:string, bytes:Buffer, encoding?:string}} input
   */
  async function importBook({ name, bytes, encoding }) {
    const decoded = decodeText(bytes, encoding)
    if (decoded.ok !== true) return decoded
    const text = normalizeText(decoded.text)
    if (text.trim() === '') return { ok: false, code: 'empty_file', message: '這個檔案沒有文字內容' }
    const chapters = splitChapters(text)
    const id = newId()
    const dir = dirOf(id)
    if (dir === null) return { ok: false, code: 'bad_id', message: '產生的書本 id 不合法' }
    const meta = {
      id,
      title: titleFromName(name),
      sourceName: String(name ?? ''),
      encoding: decoded.encoding,
      size: bytes.length,
      chars: countChars(text),
      chapters: chapters.length,
      addedAt: new Date().toISOString(),
    }
    try {
      await mkdir(dir, { recursive: true })
      await writeFileAtomic(join(dir, 'content.txt'), text)
      await writeFileAtomic(join(dir, 'chapters.json'), JSON.stringify(chapters))
      await writeFileAtomic(join(dir, 'meta.json'), JSON.stringify(meta, null, 2) + '\n')
    } catch (error) {
      try {
        await rm(dir, { recursive: true, force: true })
      } catch {
        // 清不乾淨也不該把匯入錯誤蓋掉。
      }
      return { ok: false, code: 'write_failed', message: '寫入書庫失敗：' + describe(error) }
    }
    cache = { id, text }
    return { ok: true, book: meta }
  }

  /** 單本資訊（含章節標題清單，不含正文）。 */
  async function get(id) {
    const meta = await readMeta(id)
    if (meta === null) return { ok: false, code: 'not_found', message: '找不到這本書' }
    const chapters = await chaptersOf(id, meta)
    const state = await readState()
    return {
      ok: true,
      book: meta,
      chapters: (chapters ?? []).map((chapter, index) => ({ index, title: chapter.title })),
      progress: state.progress[id] ?? null,
      bookmarks: Array.isArray(state.bookmarks[id]) ? state.bookmarks[id] : [],
    }
  }

  /** 單章正文：一次只回一章。 */
  /**
   * 批次讀章：連續閱讀一次補幾章，減少往返。
   * from 越界一律夾回 [0, total-1]；count 夾在 [1, MAX_CHAPTER_BATCH]；到尾端就自然截短。
   */
  async function chaptersRange(id, rawFrom, rawCount) {
    const meta = await readMeta(id)
    if (meta === null) return { ok: false, code: 'not_found', message: '找不到這本書' }
    const chapters = await chaptersOf(id, meta)
    if (chapters === null || chapters.length === 0) return { ok: false, code: 'no_chapters', message: '這本書切不出章節' }
    const total = chapters.length
    const fromWanted = Number.parseInt(rawFrom, 10)
    const countWanted = Number.parseInt(rawCount, 10)
    const from = Number.isFinite(fromWanted) ? Math.min(Math.max(fromWanted, 0), total - 1) : 0
    const count = Number.isFinite(countWanted) ? Math.min(Math.max(countWanted, 1), MAX_CHAPTER_BATCH) : 1
    const stop = Math.min(total, from + count)
    const text = await contentOf(id)
    const list = []
    for (let index = from; index < stop; index += 1) {
      const slice = chapters[index]
      list.push({ index, title: slice.title, text: text.slice(slice.start, slice.end), chars: slice.end - slice.start })
    }
    return { ok: true, from, count: list.length, total, chapters: list }
  }

  async function chapter(id, rawIndex) {
    const meta = await readMeta(id)
    if (meta === null) return { ok: false, code: 'not_found', message: '找不到這本書' }
    const chapters = await chaptersOf(id, meta)
    if (chapters === null || chapters.length === 0) return { ok: false, code: 'no_chapters', message: '這本書切不出章節' }
    const total = chapters.length
    const wanted = Number.parseInt(rawIndex, 10)
    const index = Number.isFinite(wanted) ? Math.min(Math.max(wanted, 0), total - 1) : 0
    const text = await contentOf(id)
    const slice = chapters[index]
    return {
      ok: true,
      index,
      total,
      title: slice.title,
      text: text.slice(slice.start, slice.end),
      chars: slice.end - slice.start,
    }
  }

  /** 刪除：書檔目錄與它的進度 / 書籤一起清掉。 */
  async function remove(id) {
    const dir = dirOf(id)
    if (dir === null) return { ok: false, code: 'bad_id', message: '書本 id 不合法' }
    try {
      await stat(dir)
    } catch {
      return { ok: false, code: 'not_found', message: '找不到這本書' }
    }
    await rm(dir, { recursive: true, force: true })
    const state = await readState()
    delete state.progress[id]
    delete state.bookmarks[id]
    await writeState(state)
    if (cache.id === id) cache = { id: null, text: '' }
    return { ok: true }
  }

  /** 進度：章節索引 + 章內比例（不存 scrollTop，字級變更後比例仍然有效）。 */
  async function saveProgress(id, body) {
    const meta = await readMeta(id)
    if (meta === null) return { ok: false, code: 'not_found', message: '找不到這本書' }
    const chapterIndex = Number(body?.chapter)
    const ratio = Number(body?.ratio)
    const state = await readState()
    state.progress[id] = {
      chapter: Number.isFinite(chapterIndex) ? Math.max(0, Math.round(chapterIndex)) : 0,
      ratio: Number.isFinite(ratio) ? Math.min(Math.max(ratio, 0), 1) : 0,
      updatedAt: new Date().toISOString(),
    }
    await writeState(state)
    return { ok: true, progress: state.progress[id] }
  }

  async function addBookmark(id, body) {
    const meta = await readMeta(id)
    if (meta === null) return { ok: false, code: 'not_found', message: '找不到這本書' }
    const state = await readState()
    const list = Array.isArray(state.bookmarks[id]) ? state.bookmarks[id] : []
    const chapterIndex = Number(body?.chapter)
    const ratio = Number(body?.ratio)
    const bookmark = {
      id: 'bm' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6),
      chapter: Number.isFinite(chapterIndex) ? Math.max(0, Math.round(chapterIndex)) : 0,
      ratio: Number.isFinite(ratio) ? Math.min(Math.max(ratio, 0), 1) : 0,
      snippet: String(body?.snippet ?? '').slice(0, 120),
      createdAt: new Date().toISOString(),
    }
    state.bookmarks[id] = [...list, bookmark]
    await writeState(state)
    return { ok: true, bookmark, bookmarks: state.bookmarks[id] }
  }

  async function removeBookmark(id, bookmarkId) {
    const state = await readState()
    const list = Array.isArray(state.bookmarks[id]) ? state.bookmarks[id] : []
    const next = list.filter((item) => item.id !== bookmarkId)
    if (next.length === list.length) return { ok: false, code: 'not_found', message: '找不到這條書籤' }
    state.bookmarks[id] = next
    await writeState(state)
    return { ok: true, bookmarks: next }
  }

  async function readSettings() {
    const state = await readState()
    return { ok: true, settings: state.settings }
  }

  async function saveSettings(patch) {
    const state = await readState()
    const next = { ...state.settings }
    const allowed = { fontSize: [14, 26], lineHeight: [1.4, 2.4] }
    for (const key of Object.keys(allowed)) {
      const value = Number(patch?.[key])
      if (!Number.isFinite(value)) continue
      next[key] = Math.min(Math.max(value, allowed[key][0]), allowed[key][1])
    }
    if (patch?.theme === 'light' || patch?.theme === 'sepia' || patch?.theme === 'dark') next.theme = patch.theme
    // 連續閱讀：預設開啟，只有明確給布林值才改。
    if (typeof patch?.continuous === 'boolean') next.continuous = patch.continuous
    state.settings = next
    await writeState(state)
    return { ok: true, settings: next }
  }

  return {
    root: bookRoot,
    statePath,
    list,
    importBook,
    get,
    chapter,
    chaptersRange,
    remove,
    saveProgress,
    addBookmark,
    removeBookmark,
    readSettings,
    saveSettings,
  }
}