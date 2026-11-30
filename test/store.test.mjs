import { mkdir, rm } from 'node:fs/promises'
import { join } from 'node:path'
import { tmpdir } from 'node:os'
import { createVaultStore } from '../lib/vault.js'
import { appendToSection, bulletLine, dailyTemplate, toggleTaskLine } from '../lib/notes.js'

const root = join(tmpdir(), 'dsh-wb-notes-test')
await rm(root, { recursive: true, force: true })
await mkdir(join(root, '工作台', '筆記'), { recursive: true })

const store = createVaultStore({
  vaultRoot: root,
  sopDir: '工作台/筆記',
  backupDir: join(root, '工作台', 'Workbench', '.backups'),
})

const key = '2026-11-25'
const path = '工作台/筆記/' + key + '.md'

let failed = 0
const check = (name, ok, extra = '') => {
  if (ok) console.log('ok   ' + name)
  else { failed += 1; console.log('FAIL ' + name + (extra ? ' — ' + extra : '')) }
}

await store.createNote(path, dailyTemplate(key))
const first = await store.readNote(path)
check('建立今日頁', first.text.includes('## 待辦'))

const withBullet = appendToSection(first.text, bulletLine('寄合約給 Hailo'), '待辦')
await store.writeNote(path, withBullet.text, { expectedSha1: first.sha1 })
const second = await store.readNote(path)
check('追加待辦後 sha1 改變', second.sha1 !== first.sha1)

const line = second.text.split(/\r?\n/).findIndex((row) => row.includes('寄合約給 Hailo')) + 1
const toggled = toggleTaskLine(second.text, line, true)
await store.writeNote(path, toggled.text, { expectedSha1: second.sha1 })
const third = await store.readNote(path)
check('勾選寫回', third.text.split(/\r?\n/)[line - 1] === '- [x] 寄合約給 Hailo', third.text.split(/\r?\n/)[line - 1])

let conflict = false
try { await store.writeNote(path, 'x', { expectedSha1: second.sha1 }) } catch (error) { conflict = error.code === 'conflict' }
check('舊 sha1 被拒（409）', conflict)

const list = await store.discover({ force: true })
check('清單看得到今日頁', list.notes.some((note) => note.path === path))
check('標題去掉 .md', list.notes.find((note) => note.path === path).title === key)

// 路徑圍欄：不能寫到筆記目錄之外
let escaped = false
try { await store.readNote('../../etc/passwd') } catch (error) { escaped = error.code === 'bad_path' }
check('拒絕越界路徑', escaped)

await rm(root, { recursive: true, force: true })
console.log(failed === 0 ? '\nALL PASS' : '\n' + failed + ' FAILED')
process.exit(failed === 0 ? 0 : 1)
