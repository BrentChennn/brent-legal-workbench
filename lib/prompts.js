/**
 * prompts.json：prompt 模板庫。
 *
 * 約定：{"prompts": {"<id>": {"title": "...", "text": "..."}}}
 * 卡片（kind=prompt 或帶 promptId 的卡片）按 id 取模板；壞一條只丟那一條。
 */
import { readFile } from 'node:fs/promises'

/** 內置模板：prompts.json 缺失/損壞時的回退（與首次運行寫出的種子一致）。 */
export const BUILTIN_PROMPTS = {
    reimburse: {
    title: '報銷填表',
    text: '幫我按報銷模板填這張報銷單。\n項目：\n事由：\n金額與幣種：\n日期與票據：\n\n模板路徑：\n填完後把用到模板裡哪些字段列出來，便於核對。',
  },
  'glossary-all': {
    title: '整表插入',
    text: '以下是本項目的術語表，本輪翻譯嚴格沿用這些譯法，不要自行改詞：\n\n',
  },
  'dd-checklist': {
    title: '盡調清單',
    text: '幫我起草一份盡職調查清單。\n交易類型：\n目標公司 / 義務人：\n法域：\n\n按「主體資格 / 授權與決議 / 重大合同 / 擔保與抵質押 / 訴訟與處罰 / 合規」分組，每組給要點式清單，並標出需要向對方索取的原始文件。',
  },
}

function describe(error) {
  return error instanceof Error ? error.message : String(error)
}

export async function readPrompts(promptsFile) {
  let text
  try {
    text = await readFile(promptsFile, 'utf8')
  } catch (error) {
    const code = error !== null && typeof error === 'object' ? error.code : undefined
    if (code === 'ENOENT') {
      return { prompts: BUILTIN_PROMPTS, source: 'builtin' }
    }
    return { prompts: BUILTIN_PROMPTS, source: 'builtin', warning: 'prompts.json 讀取失敗，已用內置模板：' + describe(error) }
  }
  let parsed
  try {
    parsed = JSON.parse(text)
  } catch {
    return { prompts: BUILTIN_PROMPTS, source: 'builtin', warning: 'prompts.json 不是合法 JSON，已用內置模板' }
  }
  const raw = parsed !== null && typeof parsed === 'object' && parsed.prompts !== null && typeof parsed.prompts === 'object' ? parsed.prompts : null
  if (raw === null) {
    return { prompts: BUILTIN_PROMPTS, source: 'builtin', warning: 'prompts.json 缺少 prompts 對象，已用內置模板' }
  }
  const prompts = {}
  for (const key of Object.keys(raw)) {
    const item = raw[key]
    if (item === null || typeof item !== 'object') continue
    if (typeof item.text !== 'string' || item.text.trim() === '') continue
    prompts[key] = {
      title: typeof item.title === 'string' && item.title.trim() !== '' ? item.title.trim() : key,
      text: item.text,
    }
  }
  if (Object.keys(prompts).length === 0) {
    return { prompts: BUILTIN_PROMPTS, source: 'builtin', warning: 'prompts.json 裡沒有一條可用模板，已用內置模板' }
  }
  return { prompts, source: 'file' }
}
