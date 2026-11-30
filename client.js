/**
 * dsh-workbench · Client 半邊（瀏覽器）
 *
 * 三件事：
 *  ① 會話頭部加一個「工作臺」圖標按鈕；
 *  ② 打開工作臺：**只用浮層**，不註冊右側欄標籤類型、不碰 layout 的右欄狀態
 *     （曾嘗試註冊側欄標籤，一旦該類型在某個會話裡出錯，會把整條右欄連預覽一起帶走）；
 *  ③ 正文按 cards.json 渲染卡片：SOP 速查 / 術語表 / 報銷入口，
 *     每張卡自己取數、自己報錯——一張壞掉不影響其它卡。
 *
 * SOP 卡的數據源是 Obsidian vault 裡的 md 筆記本身：列表、讀、改、新建都走同一個文件。
 * 拖寬、全屏、關閉由宿主右側欄殼層提供。插入 prompt 只寫輸入框、不發送；輸入框已有草稿
 * 時先彈確認條（追加 / 覆蓋 / 取消），讀不出草稿時也先確認，絕不盲寫。
 */
window.__ModuleLoader__.load({
  id: 'dsh-legal-workbench',
  factory(require) {
    const React = require('react')
    const h = React.createElement

    const ADDRESS_PREFIX = 'dsh-resource://dsh-workbench/'
    const TAB_ID = 'dsh-workbench.panel'
    const TAB_KIND = 'dsh-workbench'
    const TAB_ADDRESS = ADDRESS_PREFIX + 'panel'
    const API = '/api/dsh-workbench'

    const ZH = {
      'tab.title': '工作臺',
      'header.open': '工作臺',
      'panel.refresh': '刷新',
      'panel.loading': '讀取中…',
      'panel.retry': '重試',
      'panel.error': '讀取失敗',
      'panel.unsupported': '暫不支持這個卡片類型',
      'panel.search': '搜索筆記 / 術語…',
      'panel.searchEmpty': '沒有搜到',
      'panel.searchHit': '條命中',
      'panel.openNote': '去 SOP',
      'panel.openCard': '去卡片',
      'src.sop': 'SOP',
      'src.glossary': '術語',
      'insert.pending.title': '輸入框已有草稿',
      'insert.append': '追加',
      'insert.overwrite': '覆蓋',
      'insert.cancel': '取消',
      'insert.done': '已插入輸入框，未發送',
      'insert.failed': '插入失敗：沒找到輸入框通道',
      'copy.done': '已複製',
      'copy.failed': '複製失敗',
      'sop.pages': '篇',
      'sop.chars': '字',
      'sop.updated': '最近改動',
      'sop.rebuild': '重新掃描',
      'sop.open': '打開',
      'sop.edit': '編輯',
      'sop.insert': '插入',
      'sop.copy': '複製',
      'sop.save': '保存',
      'sop.new': '新建',
      'sop.cancel': '取消',
      'sop.reload': '重新載入',
      'sop.saved': '已保存；Obsidian 會立即看到',
      'sop.created': '已新建筆記',
      'sop.conflict': '這篇在 Obsidian 裡被改過了，已拒絕保存。點「重新載入」拿到最新內容再改。',
      'sop.conflictForce': '仍要覆蓋',
      'sop.groupRoot': '（根目錄）',
      'sop.noNotes': '這個目錄下還沒有 md 筆記',
      'sop.noMatch': '沒有命中',
      'sop.source.spotlight': '列表走 Spotlight 兜底',
      'sop.folder': '目錄',
      'sop.filename': '文件名',
      'sop.creating': '新建筆記',
      'sop.newTitle': '小節名，如 盡調清單',
      'sop.editing': '編輯筆記',
      'sop.body': '正文（Markdown）',
      'sop.pickNote': '從左邊選一篇筆記',
      'sop.props': '筆記屬性',
      'sop.nav': '目錄',
      'sop.showNav': '顯示目錄',
      'sop.hideNav': '隱藏目錄',
      'glossary.search': '搜索中文 / 英文 / 領域',
      'glossary.add': '新增',
      'glossary.edit': '編輯',
      'glossary.del': '刪除',
      'glossary.save': '保存',
      'glossary.cancel': '取消',
      'glossary.copy': '複製',
      'glossary.insertAll': '整表插入',
      'glossary.empty': '還沒有術語，點「新增」開始',
      'glossary.confirmDelete': '確定刪除這條術語？',
      'glossary.zh': '中文',
      'glossary.en': '英文',
      'glossary.field': '領域',
      'glossary.tag': '標籤',
      'glossary.tagHint': '多個標籤用逗號分隔，如：句式, 待核',
      'glossary.note': '備註',
      'reimburse.template': '模板',
      'reimburse.missing': '模板還沒配',
      'reimburse.insert': '插入填表 prompt',
      'state.ok': '存在',
      'state.missing': '缺失',
      'state.denied': '無權限',
      'state.unset': '未配置',
      'state.error': '異常',
      'state.ready': '就緒',
      'state.idle': '待讀取',
      'state.stale': '緩存',
      'state.unsupported': '不支持',
    }
    const EN = {
      'tab.title': 'Workbench',
      'header.open': 'Workbench',
      'panel.refresh': 'Refresh',
      'panel.loading': 'Loading…',
      'panel.retry': 'Retry',
      'panel.error': 'Could not load',
      'panel.unsupported': 'This card kind is not supported yet',
      'panel.search': 'Search notes / glossary…',
      'panel.searchEmpty': 'No match',
      'panel.searchHit': 'hits',
      'panel.openNote': 'Open in SOP',
      'panel.openCard': 'Open card',
      'src.sop': 'SOP',
      'src.glossary': 'Terms',
      'insert.pending.title': 'Composer already has a draft',
      'insert.append': 'Append',
      'insert.overwrite': 'Overwrite',
      'insert.cancel': 'Cancel',
      'insert.done': 'Inserted into the composer, not sent',
      'insert.failed': 'Insert failed: composer channel not found',
      'copy.done': 'Copied',
      'copy.failed': 'Copy failed',
      'sop.pages': 'notes',
      'sop.chars': 'chars',
      'sop.updated': 'last change',
      'sop.rebuild': 'Rescan',
      'sop.open': 'Open',
      'sop.edit': 'Edit',
      'sop.insert': 'Insert',
      'sop.copy': 'Copy',
      'sop.save': 'Save',
      'sop.new': 'New',
      'sop.cancel': 'Cancel',
      'sop.reload': 'Reload',
      'sop.saved': 'Saved; Obsidian sees it immediately',
      'sop.created': 'Note created',
      'sop.conflict': 'This note changed elsewhere (likely Obsidian). Save refused — reload first.',
      'sop.conflictForce': 'Overwrite anyway',
      'sop.groupRoot': '(root)',
      'sop.noNotes': 'No markdown notes here yet',
      'sop.noMatch': 'No match',
      'sop.source.spotlight': 'listing via Spotlight fallback',
      'sop.folder': 'Folder',
      'sop.filename': 'File name',
      'sop.creating': 'New note',
      'sop.newTitle': 'e.g. Due diligence checklist',
      'sop.editing': 'Edit note',
      'sop.body': 'Body (Markdown)',
      'sop.pickNote': 'Pick a note on the left',
      'sop.props': 'Properties',
      'sop.nav': 'Explorer',
      'sop.showNav': 'Show explorer',
      'sop.hideNav': 'Hide explorer',
      'glossary.search': 'Search Chinese / English / field',
      'glossary.add': 'Add',
      'glossary.edit': 'Edit',
      'glossary.del': 'Delete',
      'glossary.save': 'Save',
      'glossary.cancel': 'Cancel',
      'glossary.copy': 'Copy',
      'glossary.insertAll': 'Insert whole table',
      'glossary.empty': 'No terms yet — press Add',
      'glossary.confirmDelete': 'Delete this term?',
      'glossary.zh': 'Chinese',
      'glossary.en': 'English',
      'glossary.field': 'Field',
      'glossary.tag': 'Tag',
      'glossary.tagHint': 'Separate tags with commas, e.g. 句式, 待核',
      'glossary.note': 'Note',
      'reimburse.template': 'Template',
      'reimburse.missing': 'Template not configured',
      'reimburse.insert': 'Insert form prompt',
      'state.ok': 'present',
      'state.missing': 'missing',
      'state.denied': 'denied',
      'state.unset': 'unset',
      'state.error': 'error',
      'state.ready': 'ready',
      'state.idle': 'idle',
      'state.stale': 'cached',
      'state.unsupported': 'unsupported',
    }

    const CSS = `
.dsh-wb-btn{display:inline-flex;align-items:center;justify-content:center;gap:4px;height:28px;min-width:28px;padding:0 8px;border:1px solid transparent;border-radius:8px;background:transparent;color:var(--dsw-alias-label-secondary);cursor:pointer;font:inherit;font-size:calc(var(--wb-fs) - 1px);line-height:1}
.dsh-wb-btn:hover{background:var(--dsw-alias-bg-layer-2);color:var(--dsw-alias-label-primary)}
.dsh-wb-btn:focus-visible{outline:2px solid var(--dsw-alias-brand-primary);outline-offset:1px}
.dsh-wb-btn[disabled]{opacity:.5;cursor:default}
.dsh-wb-btn[data-tone=primary]{background:var(--dsw-alias-brand-primary);color:#fff;border-color:transparent}
.dsh-wb-btn[data-tone=primary]:hover{filter:brightness(1.06);color:#fff}
.dsh-wb-btn[data-tone=quiet]{height:22px;padding:0 6px;font-size:calc(var(--wb-fs) - 2px)}
.dsh-wb-icon-btn{width:28px;padding:0}
.dsh-wb-overlay{position:fixed;inset:0;z-index:9000;display:flex;align-items:center;justify-content:center;background:rgba(0,0,0,.28)}
.dsh-wb-overlay-panel{width:min(1100px,92vw);height:min(760px,86vh);display:flex;flex-direction:column;overflow:hidden;border-radius:14px;border:1px solid var(--dsw-alias-border-l2);background:var(--dsw-alias-bg-base);box-shadow:0 24px 64px rgba(0,0,0,.3)}
.dsh-wb-overlay-bar{flex:none;display:flex;align-items:center;justify-content:space-between;padding:8px 12px;border-bottom:1px solid var(--dsw-alias-border-l1)}
.dsh-wb-overlay-title{font-size:calc(var(--wb-fs) - 1px);font-weight:600}
.dsh-wb-overlay-body{flex:1;min-height:0;overflow:auto;display:block}
.dsh-wb-overlay-body > .dsh-wb-panel{height:auto;min-height:100%;overflow:visible}
.dsh-wb-panel{--wb-fs:13px;position:relative;display:flex;flex-direction:column;height:100%;min-height:0;overflow:hidden;background:var(--dsw-alias-bg-base);color:var(--dsw-alias-label-primary);font-size:var(--wb-fs)}
.dsh-wb-toolbar{display:flex;align-items:center;justify-content:flex-end;gap:4px;padding:6px 14px 2px}
.dsh-wb-head{display:flex;align-items:flex-start;gap:8px;padding:12px 14px 10px;border-bottom:1px solid var(--dsw-alias-border-l1)}
.dsh-wb-head h2{margin:0;font-size:calc(var(--wb-fs) + 1px);font-weight:600}
.dsh-wb-sub{margin-top:3px;font-size:calc(var(--wb-fs) - 1px);color:var(--dsw-alias-label-secondary);line-height:1.45}
.dsh-wb-body{flex:1;min-height:0;overflow:auto;padding:12px 14px 18px;display:flex;flex-direction:column}
.dsh-wb-card{border:1px solid var(--dsw-alias-border-l1);border-radius:10px;background:var(--dsw-alias-bg-layer-1);padding:10px 11px}
.dsh-wb-card+.dsh-wb-card{margin-top:10px}
.dsh-wb-card-fill{flex:0 0 auto;display:flex;flex-direction:column}
.dsh-wb-card-fill .dsh-wb-card-body{flex:0 0 auto;display:flex;flex-direction:column}
.dsh-wb-rule{border:1px solid var(--dsw-alias-border-l1);border-radius:8px;background:var(--dsw-alias-bg-layer-1);padding:7px 9px;margin-bottom:6px}
.dsh-wb-rule-head{display:flex;align-items:center;gap:6px;flex-wrap:wrap}
.dsh-wb-rule-id{font-size:calc(var(--wb-fs) - 2px);color:var(--dsw-alias-label-secondary);font-variant-numeric:tabular-nums}
.dsh-wb-rule-title{flex:1;min-width:0;font-weight:600;font-size:calc(var(--wb-fs) - 1px)}
.dsh-wb-rule-body{margin-top:4px;line-height:1.65;font-size:calc(var(--wb-fs) - 1px);white-space:pre-wrap}
.dsh-wb-rule-more{margin-top:4px}
.dsh-wb-rule-more summary{cursor:pointer;font-size:calc(var(--wb-fs) - 2px);color:var(--dsw-alias-label-secondary)}
.dsh-wb-rule-edit{padding:8px}
.dsh-wb-rule-field{width:100%;min-height:44px;padding:5px 6px;resize:vertical;font-family:inherit;line-height:1.5}
.dsh-wb-tip{position:absolute;top:calc(100% + 6px);right:0;z-index:80;display:none;white-space:nowrap;padding:4px 8px;border-radius:6px;border:1px solid var(--dsw-alias-border-l2);background:var(--dsw-alias-bg-overlay);color:var(--dsw-alias-label-primary);font-size:12px;box-shadow:0 6px 18px rgba(0,0,0,.18);pointer-events:none}
.dsh-wb-badge-btn:hover .dsh-wb-tip{display:block}
.dsh-wb-badge-jump{margin-left:3px;opacity:.55;font-size:calc(var(--wb-fs) - 2px);cursor:pointer}
.dsh-wb-badge-jump:hover{opacity:1}
.dsh-wb-badge-btn{position:relative;display:inline-flex;align-items:center;gap:5px;height:26px;padding:0 9px;border-radius:999px;border:1px solid var(--dsw-alias-border-l2);background:transparent;color:var(--dsw-alias-label-secondary);font:inherit;font-size:calc(var(--wb-fs) - 1px);cursor:pointer}
.dsh-wb-badge-btn b{color:var(--dsw-alias-label-primary);font-variant-numeric:tabular-nums}
.dsh-wb-badge-btn[data-state=peak]{background:rgba(255,149,0,.16);border-color:rgba(255,149,0,.55)}
.dsh-wb-badge-btn[data-state=peak] b{color:#c9740a}
.dsh-wb-badge-btn[data-state=valley]{background:rgba(52,199,89,.16);border-color:rgba(52,199,89,.5)}
.dsh-wb-badge-btn[data-state=valley] b{color:#2f9e4f}
.dsh-wb-badge-btn[data-state=warn]{border-color:var(--dsw-alias-state-warn-primary);color:var(--dsw-alias-state-warn-primary)}
.dsh-wb-badge-btn[data-state=error]{border-color:var(--dsw-alias-state-error-primary);color:var(--dsw-alias-state-error-primary)}
.dsh-wb-badge-btn:hover{background:var(--dsw-alias-bg-layer-2)}
.dsh-wb-popover{position:absolute;right:12px;top:36px;width:300px;max-width:calc(100% - 24px);z-index:60;padding:8px;border-radius:12px;border:1px solid var(--dsw-alias-border-l2);background:var(--dsw-alias-bg-overlay);box-shadow:0 16px 40px rgba(0,0,0,.25)}
.dsh-wb-card-head{display:flex;align-items:center;gap:6px;flex-wrap:wrap}
.dsh-wb-card-head h3{margin:0;font-size:var(--wb-fs);font-weight:600}
.dsh-wb-card-actions{margin-left:auto;display:flex;gap:2px;align-items:center;flex-wrap:wrap}
.dsh-wb-card-body{margin-top:8px}
.dsh-wb-metrics{display:flex;flex-wrap:wrap;gap:6px 14px;font-size:calc(var(--wb-fs) - 1px);color:var(--dsw-alias-label-secondary)}
.dsh-wb-metrics b{color:var(--dsw-alias-label-primary);font-weight:600;font-variant-numeric:tabular-nums}
.dsh-wb-big{font-size:calc(var(--wb-fs) + 9px);font-weight:600;font-variant-numeric:tabular-nums;line-height:1.1}
.dsh-wb-chip{flex:none;padding:0 7px;border-radius:999px;font-size:calc(var(--wb-fs) - 2px);line-height:18px;border:1px solid var(--dsw-alias-border-l2);color:var(--dsw-alias-label-secondary)}
.dsh-wb-chip[data-state=ok],.dsh-wb-chip[data-state=ready]{color:var(--dsw-alias-state-success-primary);border-color:currentColor}
.dsh-wb-chip[data-state=missing]{color:var(--dsw-alias-state-warn-primary);border-color:currentColor}
.dsh-wb-chip[data-state=denied],.dsh-wb-chip[data-state=error]{color:var(--dsw-alias-state-error-primary);border-color:currentColor}
.dsh-wb-chip[data-state=unset],.dsh-wb-chip[data-state=idle]{color:var(--dsw-alias-state-idle-primary);border-color:var(--dsw-alias-border-l2)}
.dsh-wb-input{width:100%;box-sizing:border-box;height:28px;padding:0 8px;border-radius:8px;border:1px solid var(--dsw-alias-border-l2);background:var(--dsw-alias-bg-base);color:var(--dsw-alias-label-primary);font:inherit;font-size:calc(var(--wb-fs) - 1px)}
.dsh-wb-input:focus{outline:none;border-color:var(--dsw-alias-brand-primary)}
.dsh-wb-select{appearance:auto;background:var(--dsw-alias-bg-base);color:var(--dsw-alias-label-primary);padding-right:20px}
.dsh-wb-textarea{width:100%;box-sizing:border-box;min-height:220px;padding:8px;border-radius:8px;border:1px solid var(--dsw-alias-border-l2);background:var(--dsw-alias-bg-base);color:var(--dsw-alias-label-primary);font-family:ui-monospace,SFMono-Regular,Menlo,monospace;font-size:calc(var(--wb-fs) - 1px);line-height:1.6;resize:vertical}
.dsh-wb-textarea:focus{outline:none;border-color:var(--dsw-alias-brand-primary)}
.dsh-wb-field{display:flex;gap:6px;align-items:center;margin-bottom:6px}
.dsh-wb-field label{flex:none;width:48px;font-size:calc(var(--wb-fs) - 2px);color:var(--dsw-alias-label-secondary)}
.dsh-wb-row{position:relative;padding:9px 2px;border:none;border-bottom:1px solid var(--wb-line);border-radius:0;background:transparent;transition:background .12s}
.dsh-wb-row:last-child{border-bottom:none}
.dsh-wb-row:hover{background:var(--wb-surface)}
.dsh-wb-row:hover{border-color:var(--wb-line-strong)}
.dsh-wb-row-title{color:var(--wb-ink-2);font-weight:600;letter-spacing:.004em;font-size:calc(var(--wb-fs) + .5px)}
.dsh-wb-row-title > span:first-child{color:var(--wb-ink-2)}
.dsh-wb-row-meta{color:var(--wb-ink-3)}
.dsh-wb-row .dsh-wb-chip{color:var(--wb-ink-3);background:var(--wb-surface-2);border-color:var(--wb-line)}
/* 標籤膠囊帶一點主色，術語本身保持中性——橙色只出現在「你自己打的標記」上 */
.dsh-wb-row .dsh-wb-tag{color:var(--wb-accent-strong);background:var(--wb-accent-soft);border-color:#eccbbd;font-weight:600}
/* 懸停時左側一道細主色，提示"這一行可操作" */
.dsh-wb-row::before{content:'';position:absolute;left:-6px;top:6px;bottom:6px;width:2px;border-radius:2px;
  background:var(--wb-accent);opacity:0;transition:opacity .12s}
.dsh-wb-row:hover::before{opacity:.85}
/* 懸停顯現的動作組（只有術語表行用）：絕對定位到右上角，平時不可見 */
.dsh-wb-actions-hover{position:absolute;top:3px;right:3px;margin:0;display:flex;gap:1px;
  opacity:0;pointer-events:none;transition:opacity .12s;
  background:linear-gradient(90deg,rgba(255,255,255,0),var(--wb-surface) 24%);padding-left:14px;border-radius:8px}
.dsh-wb-row:hover .dsh-wb-actions-hover,.dsh-wb-row:focus-within .dsh-wb-actions-hover{opacity:.95;pointer-events:auto}
@media (hover:none){.dsh-wb-actions-hover{position:static;opacity:.55;background:none;padding:0;margin-top:5px}}
.dsh-wb-row+.dsh-wb-row{margin-top:0}
.dsh-wb-row-title{display:flex;align-items:center;gap:6px;font-weight:500;font-size:calc(var(--wb-fs) - 1px);min-width:0}
.dsh-wb-row-title span{overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.dsh-wb-row-meta{margin-top:2px;font-size:calc(var(--wb-fs) - 2px);color:var(--dsw-alias-label-secondary);overflow-wrap:anywhere}
.dsh-wb-row-actions{margin-top:5px;display:flex;gap:2px;flex-wrap:wrap}
.dsh-wb-pre{margin:6px 0 0;max-height:240px;overflow:auto;padding:8px;border-radius:8px;background:var(--dsw-alias-bg-layer-2);font-family:ui-monospace,SFMono-Regular,Menlo,monospace;font-size:calc(var(--wb-fs) - 2px);line-height:1.55;white-space:pre-wrap;overflow-wrap:anywhere}
.dsh-wb-error{margin:0 0 8px;padding:7px 9px;border-radius:8px;border:1px solid var(--dsw-alias-state-error-primary);color:var(--dsw-alias-state-error-primary);font-size:calc(var(--wb-fs) - 1px);line-height:1.5}
.dsh-wb-warn{margin:0 0 10px;padding:7px 9px;border-radius:8px;border:1px solid var(--dsw-alias-state-warn-primary);color:var(--dsw-alias-state-warn-primary);font-size:calc(var(--wb-fs) - 1px);line-height:1.5}
.dsh-wb-note{margin:4px 0 0;font-size:calc(var(--wb-fs) - 2px);color:var(--dsw-alias-label-secondary);line-height:1.5}
.dsh-wb-loading{padding:14px 2px;color:var(--dsw-alias-label-secondary);font-size:calc(var(--wb-fs) - 1px)}
.dsh-wb-bar{position:sticky;bottom:0;display:flex;gap:6px;align-items:center;flex-wrap:wrap;margin:10px -14px -18px;padding:9px 14px;border-top:1px solid var(--dsw-alias-border-l2);background:var(--dsw-alias-bg-overlay);font-size:calc(var(--wb-fs) - 1px)}
.dsh-wb-bar .grow{flex:1;min-width:80px;color:var(--dsw-alias-label-secondary)}
.dsh-wb-toast{position:sticky;bottom:0;margin:10px -14px -18px;padding:7px 14px;font-size:calc(var(--wb-fs) - 1px);color:var(--dsw-alias-state-success-primary);background:var(--dsw-alias-bg-overlay);border-top:1px solid var(--dsw-alias-border-l1)}
.dsh-wb-strips{display:flex;flex-direction:column;gap:4px;padding:8px 14px 0}
.dsh-wb-strip{display:flex;align-items:center;gap:6px;flex-wrap:wrap;padding:5px 8px;border-radius:8px;border:1px solid var(--dsw-alias-border-l1);background:var(--dsw-alias-bg-layer-1);font-size:calc(var(--wb-fs) - 1px)}
.dsh-wb-strip[data-state=warn]{border-color:var(--dsw-alias-state-warn-primary)}
.dsh-wb-strip[data-state=error]{border-color:var(--dsw-alias-state-error-primary)}
.dsh-wb-strip-main{display:flex;align-items:center;gap:6px;flex:1;min-width:0;padding:0;border:0;background:transparent;color:inherit;font:inherit;text-align:left;cursor:pointer;flex-wrap:wrap}
.dsh-wb-strip-title{font-weight:600;flex:none}
.dsh-wb-strip-text{flex:1;min-width:0;color:var(--dsw-alias-label-secondary);overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.dsh-wb-strip-detail{flex-basis:100%;padding:6px 0 2px;border-top:1px dashed var(--dsw-alias-border-l1);margin-top:2px}
.dsh-wb-tabs{display:flex;gap:4px;align-items:center;padding:8px 14px 0;overflow-x:auto;flex:none}
.dsh-wb-tab{flex:none;height:26px;padding:0 10px;border-radius:8px 8px 0 0;border:1px solid var(--dsw-alias-border-l1);border-bottom-color:transparent;background:transparent;color:var(--dsw-alias-label-secondary);font:inherit;font-size:calc(var(--wb-fs) - 1px);cursor:pointer;white-space:nowrap}
.dsh-wb-tab:hover{color:var(--dsw-alias-label-primary);background:var(--dsw-alias-bg-layer-2)}
.dsh-wb-tab[data-active=true]{background:var(--dsw-alias-bg-layer-1);color:var(--dsw-alias-label-primary);font-weight:600;border-color:var(--dsw-alias-border-l2)}
.dsh-wb-tab[data-error=true]{color:var(--dsw-alias-state-error-primary)}
.dsh-wb-searchrow{padding:8px 14px;border-bottom:1px solid var(--dsw-alias-border-l1);flex:none}
.dsh-wb-tree{margin-top:8px}
.dsh-wb-tree-row{display:flex;align-items:center;gap:5px;width:100%;box-sizing:border-box;padding:3px 4px;border:0;border-radius:6px;background:transparent;color:var(--dsw-alias-label-primary);font:inherit;font-size:calc(var(--wb-fs) - 1px);text-align:left;cursor:pointer}
.dsh-wb-tree-row:hover{background:var(--dsw-alias-bg-layer-2)}
.dsh-wb-tree-row[data-empty=true]{color:var(--dsw-alias-label-secondary);opacity:.65}
.dsh-wb-tree-caret{flex:none;width:12px;color:var(--dsw-alias-label-secondary);font-size:10px}
.dsh-wb-tree-name{flex:1;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.dsh-wb-tree-note{border-left:0;margin-left:0}
.dsh-wb-tree-count{flex:none;font-size:10px;color:var(--dsw-alias-label-secondary);font-variant-numeric:tabular-nums}
.dsh-wb-tree-dot{flex:none;width:8px;color:var(--dsw-alias-label-secondary);font-size:9px}
.dsh-wb-tree-row[data-active=true]{background:var(--dsw-alias-bg-layer-2);color:var(--dsw-alias-label-primary);font-weight:600}
.dsh-wb-tree-row[data-active=true] .dsh-wb-tree-dot{color:var(--dsw-alias-brand-primary)}
.dsh-wb-wave-canvas{display:block;width:100%;height:88px;border-radius:8px;background:var(--dsw-alias-bg-layer-2);cursor:pointer;touch-action:none}
.dsh-wb-transport{flex:none;display:flex;align-items:center;gap:10px;margin-top:6px;padding:8px 0 2px;border-top:1px solid var(--dsw-alias-border-l1)}
.dsh-wb-transport-gap{flex:1}
.dsh-wb-transport-label{font-size:calc(var(--wb-fs) - 1px);color:var(--dsw-alias-label-secondary);font-variant-numeric:tabular-nums}
.dsh-wb-round{display:inline-flex;align-items:center;justify-content:center;width:38px;height:38px;border-radius:999px;border:1px solid var(--dsw-alias-border-l2);background:var(--dsw-alias-bg-layer-1);color:var(--dsw-alias-label-primary);cursor:pointer;padding:0}
.dsh-wb-round:hover{background:var(--dsw-alias-bg-layer-2)}
.dsh-wb-round[data-primary=true]{width:48px;height:48px;border-color:transparent;background:var(--dsw-alias-brand-primary);color:#fff}
.dsh-wb-round[data-primary=true]:hover{filter:brightness(1.06)}
.dsh-wb-rate{padding:0 8px;height:26px;border-radius:999px;border:1px solid var(--dsw-alias-border-l2);background:transparent;color:var(--dsw-alias-label-secondary);font:inherit;font-size:calc(var(--wb-fs) - 1px);cursor:pointer;font-variant-numeric:tabular-nums}
.dsh-wb-round[disabled]{opacity:.4;cursor:default}
.dsh-wb-round[disabled]:hover{background:var(--dsw-alias-bg-layer-1)}
.dsh-wb-modal-backdrop{position:fixed;inset:0;z-index:9999;display:flex;align-items:center;justify-content:center;background:rgba(0,0,0,.32)}
.dsh-wb-modal{width:300px;max-width:80vw;padding:16px;border-radius:12px;border:1px solid var(--dsw-alias-border-l2);background:var(--dsw-alias-bg-overlay);box-shadow:0 16px 48px rgba(0,0,0,.28)}
.dsh-wb-modal-title{font-size:calc(var(--wb-fs) + 1px);font-weight:600;margin-bottom:8px;color:var(--dsw-alias-label-primary)}
.dsh-wb-modal-actions{display:flex;justify-content:flex-end;gap:6px;margin-top:14px}
.dsh-wb-time-static{cursor:default;opacity:.7}
.dsh-wb-live-tail{margin-top:6px;color:var(--dsw-alias-label-secondary);font-style:italic;line-height:1.7}
.dsh-wb-annot-split{display:flex;gap:8px;align-items:flex-start;margin-top:8px}
.dsh-wb-annot-main{flex:1;min-width:0}
.dsh-wb-annot-col{flex:0 0 200px;position:sticky;top:0;align-self:flex-start;max-height:100%;overflow:auto;padding-left:8px;border-left:1px solid var(--dsw-alias-border-l1)}
.dsh-wb-mark{padding:0 1px;border-radius:2px;background:rgba(255,214,10,.45);color:inherit;cursor:pointer}
.dsh-wb-mark[data-color=green]{background:rgba(52,199,89,.35)}
.dsh-wb-mark[data-color=blue]{background:rgba(0,122,255,.28)}
.dsh-wb-live-fold{margin-top:8px;border:1px solid var(--dsw-alias-border-l1);border-radius:8px;background:var(--dsw-alias-bg-layer-1)}
.dsh-wb-live-fold > summary{cursor:pointer;list-style:none;padding:6px 9px;font-size:calc(var(--wb-fs) - 2px);color:var(--dsw-alias-label-secondary);display:flex;align-items:baseline;gap:2px;overflow:hidden;white-space:nowrap}
.dsh-wb-live-fold > summary::-webkit-details-marker{display:none}
.dsh-wb-live-fold > summary::before{content:'▸ ';opacity:.6}
.dsh-wb-live-fold[open] > summary::before{content:'▾ '}
.dsh-wb-live-peek{opacity:.75;overflow:hidden;text-overflow:ellipsis}
.dsh-wb-live-fold > .dsh-wb-md{padding:0 9px 8px}
.dsh-wb-annot-fold{flex:0 0 auto}
.dsh-wb-annot-fold > summary{cursor:pointer;list-style:none;user-select:none}
.dsh-wb-annot-fold > summary::-webkit-details-marker{display:none}
.dsh-wb-annot-fold > summary::before{content:'▸ ';opacity:.6}
.dsh-wb-annot-fold[open] > summary::before{content:'▾ '}
.dsh-wb-annot-card{padding:6px 8px;border-radius:8px;border:1px solid var(--dsw-alias-border-l1);background:var(--dsw-alias-bg-layer-1);margin-bottom:6px;border-left:3px solid #ffd60a}
.dsh-wb-annot-card[data-color=green]{border-left-color:#d97757}
.dsh-wb-annot-card[data-color=blue]{border-left-color:#007aff}
.dsh-wb-annot-quote{font-size:calc(var(--wb-fs) - 1px);line-height:1.5;color:var(--dsw-alias-label-secondary);cursor:pointer;display:-webkit-box;-webkit-line-clamp:3;-webkit-box-orient:vertical;overflow:hidden}
.dsh-wb-annot-note{margin-top:4px;font-size:calc(var(--wb-fs) - 1px);line-height:1.6;color:var(--dsw-alias-label-primary);white-space:pre-wrap}
.dsh-wb-annot-foot{display:flex;align-items:center;justify-content:space-between;margin-top:4px}
.dsh-wb-annot-draft{padding:6px 8px;border:1px solid var(--dsw-alias-border-l2);border-radius:8px;margin-bottom:8px}
.dsh-wb-annot-input{height:64px;padding:6px;resize:vertical;font-family:inherit;line-height:1.5}
.dsh-wb-findbar{display:flex;align-items:center;gap:4px;margin-top:6px}
.dsh-wb-findbar .dsh-wb-input{flex:1;min-width:0;height:26px}
.dsh-wb-findcount{flex:none;min-width:44px;text-align:right;font-size:calc(var(--wb-fs) - 2px);color:var(--dsw-alias-label-secondary);font-variant-numeric:tabular-nums}
.dsh-wb-find{background:rgba(0,122,255,.28);color:inherit;border-radius:2px}
.dsh-wb-find-current{background:#ff9f0a;color:#1a1a1a}
.dsh-wb-sel-toolbar{position:fixed;transform:translateX(-50%);z-index:9998;display:flex;gap:2px;padding:3px;border-radius:8px;border:1px solid var(--dsw-alias-border-l2);background:var(--dsw-alias-bg-overlay);box-shadow:0 8px 24px rgba(0,0,0,.2)}
.dsh-wb-line{display:flex;gap:8px;align-items:baseline;margin:0 0 6px}
.dsh-wb-time{flex:none;padding:0;border:0;background:transparent;color:var(--dsw-alias-brand-primary);font:inherit;font-size:calc(var(--wb-fs) - 2px);cursor:pointer;font-variant-numeric:tabular-nums}
.dsh-wb-split{display:flex;gap:8px;margin-top:8px;align-items:flex-start}
.dsh-wb-nav{flex:0 0 200px;min-width:0;display:flex;flex-direction:column;border-right:1px solid var(--dsw-alias-border-l1);padding-right:6px}
.dsh-wb-nav-title{flex:none;padding:2px 4px 6px;font-size:calc(var(--wb-fs) - 2px);color:var(--dsw-alias-label-secondary);border-bottom:1px solid var(--dsw-alias-border-l1);margin-bottom:4px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.dsh-wb-treelist{flex:1;min-height:0;overflow:auto}
.dsh-wb-reading{flex:1;min-width:0;min-height:0;display:flex;flex-direction:column;padding:0 2px}
.dsh-wb-reading-body{padding-bottom:6px}
.dsh-wb-player{flex:none;padding-bottom:6px;border-bottom:1px solid var(--dsw-alias-border-l1);margin-bottom:4px}
.dsh-wb-player .dsh-wb-transport{border-top:0;padding-top:4px;margin-top:6px}
.dsh-wb-empty{display:flex;align-items:center;justify-content:center;height:100%}
.dsh-wb-doc-head{border-bottom:1px solid var(--dsw-alias-border-l1);padding-bottom:6px;margin-bottom:8px}
.dsh-wb-doc-title{font-size:calc(var(--wb-fs) + 2px);font-weight:600;line-height:1.4;overflow-wrap:anywhere}
.dsh-wb-doc-meta{margin-top:2px;font-size:calc(var(--wb-fs) - 2px);color:var(--dsw-alias-label-secondary)}
.dsh-wb-md{font-size:var(--wb-fs);line-height:1.8;overflow-wrap:anywhere}
.dsh-wb-md-p{margin:0 0 8px}
.dsh-wb-md-h{margin:12px 0 6px;font-weight:600;line-height:1.5}
.dsh-wb-md-h1{font-size:calc(var(--wb-fs) + 4px)}
.dsh-wb-md-h2{font-size:calc(var(--wb-fs) + 2px)}
.dsh-wb-md-h3{font-size:var(--wb-fs);color:var(--dsw-alias-label-primary)}
.dsh-wb-md-h4{font-size:calc(var(--wb-fs) - 1px);color:var(--dsw-alias-label-secondary)}
.dsh-wb-md-ul{margin:0 0 8px;padding-left:18px}
.dsh-wb-md-ul li{margin:2px 0}
.dsh-wb-md-hr{border:0;border-top:1px solid var(--dsw-alias-border-l1);margin:10px 0}
.dsh-wb-code{padding:1px 4px;border-radius:4px;background:var(--dsw-alias-bg-layer-2);font-family:ui-monospace,SFMono-Regular,Menlo,monospace;font-size:calc(var(--wb-fs) - 2px)}
.dsh-wb-wikilink{color:var(--dsw-alias-brand-primary);border-bottom:1px dashed currentColor}
.dsh-wb-props{margin:0 0 10px;padding:6px 8px;border:1px solid var(--dsw-alias-border-l1);border-radius:8px;background:var(--dsw-alias-bg-layer-2)}
.dsh-wb-props-title{font-size:calc(var(--wb-fs) - 2px);color:var(--dsw-alias-label-secondary);margin-bottom:4px}
.dsh-wb-prop{display:flex;gap:10px;font-size:calc(var(--wb-fs) - 2px);line-height:1.6}
.dsh-wb-prop-key{flex:0 0 84px;color:var(--dsw-alias-label-secondary);overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.dsh-wb-prop-value{flex:1;min-width:0;overflow-wrap:anywhere}
.dsh-wb-section-row+.dsh-wb-section-row{margin-top:4px;padding-top:4px;border-top:1px dashed var(--dsw-alias-border-l1)}
.dsh-wb-editor{margin-top:8px;padding:8px;border:1px solid var(--dsw-alias-border-l2);border-radius:8px}

/* ================= Claude 風格主題層 =================
   1) 在面板內重映射 DSH 的主題變量，宿主配色不再直接決定觀感
   2) 字體：Anthropic 的 Styrene / Tiempos 為商用字體，不能隨包分發；
      這裡用最接近的開源替代（Inter / Source Serif / 系統宋體），觀感對齊
   3) 綠色只保留語義位（成功狀態），裝飾性綠色一律去掉 */
.dsh-wb-panel,.dsh-wb-overlay-panel{
  --wb-bg:#faf9f5; --wb-surface:#ffffff; --wb-surface-2:#f2efe7; --wb-surface-3:#eae5d8;
  --wb-line:#e7e2d6; --wb-line-strong:#d9d3c4;
  --wb-ink:#141413; --wb-ink-2:#4a4842; --wb-ink-3:#8b887e;
  --wb-accent:#d97757; --wb-accent-strong:#c05f3c; --wb-accent-soft:#f7e9e3;
  --dsw-alias-bg-base:var(--wb-bg);
  --dsw-alias-bg-layer-1:var(--wb-surface);
  --dsw-alias-bg-layer-2:var(--wb-surface-2);
  --dsw-alias-border-l1:var(--wb-line);
  --dsw-alias-border-l2:var(--wb-line-strong);
  --dsw-alias-label-primary:var(--wb-ink);
  --dsw-alias-label-secondary:var(--wb-ink-2);
  --dsw-alias-brand-primary:var(--wb-accent);
  --dsw-alias-state-error-primary:#b4533b;
  --dsw-alias-state-warn-primary:#b98a3e;
  font-family:"Styrene B","Styrene A",ui-sans-serif,-apple-system,"SF Pro Text",Inter,"PingFang SC","Hiragino Sans GB",sans-serif;
  color:var(--wb-ink);
  letter-spacing:.006em;
}
.dsh-wb-panel{background:var(--wb-bg)}
/* 閱讀區用襯線，接近 Tiempos 的編輯氣質 */
.dsh-wb-md,.dsh-wb-reading-body,.dsh-wb-rule-body,.dsh-wb-annot-quote{
  font-family:"Tiempos Text","Source Serif 4","Source Serif Pro",Charter,Georgia,"Songti SC","STSong",serif;
  letter-spacing:.012em;
}
.dsh-wb-md{line-height:1.85;font-size:calc(var(--wb-fs) + .5px)}
.dsh-wb-head{border-bottom:1px solid var(--wb-line);padding:14px 16px 12px}
.dsh-wb-head h2{font-weight:600;letter-spacing:-.01em}
.dsh-wb-sub{color:var(--wb-ink-3)}
.dsh-wb-toolbar{padding:8px 16px 0}
.dsh-wb-tabs{gap:0;padding:10px 16px 0;border-bottom:1px solid var(--wb-line)}
.dsh-wb-tab{border:none;border-radius:8px 8px 0 0;padding:0 12px;color:var(--wb-ink-3);background:transparent}
.dsh-wb-tab:hover{background:var(--wb-surface-2);color:var(--wb-ink)}
.dsh-wb-tab[data-active=true]{background:var(--wb-surface);color:var(--wb-ink);font-weight:600;
  box-shadow:inset 0 2px 0 var(--wb-accent),0 -1px 0 var(--wb-line),1px 0 0 var(--wb-line),-1px 0 0 var(--wb-line)}
.dsh-wb-body{padding:14px 16px 22px;gap:2px}
.dsh-wb-btn{border-color:transparent;border-radius:9px;color:var(--wb-ink-2);background:transparent}
.dsh-wb-btn:hover{background:var(--wb-surface-2);color:var(--wb-ink)}
.dsh-wb-btn[data-tone=primary]{background:var(--wb-accent);color:#fff;border-color:transparent;box-shadow:0 1px 0 rgba(0,0,0,.04)}
.dsh-wb-btn[data-tone=primary]:hover{background:var(--wb-accent-strong);color:#fff;filter:none}
.dsh-wb-btn[data-tone=quiet]{background:var(--wb-surface);border-color:var(--wb-line-strong)}
.dsh-wb-btn[data-tone=quiet]:hover{background:var(--wb-surface-2)}
.dsh-wb-card{border:1px solid var(--wb-line);border-radius:12px;background:var(--wb-surface);padding:12px 13px}
.dsh-wb-card+.dsh-wb-card{margin-top:12px}
.dsh-wb-input,.dsh-wb-textarea,.dsh-wb-rule-field,.dsh-wb-annot-input{
  border:1px solid var(--wb-line-strong);border-radius:9px;background:var(--wb-surface);color:var(--wb-ink)}
.dsh-wb-input:focus,.dsh-wb-textarea:focus{outline:none;border-color:var(--wb-accent);box-shadow:0 0 0 3px var(--wb-accent-soft)}
.dsh-wb-nav-title{color:var(--wb-ink-3);border-bottom-color:var(--wb-line);letter-spacing:.04em}
.dsh-wb-metrics{color:var(--wb-ink-3)}
.dsh-wb-metrics b{color:var(--wb-ink)}
.dsh-wb-note{color:var(--wb-ink-3)}
.dsh-wb-chip{border-radius:999px;background:var(--wb-accent-soft);color:var(--wb-accent-strong)}
.dsh-wb-tree-row[data-active=true]{background:var(--wb-accent-soft);color:var(--wb-ink);font-weight:600}
.dsh-wb-tree-row[data-active=true] .dsh-wb-tree-dot{color:var(--wb-accent)}
.dsh-wb-rule{border:1px solid var(--wb-line);border-radius:10px;background:var(--wb-surface)}
.dsh-wb-rule-title{font-weight:600}
/* 用量角標：峰谷不再用紅綠，改用暖色深淺區分 */
.dsh-wb-badge-btn{background:var(--wb-surface);border:1px solid var(--wb-line);border-radius:999px;color:var(--wb-ink-2)}
.dsh-wb-badge-btn:hover{background:var(--wb-surface-2)}
.dsh-wb-badge-btn[data-state=peak]{background:var(--wb-accent-soft);border-color:#e6b9a6}
.dsh-wb-badge-btn[data-state=peak] b{color:var(--wb-accent-strong)}
.dsh-wb-badge-btn[data-state=valley]{background:var(--wb-surface-2);border-color:var(--wb-line-strong)}
.dsh-wb-badge-btn[data-state=valley] b{color:var(--wb-ink-2)}
/* 高亮色：去掉綠色，改為暖色與中性色 */
.dsh-wb-mark[data-color=green]{background:rgba(217,119,87,.26)}
.dsh-wb-annot-card[data-color=green]{border-left-color:var(--wb-accent)}
.dsh-wb-mark[data-color=yellow]{background:rgba(214,168,74,.30)}
.dsh-wb-annot-card[data-color=yellow]{border-left-color:#d6a84a}
.dsh-wb-mark[data-color=blue]{background:rgba(120,134,160,.26)}
.dsh-wb-annot-card[data-color=blue]{border-left-color:#7886a0}
.dsh-wb-annot-card{border:1px solid var(--wb-line);border-left-width:3px;background:var(--wb-surface)}
.dsh-wb-annot-fold > summary{color:var(--wb-ink-3)}
.dsh-wb-live-fold{border:1px solid var(--wb-line);border-radius:10px;background:var(--wb-surface)}
.dsh-wb-live-fold > summary{color:var(--wb-ink-3)}
.dsh-wb-overlay{background:rgba(20,20,19,.34)}
.dsh-wb-overlay-panel{border:1px solid var(--wb-line-strong);border-radius:16px;box-shadow:0 28px 70px rgba(20,20,19,.28)}
.dsh-wb-overlay-bar{border-bottom:1px solid var(--wb-line);background:var(--wb-bg)}
/* 角標：默認中性，只有異常狀態才帶顏色 */
.dsh-wb-chip{background:var(--wb-surface-2);border:1px solid var(--wb-line);color:var(--wb-ink-3);
  font-variant-numeric:tabular-nums;padding:0 8px;line-height:17px}
.dsh-wb-chip[data-state=ok],.dsh-wb-chip[data-state=ready]{background:var(--wb-surface-2);border-color:var(--wb-line);color:var(--wb-ink-2)}
.dsh-wb-chip[data-state=missing],.dsh-wb-chip[data-state=warn]{background:#f7eddc;border-color:#e3cba6;color:#8a6630}
.dsh-wb-chip[data-state=denied],.dsh-wb-chip[data-state=error]{background:#f7e5df;border-color:#e0b6a6;color:#a24a30}
.dsh-wb-chip[data-state=unset],.dsh-wb-chip[data-state=idle]{background:transparent;border-color:var(--wb-line);color:var(--wb-ink-3)}
/* 按鈕統一：不換行、同高、同圓角 */
.dsh-wb-btn{white-space:nowrap;height:28px;padding:0 10px;border-radius:9px}
.dsh-wb-btn[data-tone=quiet]{height:28px;padding:0 10px;font-size:calc(var(--wb-fs) - 1px)}
.dsh-wb-filters{display:flex;flex-wrap:wrap;gap:6px;margin:2px 0 4px}
.dsh-wb-filter{display:inline-flex;align-items:center;gap:6px;height:26px;padding:0 10px;border-radius:999px;
  border:1px solid var(--wb-line);background:var(--wb-surface);color:var(--wb-ink-3);cursor:pointer;
  font:inherit;font-size:calc(var(--wb-fs) - 1px);white-space:nowrap;transition:background .12s,border-color .12s}
.dsh-wb-filter b{font-weight:600;color:var(--wb-ink-2);font-variant-numeric:tabular-nums}
.dsh-wb-filter:hover{background:var(--wb-surface-2)}
.dsh-wb-filter[data-active=true]{background:var(--wb-accent);border-color:var(--wb-accent);color:#fff}
.dsh-wb-filter[data-active=true] b{color:#fff}
.dsh-wb-empty-block{border:1px dashed var(--wb-line-strong);border-radius:10px;padding:12px;margin-top:8px;background:var(--wb-surface)}
.dsh-wb-draft{border:1px solid var(--wb-line);border-radius:10px;background:var(--wb-surface);margin-bottom:8px;overflow:hidden}
.dsh-wb-draft-head{display:flex;align-items:center;gap:10px;width:100%;padding:10px 12px;border:none;background:transparent;
  cursor:pointer;text-align:left;font:inherit}
.dsh-wb-draft-head:hover{background:var(--wb-surface-2)}
.dsh-wb-draft-title{flex:1;min-width:0;font-weight:600;font-size:calc(var(--wb-fs) - 1px)}
.dsh-wb-draft-meta{flex:none;color:var(--wb-ink-3);font-size:calc(var(--wb-fs) - 2px);font-variant-numeric:tabular-nums}
.dsh-wb-draft-body{border-top:1px solid var(--wb-line);padding:10px 12px;max-height:360px;overflow:auto;font-size:calc(var(--wb-fs) - .5px)}
.dsh-wb-section{margin:16px 0 4px}
.dsh-wb-section-head{display:flex;align-items:center;gap:8px;margin-bottom:6px}
.dsh-wb-section-name{font-size:calc(var(--wb-fs) - 2px);letter-spacing:.1em;color:var(--wb-ink-3);text-transform:uppercase}
.dsh-wb-section-count{font-size:calc(var(--wb-fs) - 2px);color:var(--wb-ink-3);background:var(--wb-surface-2);
  border-radius:999px;padding:0 7px;line-height:17px;font-variant-numeric:tabular-nums}
.dsh-wb-section-head::after{content:'';flex:1;height:1px;background:var(--wb-line)}
.dsh-wb-strength{flex:none;font-size:calc(var(--wb-fs) - 2px);padding:1px 8px;border-radius:999px;
  border:1px solid transparent;font-variant-numeric:tabular-nums}
.dsh-wb-strength[data-tone=hard]{background:var(--wb-accent);color:#fff;border-color:var(--wb-accent)}
.dsh-wb-strength[data-tone=soft]{background:var(--wb-accent-soft);color:var(--wb-accent-strong);border-color:#eccbbd}
.dsh-wb-strength[data-tone=watch]{background:var(--wb-surface-2);color:var(--wb-ink-3);border-color:var(--wb-line)}
.dsh-wb-strength[data-tone=none]{background:transparent;color:var(--wb-ink-3);border-color:var(--wb-line)}
.dsh-wb-rule-actions{display:flex;gap:2px;flex:none;opacity:.55;transition:opacity .15s}
.dsh-wb-rule:hover .dsh-wb-rule-actions{opacity:1}
.dsh-wb-rule[data-strength=hard]{border-left:3px solid var(--wb-accent)}
.dsh-wb-rule[data-strength=soft]{border-left:3px solid #e6c0ae}
.dsh-wb-rule[data-strength=watch]{border-left:3px solid var(--wb-line-strong)}
.dsh-wb-rule-editlabel{font-size:calc(var(--wb-fs) - 2px);color:var(--wb-accent-strong)}
.dsh-wb-field-label{display:block;font-size:calc(var(--wb-fs) - 2px);color:var(--wb-ink-3);margin-bottom:3px;letter-spacing:.04em}
.dsh-wb-kv{display:grid;grid-template-columns:56px 1fr;gap:4px 10px;margin:8px 0 0}
.dsh-wb-kv dt{font-size:calc(var(--wb-fs) - 2px);color:var(--wb-ink-3)}
.dsh-wb-kv dd{margin:0;font-size:calc(var(--wb-fs) - 1px);color:var(--wb-ink-2);line-height:1.65}
.dsh-wb-btn[data-tone=outline]{height:28px;padding:0 12px;border-color:var(--wb-line-strong);background:var(--wb-surface);color:var(--wb-ink-2);font-size:calc(var(--wb-fs) - 1px)}
.dsh-wb-btn[data-tone=outline]:hover{background:var(--wb-surface-2);color:var(--wb-ink);border-color:var(--wb-line-strong)}
.dsh-wb-icon-btn{width:28px;padding:0}

/* ================= Reading 分頁 =================
   橫排閱讀（writing-mode:horizontal-tb）。側欄常常只有 300–400px，
   所以欄寬用 max-width 夾住、左右留白固定，字級與行高交給 Aa 面板。
   三種主題只換一組變數，不動宿主的 --dsw-* 主題層。 */
.dsh-wb-body[data-mode=reader]{overflow:hidden;padding:0;gap:0}
.dsh-wb-reader{position:relative;flex:1;min-height:0;display:flex;flex-direction:column;background:var(--dsh-wb-reader-bg);color:var(--dsh-wb-reader-ink)}
.dsh-wb-reader[data-theme=light]{--dsh-wb-reader-bg:#fbfbfa;--dsh-wb-reader-ink:#1c1c1a;--dsh-wb-reader-dim:#6f6d66;--dsh-wb-reader-line:#e6e4dd;--dsh-wb-reader-panel:#f2f1ec}
.dsh-wb-reader[data-theme=sepia]{--dsh-wb-reader-bg:#f6ecd8;--dsh-wb-reader-ink:#3b3226;--dsh-wb-reader-dim:#8a7c64;--dsh-wb-reader-line:#e3d5ba;--dsh-wb-reader-panel:#efe3ca}
.dsh-wb-reader[data-theme=dark]{--dsh-wb-reader-bg:#1b1b1a;--dsh-wb-reader-ink:#d9d6cf;--dsh-wb-reader-dim:#8f8c85;--dsh-wb-reader-line:#33322f;--dsh-wb-reader-panel:#242422}
/* 頂欄已移除：只剩 28px 的 ☰（左）與 Aa（右），預設很淡，滑鼠進來才亮。 */
.dsh-wb-reader-tools{flex:none;display:flex;align-items:center;justify-content:space-between;height:28px;padding:0 8px;border-bottom:1px solid var(--dsh-wb-reader-line);background:transparent;opacity:.4;transition:opacity .18s}
.dsh-wb-reader-tools[data-idle=true]{opacity:.2}
.dsh-wb-reader-tools:hover,.dsh-wb-reader-tools:focus-within{opacity:1}
.dsh-wb-reader-icon{flex:none;width:22px;height:22px;display:inline-flex;align-items:center;justify-content:center;border:0;border-radius:5px;background:transparent;color:var(--dsh-wb-reader-dim);font:inherit;font-size:calc(var(--wb-fs) - 1px);cursor:pointer;padding:0;line-height:1}
.dsh-wb-reader-icon:hover{background:rgba(128,128,128,.14);color:var(--dsh-wb-reader-ink)}
.dsh-wb-reader-icon[data-on=true]{color:var(--dsh-wb-reader-ink);background:rgba(128,128,128,.16)}
.dsh-wb-reader-scroll{flex:1;min-height:0;overflow:auto;padding:18px 0 34px;overscroll-behavior:contain}
.dsh-wb-reader-text{max-width:34em;margin:0 auto;padding:0 18px;writing-mode:horizontal-tb;
  font-family:"Tiempos Text","Source Serif 4","Source Serif Pro",Charter,Georgia,"Songti SC","STSong",serif;
  font-size:var(--dsh-wb-reader-fs,17px);line-height:var(--dsh-wb-reader-lh,1.9);letter-spacing:.012em;
  white-space:pre-wrap;overflow-wrap:anywhere;word-break:break-word}
.dsh-wb-reader-text p{margin:0 0 .55em;text-indent:2em}
/* 連續閱讀：同一個捲動容器裡連續排列多章。預設章與章之間只有一條極淡細線，
   打開「顯示章名」才補一行小字章名。節點高度會影響 scrollTop 補償，
   所以間距一律寫在 padding 裡、不用 margin 疊加。 */
.dsh-wb-reader-sec{position:relative}
.dsh-wb-reader-sechead{max-width:34em;margin:0 auto;display:flex;align-items:baseline;justify-content:space-between;gap:10px;
  padding:22px 18px 8px;border-top:1px solid var(--dsh-wb-reader-line)}
.dsh-wb-reader-sec:first-of-type .dsh-wb-reader-sechead{padding-top:0;border-top:0}
/* 預設不顯示章名：章節之間只剩一條極淡細線（::before 留在 padding 內，量高度不會漏算）。 */
.dsh-wb-reader-sechead[data-bare=true]{display:block;padding:28px 18px 0;border-top:0}
.dsh-wb-reader-sechead[data-bare=true]::before{content:'';display:block;height:1px;background:var(--dsh-wb-reader-line);margin:0 0 22px}
.dsh-wb-reader-sec:first-of-type .dsh-wb-reader-sechead[data-bare=true]{padding-top:0}
.dsh-wb-reader-sec:first-of-type .dsh-wb-reader-sechead[data-bare=true]::before{display:none}
.dsh-wb-reader-sectitle{min-width:0;font-size:calc(var(--wb-fs) - 1px);font-weight:400;color:var(--dsh-wb-reader-dim);letter-spacing:.02em;
  overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.dsh-wb-reader-status{max-width:34em;margin:0 auto;padding:26px 18px 34px;text-align:center;letter-spacing:.04em;
  font-size:calc(var(--wb-fs) - 2px);color:var(--dsh-wb-reader-dim);opacity:.75}
.dsh-wb-reader-status[data-kind=end]{letter-spacing:.1em}
.dsh-wb-reader-note{margin-top:4px;font-size:calc(var(--wb-fs) - 3px);letter-spacing:.02em;opacity:.8}
/* 底部只剩 2px 進度線：無底色、無文字、無百分比，顏色用極淡的邊框色。 */
.dsh-wb-reader-foot{flex:none;padding:0;border-top:0;background:transparent}
.dsh-wb-reader-track{height:2px;border-radius:0;background:transparent;overflow:hidden}
.dsh-wb-reader-fill{height:100%;border-radius:0;background:var(--dsh-wb-reader-line);transition:width .18s}
.dsh-wb-reader-libbar{flex:none;display:flex;align-items:center;gap:8px;padding:10px 14px 6px}
.dsh-wb-reader-libnote{flex:1;min-width:0;font-size:calc(var(--wb-fs) - 2px);color:var(--dsh-wb-reader-dim);line-height:1.5}
.dsh-wb-reader-lib{flex:1;min-height:0;overflow:auto;padding:0 14px 18px}
.dsh-wb-reader-book{display:flex;align-items:center;gap:6px;width:100%;box-sizing:border-box;padding:9px 2px;border-bottom:1px solid var(--dsh-wb-reader-line);background:transparent;text-align:left;font:inherit;color:inherit;cursor:pointer}
.dsh-wb-reader-book:hover{background:rgba(128,128,128,.08)}
.dsh-wb-reader-book-main{flex:1;min-width:0}
.dsh-wb-reader-book-title{font-size:calc(var(--wb-fs) - .5px);font-weight:600;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.dsh-wb-reader-book-meta{margin-top:2px;font-size:calc(var(--wb-fs) - 2px);color:var(--dsh-wb-reader-dim);font-variant-numeric:tabular-nums}
.dsh-wb-reader-pct{flex:none;font-size:calc(var(--wb-fs) - 2px);color:var(--dsh-wb-reader-dim);font-variant-numeric:tabular-nums}
.dsh-wb-reader-del{flex:none;width:26px;height:26px;display:inline-flex;align-items:center;justify-content:center;border:0;border-radius:7px;background:transparent;color:var(--dsh-wb-reader-dim);cursor:pointer;padding:0;opacity:0;transition:opacity .12s}
.dsh-wb-reader-book:hover .dsh-wb-reader-del,.dsh-wb-reader-book:focus-within .dsh-wb-reader-del{opacity:.7}
.dsh-wb-reader-del:hover{opacity:1;color:#b4533b;background:rgba(180,83,59,.12)}
.dsh-wb-reader-empty{padding:24px 4px;color:var(--dsh-wb-reader-dim);font-size:calc(var(--wb-fs) - 1px);line-height:1.75}
.dsh-wb-reader-drop{position:absolute;inset:8px;z-index:40;display:flex;align-items:center;justify-content:center;border:2px dashed var(--wb-accent);border-radius:12px;background:rgba(217,119,87,.1);color:var(--wb-accent-strong);font-size:calc(var(--wb-fs) - 1px);pointer-events:none}
.dsh-wb-reader-drawer{position:absolute;top:0;right:0;bottom:0;width:min(80%,260px);z-index:30;display:flex;flex-direction:column;border-left:1px solid var(--dsh-wb-reader-line);background:var(--dsh-wb-reader-panel);box-shadow:-8px 0 22px rgba(0,0,0,.14)}
.dsh-wb-reader-drawer-head{flex:none;padding:6px 8px 8px;border-bottom:1px solid var(--dsh-wb-reader-line)}
.dsh-wb-reader-drawer-bar{display:flex;align-items:center;justify-content:space-between;gap:6px}
.dsh-wb-reader-drawer-label{font-size:calc(var(--wb-fs) - 2px);color:var(--dsh-wb-reader-dim);letter-spacing:.02em}
.dsh-wb-reader-drawer-title{margin-top:2px;font-size:calc(var(--wb-fs) - 1px);font-weight:400;color:var(--dsh-wb-reader-ink);
  overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.dsh-wb-reader-drawer-meta{margin-top:1px;font-size:calc(var(--wb-fs) - 2px);color:var(--dsh-wb-reader-dim);font-variant-numeric:tabular-nums}
.dsh-wb-reader-back{height:22px;padding:0 4px;border:0;border-radius:5px;background:transparent;color:var(--dsh-wb-reader-dim);font:inherit;font-size:calc(var(--wb-fs) - 2px);cursor:pointer}
.dsh-wb-reader-back:hover{background:rgba(128,128,128,.14);color:var(--dsh-wb-reader-ink)}
.dsh-wb-reader-drawer-body{flex:1;min-height:0;overflow:auto;padding:4px 6px 14px}
.dsh-wb-reader-toc{display:block;width:100%;box-sizing:border-box;padding:6px 8px;border:0;border-radius:7px;background:transparent;color:var(--dsh-wb-reader-dim);font:inherit;font-size:calc(var(--wb-fs) - 2px);text-align:left;cursor:pointer;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.dsh-wb-reader-toc:hover{background:rgba(128,128,128,.14);color:var(--dsh-wb-reader-ink)}
.dsh-wb-reader-toc[data-active=true]{background:rgba(128,128,128,.16);color:var(--dsh-wb-reader-ink)}
.dsh-wb-reader-field{display:flex;align-items:center;justify-content:space-between;gap:8px;padding:8px;font-size:calc(var(--wb-fs) - 2px);color:var(--dsh-wb-reader-dim)}
.dsh-wb-reader-seg{display:inline-flex;gap:2px}
.dsh-wb-reader-seg button{height:24px;min-width:26px;padding:0 7px;border:1px solid var(--dsh-wb-reader-line);border-radius:6px;background:transparent;color:var(--dsh-wb-reader-dim);font:inherit;font-size:calc(var(--wb-fs) - 2px);cursor:pointer}
.dsh-wb-reader-seg button[data-on=true]{background:var(--wb-accent);border-color:var(--wb-accent);color:#fff}
.dsh-wb-reader-mini{height:24px;padding:0 9px;border:1px solid var(--dsh-wb-reader-line);border-radius:6px;background:transparent;color:var(--dsh-wb-reader-dim);font:inherit;font-size:calc(var(--wb-fs) - 2px);cursor:pointer}
.dsh-wb-reader-mini:hover{background:rgba(128,128,128,.12);color:var(--dsh-wb-reader-ink)}
.dsh-wb-reader-ask{margin:10px 14px 0;padding:8px 10px;border:1px solid var(--wb-accent);border-radius:9px;background:rgba(217,119,87,.08);font-size:calc(var(--wb-fs) - 2px);line-height:1.6}

/* ================= 筆記（每日頁 / 隨手記） ================= */
.dsh-wb-notes-bar{display:flex;gap:6px;align-items:center;margin-bottom:6px}
.dsh-wb-notes-title{flex:1;min-width:0;font-size:calc(var(--wb-fs) - 1px);font-weight:600;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.dsh-wb-notes-quick{display:flex;gap:4px;margin-bottom:8px}
.dsh-wb-notes-quick .dsh-wb-input{flex:1;min-width:0}
.dsh-wb-notes-list{max-height:240px;overflow:auto;border:1px solid var(--dsw-alias-border-l1);border-radius:8px;margin-bottom:8px}
.dsh-wb-notes-item{display:flex;justify-content:space-between;gap:8px;width:100%;box-sizing:border-box;padding:6px 9px;border:0;background:transparent;color:inherit;font:inherit;font-size:calc(var(--wb-fs) - 1px);text-align:left;cursor:pointer}
.dsh-wb-notes-item:hover{background:var(--dsw-alias-bg-layer-2)}
.dsh-wb-notes-item[data-active=true]{background:var(--dsw-alias-bg-layer-2);font-weight:600}
.dsh-wb-notes-meta{flex:none;font-size:calc(var(--wb-fs) - 3px);color:var(--dsw-alias-label-secondary)}
.dsh-wb-notes-edit{width:100%;min-height:340px;box-sizing:border-box;padding:9px;border:1px solid var(--dsw-alias-border-l2);border-radius:8px;background:var(--dsw-alias-bg-layer-1);color:inherit;font-family:ui-monospace,SFMono-Regular,Menlo,monospace;font-size:calc(var(--wb-fs) - 1px);line-height:1.7;resize:vertical}
.dsh-wb-md-item{display:flex;gap:6px;align-items:flex-start;line-height:1.75;margin:2px 0}
.dsh-wb-md-item input{margin:5px 0 0;flex:none;accent-color:var(--dsw-alias-brand-primary);cursor:pointer}
.dsh-wb-md-bullet{flex:none;width:10px;color:var(--dsw-alias-label-secondary);text-align:center}
.dsh-wb-md-done{text-decoration:line-through;color:var(--dsw-alias-label-secondary)}
.dsh-wb-md-strike{text-decoration:line-through;opacity:.75}
.dsh-wb-md-mark{background:var(--dsw-alias-bg-layer-2);padding:0 2px;border-radius:3px}
.dsh-wb-md-quote{margin:6px 0;padding:2px 0 2px 10px;border-left:3px solid var(--dsw-alias-border-l2);color:var(--dsw-alias-label-secondary)}
.dsh-wb-md-callout{font-weight:600;color:var(--dsw-alias-label-primary);margin-bottom:2px}
.dsh-wb-md-code{overflow:auto;padding:8px;border-radius:8px;background:var(--dsw-alias-bg-layer-2);font-family:ui-monospace,SFMono-Regular,Menlo,monospace;font-size:calc(var(--wb-fs) - 2px);line-height:1.6;margin:6px 0;white-space:pre-wrap}
.dsh-wb-md-table{width:100%;border-collapse:collapse;margin:6px 0;font-size:calc(var(--wb-fs) - 1px)}
.dsh-wb-md-table th,.dsh-wb-md-table td{border:1px solid var(--dsw-alias-border-l1);padding:4px 6px;text-align:left;vertical-align:top}
.dsh-wb-md-table th{background:var(--dsw-alias-bg-layer-2);font-weight:600}
.dsh-wb-md-tag{color:var(--dsw-alias-brand-primary)}
`

    function StyleDefs() {
      return h('style', { 'data-dsh-workbench': 'style' }, CSS)
    }

    /**
     * 把樣式裝到 document.head 一次。
     * 早先只在面板裡注入，導致「標題欄按鈕」在面板沒打開時完全沒有樣式（看著像灰色小點）。
     */
    let stylesInstalled = false
    function ensureStyles() {
      if (stylesInstalled) return
      if (typeof document === 'undefined' || document.head == null) return
      if (typeof document.getElementById !== 'function' || typeof document.createElement !== 'function') return
      if (document.getElementById('dsh-workbench-styles') !== null) {
        stylesInstalled = true
        return
      }
      const style = document.createElement('style')
      style.id = 'dsh-workbench-styles'
      // :root 給字號變量一個默認值：面板外（標題欄按鈕）沒有面板根節點可繼承
      style.textContent = ':root{--wb-fs:13px}\n' + CSS
      document.head.appendChild(style)
      stylesInstalled = true
    }

    function pickLanguage(snapshot) {
      if (snapshot === null || typeof snapshot !== 'object') return 'zh'
      const raw = snapshot.locale || snapshot.language || snapshot.id || snapshot.active || ''
      return typeof raw === 'string' ? raw.toLowerCase() : 'zh'
    }

    function Icon({ size = 16 }) {
      return h(
        'svg',
        { width: size, height: size, viewBox: '0 0 16 16', fill: 'none', 'aria-hidden': true },
        h('path', {
          d: 'M2.5 6.2h11M3.8 6.2v6.1M12.2 6.2v6.1M2.5 12.3h11',
          stroke: 'currentColor', strokeWidth: 1.3, strokeLinecap: 'round', strokeLinejoin: 'round',
        }),
        h('rect', { x: 5.1, y: 3.1, width: 2.9, height: 2.2, rx: 0.6, stroke: 'currentColor', strokeWidth: 1.1 }),
        h('rect', { x: 8.9, y: 3.1, width: 2.2, height: 2.2, rx: 0.6, stroke: 'currentColor', strokeWidth: 1.1 }),
      )
    }

    /* ------------------------------------------------------------ 純工具 */

    async function api(path, options) {
      const request = { credentials: 'same-origin', ...options }
      if (request.body !== undefined && typeof request.body !== 'string') {
        request.body = JSON.stringify(request.body)
        request.headers = { 'content-type': 'application/json', ...(options && options.headers) }
      }
      const response = await fetch(API + path, request)
      let body = null
      try {
        body = await response.json()
      } catch {
        body = null
      }
      if (!response.ok || body === null || body.ok === false) {
        const message = body && body.message ? body.message : 'HTTP ' + response.status
        const code = body && body.code ? body.code : 'http_' + response.status
        const error = new Error(message)
        error.code = code
        throw error
      }
      return body
    }

    async function copyText(text) {
      try {
        await navigator.clipboard.writeText(text)
        return true
      } catch {
        try {
          const area = document.createElement('textarea')
          area.value = text
          area.style.position = 'fixed'
          area.style.opacity = '0'
          document.body.appendChild(area)
          area.select()
          const ok = document.execCommand('copy')
          document.body.removeChild(area)
          return ok
        } catch {
          return false
        }
      }
    }

    function formatTime(ms) {
      if (typeof ms !== 'number' || !Number.isFinite(ms) || ms === 0) return '—'
      const date = new Date(ms)
      if (Number.isNaN(date.getTime())) return '—'
      const pad = (n) => String(n).padStart(2, '0')
      return date.getFullYear() + '-' + pad(date.getMonth() + 1) + '-' + pad(date.getDate()) + ' ' + pad(date.getHours()) + ':' + pad(date.getMinutes())
    }

    /** 草稿文本；讀不出來時返回 undefined（調用方必須按"未知"處理，絕不當成空草稿覆蓋掉）。 */
    function draftOf(state) {
      if (state === null || typeof state !== 'object') return undefined
      for (const key of ['draft', 'text', 'value']) {
        if (typeof state[key] === 'string') return state[key]
      }
      return undefined
    }

    /* ---------------------------------------------------- Markdown 渲染 */

    /** 拆 frontmatter（--- 包住的屬性）與正文。 */
    function parseFrontmatter(text) {
      const src = String(text ?? '')
      if (!src.startsWith('---')) return { properties: [], body: src }
      const end = src.indexOf('\n---', 3)
      if (end < 0) return { properties: [], body: src }
      const properties = []
      for (const line of src.slice(3, end).split(/\r?\n/)) {
        const match = line.match(/^([A-Za-z0-9_\u4e00-\u9fa5.-]+)\s*:\s*(.*)$/)
        if (match !== null) properties.push({ key: match[1], value: match[2].replace(/^["']|["']$/g, '') })
      }
      return { properties, body: src.slice(end + 4) }
    }

    /** 極簡 Markdown 分塊：標題 / 段落 / 列表 / 分隔線。夠讀這些 SOP 筆記，不引第三方庫。 */
    function markdownBlocks(text) {
      const blocks = []
      let list = null
      let para = []
      const flushPara = () => {
        if (para.length > 0) {
          blocks.push({ type: 'p', text: para.join(' ') })
          para = []
        }
      }
      const flushList = () => {
        if (list !== null) {
          blocks.push(list)
          list = null
        }
      }
      for (const raw of String(text ?? '').split(/\r?\n/)) {
        const line = raw.replace(/\s+$/, '')
        if (line.trim() === '') { flushPara(); flushList(); continue }
        const hash = line.match(/^(#{1,6})\s+(.+)$/)
        if (hash !== null) { flushPara(); flushList(); blocks.push({ type: 'h', level: hash[1].length, text: hash[2] }); continue }
        const bold = line.match(/^\*\*(.+?)\*\*\s*$/)
        if (bold !== null) { flushPara(); flushList(); blocks.push({ type: 'h', level: 3, text: bold[1] }); continue }
        if (/^\s*([-*_])\1{2,}\s*$/.test(line)) { flushPara(); flushList(); blocks.push({ type: 'hr' }); continue }
        if (/^\s*Image\s*$/i.test(line)) { flushPara(); flushList(); continue }
        const item = line.match(/^\s*(?:[-*·]|\d+[.)])\s+(.*)$/)
        if (item !== null) {
          flushPara()
          if (list === null) list = { type: 'list', items: [] }
          list.items.push(item[1])
          continue
        }
        flushList()
        para.push(line.trim())
      }
      flushPara()
      flushList()
      return blocks
    }

    /** 行內：**粗體** / `代碼` / [[雙鏈]] / ![[圖片]]。 */
    function inlineNodes(text, keyPrefix) {
      const nodes = []
      const pattern = /(!?\[\[([^\]]+)\]\])|(\*\*([^*]+)\*\*)|(`([^`]+)`)/g
      let last = 0
      let index = 0
      let match
      while ((match = pattern.exec(text)) !== null) {
        if (match.index > last) nodes.push(text.slice(last, match.index))
        if (match[1] !== undefined) {
          const isImage = match[1].charAt(0) === '!'
          nodes.push(h('span', { key: keyPrefix + '-' + (index++), className: 'dsh-wb-wikilink' }, (isImage ? '圖片 ' : '') + match[2]))
        } else if (match[3] !== undefined) {
          nodes.push(h('strong', { key: keyPrefix + '-' + (index++) }, match[4]))
        } else {
          nodes.push(h('code', { key: keyPrefix + '-' + (index++), className: 'dsh-wb-code' }, match[6]))
        }
        last = pattern.lastIndex
      }
      if (last < text.length) nodes.push(text.slice(last))
      return nodes
    }

    function MarkdownBody({ text, t }) {
      const parsed = parseFrontmatter(text)
      const blocks = markdownBlocks(parsed.body)
      return h('div', { className: 'dsh-wb-md' },
        parsed.properties.length > 0
          ? h('div', { className: 'dsh-wb-props' },
              h('div', { className: 'dsh-wb-props-title' }, t('sop.props')),
              parsed.properties.map((property, index) => h('div', { key: index, className: 'dsh-wb-prop' },
                h('span', { className: 'dsh-wb-prop-key' }, property.key),
                h('span', { className: 'dsh-wb-prop-value' }, property.value),
              )),
            )
          : null,
        blocks.map((block, index) => {
          if (block.type === 'h') {
            return h('div', { key: index, className: 'dsh-wb-md-h dsh-wb-md-h' + Math.min(block.level, 4) }, inlineNodes(block.text, 'h' + index))
          }
          if (block.type === 'hr') return h('hr', { key: index, className: 'dsh-wb-md-hr' })
          if (block.type === 'list') {
            return h('ul', { key: index, className: 'dsh-wb-md-ul' },
              block.items.map((item, itemIndex) => h('li', { key: itemIndex }, inlineNodes(item, 'li' + index + '-' + itemIndex))),
            )
          }
          return h('p', { key: index, className: 'dsh-wb-md-p' }, inlineNodes(block.text, 'p' + index))
        }),
      )
    }

    return {
      inject: ['slots'],
      apply(ctx) {
        const localeStore = {
          subscribe(listener) {
            try {
              const off = ctx.locale.subscribe(listener)
              return typeof off === 'function' ? off : () => {}
            } catch {
              return () => {}
            }
          },
          getSnapshot() {
            try {
              const snapshot = typeof ctx.locale.getSnapshot === 'function' ? ctx.locale.getSnapshot() : ctx.locale.getLocale()
              return pickLanguage(snapshot)
            } catch {
              return 'zh'
            }
          },
        }

        function useLanguage() {
          return React.useSyncExternalStore(localeStore.subscribe, localeStore.getSnapshot, () => 'zh')
        }

        function makeT(language) {
          const dict = String(language || '').startsWith('en') ? EN : ZH
          return (key) => (dict[key] !== undefined ? dict[key] : ZH[key] !== undefined ? ZH[key] : key)
        }

        /* -------------------------------------------------------- 打開標籤頁 */

        /** 惰取一個客戶端服務；沒有就返回 undefined。 */
        function getService(key) {
          try {
            return typeof ctx.get === 'function' ? ctx.get(key) : undefined
          } catch {
            return undefined
          }
        }

        /**
         * 試著把工作臺放進當前會話的右欄。
         * **絕不調用 layout.openRightbar** —— 強行展開會留下「顯示著卻沒標籤」的空殼，
         * 框架據此把自己的側欄開關藏起來，用戶看到的是整條右欄消失。
         */
        function placeInSidebar() {
          const sidebar = getService('sidebarRight')
          if (sidebar === null || typeof sidebar !== 'object' || typeof sidebar.openResource !== 'function') return false
          try {
            sidebar.openResource(TAB_ADDRESS, { kind: TAB_KIND })
            return true
          } catch (error) {
            console.warn('[dsh-workbench] 右欄放不進標籤，改用浮層：', error instanceof Error ? error.message : String(error))
            return false
          }
        }

        /**
         * 全屏工作臺：掛在 DSH 官方的 `shell.overlay` 槽位上（框架負責層級與生命週期），
         * 由 ⌥W 或側欄放不進去時觸發。比自建 document.body root 更穩。
         */
        const fullOverlay = { open: false, panelProps: {}, listeners: new Set() }
        function emitOverlay() {
          for (const listener of fullOverlay.listeners) {
            try {
              listener()
            } catch {
              // 單個訂閱者出錯不影響其它
            }
          }
        }
        function openFullWorkbench(panelProps) {
          fullOverlay.open = true
          fullOverlay.panelProps = panelProps ?? fullOverlay.panelProps ?? {}
          emitOverlay()
        }
        function closeFullWorkbench() {
          fullOverlay.open = false
          emitOverlay()
        }
        function toggleFullWorkbench() {
          if (fullOverlay.open) closeFullWorkbench()
          else openFullWorkbench(activeSession.panelProps)
        }

        /** 最近一次渲染的會話信息：快捷鍵呼出時用它拿到 sessionId 與輸入框能力。 */
        const activeSession = { sessionId: null, panelProps: {} }

        /** shell.overlay 的宿主組件。 */
        function FullWorkbenchHost() {
          const [, force] = React.useState(0)
          React.useEffect(() => {
            const listener = () => force((value) => value + 1)
            fullOverlay.listeners.add(listener)
            return () => fullOverlay.listeners.delete(listener)
          }, [])
          return fullOverlay.open
            ? h(WorkbenchOverlay, { onClose: closeFullWorkbench, panelProps: fullOverlay.panelProps })
            : null
        }

        /** 兜底浮層：不依賴右欄，任意會話都能用。 */
        function WorkbenchOverlay({ onClose, panelProps }) {
          React.useEffect(() => {
            const onKey = (event) => {
              if (event.key === 'Escape') onClose()
            }
            window.addEventListener('keydown', onKey)
            return () => window.removeEventListener('keydown', onKey)
          }, [onClose])
          return h('div', { className: 'dsh-wb-overlay', onClick: onClose },
            h('div', { className: 'dsh-wb-overlay-panel', onClick: (event) => event.stopPropagation() },
              h('div', { className: 'dsh-wb-overlay-bar' },
                h('span', { className: 'dsh-wb-overlay-title' }, '工作臺'),
                h('button', { type: 'button', className: 'dsh-wb-btn', 'data-tone': 'quiet', onClick: onClose }, '關閉'),
              ),
              h('div', { className: 'dsh-wb-overlay-body' }, h(WorkbenchPanel, panelProps)),
            ),
          )
        }

        ensureStyles()

        let tabTypeRegistered = false
        function registerTabType() {
          if (tabTypeRegistered) return
          const tabs = getService('sidebarRightTabs')
          if (tabs === null || typeof tabs !== 'object' || typeof tabs.register !== 'function') return
          tabTypeRegistered = true
          try {
            ctx.effect(() => {
              const dispose = tabs.register.call(tabs, {
                id: TAB_ID,
                kind: TAB_KIND,
                patterns: [ADDRESS_PREFIX + '**'],
                title: () => {
                  try {
                    return makeT(localeStore.getSnapshot())('tab.title')
                  } catch {
                    return '工作臺'
                  }
                },
                canOpen: (address) => {
                  try {
                    return typeof address === 'string' && address.startsWith(ADDRESS_PREFIX)
                  } catch {
                    return false
                  }
                },
              })
              return typeof dispose === 'function' ? dispose : () => {}
            }, 'dsh-workbench: tab type')
          } catch (error) {
            console.warn('[dsh-workbench] 標籤類型註冊失敗：', error instanceof Error ? error.message : String(error))
          }
        }
        registerTabType()
        if (typeof ctx.inject === 'function') {
          try {
            ctx.inject(['sidebarRightTabs'], () => registerTabType())
          } catch {
            // 服務晚掛載的時序差異，忽略
          }
        }

        /** 把客戶端異常寫到 Host 的日誌文件，便於事後定位（界面裡看不到 console）。 */
        function reportError(where, error) {
          try {
            void fetch(API + '/client-log', {
              method: 'POST',
              headers: { 'content-type': 'application/json' },
              body: JSON.stringify({
                where,
                message: error instanceof Error ? error.message : String(error),
                stack: error instanceof Error ? (error.stack ?? '') : '',
              }),
              keepalive: true,
            })
          } catch {
            // 上報失敗不影響功能
          }
        }
        // React 的渲染異常不走 window.error，而是 console.error —— 這裡劫持一份。
        try {
          const originalConsoleError = console.error.bind(console)
          console.error = (...args) => {
            try {
              const text = args
                .map((item) => (item instanceof Error ? (item.stack ?? item.message) : String(item)))
                .join(' ')
              if (text.includes('dsh-workbench') || text.includes('WorkbenchPanel') || text.includes('dsh-wb')) {
                reportError('console.error', text)
              }
            } catch {
              // 劫持自身不能出錯
            }
            originalConsoleError(...args)
          }
        } catch {
          // 拿不到 console 就算了
        }

        try {
          window.addEventListener('error', (event) => {
            const message = String(event.message ?? '')
            if (message.includes('dsh-workbench') || event.error !== null) reportError('window.error', event.error ?? message)
          })
          window.addEventListener('unhandledrejection', (event) => {
            reportError('unhandledrejection', event.reason)
          })
        } catch {
          // 瀏覽器不支持就算了
        }

        /* --------------------------------------------------------- 頭部按鈕 */

        function HeaderButton(props) {
          const t = makeT(useLanguage())
          React.useEffect(() => {
            activeSession.sessionId = props?.sessionId ?? null
            activeSession.panelProps = props ?? {}
          })
          return h('button',
            {
              type: 'button',
              className: 'dsh-wb-btn dsh-wb-icon-btn',
              title: t('header.open'),
              'aria-label': t('header.open'),
              onClick: () => { if (!placeInSidebar()) openFullWorkbench(props) },
            },
            h(Icon, null),
          )
        }

        /** 新會話（還沒有消息）時也會顯示的緊湊入口：空會話沒有會話頭部，圖標按鈕在那兒看不到。 */
        function HeroWorkbenchButton(props) {
          const t = makeT(useLanguage())
          React.useEffect(() => {
            activeSession.sessionId = props?.sessionId ?? null
            activeSession.panelProps = props ?? {}
          })
          return h('button',
            {
              type: 'button',
              className: 'dsh-wb-btn',
              title: t('header.open'),
              onClick: () => { if (!placeInSidebar()) openFullWorkbench(props) },
            },
            h(Icon, { size: 14 }),
            h('span', { style: { marginLeft: '2px' } }, t('tab.title')),
          )
        }

        // 全屏工作臺（shell.overlay）+ ⌥W 熱鍵
        try {
          ctx.slots.inject('shell.overlay', () => {
            try {
              return ctx.slots.register({ name: 'shell.overlay', id: 'dsh-workbench-full' }, FullWorkbenchHost)
            } catch (error) {
              console.warn('[dsh-workbench] 全屏槽位註冊失敗：', error instanceof Error ? error.message : String(error))
              return () => {}
            }
          })
        } catch {
          // 某些版本沒有 shell.overlay
        }

        try {
          const onKeyDown = (event) => {
            const isW = event.code === 'KeyW' || event.key === 'w' || event.key === 'W'
            if (event.altKey && !event.ctrlKey && !event.metaKey && isW) {
              event.preventDefault()
              toggleFullWorkbench()
              return
            }
            if (event.key === 'Escape' && fullOverlay.open) {
              event.preventDefault()
              closeFullWorkbench()
            }
          }
          window.addEventListener('keydown', onKeyDown, true)
        } catch {
          // 沒有 window 就算了
        }

        ctx.slots.inject('conversation.session.header.actions', () => {
          try {
            return ctx.slots.register(
              { name: 'conversation.session.header.actions', id: 'dsh-workbench', order: 15 },
              HeaderButton,
            )
          } catch (error) {
            console.warn('[dsh-workbench] 會話頭部按鈕註冊失敗：', error instanceof Error ? error.message : String(error))
            return () => {}
          }
        })

        ctx.slots.inject('conversation.hero.options', () => {
          try {
            return ctx.slots.register({ name: 'conversation.hero.options', id: 'dsh-workbench', order: 12 }, HeroWorkbenchButton)
          } catch (error) {
            console.warn('[dsh-workbench] 新會話入口註冊失敗：', error instanceof Error ? error.message : String(error))
            return () => {}
          }
        })

        /* ------------------------------------------------------------- 殼 */

        function CardShell({ title, state, stateText, actions, children, note, t, fill = false }) {
          return h(
            'section',
            { className: fill ? 'dsh-wb-card dsh-wb-card-fill' : 'dsh-wb-card' },
            h(
              'header',
              { className: 'dsh-wb-card-head' },
              h('h3', null, title),
              stateText !== undefined ? h('span', { className: 'dsh-wb-chip', 'data-state': state ?? 'idle' }, stateText) : null,
              h('div', { className: 'dsh-wb-card-actions' }, actions),
            ),
            h('div', { className: 'dsh-wb-card-body' }, children),
            note !== undefined && note !== null ? h('p', { className: 'dsh-wb-note' }, note) : null,
          )
        }

        /** 讀草稿：老版本沒有 useInput、或 selector 形態不同，都只當"讀不出來"。 */
        function readDraft(useInput) {
          if (typeof useInput !== 'function') return undefined
          try {
            const value = useInput(draftOf)
            return typeof value === 'string' ? value : undefined
          } catch {
            return undefined
          }
        }

        /**
         * DeepSeek 峰谷定價（官方腳註）：北京時間週一至週五 9:00–12:00、14:00–18:00 為高峰，
         * 其餘時段（含 12:00–14:00 午休、夜間、週末、法定節假日全天）為谷價，價格減半。
         * 節假日表按國務院 2026 年通知；2027 年安排通常 11 月才公佈，屆時補進 CN_HOLIDAY_RANGES。
         */
        const CN_HOLIDAY_RANGES = [
          ['2026-01-01', '2026-01-03'],
          ['2026-02-15', '2026-02-23'],
          ['2026-04-04', '2026-04-06'],
          ['2026-05-01', '2026-05-05'],
          ['2026-06-19', '2026-06-21'],
          ['2026-09-25', '2026-09-27'],
          ['2026-10-01', '2026-10-07'],
        ]

        const CN_HOLIDAYS = (() => {
          const set = new Set()
          for (const [from, to] of CN_HOLIDAY_RANGES) {
            const cursor = new Date(from + 'T00:00:00Z')
            const end = new Date(to + 'T00:00:00Z')
            while (cursor.getTime() <= end.getTime()) {
              set.add(cursor.toISOString().slice(0, 10))
              cursor.setUTCDate(cursor.getUTCDate() + 1)
            }
          }
          return set
        })()

        /** 把某個時刻換算成「北京時間的那一天/那一分鐘」。中國無夏令時，直接加 8 小時即可。 */
        function beijingParts(ms) {
          const shifted = new Date(ms + 8 * 3600 * 1000)
          return {
            key: shifted.toISOString().slice(0, 10),
            weekday: shifted.getUTCDay(),
            minutes: shifted.getUTCHours() * 60 + shifted.getUTCMinutes(),
          }
        }

        function isPeakPricing(ms) {
          const parts = beijingParts(ms)
          if (parts.weekday === 0 || parts.weekday === 6) return false
          if (CN_HOLIDAYS.has(parts.key)) return false
          const morning = parts.minutes >= 9 * 60 && parts.minutes < 12 * 60
          const afternoon = parts.minutes >= 14 * 60 && parts.minutes < 18 * 60
          return morning || afternoon
        }

        /** 下一次峰谷切換的時刻說明，例如「明天 09:00」。 */
        function nextPricingSwitch(nowMs) {
          const current = isPeakPricing(nowMs)
          for (let step = 1; step <= 8 * 24 * 60; step += 1) {
            const at = nowMs + step * 60000
            if (isPeakPricing(at) === current) continue
            const parts = beijingParts(at)
            const clock = String(Math.floor(parts.minutes / 60)).padStart(2, '0') + ':' + String(parts.minutes % 60).padStart(2, '0')
            const startOfToday = beijingParts(nowMs).key
            const startOfThat = beijingParts(at).key
            const dayDiff = Math.round((Date.parse(startOfThat) - Date.parse(startOfToday)) / 86400000)
            const dayLabel = dayDiff === 0 ? '今天' : dayDiff === 1 ? '明天' : dayDiff === 2 ? '後天' : ['周日', '週一', '週二', '週三', '週四', '週五', '週六'][parts.weekday]
            return dayLabel + ' ' + clock
          }
          return ''
        }

        function IconRefresh({ size = 15 }) {
          return h('svg', { width: size, height: size, viewBox: '0 0 16 16', fill: 'none', 'aria-hidden': true },
            h('path', { d: 'M13 8A5 5 0 1 1 11.5 4.5', stroke: 'currentColor', strokeWidth: 1.5, strokeLinecap: 'round' }),
            h('path', { d: 'M13 3.2v3.3H9.7', stroke: 'currentColor', strokeWidth: 1.5, strokeLinecap: 'round', strokeLinejoin: 'round' }),
          )
        }

        function IconPencil({ size = 14 }) {
          return h('svg', { width: size, height: size, viewBox: '0 0 16 16', fill: 'none', 'aria-hidden': true },
            h('path', { d: 'M10.8 2.9 13 5.1 5.6 12.5H3.4v-2.2z', stroke: 'currentColor', strokeWidth: 1.4, strokeLinejoin: 'round' }),
          )
        }


        function IconCopy({ size = 14 }) {
          return h('svg', { width: size, height: size, viewBox: '0 0 16 16', fill: 'none', 'aria-hidden': true },
            h('rect', { x: 5.2, y: 5.2, width: 8, height: 8, rx: 1.6, stroke: 'currentColor', strokeWidth: 1.4 }),
            h('path', { d: 'M10.6 3.2H4.2a1.6 1.6 0 0 0-1.6 1.6v6.4', stroke: 'currentColor', strokeWidth: 1.4, strokeLinecap: 'round' }),
          )
        }

        function IconTrash({ size = 15 }) {
          return h('svg', { width: size, height: size, viewBox: '0 0 16 16', fill: 'none', 'aria-hidden': true },
            h('path', { d: 'M3 4.5h10M6.5 4.5V3h3v1.5M4.5 4.5l.6 8h5.8l.6-8', stroke: 'currentColor', strokeWidth: 1.4, strokeLinecap: 'round', strokeLinejoin: 'round' }),
          )
        }


        function deepseekPricingNow() {
          const now = Date.now()
          const peak = isPeakPricing(now)
          const parts = beijingParts(now)
          const inLunch = parts.weekday >= 1 && parts.weekday <= 5 && !CN_HOLIDAYS.has(parts.key) && parts.minutes >= 12 * 60 && parts.minutes < 14 * 60
          return {
            peak,
            inLunch,
            next: nextPricingSwitch(now),
            label: peak ? '峰價' : (inLunch ? '谷價（午間）' : '谷價（半價）'),
          }
        }

        /* ------------------------------------------------------------ 正文 */

        function WorkbenchPanel(props) {
          props = props ?? {}
          ensureStyles()
          const language = useLanguage()
          const t = makeT(language)
          const [state, setState] = React.useState({ status: 'loading' })
          const [prompts, setPrompts] = React.useState({})
          const [pending, setPending] = React.useState(null)
          const [flash, setFlash] = React.useState(null)
          const [reloadKey, setReloadKey] = React.useState(0)
          const [activeId, setActiveId] = React.useState(null)
          const [query, setQuery] = React.useState('')
          const [search, setSearch] = React.useState({ status: 'idle' })
          const [focusNote, setFocusNote] = React.useState(null)
          const [focusMode, setFocusMode] = React.useState(false)
          /** 頂部刷新按鈕的計數：卡片據此重新拉取自己的數據（SOP 不再自帶刷新按鈕）。 */
          const [refreshTick, setRefreshTick] = React.useState(0)
          const [fontSize, setFontSize] = React.useState(() => {
            try {
              const stored = Number(window.localStorage.getItem('dsh-workbench:fontSize'))
              return Number.isFinite(stored) && stored >= 11 && stored <= 18 ? stored : 13
            } catch {
              return 13
            }
          })
          const [usage, setUsage] = React.useState({ deepseek: null })

          /**
           * DeepSeek 峰谷定價：角標按「當前時段」變色，每分鐘重算一次，
           * 跨過峰谷交界（9:00 / 12:00 / 14:00 / 18:00）時會自動翻轉。
           */
          const [, setClockTick] = React.useState(0)
          const sessionId = props.sessionId

          const draftRaw = readDraft(props.useInput)
          const draft = typeof draftRaw === 'string' ? draftRaw : null

          React.useEffect(() => {
            const timer = setInterval(() => setClockTick((value) => value + 1), 60000)
            return () => clearInterval(timer)
          }, [])

          React.useEffect(() => {
            try {
              window.localStorage.setItem('dsh-workbench:fontSize', String(fontSize))
            } catch {
              // 隱私模式下寫不了 localStorage 也不影響使用。
            }
          }, [fontSize])

          // 首次使用：還沒有配置 Obsidian 庫時，先顯示引導，不去請求那些會返回 409 的接口
          const [setup, setSetup] = React.useState(null)
          const [setupDraft, setSetupDraft] = React.useState({ vaultRoot: '', sopDir: 'SOP' })
          const [setupBusy, setSetupBusy] = React.useState(false)
          React.useEffect(() => {
            let alive = true
            api('/config').then(
              (data) => {
                if (!alive) return
                setSetup(data)
                if (data.configured !== true) setSetupDraft({ vaultRoot: '', sopDir: data.sopDir ?? 'SOP' })
              },
              () => { if (alive) setSetup({ configured: false, error: true }) },
            )
            return () => { alive = false }
          }, [])

          React.useEffect(() => {
            let alive = true
            if (setup === null || setup.configured !== true) return () => { alive = false }
            setState({ status: 'loading' })
            api('/overview').then(
              (data) => {
                if (!alive) return
                setState({ status: 'ready', data })
                setActiveId((current) => {
                  const inTabs = (Array.isArray(data.cards) ? data.cards : []).filter((card) => card.placement !== 'strip')
                  if (current !== null && inTabs.some((card) => card.id === current)) return current
                  const preferred = inTabs.find((card) => card.kind === 'sop')
                  return preferred !== undefined ? preferred.id : (inTabs[0] !== undefined ? inTabs[0].id : null)
                })
              },
              (error) => { if (alive) setState({ status: 'error', message: error.message }) },
            )
            api('/prompts').then(
              (data) => { if (alive) setPrompts(data.prompts ?? {}) },
              () => { if (alive) setPrompts({}) },
            )
            api('/usage').then(
              (data) => { if (alive) setUsage({ deepseek: data.deepseek ?? null }) },
              () => { if (alive) setUsage({ deepseek: null }) },
            )
            return () => { alive = false }
          }, [reloadKey, setup === null ? 'pending' : (setup.configured === true ? 'ready' : 'unconfigured')])

          React.useEffect(() => {
            if (flash === null) return undefined
            const timer = setTimeout(() => setFlash(null), 2400)
            return () => clearTimeout(timer)
          }, [flash])

          // 全局搜索：筆記正文 + 術語表，混排並標註來源。
          React.useEffect(() => {
            const text = query.trim()
            if (text === '') {
              setSearch({ status: 'idle' })
              return undefined
            }
            let alive = true
            setSearch((current) => ({ status: current.status === 'ready' ? 'ready' : 'loading', data: current.data }))
            const timer = setTimeout(() => {
              api('/search?q=' + encodeURIComponent(text)).then(
                (data) => { if (alive) setSearch({ status: 'ready', data }) },
                (error) => { if (alive) setSearch({ status: 'error', message: error.message }) },
              )
            }, 260)
            return () => { alive = false; clearTimeout(timer) }
          }, [query])

          function writeDraft(text) {
            try {
              const scope = typeof ctx.sessions?.scope === 'function' ? ctx.sessions.scope(sessionId) : undefined
              const conversation = scope !== undefined && typeof scope.get === 'function' ? scope.get('conversation') : undefined
              const input = conversation !== undefined && conversation.input !== undefined && typeof conversation.input.for === 'function'
                ? conversation.input.for(scope)
                : undefined
              if (input !== undefined && typeof input.setDraft === 'function') {
                input.setDraft(text)
                return true
              }
            } catch (error) {
              console.warn('[dsh-workbench] 寫入草稿失敗：', error instanceof Error ? error.message : String(error))
            }
            try {
              if (props.inputActions !== undefined && typeof props.inputActions.setDraft === 'function') {
                props.inputActions.setDraft(text)
                return true
              }
            } catch {
              // 兩條通道都不通就如實報失敗。
            }
            return false
          }

          function insertNow(text, mode) {
            const base = draft === null ? '' : draft
            const finalText = mode === 'append' && base.trim() !== '' ? base.replace(/\s+$/, '') + '\n\n' + text : text
            if (writeDraft(finalText)) setFlash(t('insert.done'))
            else setFlash(t('insert.failed'))
          }

          function requestInsert(text, label) {
            if (draft === null) {
              setPending({ text, label, length: null })
              return
            }
            if (draft.trim() === '') {
              insertNow(text, 'overwrite')
              return
            }
            setPending({ text, label, length: draft.length })
          }

          function insertPrompt(promptId) {
            const prompt = prompts[promptId]
            if (prompt === undefined) {
              setFlash('prompts.json 裡沒有 ' + promptId)
              return
            }
            requestInsert(prompt.text, prompt.title ?? promptId)
          }

          function insertNote(path) {
            api('/sop?note=' + encodeURIComponent(path)).then(
              (data) => requestInsert(data.note.text, data.note.title),
              (error) => setFlash('讀取失敗：' + error.message),
            )
          }

          const data = state.status === 'ready' ? state.data : null
          const allCards = data !== null && Array.isArray(data.cards) ? data.cards : []
          const cards = allCards.filter((card) => card.placement !== 'strip')
          const strips = allCards.filter((card) => card.placement === 'strip')
          const warnings = data !== null && Array.isArray(data.warnings) ? data.warnings : []
          const vault = data !== null && data.vault ? data.vault : { name: '', sopDir: '' }
          const activeCard = cards.find((card) => card.id === activeId) ?? null

          const pricing = deepseekPricingNow()

          const head = h('div', { className: 'dsh-wb-toolbar' },
            usage.deepseek !== null && usage.deepseek.configured === true
              ? h('button', {
                  type: 'button',
                  className: 'dsh-wb-badge-btn',
                  'data-state': usage.deepseek.error !== undefined ? 'error' : (pricing.peak ? 'peak' : 'valley'),
                },
                  h('span', null, 'DeepSeek'),
                  h('b', null, usage.deepseek.error !== undefined ? '—' : '¥' + Number(usage.deepseek.total).toFixed(2)),
                  usage.deepseek.error === undefined
                    ? h('span', { className: 'dsh-wb-tip' },
                        pricing.label + ' · 工作日 9–12 / 14–18 為峰價'
                        + (pricing.next === '' ? '' : ' · 下次切換 ' + pricing.next))
                    : null,
                )
              : null,
            h('button', {
              type: 'button',
              className: 'dsh-wb-btn dsh-wb-icon-btn',
              title: '字號調小',
              'aria-label': '字號調小',
              disabled: fontSize <= 11,
              onClick: () => setFontSize((value) => Math.max(11, value - 1)),
            }, 'A−'),
            h('button', {
              type: 'button',
              className: 'dsh-wb-btn dsh-wb-icon-btn',
              title: '字號調大',
              'aria-label': '字號調大',
              disabled: fontSize >= 18,
              onClick: () => setFontSize((value) => Math.min(18, value + 1)),
            }, 'A+'),
            focusMode
              ? h('button', { type: 'button', className: 'dsh-wb-btn', onClick: () => setFocusMode(false) }, '退出專注')
              : null,
            h('button', {
              type: 'button',
              className: 'dsh-wb-btn dsh-wb-icon-btn',
              onClick: () => setReloadKey((n) => n + 1),
              title: t('panel.refresh'),
              'aria-label': t('panel.refresh'),
            }, h(IconRefresh, null)),
          )

          const tabs = cards.length === 0 ? null : h('div', { className: 'dsh-wb-tabs', role: 'tablist' },
            cards.map((card) => h('button', {
              key: card.id,
              type: 'button',
              role: 'tab',
              className: 'dsh-wb-tab',
              'data-active': card.id === activeId,
              'data-error': card.status === 'error',
              onClick: () => { setActiveId(card.id) },
            }, card.title)),
          )

          // placement:"strip" 的卡片不渲染成狀態條。
          const stripRow = null

          const searchRow = h('div', { className: 'dsh-wb-searchrow' },
            h('input', {
              className: 'dsh-wb-input',
              value: query,
              placeholder: t('panel.search'),
              onChange: (event) => setQuery(event.target.value),
            }),
          )

          let body = null
          if (state.status === 'loading') {
            body = h('div', { className: 'dsh-wb-loading' }, t('panel.loading'))
          } else if (state.status === 'error') {
            body = h('div', null,
              h('div', { className: 'dsh-wb-error' }, t('panel.error') + '：' + state.message),
              h('button', { type: 'button', className: 'dsh-wb-btn', onClick: () => setReloadKey((n) => n + 1) }, t('panel.retry')),
            )
          } else if (query.trim() !== '') {
            const hits = search.status === 'ready' && Array.isArray(search.data.hits) ? search.data.hits : []
            body = h('div', null,
              search.status === 'loading' ? h('div', { className: 'dsh-wb-loading' }, t('panel.loading')) : null,
              search.status === 'error' ? h('div', { className: 'dsh-wb-error' }, search.message) : null,
              search.status === 'ready' && hits.length === 0 ? h('div', { className: 'dsh-wb-note' }, t('panel.searchEmpty')) : null,
              search.status === 'ready' && hits.length > 0
                ? h('div', { className: 'dsh-wb-note', style: { marginBottom: '6px' } }, hits.length + ' ' + t('panel.searchHit'))
                : null,
              hits.map((hit, index) => h('div', { className: 'dsh-wb-row', key: index },
                h('div', { className: 'dsh-wb-row-title' },
                  h('span', { className: 'dsh-wb-chip', 'data-state': 'unset' }, t('src.' + hit.source)),
                  h('span', null, hit.title),
                  hit.line !== undefined ? h('span', { className: 'dsh-wb-chip' }, 'L' + hit.line) : null,
                ),
                h('div', { className: 'dsh-wb-row-meta' }, hit.source === 'glossary' ? (hit.detail || '—') : hit.snippet),
                h('div', { className: 'dsh-wb-row-actions' },
                  hit.source === 'sop'
                    ? h('button', { type: 'button', className: 'dsh-wb-btn', 'data-tone': 'quiet', onClick: () => {
                        const target = cards.find((candidate) => candidate.kind === 'sop')
                        setActiveId(target === undefined ? 'sop' : target.id)
                        setQuery('')
                        setFocusNote(hit.path)
                      } }, t('panel.openNote'))
                    : null,
                  hit.source === 'sop'
                    ? h('button', { type: 'button', className: 'dsh-wb-btn', 'data-tone': 'quiet', onClick: () => insertNote(hit.path) }, t('sop.insert'))
                    : null,
                  hit.source === 'glossary'
                    ? h('button', { type: 'button', className: 'dsh-wb-btn', 'data-tone': 'quiet', onClick: () => requestInsert(hit.title + (hit.detail ? ' — ' + hit.detail.split(' · ')[0] : ''), hit.title) }, t('sop.insert'))
                    : null,
                ),
              )),
            )
          } else if (activeCard !== null) {
            const shared = { key: activeCard.id, card: activeCard, t, requestInsert, insertPrompt, prompts, setFlash, vault, insertNote, focusMode, setFocusMode, refreshTick }
            if (activeCard.kind === 'sop') body = h(SopCard, { ...shared, focusNote, onFocusHandled: () => setFocusNote(null) })
            else if (activeCard.kind === 'glossary') body = h(EntryCard, shared)
            else if (activeCard.kind === 'reimburse') body = h(ReimburseCard, shared)
            else if (activeCard.kind === 'prompt') body = h(PromptCard, shared)
            else if (activeCard.kind === 'notes') body = h(NotesCard, shared)
            else if (activeCard.kind === 'reader') body = h(ReaderCard, shared)
            else body = h(CardShell, { t, title: activeCard.title, state: 'unsupported', stateText: t('state.unsupported') },
              h('p', { className: 'dsh-wb-note' }, t('panel.unsupported') + '：' + activeCard.kind))
          }

          const bar = pending !== null
            ? h('div', { className: 'dsh-wb-bar' },
                h('span', { className: 'grow' }, t('insert.pending.title') + (pending.length === null ? '' : '（' + pending.length + ' 字）')),
                h('button', { type: 'button', className: 'dsh-wb-btn', 'data-tone': 'primary', onClick: () => { insertNow(pending.text, 'append'); setPending(null) } }, t('insert.append')),
                h('button', { type: 'button', className: 'dsh-wb-btn', onClick: () => { insertNow(pending.text, 'overwrite'); setPending(null) } }, t('insert.overwrite')),
                h('button', { type: 'button', className: 'dsh-wb-btn', onClick: () => setPending(null) }, t('insert.cancel')),
              )
            : flash !== null
              ? h('div', { className: 'dsh-wb-toast' }, flash)
              : null

          // 閱讀模式：正文要自己捲（分頁標頭固定），所以把外層容器的捲動關掉
          const readerMode = query.trim() === '' && activeCard !== null && activeCard.kind === 'reader'

          if (setup !== null && setup.configured !== true) {
            const saveSetup = () => {
              setSetupBusy(true)
              api('/config', { method: 'PUT', body: setupDraft })
                .then((data) => {
                  setSetup(data)
                  setFlash('已保存，正在加載…')
                }, (error) => setFlash('保存失敗：' + error.message))
                .finally(() => setSetupBusy(false))
            }
            return h('div', { className: 'dsh-wb-panel', style: { '--wb-fs': fontSize + 'px' } },
              h('div', { className: 'dsh-wb-head' },
                h('div', null,
                  h('h2', null, '先配置一下'),
                  h('div', { className: 'dsh-wb-sub' }, '工作臺讀寫一個文件夾裡的 Markdown 筆記。填一次，以後不用再管。'),
                ),
              ),
              h('div', { className: 'dsh-wb-body' },
                h('div', { className: 'dsh-wb-card' },
                  h('div', { className: 'dsh-wb-note' }, '筆記文件夾的完整路徑（Obsidian 庫，或任意文件夾都可以）'),
                  h('input', {
                    className: 'dsh-wb-input', style: { marginTop: '4px' },
                    placeholder: '/Users/你的名字/Documents/Obsidian',
                    value: setupDraft.vaultRoot,
                    onChange: (event) => setSetupDraft({ ...setupDraft, vaultRoot: event.target.value }),
                  }),
                  h('div', { className: 'dsh-wb-note', style: { marginTop: '10px' } }, 'SOP 子目錄（相對庫根目錄）'),
                  h('input', {
                    className: 'dsh-wb-input', style: { marginTop: '4px' },
                    value: setupDraft.sopDir,
                    onChange: (event) => setSetupDraft({ ...setupDraft, sopDir: event.target.value }),
                  }),
                  h('div', { className: 'dsh-wb-row-actions', style: { justifyContent: 'flex-end', marginTop: '12px' } },
                    h('button', { type: 'button', className: 'dsh-wb-btn', 'data-tone': 'primary', disabled: setupBusy, onClick: saveSetup }, setupBusy ? '保存中…' : '保存並開始使用'),
                  ),
                ),
                h('p', { className: 'dsh-wb-note', style: { marginTop: '10px' } },
                  '沒有 Obsidian 也能用：指向任意文件夾即可，插件只讀寫裡面的 .md 文件，不會改動其它內容。'),
                h('p', { className: 'dsh-wb-note', style: { marginTop: '6px' } },
                  '路徑填錯也沒關係，保存後如果讀不到東西，回到這裡改即可。所有數據只留在你自己的電腦上。'),
              ),
            )
          }

          try {
            return h('div', { className: 'dsh-wb-panel', style: { '--wb-fs': fontSize + 'px' } },
              h(StyleDefs, null),
              head,
              focusMode ? null : stripRow,
              focusMode ? null : tabs,
              focusMode ? null : searchRow,
              h('div', { className: 'dsh-wb-body', 'data-mode': readerMode ? 'reader' : undefined },
                warnings.map((warning, index) => h('div', { className: 'dsh-wb-warn', key: index }, warning)),
                cards.length === 0 && state.status !== 'loading'
                  ? h('div', { className: 'dsh-wb-note', style: { padding: '12px 0' } },
                      '沒有可顯示的卡片：檢查 ' + (state.cardsFile ?? 'cards.json') + ' 是否存在且格式正確。')
                  : body,
              ),
              bar,
            )
          } catch (error) {
            console.warn('[dsh-workbench] 面板渲染異常：', error)
            return h('div', { style: { padding: '14px', lineHeight: '1.7', fontSize: '13px' } },
              h('div', { style: { fontWeight: 600, marginBottom: '6px' } }, '工作臺渲染出錯'),
              h('div', { style: { opacity: 0.75, wordBreak: 'break-word' } }, error instanceof Error ? error.message : String(error)),
              h('div', { style: { opacity: 0.55, marginTop: '8px' } }, '這一塊壞了不影響其它標籤頁；把上面這行發給我即可定位。'),
            )
          }

        }

        /* ------------------------------------------------------------- SOP */

        function SopCard({ card, t, requestInsert, setFlash, vault, focusNote, onFocusHandled, focusMode, setFocusMode, refreshTick = 0 }) {
          const [state, setState] = React.useState({ status: 'loading' })
          const [doc, setDoc] = React.useState(null)
          const [editor, setEditor] = React.useState(null)
          const [confirming, setConfirming] = React.useState(false)
          const [renaming, setRenaming] = React.useState(null)
          const [annotations, setAnnotations] = React.useState([])
          const [pending, setPending] = React.useState(null)
          const [draft, setDraft] = React.useState(null)
          const [showComments, setShowComments] = React.useState(true)
          const [findText, setFindText] = React.useState('')
          const [findPos, setFindPos] = React.useState(0)
          const [liveLines, setLiveLines] = React.useState([])
          const [expanded, setExpanded] = React.useState({})
          const [busy, setBusy] = React.useState(false)
          const lastLoaded = React.useRef(0)
          const currentPath = React.useRef(null)

          const selectPath = React.useCallback((path) => {
            currentPath.current = path
            return api('/sop?note=' + encodeURIComponent(path)).then(
              (data) => { setDoc(data.note) },
              (error) => { setFlash('讀取正文失敗：' + error.message) },
            )
          }, [setFlash])

          const load = React.useCallback((force) => {
            setBusy(true)
            lastLoaded.current = Date.now()
            const path = force === true ? '/sop/refresh' : '/sop'
            return api(path, force === true ? { method: 'POST' } : undefined).then(
              (data) => {
                setState({ status: 'ready', data })
                // 目錄刷新後，把正在讀的那篇也重讀一次（Obsidian 裡改完切回來就是新的）。
                if (currentPath.current !== null) {
                  api('/sop?note=' + encodeURIComponent(currentPath.current)).then(
                    (fresh) => setDoc((previous) => (previous !== null && previous.sha1 === fresh.note.sha1 ? previous : fresh.note)),
                    () => {},
                  )
                }
              },
              (error) => setState({ status: 'error', message: error.message }),
            ).finally(() => setBusy(false))
          }, [])

          React.useEffect(() => { load(false) }, [load])

          // 切回窗口時重讀（1.5 秒內不重複）。
          React.useEffect(() => {
            function refresh() {
              if (typeof document !== 'undefined' && document.visibilityState !== 'visible') return
              if (Date.now() - lastLoaded.current < 1500) return
              load(true)
            }
            document.addEventListener('visibilitychange', refresh)
            window.addEventListener('focus', refresh)
            return () => {
              document.removeEventListener('visibilitychange', refresh)
              window.removeEventListener('focus', refresh)
            }
          }, [load])

          // 頂部搜索裡點「去 SOP」→ 直接選中那篇。
          React.useEffect(() => {
            if (typeof focusNote !== 'string' || focusNote === '') return
            selectPath(focusNote)
            if (typeof onFocusHandled === 'function') onFocusHandled()
          }, [focusNote])

          // 第一次拿到目錄樹時默認展開：除 PDF 之外的所有文件夾（PDF 裡沒有筆記，展開只是噪音）。
          // 只做一次——你手動收起的文件夾不會被強制再展開。
          React.useEffect(() => {
            const tree = state.status === 'ready' && Array.isArray(state.data.tree) ? state.data.tree : []
            if (tree.length === 0) return
            setExpanded((previous) => {
              if (Object.keys(previous).length > 0) return previous
              const next = {}
              const walk = (nodes) => {
                for (const node of nodes) {
                  if (node.type !== 'dir') continue
                  const top = String(node.path).split('/')[0]
                  if (top.toLowerCase() !== 'pdf') next[node.path] = true
                  walk(node.children)
                }
              }
              walk(tree)
              return next
            })
          }, [state])

          // 頂部刷新按鈕觸發的強制重掃（首次掛載時 load(false) 已經跑過，這裡跳過）
          const firstTick = React.useRef(true)
          React.useEffect(() => {
            if (firstTick.current) { firstTick.current = false; return }
            void load(true)
          }, [refreshTick, load])

          function toggleDir(path) {
            setExpanded((previous) => ({ ...previous, [path]: previous[path] !== true }))
          }

          function openEditor() {
            if (doc === null) return
            setEditor({ mode: 'edit', path: doc.path, title: doc.title, text: doc.text, sha1: doc.sha1, error: null })
          }

          /** 在 Obsidian 裡打開這一篇（走 Host 的 /open-obsidian，避開 Web 殼丟棄自定義協議）。 */
          function openInObsidian(path) {
            api('/open-obsidian', { method: 'POST', body: { path } }).then(
              () => setFlash('已在 Obsidian 打開'),
              (error) => setFlash('打開失敗：' + error.message),
            )
          }

          function newNote() {
            const currentFolder = doc === null ? '' : doc.path.split('/').slice(0, -1).join('/')
            const matched = folders.find((folder) => folder.value === currentFolder)
            const fallback = folders.length > 0 ? folders[0].value : String(vault.sopDir ?? '').replace(/\/+$/, '')
            setEditor({ mode: 'create', folder: matched !== undefined ? matched.value : fallback, name: '', text: '', error: null })
          }

          function saveEditor() {
            if (editor === null) return
            setBusy(true)
            const isCreate = editor.mode === 'create'
            const folder = String(editor.folder ?? '').trim() === '' ? String(vault.sopDir ?? '') : String(editor.folder)
            const path = isCreate
              ? folder.replace(/^\/+|\/+$/g, '') + '/' + String(editor.name ?? '').trim().replace(/\.md$/i, '').replace(/^\/+/, '') + '.md'
              : editor.path
            const request = isCreate
              ? api('/sop/note', { method: 'POST', body: { path, text: editor.text } })
              : api('/sop/note', { method: 'PUT', body: { path, text: editor.text, expectedSha1: editor.sha1 } })
            request.then(
              (data) => {
                const target = data.note.path
                setEditor(null)
                setFlash(isCreate ? t('sop.created') : t('sop.saved'))
                return load(true).then(() => selectPath(target))
              },
              (error) => {
                setEditor((current) => current === null ? null : { ...current, error: error.code === 'conflict' ? 'conflict' : error.message })
              },
            ).finally(() => setBusy(false))
          }

          function forceOverwrite() {
            if (editor === null) return
            setBusy(true)
            api('/sop/note', { method: 'PUT', body: { path: editor.path, text: editor.text } }).then(
              () => { setEditor(null); setFlash(t('sop.saved')); return load(true).then(() => selectPath(editor.path)) },
              (error) => setEditor((current) => current === null ? null : { ...current, error: error.message }),
            ).finally(() => setBusy(false))
          }

          const data = state.status === 'ready' ? state.data : null
          const stats = data !== null ? data.stats : null
          const tree = data !== null && Array.isArray(data.tree) ? data.tree : []

          // 新建筆記的目錄：整棵目錄樹裡所有含筆記的文件夾，按層級縮進（PDF 這類空目錄不出現）。
          const sopBase = String(vault.sopDir ?? '').replace(/\/+$/, '')
          const folders = []
          const collectFolders = (nodes, depth) => {
            for (const node of nodes) {
              if (node.type !== 'dir') continue
              if (node.count > 0) {
                folders.push({
                  label: '\u3000'.repeat(depth) + node.name,
                  value: sopBase + '/' + node.path,
                  depth,
                })
              }
              collectFolders(node.children, depth + 1)
            }
          }
          collectFolders(tree, 0)

          function renderNodes(nodes, depth) {
            return nodes.map((node) => {
              if (node.type === 'dir') {
                const open = expanded[node.path] === true
                return h('div', { key: node.path },
                  h('button', {
                    type: 'button',
                    className: 'dsh-wb-tree-row',
                    'data-empty': node.count === 0,
                    style: { paddingLeft: (depth * 11 + 2) + 'px' },
                    onClick: () => toggleDir(node.path),
                    title: node.name,
                  },
                    h('span', { className: 'dsh-wb-tree-caret' }, open ? '▾' : '▸'),
                    h('span', { className: 'dsh-wb-tree-name' }, node.name),
                    h('span', { className: 'dsh-wb-tree-count' }, String(node.count)),
                  ),
                  open ? renderNodes(node.children, depth + 1) : null,
                )
              }
              const active = doc !== null && doc.path === node.path
              return h('button', {
                key: node.path,
                type: 'button',
                className: 'dsh-wb-tree-row dsh-wb-tree-note',
                'data-active': active,
                style: { paddingLeft: (depth * 11 + 15) + 'px' },
                onClick: () => selectPath(node.path),
                title: node.path,
              },
                h('span', { className: 'dsh-wb-tree-dot' }, active ? '●' : '·'),
                h('span', { className: 'dsh-wb-tree-name' }, node.name),
              )
            })
          }

          const actions = [
            h('button', { key: 'new', type: 'button', className: 'dsh-wb-btn', 'data-tone': 'primary', onClick: newNote }, t('sop.new')),
            focusMode ? null : h('button', {
              key: 'focus',
              type: 'button',
              className: 'dsh-wb-btn',
              'data-tone': 'quiet',
              title: '隱藏目錄、卡片索引與搜索，整塊留給閱讀',
              onClick: () => setFocusMode(true),
            }, '專注模式'),
          ]

          const editorView = editor === null ? null : h('div', { className: 'dsh-wb-editor' },
            h('div', { className: 'dsh-wb-row-title', style: { marginBottom: '6px' } },
              h('span', null, editor.mode === 'create' ? t('sop.creating') : t('sop.editing') + ' · ' + editor.title),
            ),
            editor.mode === 'create'
              ? h('div', null,
                  h('div', { className: 'dsh-wb-field' },
                    h('label', null, t('sop.folder')),
                    h('select', {
                      className: 'dsh-wb-input dsh-wb-select',
                      value: editor.folder ?? '',
                      onChange: (e) => setEditor({ ...editor, folder: e.target.value }),
                    },
                      folders.map((folder) => h('option', { key: folder.value, value: folder.value }, folder.label)),
                      folders.length === 0 ? h('option', { value: String(vault.sopDir ?? '') }, String(vault.sopDir ?? '')) : null,
                    ),
                  ),
                  h('div', { className: 'dsh-wb-field' },
                    h('label', null, t('sop.filename')),
                    h('input', { className: 'dsh-wb-input', value: editor.name, placeholder: t('sop.newTitle'), onChange: (e) => setEditor({ ...editor, name: e.target.value }) }),
                  ),
                )
              : h('div', { className: 'dsh-wb-note' }, editor.path),
            h('textarea', {
              className: 'dsh-wb-textarea',
              value: editor.text,
              placeholder: t('sop.body'),
              onChange: (e) => setEditor({ ...editor, text: e.target.value }),
            }),
            editor.error === 'conflict'
              ? h('div', { className: 'dsh-wb-error' }, t('sop.conflict'))
              : editor.error !== null && editor.error !== undefined
                ? h('div', { className: 'dsh-wb-error' }, editor.error)
                : null,
            h('div', { style: { display: 'flex', gap: '4px', justifyContent: 'flex-end', flexWrap: 'wrap', marginTop: '6px' } },
              editor.error === 'conflict'
                ? h('button', { type: 'button', className: 'dsh-wb-btn', onClick: () => selectPath(editor.path).then(() => openEditor()) }, t('sop.reload'))
                : null,
              editor.error === 'conflict'
                ? h('button', { type: 'button', className: 'dsh-wb-btn', disabled: busy, onClick: forceOverwrite }, t('sop.conflictForce'))
                : null,
              h('button', { type: 'button', className: 'dsh-wb-btn', onClick: () => setEditor(null) }, t('sop.cancel')),
              h('button', { type: 'button', className: 'dsh-wb-btn', 'data-tone': 'primary', disabled: busy, onClick: saveEditor }, t('sop.save')),
            ),
          )

          const reader = editor !== null
            ? editorView
            : doc === null
              ? h('div', { className: 'dsh-wb-empty' }, h('div', { className: 'dsh-wb-note' }, t('sop.pickNote')))
              : h('div', null,
                  h('div', { className: 'dsh-wb-doc-head' },
                    h('div', { className: 'dsh-wb-doc-title' }, doc.title),
                    h('div', { className: 'dsh-wb-doc-meta' }, formatTime(doc.mtimeMs) + ' · ' + doc.chars + ' ' + t('sop.chars')),
                    h('div', { className: 'dsh-wb-row-actions' },
                      h('button', { type: 'button', className: 'dsh-wb-btn', 'data-tone': 'quiet', onClick: openEditor }, t('sop.edit')),
                      h('button', { type: 'button', className: 'dsh-wb-btn', 'data-tone': 'quiet', onClick: () => requestInsert(doc.text, doc.title) }, t('sop.insert')),
                      h('button', { type: 'button', className: 'dsh-wb-btn', 'data-tone': 'quiet', onClick: () => {
                        copyText(doc.text).then((ok) => setFlash(ok ? t('copy.done') : t('copy.failed')))
                      } }, t('sop.copy')),
                      h('button', { type: 'button', className: 'dsh-wb-btn', 'data-tone': 'quiet', onClick: () => openInObsidian(doc.path) }, t('sop.open')),
                    ),
                  ),
                  h(MarkdownBody, { text: doc.text, t }),
                )

          return h(CardShell, {
            t,
            fill: true,
            title: card.title,
            state: state.status === 'error' ? 'error' : 'ready',
            stateText: stats !== null
              ? stats.count + ' ' + t('sop.pages') + ' · ' + stats.chars + ' ' + t('sop.chars')
              : undefined,
            actions,
          },
            state.status === 'error' ? h('div', { className: 'dsh-wb-error' }, state.message) : null,
            state.status === 'loading' && stats === null ? h('div', { className: 'dsh-wb-loading' }, t('panel.loading')) : null,
            h('div', { className: 'dsh-wb-split' },
              focusMode ? null : h('div', { className: 'dsh-wb-nav' },
                h('div', { className: 'dsh-wb-nav-title' }, vault.sopDir ?? t('sop.nav')),
                h('div', { className: 'dsh-wb-treelist' },
                  tree.length === 0 && state.status === 'ready'
                    ? h('div', { className: 'dsh-wb-note' }, t('sop.noNotes'))
                    : renderNodes(tree, 0),
                ),
              ),
              h('div', { className: 'dsh-wb-reading' }, reader),
            ),
          )
        }



        /* ------------------------------------------------------------ 筆記 */

        /**
         * 無損切塊：每塊都記住起始行號（0 起算），寫回時只動被點的那一行。
         * 不認識的語法一律當段落原文顯示——寧可不好看，也不吞內容、不改語義。
         */
        function noteBlocks(text) {
          const lines = String(text ?? '').split(/\r?\n/)
          const blocks = []
          let index = 0
          // frontmatter 不進正文（Obsidian 的屬性面板負責顯示）
          if (lines[0] === '---') {
            for (let cursor = 1; cursor < Math.min(lines.length, 40); cursor += 1) {
              if (lines[cursor] === '---') { index = cursor + 1; break }
            }
          }
          const isTableStart = (at) => lines[at].includes('|') && at + 1 < lines.length && /^\s*\|?[\s:-]*-[\s|:-]*$/.test(lines[at + 1])
          while (index < lines.length) {
            const line = lines[index].replace(/\s+$/, '')
            if (line.trim() === '') { index += 1; continue }

            // %% 註解 %%（單行或跨行）→ 不顯示
            if (line.trim().startsWith('%%')) {
              if (line.trim().length > 4 && line.trim().endsWith('%%')) { index += 1; continue }
              index += 1
              while (index < lines.length && !lines[index].includes('%%')) index += 1
              index += 1
              continue
            }

            const fence = /^\s*```(.*)$/.exec(line)
            if (fence !== null) {
              const start = index
              index += 1
              const body = []
              while (index < lines.length && !/^\s*```\s*$/.test(lines[index])) { body.push(lines[index]); index += 1 }
              index += 1
              blocks.push({ type: 'code', lang: fence[1].trim(), text: body.join('\n'), start })
              continue
            }

            const heading = /^(#{1,6})\s+(.+)$/.exec(line)
            if (heading !== null) {
              blocks.push({ type: 'h', level: heading[1].length, text: heading[2], start: index })
              index += 1
              continue
            }

            if (/^\s*([-*_])\1{2,}\s*$/.test(line)) { blocks.push({ type: 'hr', start: index }); index += 1; continue }

            if (isTableStart(index)) {
              const start = index
              const header = splitTableRow(lines[index])
              index += 2
              const rows = []
              while (index < lines.length && lines[index].includes('|')) { rows.push(splitTableRow(lines[index])); index += 1 }
              blocks.push({ type: 'table', header, rows, start })
              continue
            }

            if (/^\s*>/.test(line)) {
              const start = index
              const body = []
              while (index < lines.length && /^\s*>/.test(lines[index])) {
                body.push(lines[index].replace(/^\s*>\s?/, ''))
                index += 1
              }
              const callout = /^\[!([^\]]+)\]\s*(.*)$/.exec(body[0] ?? '')
              blocks.push({
                type: 'quote',
                text: callout === null ? body.join('\n') : body.slice(1).join('\n'),
                callout: callout === null ? null : { kind: callout[1], title: callout[2] },
                start,
              })
              continue
            }

            if (/^\s*(?:[-*+]|\d+[.)])\s+/.test(line)) {
              const start = index
              const items = []
              while (index < lines.length) {
                const item = /^(\s*)(?:[-*+]|(\d+)[.)])\s+(.*)$/.exec(lines[index])
                if (item === null) break
                const task = /^\[([ xX])\]\s*(.*)$/.exec(item[3])
                items.push({
                  line: index + 1,
                  indent: Math.floor(item[1].replace(/\t/g, '  ').length / 2),
                  ordered: item[2] !== undefined,
                  task: task === null ? null : task[1].toLowerCase() === 'x',
                  text: task === null ? item[3] : task[2],
                })
                index += 1
              }
              blocks.push({ type: 'list', items, start })
              continue
            }

            const start = index
            const para = []
            while (index < lines.length) {
              const candidate = lines[index].replace(/\s+$/, '')
              if (candidate.trim() === '') break
              if (index > start) {
                if (/^(#{1,6}\s|>|\s*```|\s*%%|\s*(?:[-*+]|\d+[.)])\s+|^\s*([-*_])\2{2,}\s*$)/.test(candidate)) break
                if (isTableStart(index)) break
              }
              para.push(candidate.trim())
              index += 1
            }
            if (para.length === 0) { index += 1; continue }
            blocks.push({ type: 'p', text: para.join(' '), start })
          }
          return blocks
        }

        function splitTableRow(line) {
          return String(line).trim().replace(/^\|/, '').replace(/\|$/, '').split('|').map((cell) => cell.trim())
        }

        /** 行內語法：只認常見幾種；認不出來的原樣輸出。 */
        function noteInline(text, keyPrefix) {
          const source = String(text ?? '')
          const nodes = []
          const pattern = /(!?\[\[[^\]]+\]\])|(\*\*[^*]+\*\*)|(~~[^~]+~~)|(==[^=]+==)|(`[^`]+`)|(\[[^\]]+\]\([^)]+\))|(\$[^$]+\$)|(#[\p{L}\p{N}_/-]+)/gu
          let last = 0
          let index = 0
          let match
          while ((match = pattern.exec(source)) !== null) {
            if (match.index > last) nodes.push(source.slice(last, match.index))
            const token = match[0]
            const key = keyPrefix + '-' + (index++)
            if (match[1] !== undefined) {
              nodes.push(h('span', { key, className: 'dsh-wb-wikilink' }, token.replace(/^!?\[\[/, '').replace(/\]\]$/, '')))
            } else if (match[2] !== undefined) {
              nodes.push(h('strong', { key }, token.slice(2, -2)))
            } else if (match[3] !== undefined) {
              nodes.push(h('span', { key, className: 'dsh-wb-md-strike' }, token.slice(2, -2)))
            } else if (match[4] !== undefined) {
              nodes.push(h('mark', { key, className: 'dsh-wb-md-mark' }, token.slice(2, -2)))
            } else if (match[5] !== undefined) {
              nodes.push(h('code', { key, className: 'dsh-wb-code' }, token.slice(1, -1)))
            } else if (match[6] !== undefined) {
              const link = /^\[([^\]]+)\]\(([^)]+)\)$/.exec(token)
              nodes.push(h('span', { key, className: 'dsh-wb-wikilink', title: link[2] }, link[1]))
            } else if (match[7] !== undefined) {
              nodes.push(h('span', { key, className: 'dsh-wb-code' }, token))
            } else {
              nodes.push(h('span', { key, className: 'dsh-wb-md-tag' }, token))
            }
            last = pattern.lastIndex
          }
          if (last < source.length) nodes.push(source.slice(last))
          return nodes
        }

        function NoteBody({ text, onToggle }) {
          const blocks = noteBlocks(text)
          return h('div', { className: 'dsh-wb-md' }, blocks.map((block, bi) => {
            if (block.type === 'h') {
              const level = Math.min(4, block.level)
              return h('div', { key: bi, className: 'dsh-wb-md-h dsh-wb-md-h' + level }, noteInline(block.text, 'h' + bi))
            }
            if (block.type === 'hr') return h('hr', { key: bi, className: 'dsh-wb-md-hr' })
            if (block.type === 'code') {
              return h('pre', { key: bi, className: 'dsh-wb-md-code' },
                block.lang !== '' ? h('div', { className: 'dsh-wb-notes-meta' }, block.lang) : null,
                h('code', null, block.text))
            }
            if (block.type === 'quote') {
              return h('blockquote', { key: bi, className: 'dsh-wb-md-quote' },
                block.callout !== null ? h('div', { className: 'dsh-wb-md-callout' }, block.callout.title !== '' ? block.callout.title : block.callout.kind) : null,
                block.text.split('\n').map((line, li) => h('div', { key: li }, noteInline(line, 'q' + bi + '-' + li))))
            }
            if (block.type === 'table') {
              return h('table', { key: bi, className: 'dsh-wb-md-table' },
                h('thead', null, h('tr', null, block.header.map((cell, ci) => h('th', { key: ci }, noteInline(cell, 'th' + bi + '-' + ci))))),
                h('tbody', null, block.rows.map((row, ri) => h('tr', { key: ri },
                  row.map((cell, ci) => h('td', { key: ci }, noteInline(cell, 'td' + bi + '-' + ri + '-' + ci)))))))
            }
            if (block.type === 'list') {
              return h('div', { key: bi, className: 'dsh-wb-md-ul', style: { paddingLeft: '2px' } },
                block.items.map((item, ii) => h('div', {
                  key: ii,
                  className: 'dsh-wb-md-item',
                  style: { paddingLeft: (item.indent * 14) + 'px' },
                },
                  item.task !== null
                    ? h('input', {
                        type: 'checkbox',
                        checked: item.task,
                        disabled: typeof onToggle !== 'function',
                        onChange: () => { if (typeof onToggle === 'function') onToggle(item.line, item.task !== true) },
                      })
                    : h('span', { className: 'dsh-wb-md-bullet' }, item.ordered ? '·' : '•'),
                  h('span', { className: item.task === true ? 'dsh-wb-md-done' : undefined }, noteInline(item.text, 'l' + bi + '-' + ii)),
                )))
            }
            return h('p', { key: bi, className: 'dsh-wb-md-p' }, noteInline(block.text, 'p' + bi))
          }))
        }

        function formatNoteTime(ms) {
          if (!Number.isFinite(ms)) return ''
          const date = new Date(ms)
          const month = String(date.getMonth() + 1).padStart(2, '0')
          const day = String(date.getDate()).padStart(2, '0')
          return month + '-' + day
        }

        function NotesCard({ card, t, setFlash, vault, refreshTick = 0 }) {
          const [list, setList] = React.useState({ status: 'loading' })
          const [doc, setDoc] = React.useState(null)
          const [mode, setMode] = React.useState('preview')
          const [draft, setDraft] = React.useState('')
          const [baseSha1, setBaseSha1] = React.useState('')
          const [busy, setBusy] = React.useState(false)
          const [showList, setShowList] = React.useState(false)
          const [creating, setCreating] = React.useState(null)
          const [quick, setQuick] = React.useState('')
          const [conflict, setConflict] = React.useState(false)
          const [error, setError] = React.useState('')
          const dirty = doc !== null && mode === 'edit' && draft !== doc.text

          const loadList = React.useCallback(() => {
            return api('/notes').then(
              (data) => setList({ status: 'ready', data }),
              (failure) => setList({ status: 'error', message: failure.message }),
            )
          }, [])

          const showNote = React.useCallback((note) => {
            setDoc(note)
            setDraft(note.text)
            setBaseSha1(note.sha1)
            setMode('preview')
            setConflict(false)
            setError('')
          }, [])

          const openDaily = React.useCallback((key) => {
            setBusy(true)
            setError('')
            return api('/notes/daily', { method: 'POST', body: key === '' ? {} : { date: key } }).then(
              (data) => { showNote(data.note); setShowList(false) },
              (failure) => setError(failure.message),
            ).finally(() => setBusy(false))
          }, [showNote])

          const openNote = React.useCallback((path) => {
            setBusy(true)
            setError('')
            return api('/notes/note?path=' + encodeURIComponent(path)).then(
              (data) => { showNote(data.note); setShowList(false) },
              (failure) => setError(failure.message),
            ).finally(() => setBusy(false))
          }, [showNote])

          React.useEffect(() => { void loadList(); void openDaily('') }, [loadList, openDaily])

          const firstTick = React.useRef(true)
          React.useEffect(() => {
            if (firstTick.current) { firstTick.current = false; return }
            void loadList()
          }, [refreshTick, loadList])

          function toggleTask(line, checked) {
            if (doc === null || busy) return
            setBusy(true)
            api('/notes/toggle', { method: 'POST', body: { path: doc.path, line, checked, expectedSha1: doc.sha1 } }).then(
              (data) => showNote(data.note),
              (failure) => {
                setError(failure.message)
                if (failure.code === 'conflict') setConflict(true)
              },
            ).finally(() => setBusy(false))
          }

          function save(text, expectedSha1) {
            if (doc === null) return
            setBusy(true)
            api('/notes/note', { method: 'PUT', body: { path: doc.path, text, expectedSha1 } }).then(
              (data) => {
                setDoc({ ...doc, text, sha1: data.note.sha1, mtimeMs: data.note.mtimeMs, chars: text.length })
                setDraft(text)
                setBaseSha1(data.note.sha1)
                setMode('preview')
                setConflict(false)
                setError('')
                setFlash('已儲存')
                void loadList()
              },
              (failure) => {
                setError(failure.message)
                if (failure.code === 'conflict') setConflict(true)
              },
            ).finally(() => setBusy(false))
          }

          function addQuick() {
            const text = quick.trim()
            if (text === '' || doc === null || busy) return
            setBusy(true)
            api('/notes/append', { method: 'POST', body: { path: doc.path, text, section: '待辦' } }).then(
              (data) => { showNote(data.note); setQuick('') },
              (failure) => setError(failure.message),
            ).finally(() => setBusy(false))
          }

          function createNote() {
            const title = String(creating ?? '').trim()
            if (title === '') return
            const dir = String(vault.notesDir ?? '工作台/筆記').replace(/^\/+|\/+$/g, '')
            const path = dir + '/' + title.replace(/\.md$/i, '') + '.md'
            setBusy(true)
            api('/notes/note', { method: 'POST', body: { path, text: '# ' + title.replace(/\.md$/i, '') + '\n\n' } }).then(
              () => { setCreating(null); return loadList().then(() => openNote(path)) },
              (failure) => setError(failure.message),
            ).finally(() => setBusy(false))
          }

          function openInObsidian() {
            if (doc === null) return
            api('/open-obsidian', { method: 'POST', body: { path: doc.path } }).then(
              () => setFlash('已在 Obsidian 打開'),
              (failure) => setFlash('打開失敗：' + failure.message),
            )
          }

          const items = list.status === 'ready' && Array.isArray(list.data.notes) ? list.data.notes : []

          const actions = [
            h('button', { key: 'today', type: 'button', className: 'dsh-wb-btn', 'data-tone': 'quiet', onClick: () => openDaily('') }, '今日'),
            h('button', {
              key: 'list', type: 'button', className: 'dsh-wb-btn', 'data-tone': 'quiet',
              onClick: () => { setShowList((value) => !value); if (list.status !== 'ready') void loadList() },
            }, '清單'),
            doc === null ? null : h('button', {
              key: 'mode', type: 'button', className: 'dsh-wb-btn', 'data-tone': 'quiet',
              onClick: () => {
                if (mode === 'preview') {
                  setDraft(doc.text)
                  setBaseSha1(doc.sha1)
                  setMode('edit')
                } else {
                  setMode('preview')
                }
              },
            }, mode === 'preview' ? '編輯' : '預覽'),
          ]

          const listPanel = h('div', null,
            h('div', { className: 'dsh-wb-notes-quick' },
              h('input', {
                className: 'dsh-wb-input',
                value: creating ?? '',
                placeholder: '新筆記名稱',
                onChange: (event) => setCreating(event.target.value),
                onKeyDown: (event) => { if (event.key === 'Enter') createNote() },
              }),
              h('button', { type: 'button', className: 'dsh-wb-btn', disabled: busy, onClick: createNote }, '新建'),
            ),
            h('div', { className: 'dsh-wb-notes-list' },
              items.length === 0
                ? h('div', { className: 'dsh-wb-note', style: { padding: '8px 9px' } }, list.status === 'error' ? list.message : '還沒有筆記')
                : items.map((note) => h('button', {
                    key: note.path,
                    type: 'button',
                    className: 'dsh-wb-notes-item',
                    'data-active': doc !== null && doc.path === note.path,
                    onClick: () => openNote(note.path),
                  },
                    h('span', { style: { overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' } }, note.title),
                    h('span', { className: 'dsh-wb-notes-meta' }, formatNoteTime(note.mtimeMs))))))

          const content = doc === null
            ? h('div', { className: 'dsh-wb-note' }, busy ? t('panel.loading') : '還沒有筆記，按「今日」建立今天的頁面')
            : h('div', null,
                h('div', { className: 'dsh-wb-notes-bar' },
                  h('div', { className: 'dsh-wb-notes-title', title: doc.path }, doc.title),
                  h('button', { type: 'button', className: 'dsh-wb-btn', 'data-tone': 'quiet', onClick: openInObsidian }, '在 Obsidian 開啟')),
                mode === 'preview'
                  ? h('div', { className: 'dsh-wb-notes-quick' },
                      h('input', {
                        className: 'dsh-wb-input',
                        value: quick,
                        placeholder: '記一條待辦，Enter 送出',
                        onChange: (event) => setQuick(event.target.value),
                        onKeyDown: (event) => { if (event.key === 'Enter') addQuick() },
                      }))
                  : h('div', null,
                      h('textarea', {
                        className: 'dsh-wb-notes-edit',
                        value: draft,
                        onChange: (event) => setDraft(event.target.value),
                        onKeyDown: (event) => {
                          if (event.key === 's' && (event.ctrlKey || event.metaKey)) {
                            event.preventDefault()
                            if (dirty) save(draft, baseSha1)
                          }
                        },
                      }),
                      h('div', { className: 'dsh-wb-row-actions', style: { marginTop: '6px' } },
                        h('button', { type: 'button', className: 'dsh-wb-btn', 'data-tone': 'primary', disabled: busy || !dirty, onClick: () => save(draft, baseSha1) }, '儲存'),
                        h('button', {
                          type: 'button', className: 'dsh-wb-btn', 'data-tone': 'quiet',
                          onClick: () => { setDraft(doc.text); setBaseSha1(doc.sha1); setMode('preview'); setError('') },
                        }, '取消'))),
                mode === 'preview' ? h(NoteBody, { text: doc.text, onToggle: toggleTask }) : null)

          const body = h('div', null,
            error !== '' ? h('div', { className: 'dsh-wb-error' }, error) : null,
            conflict && doc !== null
              ? h('div', { className: 'dsh-wb-bar' },
                  h('span', null, '文件在別處被改過'),
                  h('button', { type: 'button', className: 'dsh-wb-btn', onClick: () => openNote(doc.path) }, '重新載入'),
                  h('button', { type: 'button', className: 'dsh-wb-btn', 'data-tone': 'primary', onClick: () => save(draft, '') }, '仍要覆蓋'))
              : null,
            showList ? listPanel : null,
            content)

          return h(CardShell, {
            t,
            title: card.title,
            state: 'ready',
            stateText: items.length > 0 ? String(items.length) : undefined,
            actions,
          }, body)
        }

        /* ------------------------------------------------------------ 術語表 */

        const ENTRY_KINDS = {
          glossary: {
            api: '/glossary',
            titleKey: 'zh',
            subKey: 'en',
            chipKey: 'field',
            fields: [['zh', 'glossary.zh'], ['en', 'glossary.en'], ['field', 'glossary.field'], ['tag', 'glossary.tag'], ['note', 'glossary.note']],
            search: 'glossary.search',
            add: 'glossary.add',
            empty: 'glossary.empty',
            insertAll: 'glossary.insertAll',
            promptId: 'glossary-all',
          },
        }

        function EntryCard({ card, t, requestInsert, setFlash, prompts }) {
          const KIND = ENTRY_KINDS[card.kind] ?? ENTRY_KINDS.glossary
          const [state, setState] = React.useState({ status: 'loading' })
          const [query, setQuery] = React.useState('')
          const [editing, setEditing] = React.useState(null)
          const [busy, setBusy] = React.useState(false)

          const load = React.useCallback((q) => {
            return api(KIND.api + '?q=' + encodeURIComponent(q)).then(
              (data) => setState({ status: 'ready', data }),
              (error) => setState({ status: 'error', message: error.message }),
            )
          }, [KIND.api])

          React.useEffect(() => { load('') }, [load])
          React.useEffect(() => {
            const timer = setTimeout(() => { load(query) }, 240)
            return () => clearTimeout(timer)
          }, [query, load])

          /** 只提交這張表聲明過的字段，避免把 id 之類的內部字段回傳。 */
          function payloadOf(source) {
            const payload = {}
            for (const [key] of KIND.fields) payload[key] = source[key] ?? ''
            return payload
          }

          function blank() {
            const draft = {}
            for (const [key] of KIND.fields) draft[key] = ''
            return draft
          }

          function save() {
            if (editing === null) return
            setBusy(true)
            const request = editing.id === undefined
              ? api(KIND.api, { method: 'POST', body: payloadOf(editing) })
              : api(KIND.api + '/' + encodeURIComponent(editing.id), { method: 'PUT', body: payloadOf(editing) })
            request.then(
              () => { setEditing(null); setFlash('已保存'); load(query) },
              (error) => setEditing((current) => current === null ? null : { ...current, error: error.message }),
            ).finally(() => setBusy(false))
          }

          function remove(entry) {
            const label = entry[KIND.titleKey] + ' / ' + entry[KIND.subKey]
            if (!window.confirm(t('glossary.confirmDelete') + '\n' + label)) return
            api(KIND.api + '/' + encodeURIComponent(entry.id), { method: 'DELETE' }).then(
              () => { setFlash('已刪除'); load(query) },
              (error) => setFlash('刪除失敗：' + error.message),
            )
          }

          function insertAll() {
            api(KIND.api).then(
              (data) => {
                const entries = Array.isArray(data.entries) ? data.entries : []
                const header = KIND.fields.slice(0, 3).map(([, labelKey]) => t(labelKey))
                const rows = entries.map((entry) => '| ' + KIND.fields.slice(0, 3).map(([key]) => entry[key]).join(' | ') + ' |')
                const table = ['| ' + header.join(' | ') + ' |', '| ' + header.map(() => '---').join(' | ') + ' |', ...rows].join('\n')
                const prefix = prompts[KIND.promptId] !== undefined ? prompts[KIND.promptId].text : ''
                requestInsert(prefix + table, t(KIND.insertAll))
              },
              (error) => setFlash('讀取失敗：' + error.message),
            )
          }

          const data = state.status === 'ready' ? state.data : null
          const entries = data !== null && Array.isArray(data.entries) ? data.entries : []

          // 兩個都是並列動作，視覺等級一致：描邊同級，避免一實一空顯得突兀
          const actions = [h('button', { key: 'add', type: 'button', className: 'dsh-wb-btn', 'data-tone': 'outline', onClick: () => setEditing(blank()) }, t(KIND.add))]
          if (KIND.insertAll !== undefined) {
            actions.push(h('button', { key: 'all', type: 'button', className: 'dsh-wb-btn', 'data-tone': 'outline', onClick: insertAll }, t(KIND.insertAll)))
          }

          // 編輯表單就地渲染：改哪一條就展開在哪一條下面，不用滾回卡片頂部。
          function renderForm() {
            if (editing === null) return null
            const field = (label, key, focus) => h('div', { className: 'dsh-wb-field' },
              h('label', null, label),
              h('input', {
                className: 'dsh-wb-input',
                value: editing[key] ?? '',
                autoFocus: focus === true,
                onChange: (e) => setEditing({ ...editing, [key]: e.target.value }),
                onKeyDown: (e) => { if (e.key === 'Enter' && busy !== true) save() },
              }),
            )
            return h('div', { style: { marginTop: '8px', padding: '8px', border: '1px solid var(--dsw-alias-border-l2)', borderRadius: '8px' } },
              KIND.fields.map(([key, labelKey], index) => field(t(labelKey), key, index === 0)),
              editing.error !== undefined ? h('div', { className: 'dsh-wb-error' }, editing.error) : null,
              h('div', { style: { display: 'flex', gap: '4px', justifyContent: 'flex-end' } },
                h('button', { type: 'button', className: 'dsh-wb-btn', onClick: () => setEditing(null) }, t('glossary.cancel')),
                h('button', { type: 'button', className: 'dsh-wb-btn', 'data-tone': 'primary', disabled: busy, onClick: save }, t('glossary.save')),
              ),
            )
          }

          return h(CardShell, {
            t,
            title: card.title,
            state: card.status,
            stateText: data !== null && Number.isFinite(data.total) ? String(data.total) : undefined,
            actions,
          },
            h('input', {
              className: 'dsh-wb-input',
              value: query,
              placeholder: t(KIND.search),
              onChange: (event) => setQuery(event.target.value),
            }),
            editing !== null && editing.id === undefined ? renderForm() : null,
            state.status === 'error' ? h('div', { className: 'dsh-wb-error' }, state.message) : null,
            entries.length === 0 && state.status === 'ready' ? h('p', { className: 'dsh-wb-note' }, t(KIND.empty)) : null,
            h('div', { style: { marginTop: '8px' } },
              entries.map((entry) => h('div', {
                className: 'dsh-wb-row',
                key: entry.id,
                style: editing !== null && editing.id === entry.id
                  ? { outline: '1px solid var(--dsw-alias-border-l2)', borderRadius: '8px' }
                  : undefined,
              },
                h('div', { className: 'dsh-wb-row-title' },
                  h('span', null, entry[KIND.titleKey] !== '' ? entry[KIND.titleKey] : '（空）'),
                  h('span', { style: { color: 'var(--dsw-alias-label-secondary)', fontWeight: 400 } }, ' · ' + (entry[KIND.subKey] !== '' ? entry[KIND.subKey] : '（空）')),
                  entry[KIND.chipKey] !== '' ? h('span', { className: 'dsh-wb-chip' }, entry[KIND.chipKey]) : null,
                  ...String(entry.tag ?? '').split(/[,，]/).map((name) => name.trim()).filter((name) => name !== '').map((name, index) => h('span', {
                    className: 'dsh-wb-chip dsh-wb-tag',
                    key: 'tag-' + index,
                  }, '#' + name)),
                ),
                entry.note !== '' ? h('div', { className: 'dsh-wb-row-meta' }, entry.note) : null,
                h('div', { className: 'dsh-wb-row-actions dsh-wb-actions-hover' },
                  h('button', {
                    type: 'button', className: 'dsh-wb-btn dsh-wb-icon-btn', title: t('glossary.edit'), 'aria-label': t('glossary.edit'),
                    onClick: () => setEditing({ ...payloadOf(entry), id: entry.id }),
                  }, h(IconPencil, { size: 15 })),
                  h('button', {
                    type: 'button', className: 'dsh-wb-btn dsh-wb-icon-btn', title: t('glossary.copy'), 'aria-label': t('glossary.copy'),
                    onClick: () => { copyText(entry[KIND.titleKey] + '\t' + entry[KIND.subKey]).then((ok) => setFlash(ok ? t('copy.done') : t('copy.failed'))) },
                  }, h(IconCopy, { size: 15 })),
                  h('button', {
                    type: 'button', className: 'dsh-wb-btn dsh-wb-icon-btn', title: t('glossary.del'), 'aria-label': t('glossary.del'),
                    onClick: () => remove(entry),
                  }, h(IconTrash, { size: 15 })),
                ),
                editing !== null && editing.id === entry.id ? renderForm() : null,
              )),
            ),
          )
        }

        /* ------------------------------------------------------------ 報銷 */

        function ReimburseCard({ card, t, insertPrompt }) {
          const template = card.template ?? { status: 'unset', path: '' }
          return h(CardShell, {
            t,
            title: card.title,
            state: template.status,
            stateText: t('state.' + (template.status ?? 'unset')),
            actions: [
              h('button', { key: 'insert', type: 'button', className: 'dsh-wb-btn', 'data-tone': 'primary', onClick: () => insertPrompt('reimburse') }, t('reimburse.insert')),
            ],
          },
            h('div', { className: 'dsh-wb-row-meta' }, t('reimburse.template') + '：' + (template.path !== '' ? template.path : '—')),
            template.status === 'unset' || template.status === 'missing'
              ? h('p', { className: 'dsh-wb-note' }, t('reimburse.missing') + '：在 cordis.patch.yml 裡填 reimbursementTemplate，重啟後生效。')
              : null,
          )
        }

        /* -------------------------------------------------------- prompt 卡 */

        function PromptCard({ card, t, insertPrompt }) {
          const promptId = card.promptId ?? card.id
          return h(CardShell, {
            t,
            title: card.title,
            state: card.status,
            stateText: card.status === 'error' ? t('state.error') : undefined,
            actions: [
              h('button', { key: 'insert', type: 'button', className: 'dsh-wb-btn', 'data-tone': 'primary', onClick: () => insertPrompt(promptId) }, t('sop.insert')),
            ],
          },
            card.error !== undefined ? h('div', { className: 'dsh-wb-error' }, card.error.message) : null,
            h('p', { className: 'dsh-wb-note' }, 'promptId: ' + promptId),
          )
        }

        /* ----------------------------------------------------------- Reading */

        /* ===== READER-CONTINUOUS-PURE-BEGIN =====
           連續閱讀的純邏輯：只吃數字與陣列，不碰 DOM、不碰 React、不引用外部變數。
           測試會從 client.js 切出這一段單獨 eval，改動時請保持這個性質。 */
        const READER_BATCH = 2
        const READER_EDGE = 700
        const READER_WINDOW_BEFORE = 2
        const READER_WINDOW_AFTER = 5
        const READER_WINDOW_SIZE = READER_WINDOW_BEFORE + 1 + READER_WINDOW_AFTER

        function readerClamp(value, low, high) {
          const number = Number(value)
          const safe = Number.isFinite(number) ? number : low
          return Math.min(Math.max(safe, low), high)
        }

        /** 視窗該涵蓋哪幾章：以 focus 為中心，靠近頭尾時整段貼齊邊界。 */
        function readerWindowRange(focus, total, size) {
          const count = Math.max(0, Math.round(Number(total) || 0))
          if (count <= 0) return { start: 0, end: -1 }
          const span = Math.min(Math.max(1, Math.round(Number(size) || READER_WINDOW_SIZE)), count)
          const safeFocus = Math.min(Math.max(Math.round(Number(focus) || 0), 0), count - 1)
          const start = Math.min(Math.max(safeFocus - READER_WINDOW_BEFORE, 0), Math.max(count - span, 0))
          return { start, end: Math.min(count - 1, start + span - 1) }
        }

        /**
         * 視窗增減與位移補償。
         * heights 是「章節索引 → 該章節節點高度（px）」，只用被移除且在 focus 之上的章節。
         * scrollAdjust 為負值：呼叫端把 scrollTop 加上它，畫面才不會往上跳。
         */
        function planReaderWindow(input) {
          const options = input || {}
          const total = Math.max(0, Math.round(Number(options.total) || 0))
          const loaded = Array.isArray(options.loaded)
            ? options.loaded.map((value) => Number(value)).filter((value) => Number.isFinite(value))
            : []
          const heights = options.heights !== null && typeof options.heights === 'object' ? options.heights : {}
          const range = readerWindowRange(options.focus, total, options.size)
          const keep = []
          const remove = []
          const present = new Set()
          let removedAbove = 0
          for (const index of loaded) {
            if (index < range.start || index > range.end) {
              remove.push(index)
              if (index < range.start) removedAbove += Math.max(0, Number(heights[index]) || 0)
            } else {
              keep.push(index)
              present.add(index)
            }
          }
          const add = []
          for (let index = range.start; index <= range.end; index += 1) {
            if (present.has(index) !== true) add.push(index)
          }
          keep.sort((left, right) => left - right)
          remove.sort((left, right) => left - right)
          return { start: range.start, end: range.end, keep, remove, add, scrollAdjust: -removedAbove }
        }

        /** 視窗頂端落在哪一章、章內比例多少。blocks: [{index, top, height}]，依 index 排序。 */
        function readerPosition(input) {
          const options = input || {}
          const blocks = Array.isArray(options.blocks) ? options.blocks : []
          if (blocks.length === 0) return { index: 0, ratio: 0 }
          const scrollTop = Math.max(0, Number(options.scrollTop) || 0)
          let picked = blocks[0]
          for (const block of blocks) {
            if (Number(block.top) <= scrollTop + 1) picked = block
          }
          const top = Number(picked.top) || 0
          const height = Math.max(1, Number(picked.height) || 0)
          return { index: Number(picked.index) || 0, ratio: readerClamp((scrollTop - top) / height, 0, 1) }
        }

        /** 整體位置 0–1：章節索引 + 章內比例，不是「已載入的那幾章」。 */
        function readerOverall(index, ratio, total) {
          const count = Math.max(0, Math.round(Number(total) || 0))
          if (count <= 0) return 0
          return readerClamp((readerClamp(index, 0, count - 1) + readerClamp(ratio, 0, 1)) / count, 0, 1)
        }

        /** 滑到接近底／頂時該補哪幾章；回 null 代表不用動。 */
        function readerScrollNeed(input) {
          const options = input || {}
          if (options.loading === true) return null
          const total = Math.max(0, Math.round(Number(options.total) || 0))
          if (total <= 0) return null
          const first = Number.isFinite(Number(options.first)) ? Number(options.first) : 0
          const last = Number.isFinite(Number(options.last)) ? Number(options.last) : -1
          const height = Math.max(0, Number(options.scrollHeight) || 0)
          const view = Math.max(0, Number(options.clientHeight) || 0)
          const top = Math.max(0, Number(options.scrollTop) || 0)
          const edge = Number.isFinite(Number(options.edge)) ? Number(options.edge) : READER_EDGE
          if (top <= edge && first > 0) {
            return { direction: 'prev', from: Math.max(first - READER_BATCH, 0), count: Math.min(READER_BATCH, first) }
          }
          if (last >= 0 && last < total - 1 && height - top - view <= edge) {
            return { direction: 'next', from: last + 1, count: Math.min(READER_BATCH, total - 1 - last) }
          }
          return null
        }
        /* ===== READER-CONTINUOUS-PURE-END ===== */

        /** Reading 分頁的所有字串：一律繁體中文（臺灣正體）。 */
        const READER_TXT = {
          import: '＋ 匯入 TXT',
          importing: '匯入中…',
          empty: '書庫還是空的。點「＋ 匯入 TXT」選一個 .txt，或直接把檔案拖進這個面板。',
          drop: '放開即可匯入',
          loading: '載入中…',
          loadFailed: '讀取失敗：',
          deleteTitle: '刪除這本書',
          deleteBody: '會從書庫刪掉書檔、閱讀進度與書籤；你原本的 txt 檔不受影響。',
          delete: '刪除',
          cancel: '取消',
          deleted: '已刪除',
          prev: '‹ 上一章',
          next: '下一章 ›',
          toc: '目錄',
          settings: '字級與主題',
          bookmark: '在目前位置加書籤',
          bookmarkField: '書籤',
          bookmarkAdd: '加入書籤',
          close: '關閉',
          back: '回書庫',
          chapterTitles: '顯示章名',
          fontSize: '字級',
          lineHeight: '行高',
          theme: '主題',
          themeLight: '淺色',
          themeSepia: '米色',
          themeDark: '深色',
          chapterUnit: '章',
          charUnit: '字',
          encodingTitle: '認不出編碼',
          encodingHint: '這個檔案不是 UTF-8 / GB18030 / Big5 任一種，指定一個再試一次：',
          continuous: '連續閱讀',
          continuousOn: '開',
          continuousOff: '關',
          continuousHint: '關掉就回到一次一章（用 ← → 或目錄換章）',
          loadingNext: '正在載入下一章…',
          loadingPrev: '正在載入上一章…',
          bookEnd: '全書完',
          bookEndHint: '已經是最後一章',
        }

        function formatWan(value) {
          const total = Number(value) || 0
          if (total >= 10000) return (total / 10000).toFixed(1) + ' 萬'
          return String(total)
        }

        /** 書庫清單上的百分比：章節索引 + 章內比例，跟閱讀時存的是同一組數。 */
        function bookPercent(book) {
          const chapters = Number(book.chapters) || 0
          const progress = book.progress
          if (chapters <= 0 || progress === null || progress === undefined) return 0
          const index = Number(progress.chapter) || 0
          const ratio = Number(progress.ratio) || 0
          return Math.min(100, Math.max(0, Math.round(((index + ratio) / chapters) * 100)))
        }

        function ReaderCard({ setFlash, refreshTick = 0 }) {
          const [shelf, setShelf] = React.useState({ status: 'loading' })
          const [reading, setReading] = React.useState(null)
          const [drawer, setDrawer] = React.useState(null)
          const [settings, setSettings] = React.useState({ fontSize: 17, lineHeight: 1.9, theme: 'sepia', continuous: true })
          const [confirmDelete, setConfirmDelete] = React.useState(null)
          const [busy, setBusy] = React.useState(false)
          const [dragging, setDragging] = React.useState(false)
          const [encodingAsk, setEncodingAsk] = React.useState(null)
          const [fetching, setFetching] = React.useState(null)
          /** 章名預設不顯示；只在這次工作階段有效（settings 的寫入白名單在 Host 端，不動它）。 */
          const [showTitles, setShowTitles] = React.useState(false)
          /** 滑鼠離開面板一段時間後，工具列再淡一階。 */
          const [idle, setIdle] = React.useState(false)
          const scrollRef = React.useRef(null)
          const fileRef = React.useRef(null)
          const saveTimer = React.useRef(null)
          const readingRef = React.useRef(null)
          const blockNodes = React.useRef(new Map())
          const fetchRef = React.useRef(false)
          const restoreRef = React.useRef(null)
          /** 補章後的錨點：{index, offset}，用來把「視窗頂端那一行」釘在原處。 */
          const anchorRef = React.useRef(null)
          const frameRef = React.useRef(null)
          const trimFocus = React.useRef(-1)
          const modeRef = React.useRef(true)
          const lastMode = React.useRef(null)
          readingRef.current = reading

          const continuous = settings.continuous !== false
          modeRef.current = continuous
          const textVars = {
            '--dsh-wb-reader-fs': settings.fontSize + 'px',
            '--dsh-wb-reader-lh': String(settings.lineHeight),
          }

          /** ☰ / Aa 的淡出：離開面板 2 秒後 opacity 再降一階，任何滑鼠動作都立刻回來。 */
          const idleTimer = React.useRef(null)
          const wake = React.useCallback(() => {
            if (idleTimer.current !== null) {
              clearTimeout(idleTimer.current)
              idleTimer.current = null
            }
            setIdle(false)
          }, [])
          const sleep = React.useCallback(() => {
            if (idleTimer.current !== null) clearTimeout(idleTimer.current)
            idleTimer.current = setTimeout(() => {
              idleTimer.current = null
              setIdle(true)
            }, 2000)
          }, [])
          React.useEffect(() => () => {
            if (idleTimer.current !== null) clearTimeout(idleTimer.current)
          }, [])

          const loadShelf = React.useCallback(() => {
            setShelf({ status: 'loading' })
            api('/books').then(
              (data) => setShelf({ status: 'ready', books: Array.isArray(data.books) ? data.books : [] }),
              (error) => setShelf({ status: 'error', message: error.message }),
            )
          }, [])

          React.useEffect(() => { loadShelf() }, [loadShelf, refreshTick])

          React.useEffect(() => {
            api('/reader/settings').then(
              (data) => {
                if (data.settings === null || typeof data.settings !== 'object') return
                setSettings((previous) => ({ ...previous, ...data.settings }))
              },
              () => {},
            )
          }, [])

          /** 字級 / 行高 / 主題 / 連續閱讀：先套到畫面上，再非同步寫回 reader.json。 */
          const applySettings = React.useCallback((patch) => {
            setSettings((previous) => ({ ...previous, ...patch }))
            api('/reader/settings', { method: 'PUT', body: patch }).catch(() => {})
          }, [])

          /** 單章模式：抓一章。 */
          const loadChapter = React.useCallback((bookId, index, ratio) => {
            setReading((current) => current === null ? current : { ...current, index, ratio, chapter: null })
            api('/books/' + encodeURIComponent(bookId) + '/chapter?i=' + index).then(
              (data) => setReading((current) => current === null ? current : {
                ...current,
                index: data.index,
                total: data.total,
                ratio,
                chapter: { title: data.title, text: data.text },
              }),
              (error) => setFlash(READER_TXT.loadFailed + error.message),
            )
          }, [setFlash])

          /** 量出每章節點在捲動容器座標裡的 top 與高度；定位與位移補償都靠這組數字。 */
          const measureBlocks = React.useCallback(() => {
            const node = scrollRef.current
            const heights = {}
            const blocks = []
            const current = readingRef.current
            if (node === null || current === null || !Array.isArray(current.blocks)) return { heights, blocks }
            const base = node.getBoundingClientRect().top - node.scrollTop
            for (const block of current.blocks) {
              const element = blockNodes.current.get(block.index)
              if (element === null || element === undefined) continue
              const rect = element.getBoundingClientRect()
              heights[block.index] = rect.height
              blocks.push({ index: block.index, top: rect.top - base, height: rect.height })
            }
            return { heights, blocks }
          }, [])
          /**
           * 記下「視窗頂端那一章 + 章內像素位移」。
           * offset 是相對章節頂端的位移；DOM 更新後用新座標把同一行文字釘回同一個位置。
           */
          const captureAnchor = React.useCallback((measured) => {
            const node = scrollRef.current
            const blocks = measured === null || measured === undefined || !Array.isArray(measured.blocks) ? [] : measured.blocks
            if (node === null || blocks.length === 0) return null
            const top = node.scrollTop
            const position = readerPosition({ blocks, scrollTop: top })
            const block = blocks.find((item) => item.index === position.index)
            if (block === undefined) return null
            return { index: position.index, offset: top - block.top, top }
          }, [])
          /**
           * 依視窗規則修剪已載入章節。
           * 移除 focus 之上的章節會讓內容整體上移，而瀏覽器會先把 scrollTop 夾到新的上限；
           * 所以「用差值補」會補兩次（夾一次＋補一次），畫面往上彈。
           * 改成記下視窗頂端那一章與章內位移，DOM 更新後用新座標釘回去：絕對值、可重複套用。
           */
          const trimWindow = React.useCallback((focus) => {
            const current = readingRef.current
            if (current === null || !Array.isArray(current.blocks) || current.blocks.length === 0) return
            const measured = measureBlocks()
            const plan = planReaderWindow({
              focus,
              total: current.total,
              loaded: current.blocks.map((block) => block.index),
              heights: measured.heights,
            })
            if (plan.remove.length === 0) return
            // 章節短到撐不滿視窗時不裁：裁了會連捲動空間都沒有，反而卡住
            const trimViewport = scrollRef.current === null ? 0 : scrollRef.current.clientHeight
            const trimKeptHeight = plan.keep.reduce((sum, index) => sum + (Number(measured.heights[index]) || 0), 0)
            if (trimViewport > 0 && trimKeptHeight < trimViewport * 1.5) return
            const anchor = captureAnchor(measured)
            if (anchor !== null) anchorRef.current = anchor
            const keep = new Set(plan.keep)
            setReading((previous) => previous === null || !Array.isArray(previous.blocks)
              ? previous
              : { ...previous, blocks: previous.blocks.filter((block) => keep.has(block.index)) })
          }, [captureAnchor, measureBlocks])

          /** 補抓一段章節（往下接、往上回補都走這裡），抓完立刻按視窗規則修剪。 */
          const fetchRange = React.useCallback((from, count, direction) => {
            const current = readingRef.current
            if (current === null || fetchRef.current) return
            fetchRef.current = true
            setFetching(direction)
            api('/books/' + encodeURIComponent(current.book.id) + '/chapters?from=' + from + '&count=' + count).then(
              (data) => {
                const base = readingRef.current
                if (base === null || !Array.isArray(base.blocks)) return
                const list = Array.isArray(data.chapters) ? data.chapters : []
                const merged = base.blocks.slice()
                for (const item of list) {
                  if (merged.some((block) => block.index === item.index)) continue
                  merged.push(item)
                }
                merged.sort((left, right) => left.index - right.index)
                // 焦點以「現在的 DOM」為準：抓取期間使用者可能又滑了一段
                const measured = measureBlocks()
                const node = scrollRef.current
                const focus = measured.blocks.length > 0 && node !== null
                  ? readerPosition({ blocks: measured.blocks, scrollTop: node.scrollTop }).index
                  : base.index
                const plan = planReaderWindow({
                  focus,
                  total: base.total,
                  loaded: merged.map((block) => block.index),
                  heights: measured.heights,
                })
                // 不管往下接還是往上補，都用錨點把「視窗頂端那一行」釘住：
                // 新內容加在上方、或上方章節被修剪，都靠這個位移抵掉。
                // 放在 setState 之外：state updater 必須是純函數（StrictMode 會重跑）。
                const anchor = captureAnchor(measured)
                if (anchor !== null) anchorRef.current = anchor
                const keep = new Set(plan.keep)
                // 視窗還沒被撐滿時整批保留：否則剛補進來的章節會立刻被裁掉，永遠填不滿
                const fillViewport = node === null ? 0 : node.clientHeight
                const fillKeptHeight = plan.keep.reduce((sum, index) => sum + (Number(measured.heights[index]) || 0), 0)
                const trimNow = fillViewport === 0 || fillKeptHeight >= fillViewport * 1.5
                setReading((previous) => previous === null || !Array.isArray(previous.blocks)
                  ? previous
                  : {
                      ...previous,
                      total: Number(data.total) || previous.total,
                      blocks: trimNow ? merged.filter((block) => keep.has(block.index)) : merged,
                    })
              },
              (error) => setFlash(READER_TXT.loadFailed + error.message),
            ).finally(() => {
              fetchRef.current = false
              setFetching(null)
            })
          }, [captureAnchor, setFlash])

          /** 以某一章為中心重建窗口（一次抓 3 章），載入後捲到該章的 ratio。 */
          const loadWindow = React.useCallback((bookId, index, ratio) => {
            const from = Math.max(0, index - 1)
            restoreRef.current = { index, ratio: Number(ratio) || 0 }
            api('/books/' + encodeURIComponent(bookId) + '/chapters?from=' + from + '&count=3').then(
              (data) => {
                const list = Array.isArray(data.chapters) ? data.chapters : []
                setReading((previous) => previous === null ? previous : {
                  ...previous,
                  index,
                  ratio: Number(ratio) || 0,
                  total: Number(data.total) || previous.total,
                  chapter: null,
                  blocks: list,
                })
              },
              (error) => setFlash(READER_TXT.loadFailed + error.message),
            )
          }, [setFlash])
          /**
           * 存進度：章節索引 + 章內比例（不存 scrollTop，字級變更後比例仍然有效）。
           * 連續模式下 index 是「視窗頂端所在章」，ratio 是該章內的相對位置。
           */
          const flushProgress = React.useCallback(() => {
            const current = readingRef.current
            if (current === null) return
            let ratio = Number(current.ratio) || 0
            if (modeRef.current !== true) {
              const node = scrollRef.current
              if (node !== null) {
                const max = node.scrollHeight - node.clientHeight
                ratio = max > 4 ? readerClamp(node.scrollTop / max, 0, 1) : 0
              }
            }
            api('/books/' + encodeURIComponent(current.book.id) + '/progress', {
              method: 'PUT',
              body: { chapter: current.index, ratio: readerClamp(ratio, 0, 1) },
            }).catch(() => {})
          }, [])

          const queueProgress = React.useCallback(() => {
            if (saveTimer.current !== null) clearTimeout(saveTimer.current)
            saveTimer.current = setTimeout(() => {
              saveTimer.current = null
              flushProgress()
            }, 1200)
          }, [flushProgress])

          React.useEffect(() => () => {
            if (saveTimer.current !== null) clearTimeout(saveTimer.current)
            if (frameRef.current !== null && typeof cancelAnimationFrame === 'function') cancelAnimationFrame(frameRef.current)
          }, [])

          /**
           * 捲動：單章模式只更新章內比例；連續模式量出視窗頂端所在章，
           * 再依「接近底部 / 接近頂部」決定要不要補抓下一章或回補上一章。
           * 用 rAF 節流，一幀最多算一次。
           */
          const onScroll = React.useCallback(() => {
            if (frameRef.current !== null) return
            if (typeof requestAnimationFrame !== 'function') return
            frameRef.current = requestAnimationFrame(() => {
              frameRef.current = null
              const node = scrollRef.current
              if (node === null) return
              queueProgress()
              if (modeRef.current !== true) {
                const max = node.scrollHeight - node.clientHeight
                const ratio = max > 4 ? readerClamp(node.scrollTop / max, 0, 1) : 0
                setReading((previous) => previous === null || Math.abs((Number(previous.ratio) || 0) - ratio) < 0.004
                  ? previous
                  : { ...previous, ratio })
                return
              }
              const measured = measureBlocks()
              if (measured.blocks.length === 0) return
              const position = readerPosition({ blocks: measured.blocks, scrollTop: node.scrollTop })
              setReading((previous) => previous === null
                || (previous.index === position.index && Math.abs((Number(previous.ratio) || 0) - position.ratio) < 0.004)
                ? previous
                : { ...previous, index: position.index, ratio: position.ratio })
              // 換章才需要修剪；同一章內每幀都量高度會白白觸發版面計算
              if (position.index !== trimFocus.current) {
                trimFocus.current = position.index
                trimWindow(position.index)
              }
              const loaded = measured.blocks
              const need = readerScrollNeed({
                scrollTop: node.scrollTop,
                scrollHeight: node.scrollHeight,
                clientHeight: node.clientHeight,
                first: loaded[0].index,
                last: loaded[loaded.length - 1].index,
                total: readingRef.current === null ? 0 : readingRef.current.total,
                loading: fetchRef.current,
              })
              if (need !== null) fetchRange(need.from, need.count, need.direction)
            })
          }, [fetchRange, measureBlocks, queueProgress, trimWindow])
          /** 跳到某章：已載入就直接捲過去；force=true（目錄點擊）一律重建窗口。 */
          const jumpTo = React.useCallback((target, ratio, force) => {
            const current = readingRef.current
            if (current === null) return
            const index = Math.min(Math.max(Number(target) || 0, 0), Math.max(current.total - 1, 0))
            flushProgress()
            if (modeRef.current !== true) {
              loadChapter(current.book.id, index, ratio)
              return
            }
            const node = scrollRef.current
            const element = blockNodes.current.get(index)
            if (force !== true && node !== null && element !== null && element !== undefined) {
              const base = node.getBoundingClientRect().top - node.scrollTop
              const rect = element.getBoundingClientRect()
              node.scrollTop = Math.max(0, rect.top - base + Math.round((Number(ratio) || 0) * rect.height))
              setReading((previous) => previous === null ? previous : { ...previous, index, ratio: Number(ratio) || 0 })
              return
            }
            loadWindow(current.book.id, index, ratio)
          }, [flushProgress, loadChapter, loadWindow])

          const go = React.useCallback((delta) => {
            const current = readingRef.current
            if (current === null) return
            const next = current.index + delta
            if (next < 0 || next >= current.total) return
            if (modeRef.current === true) {
              // 連續模式：跳到下一章開頭，跟滑動閱讀不衝突
              jumpTo(next, 0, false)
              return
            }
            flushProgress()
            // 往回翻時停在上一章結尾，往前翻時從頭開始
            loadChapter(current.book.id, next, delta > 0 ? 0 : 1)
          }, [flushProgress, jumpTo, loadChapter])

          const openBook = React.useCallback((book) => {
            setBusy(true)
            setDrawer(null)
            api('/books/' + encodeURIComponent(book.id)).then(
              (data) => {
                const chapters = Array.isArray(data.chapters) ? data.chapters : []
                const progress = data.progress ?? null
                const wanted = progress === null ? 0 : Number(progress.chapter) || 0
                const index = Math.min(Math.max(wanted, 0), Math.max(chapters.length - 1, 0))
                const ratio = progress === null ? 0 : Number(progress.ratio) || 0
                setReading({
                  book: data.book,
                  chapters,
                  total: chapters.length,
                  index,
                  ratio,
                  chapter: null,
                  blocks: [],
                  bookmarks: Array.isArray(data.bookmarks) ? data.bookmarks : [],
                })
                if (modeRef.current === true) loadWindow(data.book.id, index, ratio)
                else loadChapter(data.book.id, index, ratio)
              },
              (error) => setFlash(READER_TXT.loadFailed + error.message),
            ).finally(() => setBusy(false))
          }, [loadChapter, loadWindow, setFlash])

          /**
           * DOM 更新後才動 scrollTop：
           * ① 先把「視窗頂端那一行」釘回原位（修剪視窗、往上補章都靠這一步）；
           * ② 再處理「載入後捲到指定章節與比例」。
           * 放在 layout effect 裡，瀏覽器還沒畫，所以看不到跳動。
           *
           * ① 只寫絕對座標，不寫「scrollTop + 差值」：內容變短時瀏覽器會先把 scrollTop
           * 夾到新的上限，再套差值等於扣兩次，畫面就會往上彈（使用者回報的回彈）。
           * 也因為是絕對座標，同一次 DOM 更新重複套用（StrictMode）結果一樣。
           */
          React.useLayoutEffect(() => {
            const node = scrollRef.current
            if (node === null) return
            const anchor = anchorRef.current
            if (anchor !== null) {
              anchorRef.current = null
              const element = blockNodes.current.get(anchor.index)
              if (element !== null && element !== undefined) {
                const base = node.getBoundingClientRect().top - node.scrollTop
                // 記下錨點之後使用者又往下滑，就把那段位移加回去，不跟使用者搶方向盤
                const drift = node.scrollTop - anchor.top
                const extra = drift > 0 ? drift : 0
                node.scrollTop = Math.max(0, element.getBoundingClientRect().top - base + anchor.offset + extra)
              }
            }
            const restore = restoreRef.current
            if (restore === null) return
            const element = blockNodes.current.get(restore.index)
            if (element === null || element === undefined) {
              // 章節已載入卻找不到目標：這個還原點過期了，丟掉，免得之後才突然跳位置
              if (Array.isArray(reading.blocks) && reading.blocks.length > 0) restoreRef.current = null
              return
            }
            restoreRef.current = null
            const base = node.getBoundingClientRect().top - node.scrollTop
            const rect = element.getBoundingClientRect()
            node.scrollTop = Math.max(0, rect.top - base + Math.round((Number(restore.ratio) || 0) * rect.height))
          }, [reading])

          /**
           * 章節很短時（例如整本只有目錄的 txt），三五章加起來還填不滿視窗：
           * 沒有可捲動的範圍就不會觸發 scroll，也就永遠不會補載下一批。
           * 這裡在內容變動後主動檢查，填不滿就繼續補，直到撐滿視窗或到書末。
           */
          const fillRef = React.useRef('')
          const readingBlocks = reading === null || !Array.isArray(reading.blocks) ? null : reading.blocks
          React.useEffect(() => {
            if (continuous !== true) return
            if (readingBlocks === null || readingBlocks.length === 0) return
            if (fetchRef.current === true) return
            const node = scrollRef.current
            if (node === null) return
            const measured = measureBlocks()
            if (measured.blocks.length === 0) return
            const first = measured.blocks[0].index
            const last = measured.blocks[measured.blocks.length - 1].index
            const total = readingRef.current === null ? 0 : readingRef.current.total
            const need = readerScrollNeed({
              scrollTop: node.scrollTop,
              scrollHeight: node.scrollHeight,
              clientHeight: node.clientHeight,
              first,
              last,
              total,
              loading: false,
            })
            if (need === null) return
            // 同一批只補一次，伺服器沒回新章節時不會空轉
            const signature = need.direction + ':' + (need.direction === 'next' ? last : first)
            if (fillRef.current === signature) return
            fillRef.current = signature
            fetchRange(need.from, need.count, need.direction)
          }, [readingBlocks, continuous, fetchRange, measureBlocks])

          // 單章模式：換章之後按存下來的章內比例還原位置（連續模式由上面的 effect 負責）
          const chapterObject = reading === null ? null : reading.chapter
          React.useEffect(() => {
            if (continuous || chapterObject === null) return
            const node = scrollRef.current
            if (node === null) return
            const current = readingRef.current
            const ratio = current === null ? 0 : Number(current.ratio) || 0
            node.scrollTop = Math.round(ratio * Math.max(node.scrollHeight - node.clientHeight, 0))
          }, [chapterObject, continuous])

          // 切換閱讀模式：保留目前位置（章節 + 章內比例），不跳回第一章
          React.useEffect(() => {
            if (lastMode.current === null) {
              lastMode.current = continuous
              return
            }
            if (lastMode.current === continuous) return
            lastMode.current = continuous
            const current = readingRef.current
            if (current === null) return
            const index = Number(current.index) || 0
            const ratio = Number(current.ratio) || 0
            if (continuous) loadWindow(current.book.id, index, ratio)
            else loadChapter(current.book.id, index, ratio)
          }, [continuous, loadChapter, loadWindow])
          // 快捷鍵：←/→ 或 PageUp/PageDown 換章、Esc 關抽屜；輸入框裡不攔
          React.useEffect(() => {
            if (reading === null) return undefined
            function onKey(event) {
              const target = event.target
              const tag = target !== null && target !== undefined && target.tagName ? String(target.tagName).toLowerCase() : ''
              const typing = tag === 'input' || tag === 'textarea' || tag === 'select'
                || (target !== null && target !== undefined && target.isContentEditable === true)
              if (typing) return
              if (event.key === 'Escape') {
                if (drawer !== null) {
                  event.preventDefault()
                  setDrawer(null)
                }
                return
              }
              if (event.altKey || event.ctrlKey || event.metaKey) return
              if (event.key === 'ArrowLeft' || event.key === 'PageUp') {
                event.preventDefault()
                go(-1)
                return
              }
              if (event.key === 'ArrowRight' || event.key === 'PageDown') {
                event.preventDefault()
                go(1)
              }
            }
            window.addEventListener('keydown', onKey)
            return () => window.removeEventListener('keydown', onKey)
          }, [reading, drawer, go])

          function addBookmark() {
            const current = readingRef.current
            if (current === null) return
            let ratio = Number(current.ratio) || 0
            if (modeRef.current !== true) {
              const node = scrollRef.current
              const max = node === null ? 0 : node.scrollHeight - node.clientHeight
              ratio = max > 4 ? readerClamp(node.scrollTop / max, 0, 1) : 0
            }
            const block = Array.isArray(current.blocks)
              ? current.blocks.find((item) => item.index === current.index)
              : undefined
            const text = block !== undefined && block !== null
              ? block.text
              : (current.chapter === null ? '' : current.chapter.text)
            const snippet = String(text).replace(/\s+/g, ' ').slice(0, 80)
            api('/books/' + encodeURIComponent(current.book.id) + '/bookmarks', {
              method: 'POST',
              body: { chapter: current.index, ratio, snippet },
            }).then(
              (data) => {
                setReading((previous) => previous === null ? previous : { ...previous, bookmarks: data.bookmarks ?? previous.bookmarks })
                setFlash('已加入書籤')
              },
              (error) => setFlash('加入書籤失敗：' + error.message),
            )
          }

          /** 匯入：整個 File 當 body 丟給 Host，Host 解碼後複製進書庫。 */
          function importFile(file, encoding) {
            if (file === null || file === undefined) return
            setBusy(true)
            const query = '?name=' + encodeURIComponent(file.name)
              + (encoding === undefined ? '' : '&encoding=' + encodeURIComponent(encoding))
            fetch(API + '/books/import' + query, {
              method: 'POST',
              credentials: 'same-origin',
              headers: { 'content-type': 'application/octet-stream' },
              body: file,
            }).then(
              (response) => response.json().then(
                (body) => ({ response, body }),
                () => ({ response, body: null }),
              ),
            ).then(({ response, body }) => {
              if (body !== null && body.ok === true) {
                setEncodingAsk(null)
                setFlash('已匯入《' + body.book.title + '》：' + body.book.chapters + ' '
                  + READER_TXT.chapterUnit + ' / ' + formatWan(body.book.chars) + ' ' + READER_TXT.charUnit
                  + '（' + String(body.book.encoding).toUpperCase() + '）')
                loadShelf()
                return
              }
              if (body !== null && body.code === 'encoding_unknown') {
                setEncodingAsk({ file, message: body.message })
                return
              }
              const message = body !== null && typeof body.message === 'string' ? body.message : 'HTTP ' + response.status
              setFlash(READER_TXT.loadFailed + message)
            }).catch((error) => {
              setFlash(READER_TXT.loadFailed + (error instanceof Error ? error.message : String(error)))
            }).finally(() => setBusy(false))
          }

          function removeBook(book) {
            setBusy(true)
            api('/books/' + encodeURIComponent(book.id), { method: 'DELETE' }).then(
              () => {
                setConfirmDelete(null)
                setFlash(READER_TXT.deleted)
                const current = readingRef.current
                if (current !== null && current.book.id === book.id) setReading(null)
                loadShelf()
              },
              (error) => setFlash('刪除失敗：' + error.message),
            ).finally(() => setBusy(false))
          }

          function takeDroppedFile(event) {
            event.preventDefault()
            setDragging(false)
            const transfer = event.dataTransfer
            const file = transfer !== null && transfer !== undefined && transfer.files.length > 0 ? transfer.files[0] : null
            if (file === null || file === undefined) return
            setReading(null)
            setDrawer(null)
            importFile(file)
          }

          /** 連續模式的章節節點：預設不顯示章名，章與章之間只有一條極淡細線；打開「顯示章名」才補小字。 */
          const blockList = React.useMemo(() => {
            if (reading === null || !Array.isArray(reading.blocks) || reading.blocks.length === 0) return []
            return reading.blocks.map((block) => h('section', {
              key: 'c' + block.index,
              className: 'dsh-wb-reader-sec',
              'data-index': block.index,
              style: textVars,
              ref: (element) => {
                if (element === null) blockNodes.current.delete(block.index)
                else blockNodes.current.set(block.index, element)
              },
            },
              h('div', {
                className: 'dsh-wb-reader-sechead',
                'data-bare': showTitles === true ? 'false' : 'true',
              },
                showTitles === true
                  ? h('span', { className: 'dsh-wb-reader-sectitle' }, block.title === '' ? '（無標題）' : block.title)
                  : null,
              ),
              h('div', { className: 'dsh-wb-reader-text' },
                String(block.text).split('\n').filter((line) => line.trim() !== '').map((line, position) => h('p', { key: position }, line))),
            ))
          }, [reading === null ? null : reading.blocks, settings.fontSize, settings.lineHeight, showTitles])
          const books = shelf.status === 'ready' ? shelf.books : []
          const dropZone = dragging ? h('div', { className: 'dsh-wb-reader-drop' }, READER_TXT.drop) : null
          const dragProps = {
            onDragOver: (event) => { event.preventDefault(); setDragging(true) },
            onDragLeave: () => setDragging(false),
            onDrop: takeDroppedFile,
          }

          function renderLibrary() {
            return h('div', { className: 'dsh-wb-reader', 'data-theme': settings.theme, ...dragProps },
              dropZone,
              h('div', { className: 'dsh-wb-reader-libbar' },
                h('button', {
                  type: 'button',
                  className: 'dsh-wb-btn',
                  'data-tone': 'outline',
                  disabled: busy,
                  onClick: () => { if (fileRef.current !== null) fileRef.current.click() },
                }, busy ? READER_TXT.importing : READER_TXT.import),
                h('span', { className: 'dsh-wb-reader-libnote' }, books.length === 0 ? '' : books.length + ' 本'),
                h('input', {
                  ref: fileRef,
                  type: 'file',
                  accept: '.txt,text/plain',
                  style: { display: 'none' },
                  onChange: (event) => {
                    const file = event.target.files !== null && event.target.files.length > 0 ? event.target.files[0] : null
                    importFile(file)
                    event.target.value = ''
                  },
                }),
              ),
              encodingAsk === null ? null : h('div', { className: 'dsh-wb-reader-ask' },
                h('div', { style: { fontWeight: 600, marginBottom: '3px' } }, READER_TXT.encodingTitle),
                h('div', null, encodingAsk.message),
                h('div', { className: 'dsh-wb-reader-seg', style: { marginTop: '6px', flexWrap: 'wrap' } },
                  ['utf-8', 'gb18030', 'big5'].map((encoding) => h('button', {
                    key: encoding,
                    type: 'button',
                    onClick: () => importFile(encodingAsk.file, encoding),
                  }, encoding.toUpperCase())),
                  h('button', { type: 'button', onClick: () => setEncodingAsk(null) }, READER_TXT.cancel),
                ),
              ),
              h('div', { className: 'dsh-wb-reader-lib' },
                shelf.status === 'loading' ? h('div', { className: 'dsh-wb-reader-empty' }, READER_TXT.loading) : null,
                shelf.status === 'error' ? h('div', { className: 'dsh-wb-reader-empty' }, READER_TXT.loadFailed + shelf.message) : null,
                shelf.status === 'ready' && books.length === 0 ? h('div', { className: 'dsh-wb-reader-empty' }, READER_TXT.empty) : null,
                books.map((book) => h('div', {
                  key: book.id,
                  className: 'dsh-wb-reader-book',
                  role: 'button',
                  tabIndex: 0,
                  onClick: () => openBook(book),
                  onKeyDown: (event) => { if (event.key === 'Enter') openBook(book) },
                },
                  h('div', { className: 'dsh-wb-reader-book-main' },
                    h('div', { className: 'dsh-wb-reader-book-title', title: book.title }, book.title),
                    h('div', { className: 'dsh-wb-reader-book-meta' },
                      (Number(book.chapters) || 0) + ' ' + READER_TXT.chapterUnit
                      + ' · ' + formatWan(book.chars) + READER_TXT.charUnit
                      + ' · ' + String(book.encoding ?? '').toUpperCase()),
                  ),
                  h('span', { className: 'dsh-wb-reader-pct' }, bookPercent(book) + '%'),
                  h('button', {
                    type: 'button',
                    className: 'dsh-wb-reader-del',
                    title: READER_TXT.delete,
                    'aria-label': READER_TXT.delete,
                    onClick: (event) => { event.stopPropagation(); setConfirmDelete(book) },
                  }, h(IconTrash, { size: 14 })),
                )),
              ),
            )
          }
          function renderReading() {
            const current = reading
            const overall = Math.round(readerOverall(current.index, current.ratio, current.total) * 100)

            const lastIndex = Array.isArray(current.blocks) && current.blocks.length > 0
              ? current.blocks[current.blocks.length - 1].index
              : -1
            const atEnd = continuous && lastIndex >= current.total - 1
            const statusText = fetching === 'prev'
              ? READER_TXT.loadingPrev
              : (fetching === 'next' ? READER_TXT.loadingNext : (atEnd ? READER_TXT.bookEnd : ''))
            const statusNode = continuous
              ? h('div', {
                  key: 'status',
                  className: 'dsh-wb-reader-status',
                  'data-kind': atEnd ? 'end' : 'more',
                },
                  h('div', null, statusText),
                  atEnd ? h('div', { className: 'dsh-wb-reader-note' }, READER_TXT.bookEndHint) : null)
              : null

            const body = continuous
              ? (current.blocks.length === 0
                  ? h('div', { className: 'dsh-wb-reader-empty' }, READER_TXT.loading)
                  : blockList.concat([statusNode]))
              : (current.chapter === null
                  ? h('div', { className: 'dsh-wb-reader-empty' }, READER_TXT.loading)
                  : h('div', { className: 'dsh-wb-reader-text', style: textVars },
                      String(current.chapter.text).split('\n').filter((line) => line.trim() !== '').map((line, index) => h('p', { key: index }, line))))

            const drawerBody = drawer === 'toc'
              ? h('div', { className: 'dsh-wb-reader-drawer-body' },
                  current.chapters.map((item) => h('button', {
                    key: item.index,
                    type: 'button',
                    className: 'dsh-wb-reader-toc',
                    'data-active': item.index === current.index,
                    onClick: () => { setDrawer(null); jumpTo(item.index, 0, true) },
                  }, (item.index + 1) + '. ' + (item.title === '' ? '（無標題）' : item.title))))
              : h('div', { className: 'dsh-wb-reader-drawer-body' },
                  h('div', { className: 'dsh-wb-reader-field' },
                    h('span', null, READER_TXT.bookmarkField),
                    h('button', {
                      type: 'button',
                      className: 'dsh-wb-reader-mini',
                      title: READER_TXT.bookmark,
                      onClick: addBookmark,
                    }, READER_TXT.bookmarkAdd),
                  ),
                  h('div', { className: 'dsh-wb-reader-field' },
                    h('span', null, READER_TXT.fontSize),
                    h('div', { className: 'dsh-wb-reader-seg' },
                      h('button', { type: 'button', onClick: () => applySettings({ fontSize: Math.max(14, Number(settings.fontSize) - 1) }) }, 'A−'),
                      h('span', { style: { minWidth: '36px', textAlign: 'center', alignSelf: 'center' } }, settings.fontSize + 'px'),
                      h('button', { type: 'button', onClick: () => applySettings({ fontSize: Math.min(26, Number(settings.fontSize) + 1) }) }, 'A+'),
                    ),
                  ),
                  h('div', { className: 'dsh-wb-reader-field' },
                    h('span', null, READER_TXT.lineHeight),
                    h('div', { className: 'dsh-wb-reader-seg' },
                      [1.7, 1.9, 2.1].map((value) => h('button', {
                        key: value,
                        type: 'button',
                        'data-on': Math.abs(Number(settings.lineHeight) - value) < 0.01,
                        onClick: () => applySettings({ lineHeight: value }),
                      }, String(value))),
                    ),
                  ),
                  h('div', { className: 'dsh-wb-reader-field' },
                    h('span', null, READER_TXT.theme),
                    h('div', { className: 'dsh-wb-reader-seg' },
                      [['light', READER_TXT.themeLight], ['sepia', READER_TXT.themeSepia], ['dark', READER_TXT.themeDark]].map((pair) => h('button', {
                        key: pair[0],
                        type: 'button',
                        'data-on': settings.theme === pair[0],
                        onClick: () => applySettings({ theme: pair[0] }),
                      }, pair[1])),
                    ),
                  ),
                  h('div', { className: 'dsh-wb-reader-field' },
                    h('span', null, READER_TXT.continuous),
                    h('div', { className: 'dsh-wb-reader-seg' },
                      h('button', { type: 'button', 'data-on': continuous, onClick: () => applySettings({ continuous: true }) }, READER_TXT.continuousOn),
                      h('button', { type: 'button', 'data-on': continuous !== true, onClick: () => applySettings({ continuous: false }) }, READER_TXT.continuousOff),
                    ),
                  ),
                  h('div', { className: 'dsh-wb-reader-field' },
                    h('span', null, READER_TXT.chapterTitles),
                    h('div', { className: 'dsh-wb-reader-seg' },
                      h('button', { type: 'button', 'data-on': showTitles === true, onClick: () => setShowTitles(true) }, READER_TXT.continuousOn),
                      h('button', { type: 'button', 'data-on': showTitles !== true, onClick: () => setShowTitles(false) }, READER_TXT.continuousOff),
                    ),
                  ),
                  h('div', { className: 'dsh-wb-reader-field' },
                    h('span', { style: { lineHeight: '1.5' } }, READER_TXT.continuousHint),
                  ),
                )
            return h('div', {
              className: 'dsh-wb-reader',
              'data-theme': settings.theme,
              onMouseEnter: wake,
              onMouseMove: wake,
              onMouseLeave: sleep,
              ...dragProps,
            },
              dropZone,
              h('div', { className: 'dsh-wb-reader-tools', 'data-idle': idle === true ? 'true' : 'false' },
                h('button', {
                  type: 'button', className: 'dsh-wb-reader-icon',
                  title: READER_TXT.toc, 'aria-label': READER_TXT.toc,
                  'data-on': drawer === 'toc',
                  onClick: () => setDrawer(drawer === 'toc' ? null : 'toc'),
                }, '☰'),
                h('button', {
                  type: 'button', className: 'dsh-wb-reader-icon',
                  title: READER_TXT.settings, 'aria-label': READER_TXT.settings,
                  'data-on': drawer === 'settings',
                  onClick: () => setDrawer(drawer === 'settings' ? null : 'settings'),
                }, 'Aa'),
              ),
              h('div', { className: 'dsh-wb-reader-scroll', ref: scrollRef, onScroll: onScroll },
                body,
              ),
              h('div', { className: 'dsh-wb-reader-foot' },
                h('div', { className: 'dsh-wb-reader-track' },
                  h('div', { className: 'dsh-wb-reader-fill', style: { width: overall + '%' } })),
              ),
              drawer === null ? null : h('div', { className: 'dsh-wb-reader-drawer' },
                drawer === 'toc'
                  ? h('div', { className: 'dsh-wb-reader-drawer-head' },
                      h('div', { className: 'dsh-wb-reader-drawer-bar' },
                        h('button', {
                          type: 'button', className: 'dsh-wb-reader-back',
                          title: READER_TXT.back,
                          onClick: () => { flushProgress(); setReading(null); setDrawer(null); loadShelf() },
                        }, '← ' + READER_TXT.back),
                        h('button', {
                          type: 'button', className: 'dsh-wb-reader-icon',
                          title: READER_TXT.close, 'aria-label': READER_TXT.close,
                          onClick: () => setDrawer(null),
                        }, '✕'),
                      ),
                      h('div', { className: 'dsh-wb-reader-drawer-title', title: current.book.title }, current.book.title),
                      h('div', { className: 'dsh-wb-reader-drawer-meta' },
                        '第 ' + (current.index + 1) + ' / ' + current.total + ' ' + READER_TXT.chapterUnit + ' · ' + overall + '%'),
                    )
                  : h('div', { className: 'dsh-wb-reader-drawer-head' },
                      h('div', { className: 'dsh-wb-reader-drawer-bar' },
                        h('span', { className: 'dsh-wb-reader-drawer-label' }, READER_TXT.settings),
                        h('button', {
                          type: 'button', className: 'dsh-wb-reader-icon',
                          title: READER_TXT.close, 'aria-label': READER_TXT.close,
                          onClick: () => setDrawer(null),
                        }, '✕'),
                      ),
                    ),
                drawerBody,
              ),
            )
          }

          const confirmModal = confirmDelete === null ? null : h('div', {
            className: 'dsh-wb-modal-backdrop',
            onClick: (event) => { if (event.target === event.currentTarget) setConfirmDelete(null) },
          },
            h('div', { className: 'dsh-wb-modal' },
              h('div', { className: 'dsh-wb-modal-title' }, READER_TXT.deleteTitle),
              h('div', { style: { lineHeight: '1.6' } }, READER_TXT.deleteBody),
              h('div', { style: { marginTop: '8px', fontWeight: 600, overflowWrap: 'anywhere' } }, '《' + confirmDelete.title + '》'),
              h('div', { className: 'dsh-wb-modal-actions' },
                h('button', { type: 'button', className: 'dsh-wb-btn', onClick: () => setConfirmDelete(null) }, READER_TXT.cancel),
                h('button', {
                  type: 'button', className: 'dsh-wb-btn', 'data-tone': 'primary',
                  disabled: busy, onClick: () => removeBook(confirmDelete),
                }, READER_TXT.delete),
              ),
            ),
          )

          return h('div', { style: { display: 'flex', flexDirection: 'column', flex: 1, minHeight: 0 } },
            reading === null ? renderLibrary() : renderReading(),
            confirmModal,
          )
        }

        ctx.slots.inject('sidebar.right.pane.tab', () => {
          try {
            return ctx.slots.register({ name: 'sidebar.right.pane.tab', key: TAB_ID }, WorkbenchPanel)
          } catch (error) {
            console.warn('[dsh-workbench] 正文位註冊失敗：', error instanceof Error ? error.message : String(error))
            return () => {}
          }
        })
      },
    }
  },
})
