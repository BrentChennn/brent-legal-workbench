/**
 * 用量角標：DeepSeek 餘額。
 *
 * - DeepSeek：官方 `GET https://api.deepseek.com/user/balance`，Bearer 鑑權。
 *   密鑰按「環境變量 → DSH 憑據文件」順序找，任何一步找到就用。
 *
 * 結果在 Host 側緩存 5 分鐘，界面刷新不會反覆打接口。
 */
import { readFile } from 'node:fs/promises'
import { homedir } from 'node:os'
import { join } from 'node:path'

const CACHE_MS = 5 * 60 * 1000

/** 從 DSH 的憑據文件裡撈 DEEPSEEK_API_KEY（只認 refs 段裡的明文 sk- 值）。 */
async function readDeepseekKeyFromDsh() {
  try {
    const text = await readFile(join(homedir(), '.dsh', '.credentials.yaml'), 'utf8')
    const refs = text.split(/^refs:\s*$/m)[1] ?? ''
    for (const line of refs.split('\n')) {
      if (!line.includes('DEEPSEEK_API_KEY')) continue
      const value = line.split(':').slice(1).join(':').trim().replace(/^["']|["']$/g, '')
      if (value.startsWith('sk-')) return value
      if (value.startsWith('env:')) return process.env[value.slice(4)] ?? null
    }
  } catch {
    // 沒有這個文件就跳過。
  }
  return null
}

async function resolveDeepseekKey() {
  if (typeof process.env.DEEPSEEK_API_KEY === 'string' && process.env.DEEPSEEK_API_KEY.startsWith('sk-')) {
    return process.env.DEEPSEEK_API_KEY
  }
  return readDeepseekKeyFromDsh()
}

async function fetchDeepseekBalance(key) {
  const response = await fetch('https://api.deepseek.com/user/balance', {
    headers: { accept: 'application/json', authorization: 'Bearer ' + key },
    signal: AbortSignal.timeout(10000),
  })
  if (!response.ok) throw new Error('DeepSeek 餘額接口 HTTP ' + response.status)
  const json = await response.json()
  const info = Array.isArray(json?.balance_infos) ? json.balance_infos[0] : null
  if (info === null) throw new Error('DeepSeek 餘額接口返回格式異常')
  return {
    available: json.is_available === true,
    currency: typeof info.currency === 'string' ? info.currency : 'CNY',
    total: Number(info.total_balance),
    granted: Number(info.granted_balance),
    toppedUp: Number(info.topped_up_balance),
  }
}

/* ------------------------------------------------------------------ 對外 */

export function createUsageReader() {
  let cache = { at: 0, value: null }

  async function collect() {
    const result = { deepseek: { configured: false } }
    const deepseekKey = await resolveDeepseekKey()
    if (deepseekKey === null) {
      result.deepseek = { configured: false, reason: '沒有找到 DeepSeek API Key' }
    } else {
      try {
        const balance = await fetchDeepseekBalance(deepseekKey)
        result.deepseek = { configured: true, ...balance }
      } catch (error) {
        result.deepseek = { configured: true, error: error.message }
      }
    }
    return result
  }

  return {
    /** 5 分鐘內複用；force=true 強制刷新。 */
    async get(force = false) {
      const now = Date.now()
      if (!force && cache.value !== null && now - cache.at < CACHE_MS) return cache.value
      const value = await collect()
      cache = { at: now, value }
      return value
    },
  }
}
