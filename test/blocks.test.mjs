import { readFileSync } from 'node:fs'

const source = readFileSync(new URL('../client.js', import.meta.url), 'utf8')
const from = source.indexOf('function noteBlocks(text) {')
const to = source.indexOf('/** 行內語法')
if (from < 0 || to < 0) { console.log('FAIL 找不到 noteBlocks'); process.exit(1) }
const code = source.slice(from, to)
const factory = new Function(code + '\nreturn noteBlocks')
const noteBlocks = factory()

const sample = [
  '---',
  'date: 2026-11-25',
  'tags: [日誌]',
  '---',
  '',
  '# 標題',
  '',
  '段落一',
  '段落二',
  '',
  '## 待辦',
  '',
  '- [ ] 未完成',
  '- [x] 已完成',
  '  - 巢狀項目',
  '',
  '> [!note] 提醒',
  '> 這是一段引言',
  '',
  '| 條款 | 風險 |',
  '| --- | --- |',
  '| 賠償上限 | 高 |',
  '',
  '```js',
  'const a = 1',
  '```',
  '',
  '%% 這是註解 %%',
  '',
  '行內 **粗體**、~~刪除~~、==高亮==、`code`、$E=mc^2$、[[雙鏈]]、#標籤',
  '',
  '---',
].join('\n')

const blocks = noteBlocks(sample)
const types = blocks.map((block) => block.type)
console.log('blocks:', JSON.stringify(types))

let failed = 0
function check(name, ok) { if (!ok) { failed += 1; console.log('FAIL ' + name) } else console.log('ok   ' + name) }

check('frontmatter 被跳過', blocks[0].type === 'h' && blocks[0].text === '標題')
check('段落合併', blocks[1].type === 'p' && blocks[1].text === '段落一 段落二')
check('清單三項', blocks[3].type === 'list' && blocks[3].items.length === 3)
check('任務勾選狀態', blocks[3].items[0].task === false && blocks[3].items[1].task === true)
check('任務行號', blocks[3].items[0].line === 13)
check('巢狀縮進', blocks[3].items[2].indent === 1)
check('callout', blocks[4].type === 'quote' && blocks[4].callout.kind === 'note' && blocks[4].text === '這是一段引言')
check('表格', blocks[5].type === 'table' && blocks[5].header.length === 2 && blocks[5].rows.length === 1)
check('程式碼圍欄', blocks[6].type === 'code' && blocks[6].lang === 'js' && blocks[6].text === 'const a = 1')
check('註解不顯示', types.includes('p') && !blocks.some((block) => block.text === '%% 這是註解 %%'))
check('分隔線', blocks[blocks.length - 1].type === 'hr')
check('總塊數', blocks.length === 9)

// 無窮迴圈保險：不合法輸入也要能返回
const edge = noteBlocks('```\n未關閉的圍欄')
check('未關閉圍欄不卡死', edge.length === 1 && edge[0].type === 'code')

console.log(failed === 0 ? '\nALL PASS' : '\n' + failed + ' FAILED')
process.exit(failed === 0 ? 0 : 1)
