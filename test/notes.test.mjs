import { appendToSection, bulletLine, dailyTemplate, todayKey, toggleTaskLine, weekdayZh } from '../lib/notes.js'

let failed = 0
function check(name, actual, expected) {
  const ok = actual === expected
  if (!ok) { failed += 1; console.log('FAIL ' + name + '\n  expected: ' + JSON.stringify(expected) + '\n  actual:   ' + JSON.stringify(actual)) }
  else console.log('ok   ' + name)
}

const sample = [
  '---',
  'date: 2026-11-25',
  '---',
  '',
  '# 2026-11-25 週三',
  '',
  '## 待辦',
  '',
  '- [ ] 寄合約給 Hailo',
  '- [x] 回覆文曄',
  '',
  '## 會議',
  '',
  '## 合約',
  '',
].join('\n')

const toggled = toggleTaskLine(sample, 9, true)
check('toggle 第 9 行打勾', toggled.text.split('\n')[8], '- [x] 寄合約給 Hailo')
check('toggle 只改一行', toggled.text.split('\n').length, sample.split('\n').length)
check('toggle changed', toggled.changed, true)

const untoggled = toggleTaskLine(toggled.text, 9, false)
check('toggle 取消', untoggled.text.split('\n')[8], '- [ ] 寄合約給 Hailo')

let err = null
try { toggleTaskLine(sample, 5, true) } catch (error) { err = error }
check('非任務行報錯', err !== null ? err.code : 'no error', 'not_task')

err = null
try { toggleTaskLine(sample, 99, true) } catch (error) { err = error }
check('越界報錯', err !== null ? err.code : 'no error', 'bad_line')

const crlf = '## 待辦\r\n\r\n- [ ] A\r\n- [ ] B\r\n'
check('CRLF 保持', toggleTaskLine(crlf, 3, true).text, '## 待辦\r\n\r\n- [x] A\r\n- [ ] B\r\n')

const appended = appendToSection(sample, '- [ ] 新的一條', '待辦')
const lines = appended.text.split('\n')
check('插入位置在待辦末尾', lines[10], '- [ ] 新的一條')
check('插入後行數 +1', lines.length, sample.split('\n').length + 1)

const appendedEmpty = appendToSection(sample, '- [ ] 會議記錄一', '會議')
check('空章節插入留空行', appendedEmpty.text.split('\n')[13], '- [ ] 會議記錄一')

const appendedMissing = appendToSection(sample, '- [ ] 接在最後', '不存在的章節')
check('找不到章節就接文末', appendedMissing.text.trimEnd().split('\n').pop(), '- [ ] 接在最後')

check('bullet 前綴', bulletLine('買咖啡'), '- [ ] 買咖啡')
check('bullet 已是清單不重複', bulletLine('- [x] 既有'), '- [x] 既有')
check('bullet 標題原樣', bulletLine('## 標題'), '## 標題')

check('todayKey 格式', /^\d{4}-\d{2}-\d{2}$/.test(todayKey()), true)
check('weekdayZh', weekdayZh('2026-11-25'), '週三')
const daily = dailyTemplate('2026-11-25')
check('模板含四個章節', ['## 待辦', '## 會議', '## 合約', '## 雜記'].every((key) => daily.includes(key)), true)
check('模板 frontmatter', daily.startsWith('---\ndate: 2026-11-25'), true)

console.log(failed === 0 ? '\nALL PASS' : '\n' + failed + ' FAILED')
process.exit(failed === 0 ? 0 : 1)
