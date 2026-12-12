'use strict';

/* 轻记 · 渲染进程逻辑 */

const COLORS = [
  { key: 'blue', name: '晴空蓝', value: '#4c6fff' },
  { key: 'indigo', name: '深海蓝', value: '#3d5afe' },
  { key: 'teal', name: '湖水青', value: '#12b8a6' },
  { key: 'green', name: '薄荷绿', value: '#22b07d' },
  { key: 'lime', name: '青柠绿', value: '#8bc34a' },
  { key: 'amber', name: '暖阳橙', value: '#f0a02a' },
  { key: 'orange', name: '蜜橘橙', value: '#f97316' },
  { key: 'gold', name: '琥珀金', value: '#d4a017' },
  { key: 'rose', name: '珊瑚红', value: '#f2606a' },
  { key: 'pink', name: '樱花粉', value: '#ec6ca8' },
  { key: 'purple', name: '薰衣紫', value: '#9b6dff' },
  { key: 'violet', name: '暮光紫', value: '#6f5bd6' },
  { key: 'brown', name: '焦糖棕', value: '#a9744f' },
  { key: 'slate', name: '雾霭灰', value: '#8791a5' },
  { key: 'graphite', name: '石墨灰', value: '#5c677d' },
];
const COLOR_VALUE = Object.fromEntries(COLORS.map((c) => [c.key, c.value]));
const WEEK = ['周日', '周一', '周二', '周三', '周四', '周五', '周六'];

const $ = (sel) => document.querySelector(sel);
const els = {
  btnTop: $('#btnTop'), btnZen: $('#btnZen'), btnSettings: $('#btnSettings'), btnMin: $('#btnMin'), btnClose: $('#btnClose'),
  tabs: document.querySelectorAll('.tab'),
  viewList: $('#viewList'), viewCalendar: $('#viewCalendar'),
  headerBadge: $('#headerBadge'),
  datePrev: $('#datePrev'), dateNext: $('#dateNext'), dateLabel: $('#dateLabel'), btnToday: $('#btnToday'),
  newInput: $('#newInput'), btnAdd: $('#btnAdd'), newColorBtn: $('#newColorBtn'), addBox: $('.add-box'),
  listSummary: $('#listSummary'), btnHideDone: $('#btnHideDone'),
  todoList: $('#todoList'), emptyState: $('#emptyState'),
  monthPrev: $('#monthPrev'), monthNext: $('#monthNext'), calMonth: $('#calMonth'), calToday: $('#calToday'),
  calGrid: $('#calGrid'), calDetailTitle: $('#calDetailTitle'), calAddBtn: $('#calAddBtn'),
  calTodoList: $('#calTodoList'), calEmpty: $('#calEmpty'), calClipBtn: $('#calClipBtn'),
  statusText: $('#statusText'), statusRight: $('#statusRight'),
  scrim: $('#scrim'), drawer: $('#drawer'), drawerClose: $('#drawerClose'),
  setTop: $('#setTop'), setOpacity: $('#setOpacity'), opacityValue: $('#opacityValue'),
  setHideDone: $('#setHideDone'), setZen: $('#setZen'),
  segBtns: document.querySelectorAll('.seg-btn'),
  dataPath: $('#dataPath'), versionText: $('#versionText'),
  btnExport: $('#btnExport'), btnImport: $('#btnImport'), btnOpenDir: $('#btnOpenDir'), btnQuit: $('#btnQuit'),
  colorPop: $('#colorPop'), colorOptions: $('#colorOptions'),
  toast: $('#toast'), toastText: $('#toastText'), toastUndo: $('#toastUndo'),
  zenBar: $('#zenBar'), zenSettings: $('#zenSettings'), zenExit: $('#zenExit'),
};

let state = {
  version: 1,
  settings: { alwaysOnTop: false, desktopPin: true, opacity: 1, theme: 'light', hideDone: false, zenMode: false },
  todos: [],
};
let view = 'list';
let selectedDate = todayKey();
let calSelected = todayKey();
let calCursor = monthOf(new Date());
let dragDayKey = null;
let newColor = 'blue';
let colorTarget = null;
let dragId = null;
let undoSnapshot = null;
let toastTimer = null;
let drawerTimer = null;
let saveTimer = null;

/* ---------- 日期工具 ---------- */
function pad(n) { return String(n).padStart(2, '0'); }
function dateKey(d) { return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`; }
function todayKey() { return dateKey(new Date()); }
function parseKey(k) {
  const [y, m, d] = k.split('-').map(Number);
  return new Date(y, m - 1, d);
}
function shiftKey(k, delta) {
  const d = parseKey(k);
  d.setDate(d.getDate() + delta);
  return dateKey(d);
}
function monthOf(d) { return { year: d.getFullYear(), month: d.getMonth() }; }
function shiftMonth(cur, delta) {
  const d = new Date(cur.year, cur.month + delta, 1);
  return monthOf(d);
}
function formatDateLabel(k) {
  const d = parseKey(k);
  const base = `${d.getMonth() + 1}月${d.getDate()}日 ${WEEK[d.getDay()]}`;
  const today = todayKey();
  if (k === today) return `今天 · ${base}`;
  if (k === shiftKey(today, 1)) return `明天 · ${base}`;
  if (k === shiftKey(today, -1)) return `昨天 · ${base}`;
  return `${d.getFullYear()}年 ${base}`;
}
function formatShort(k) {
  const d = parseKey(k);
  return `${d.getMonth() + 1}月${d.getDate()}日 ${WEEK[d.getDay()]}`;
}

/* ---------- 数据 ---------- */
function uid() {
  return `t-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;
}
function todosOf(key) { return state.todos.filter((t) => t.date === key); }
function findTodo(id) { return state.todos.find((t) => t.id === id); }

function save() {
  window.qingji.saveData(state);
  els.statusRight.textContent = '已保存 ✓';
  clearTimeout(saveTimer);
  saveTimer = setTimeout(() => { els.statusRight.textContent = '本地自动保存'; }, 1300);
}

function snapshot() { undoSnapshot = JSON.parse(JSON.stringify(state.todos)); }

/* ---------- 渲染：清单 ---------- */
function renderList() {
  const all = todosOf(selectedDate);
  const hide = !!state.settings.hideDone;
  const list = hide ? all.filter((t) => !t.done) : all;
  const done = all.filter((t) => t.done).length;

  els.dateLabel.textContent = formatDateLabel(selectedDate);
  els.todoList.replaceChildren();
  const frag = document.createDocumentFragment();
  list.forEach((t) => {
    // 排序位置始终按完整列表计算，隐藏模式下上下按钮也不会错位
    const fullIndex = all.findIndex((x) => x.id === t.id);
    frag.appendChild(createTodoEl(t, fullIndex, all.length));
  });
  els.todoList.appendChild(frag);

  els.emptyState.hidden = list.length > 0;
  els.listSummary.textContent = all.length ? `共 ${all.length} 项 · 已完成 ${done}` : '暂无待办';
  els.headerBadge.textContent = `${all.length - done} 项待办`;

  // 已完成项只隐藏、绝不清除
  els.btnHideDone.hidden = done === 0;
  els.btnHideDone.textContent = hide ? `显示已完成 (${done})` : `隐藏已完成 (${done})`;

  if (list.length === 0) {
    const title = els.emptyState.querySelector('p');
    const sub = els.emptyState.querySelector('span');
    if (hide && all.length) {
      title.textContent = '已完成的都藏起来了';
      sub.textContent = '点「显示已完成」或关闭该选项即可查看';
    } else {
      title.textContent = '这一天还没有安排';
      sub.textContent = state.settings.zenMode
        ? '按 Ctrl+N 写下第一件事吧'
        : '在上方输入框写下第一件事吧';
    }
  }
}

function ensureChildren(t) {
  if (!Array.isArray(t.children)) t.children = [];
  return t.children;
}

function focusSubInput(id) {
  const li = document.querySelector(`.todo-item[data-id="${id}"]`);
  const input = li && li.querySelector('.sub-input');
  if (input) input.focus();
}

function addSubItem(t, raw) {
  const text = String(raw || '').trim();
  if (!text) return false;
  ensureChildren(t).push({ id: uid(), text, done: false });
  t.expanded = true;
  save();
  renderAll();
  focusSubInput(t.id);
  return true;
}

function renderSubPanel(li, t) {
  const children = ensureChildren(t);
  const list = li.querySelector('.sub-list');
  const frag = document.createDocumentFragment();
  children.forEach((c) => {
    const sub = document.createElement('li');
    sub.className = 'sub-item' + (c.done ? ' done' : '');
    sub.innerHTML = `
      <button class="sub-check" title="切换完成状态">
        <svg viewBox="0 0 24 24" width="10" height="10" fill="none" stroke="currentColor" stroke-width="3.4" stroke-linecap="round" stroke-linejoin="round"><path d="M5 12.5l4.5 4.5L19 7"/></svg>
      </button>
      <span class="sub-text" title="双击可编辑"></span>
      <button class="sub-del" title="删除小项">×</button>`;
    sub.querySelector('.sub-text').textContent = c.text;
    sub.querySelector('.sub-check').addEventListener('click', () => {
      c.done = !c.done;
      save(); renderAll();
    });
    sub.querySelector('.sub-del').addEventListener('click', () => {
      snapshot();
      t.children = children.filter((x) => x.id !== c.id);
      // 删空后自动收起，避免留下一条空的输入栏
      if (t.children.length === 0) t.expanded = false;
      save(); renderAll(); showToast('已删除 1 个小项');
    });
    sub.querySelector('.sub-text').addEventListener('dblclick', () => {
      const input = document.createElement('input');
      input.className = 'sub-input';
      input.value = c.text;
      input.maxLength = 200;
      sub.replaceChildren(input);
      input.focus(); input.select();
      let finished = false;
      const finish = (commit) => {
        if (finished) return;
        finished = true;
        const v = input.value.trim();
        if (commit && v && v !== c.text) { c.text = v; save(); }
        renderAll();
      };
      input.addEventListener('keydown', (e) => {
        if (e.key === 'Enter') finish(true);
        else if (e.key === 'Escape') finish(false);
      });
      input.addEventListener('blur', () => finish(true));
    });
    frag.appendChild(sub);
  });
  list.replaceChildren(frag);

  const hasChildren = children.length > 0;
  // 历史数据里可能残留「展开却没有小项」的状态，渲染时统一收起，空输入栏不再常驻
  if (!hasChildren) t.expanded = false;
  const done = children.filter((c) => c.done).length;
  const summary = li.querySelector('.sub-summary');
  summary.hidden = !hasChildren;
  summary.textContent = hasChildren ? `▸ ${done}/${children.length} 个小项` : '';
  const toggle = li.querySelector('.sub-toggle');
  toggle.hidden = !hasChildren;
  toggle.classList.toggle('open', !!t.expanded && hasChildren);
  li.querySelector('.sub-panel').hidden = !t.expanded || !hasChildren;
}

function createTodoEl(t, index, total) {
  const li = document.createElement('li');
  li.className = 'todo-item' + (t.done ? ' done' : '');
  li.dataset.id = t.id;
  li.dataset.color = COLOR_VALUE[t.color] ? t.color : 'blue';
  li.innerHTML = `
    <span class="item-bar"></span>
    <div class="item-main">
      <span class="drag-handle" draggable="true" title="拖动调整顺序">⋮⋮</span>
      <button class="check" title="标记完成 / 取消完成">
        <svg viewBox="0 0 24 24" width="12" height="12" fill="none" stroke="currentColor" stroke-width="3.2" stroke-linecap="round" stroke-linejoin="round"><path d="M5 12.5l4.5 4.5L19 7"/></svg>
      </button>
      <div class="item-body">
        <div class="item-text" title="双击可编辑文字"></div>
        <div class="sub-summary" hidden></div>
      </div>
      <div class="item-actions">
        <button class="mini-btn sub-add" title="添加所属小项">+</button>
        <button class="mini-btn sub-toggle" title="展开 / 收起小项">▾</button>
        <button class="mini-btn color-btn" title="更换颜色"><span class="item-color-dot"></span></button>
        <button class="mini-btn up" title="上移">↑</button>
        <button class="mini-btn down" title="下移">↓</button>
        <button class="mini-btn del" title="删除">×</button>
      </div>
    </div>
    <div class="sub-panel" hidden>
      <ul class="sub-list"></ul>
      <div class="sub-add-row">
        <input class="sub-input" type="text" maxlength="200" placeholder="添加小项，回车确认" autocomplete="off" spellcheck="false">
        <button class="sub-cancel" title="收起输入栏（不输入也能关闭）" aria-label="收起输入栏">×</button>
      </div>
    </div>`;
  li.querySelector('.item-text').textContent = t.text;
  li.querySelector('.up').disabled = index === 0;
  li.querySelector('.down').disabled = index === total - 1;

  li.querySelector('.check').addEventListener('click', () => toggleDone(t.id));
  li.querySelector('.color-btn').addEventListener('click', (e) => {
    e.stopPropagation();
    openColorPop(e.currentTarget, { type: 'todo', id: t.id }, li.dataset.color);
  });
  li.querySelector('.up').addEventListener('click', () => move(t.id, -1));
  li.querySelector('.down').addEventListener('click', () => move(t.id, 1));
  li.querySelector('.del').addEventListener('click', () => {
    snapshot();
    state.todos = state.todos.filter((x) => x.id !== t.id);
    save(); renderAll(); showToast('已删除 1 项');
  });
  li.querySelector('.item-text').addEventListener('dblclick', () => startEdit(li, t));

  // 所属小项
  li.querySelector('.sub-add').addEventListener('click', () => {
    // 空输入面板只是临时 DOM 状态，不写进数据，切走再回来不会残留
    const panel = li.querySelector('.sub-panel');
    const collapse = !panel.hidden && ensureChildren(t).length === 0;
    panel.hidden = collapse;
    if (!collapse) li.querySelector('.sub-input').focus();
    fitWindowToContent();
  });
  // 不输入任何内容也能立刻收起这条空输入栏
  li.querySelector('.sub-cancel').addEventListener('click', () => {
    li.querySelector('.sub-panel').hidden = true;
    fitWindowToContent();
  });
  const flipSub = () => { t.expanded = !t.expanded; save(); renderAll(); };
  li.querySelector('.sub-toggle').addEventListener('click', flipSub);
  li.querySelector('.sub-summary').addEventListener('click', flipSub);
  li.querySelector('.sub-input').addEventListener('keydown', (e) => {
    if (e.key === 'Enter' && addSubItem(t, e.target.value)) e.target.value = '';
  });
  renderSubPanel(li, t);

  // 拖拽排序：仅手柄可拖，拖拽影像为整行
  const handle = li.querySelector('.drag-handle');
  handle.addEventListener('dragstart', (e) => {
    dragId = t.id;
    li.classList.add('dragging');
    e.dataTransfer.effectAllowed = 'move';
    e.dataTransfer.setData('text/plain', t.id);
    if (e.dataTransfer.setDragImage) e.dataTransfer.setDragImage(li, 18, 20);
  });
  handle.addEventListener('dragend', clearDragStyles);
  li.addEventListener('dragover', (e) => {
    if (!dragId || dragId === t.id) return;
    e.preventDefault();
    e.dataTransfer.dropEffect = 'move';
    const rect = li.getBoundingClientRect();
    const after = e.clientY > rect.top + rect.height / 2;
    li.classList.toggle('drag-over-bottom', after);
    li.classList.toggle('drag-over-top', !after);
  });
  li.addEventListener('dragleave', (e) => {
    if (!li.contains(e.relatedTarget)) li.classList.remove('drag-over-top', 'drag-over-bottom');
  });
  li.addEventListener('drop', (e) => {
    e.preventDefault();
    if (!dragId || dragId === t.id) return;
    const rect = li.getBoundingClientRect();
    const after = e.clientY > rect.top + rect.height / 2;
    reorder(dragId, t.id, after);
    clearDragStyles();
  });
  return li;
}

function clearDragStyles() {
  dragId = null;
  document.querySelectorAll('.todo-item').forEach((el) => {
    el.classList.remove('dragging', 'drag-over-top', 'drag-over-bottom');
  });
}

function startEdit(li, t) {
  const body = li.querySelector('.item-body');
  const input = document.createElement('input');
  input.className = 'item-edit';
  input.value = t.text;
  input.maxLength = 200;
  body.replaceChildren(input);
  input.focus();
  input.select();
  let finished = false;
  const finish = (commit) => {
    if (finished) return;
    finished = true;
    const v = input.value.trim();
    if (commit && v && v !== t.text) { t.text = v; save(); }
    renderAll();
  };
  input.addEventListener('keydown', (e) => {
    if (e.key === 'Enter') finish(true);
    else if (e.key === 'Escape') finish(false);
  });
  input.addEventListener('blur', () => finish(true));
}

/* ---------- 待办操作 ---------- */
function addTodo(raw) {
  const text = String(raw || '').trim();
  if (!text) return false;
  const t = {
    id: uid(), text, done: false,
    color: newColor, date: selectedDate, createdAt: Date.now(),
    children: [], expanded: false,
  };
  // 已完成项始终沉底：新条目插到当天第一个已完成项之前
  let at = -1;
  for (let i = 0; i < state.todos.length; i++) {
    if (state.todos[i].date === selectedDate && state.todos[i].done) { at = i; break; }
  }
  if (at >= 0) state.todos.splice(at, 0, t);
  else state.todos.push(t);
  save();
  renderAll();
  return true;
}
function toggleDone(id) {
  const t = findTodo(id);
  if (!t) return;
  t.done = !t.done;
  // 勾选完成后自动沉到当天列表末尾
  if (t.done) {
    const i = state.todos.indexOf(t);
    if (i >= 0) {
      state.todos.splice(i, 1);
      let last = -1;
      for (let k = 0; k < state.todos.length; k++) {
        if (state.todos[k].date === t.date) last = k;
      }
      state.todos.splice(last + 1, 0, t);
    }
  }
  save();
  renderAll();
}
function move(id, delta) {
  const list = todosOf(selectedDate);
  const i = list.findIndex((t) => t.id === id);
  const j = i + delta;
  if (i < 0 || j < 0 || j >= list.length) return;
  const a = list[i], b = list[j];
  const ai = state.todos.indexOf(a), bi = state.todos.indexOf(b);
  state.todos[ai] = b;
  state.todos[bi] = a;
  save();
  renderAll();
}
function reorder(sourceId, targetId, after) {
  const si = state.todos.findIndex((t) => t.id === sourceId);
  const ti = state.todos.findIndex((t) => t.id === targetId);
  if (si < 0 || ti < 0) return;
  const src = state.todos[si];
  const target = state.todos[ti];
  if (src.date !== target.date) return; // 不允许跨日期拖动
  state.todos.splice(si, 1);
  const newTi = state.todos.findIndex((t) => t.id === targetId);
  state.todos.splice(after ? newTi + 1 : newTi, 0, src);
  save();
  renderAll();
}
/* 已完成项不再批量清除，只通过 hideDone 设置项控制显示与否 */

/* ---------- 渲染：日历 ---------- */
function clearCalDragStyles() {
  dragDayKey = null;
  document.querySelectorAll('.cal-cell.drag-source, .cal-cell.drag-target')
    .forEach((el) => el.classList.remove('drag-source', 'drag-target'));
}

function renderCalendar() {
  const { year, month } = calCursor;
  els.calMonth.textContent = `${year} 年 ${month + 1} 月`;
  const firstOffset = (new Date(year, month, 1).getDay() + 6) % 7; // 周一为一周起点
  const daysInMonth = new Date(year, month + 1, 0).getDate();
  const rows = Math.ceil((firstOffset + daysInMonth) / 7);
  const gridStart = new Date(year, month, 1 - firstOffset);
  const today = todayKey();
  const frag = document.createDocumentFragment();

  for (let i = 0; i < rows * 7; i++) {
    const d = new Date(gridStart);
    d.setDate(gridStart.getDate() + i);
    const key = dateKey(d);
    const cell = document.createElement('div');
    cell.className = 'cal-cell';
    if (d.getMonth() !== month) cell.classList.add('other');
    if (key === today) cell.classList.add('today');
    if (key === calSelected) cell.classList.add('selected');
    cell.title = `${key} · 点击查看 / 拖到另一天可复制当天任务`;

    const num = document.createElement('span');
    num.className = 'cal-num';
    num.textContent = d.getDate();
    cell.appendChild(num);

    const dots = document.createElement('div');
    dots.className = 'cal-dots';
    const list = todosOf(key);
    list.slice(0, 3).forEach((t) => {
      const dot = document.createElement('span');
      dot.className = 'cal-dot' + (t.done ? ' is-done' : '');
      dot.style.background = COLOR_VALUE[t.color] || COLOR_VALUE.blue;
      dots.appendChild(dot);
    });
    if (list.length > 3) {
      const more = document.createElement('span');
      more.className = 'cal-more';
      more.textContent = `+${list.length - 3}`;
      dots.appendChild(more);
    }
    cell.appendChild(dots);

    cell.addEventListener('click', () => {
      calSelected = key;
      renderCalendar();
    });
    // 日历天与天之间直接拖动即完成复制，不需要额外的复制按钮
    cell.draggable = true;
    cell.addEventListener('dragstart', (e) => {
      dragDayKey = key;
      cell.classList.add('drag-source');
      e.dataTransfer.effectAllowed = 'copy';
      e.dataTransfer.setData('text/plain', key);
    });
    cell.addEventListener('dragend', clearCalDragStyles);
    cell.addEventListener('dragover', (e) => {
      if (!dragDayKey || dragDayKey === key) return;
      e.preventDefault();
      e.dataTransfer.dropEffect = 'copy';
      cell.classList.add('drag-target');
    });
    cell.addEventListener('dragleave', () => cell.classList.remove('drag-target'));
    cell.addEventListener('drop', (e) => {
      e.preventDefault();
      if (dragDayKey && dragDayKey !== key) copyDayTo(dragDayKey, key);
      clearCalDragStyles();
    });
    frag.appendChild(cell);
  }
  els.calGrid.replaceChildren(frag);
  renderCalDetail();
}

function renderCalDetail() {
  els.calDetailTitle.textContent = `${formatShort(calSelected)} 的待办`;
  const all = todosOf(calSelected);
  const list = state.settings.hideDone ? all.filter((t) => !t.done) : all;
  const frag = document.createDocumentFragment();
  list.forEach((t) => {
    const li = document.createElement('li');
    li.className = 'mini-item' + (t.done ? ' done' : '');
    li.dataset.color = COLOR_VALUE[t.color] ? t.color : 'blue';
    li.innerHTML = `
      <button class="mini-check" title="切换完成状态">
        <svg viewBox="0 0 24 24" width="10" height="10" fill="none" stroke="currentColor" stroke-width="3.4" stroke-linecap="round" stroke-linejoin="round"><path d="M5 12.5l4.5 4.5L19 7"/></svg>
      </button>
      <span class="mini-text"></span>
      <button class="mini-del" title="删除">×</button>`;
    const subCount = Array.isArray(t.children) ? t.children.length : 0;
    li.querySelector('.mini-text').textContent = t.text + (subCount ? ` · ${subCount} 小项` : '');
    li.querySelector('.mini-check').addEventListener('click', () => toggleDone(t.id));
    li.querySelector('.mini-del').addEventListener('click', () => {
      snapshot();
      state.todos = state.todos.filter((x) => x.id !== t.id);
      save(); renderAll(); showToast('已删除 1 项');
    });
    frag.appendChild(li);
  });
  els.calTodoList.replaceChildren(frag);
  els.calEmpty.hidden = list.length > 0;
}

/* ---------- 日历：把某一天的内容复制到另一天（由日历格子拖拽触发） ---------- */
function copyDayTo(fromKey, toKey) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(toKey)) { showToast('请选择有效日期'); return; }
  const source = todosOf(fromKey);
  if (!source.length) { showToast('这一天没有待办'); return; }
  const copies = source.map((t) => ({
    id: uid(), text: t.text, done: t.done,
    color: t.color, date: toKey, createdAt: Date.now(),
    expanded: !!t.expanded,
    children: (Array.isArray(t.children) ? t.children : []).map((c) => ({
      id: uid(), text: c.text, done: !!c.done,
    })),
  }));
  snapshot();
  state.todos.push(...copies);
  save(); renderAll();
  showToast(`已复制 ${copies.length} 项到 ${formatShort(toKey)}`);
}

/* ---------- 日历：把所选日期的任务复制为带编号的文本 ---------- */
function buildDayText(key) {
  const all = todosOf(key);
  const lines = [];
  all.forEach((t, i) => {
    lines.push(`${i + 1}. ${t.text}${t.done ? '（已完成）' : ''}`);
    const kids = Array.isArray(t.children) ? t.children : [];
    kids.forEach((c, j) => {
      const letter = j < 26 ? String.fromCharCode(97 + j) : `a${j - 25}`;
      lines.push(`    ${letter}) ${c.text}${c.done ? '（已完成）' : ''}`);
    });
  });
  return lines.join('\n');
}

async function copyDayTextToClipboard(key) {
  const all = todosOf(key);
  if (!all.length) { showToast('这一天没有待办'); return; }
  const text = buildDayText(key);
  try {
    await navigator.clipboard.writeText(text);
    showToast(`已复制 ${all.length} 项到剪贴板`);
    return;
  } catch (err) { /* 降级：部分 WebView 不给剪贴板权限 */ }
  const ta = document.createElement('textarea');
  ta.value = text;
  ta.style.position = 'fixed';
  ta.style.opacity = '0';
  document.body.appendChild(ta);
  ta.select();
  let ok = false;
  try { ok = document.execCommand('copy'); } catch (e) { /* ignore */ }
  ta.remove();
  showToast(ok ? `已复制 ${all.length} 项到剪贴板` : '复制失败');
}

/* ---------- 总渲染 / 视图 ---------- */
function renderAll() {
  renderList();
  if (view === 'calendar') renderCalendar();
  syncSettingsUI();
  // 增删待办/小项、切换日期视图、隐藏已完成等内容变化，都重新贴合窗口
  if (appReady) fitWindowToContent();
}

function setView(v) {
  view = v;
  els.viewList.hidden = v !== 'list';
  els.viewCalendar.hidden = v !== 'calendar';
  els.tabs.forEach((b) => b.classList.toggle('active', b.dataset.view === v));
  els.statusText.textContent = v === 'list' ? '拖动 ⋮⋮ 手柄可调整顺序' : '拖动日期到另一天可复制当天任务';
  renderAll();
}

function setDate(key) {
  selectedDate = key;
  calSelected = key;
  const d = parseKey(key);
  calCursor = monthOf(d);
  closeColorPop();
  renderAll();
}

/* ---------- 设置 ---------- */
function applyTheme() {
  document.documentElement.dataset.theme = state.settings.theme === 'dark' ? 'dark' : 'light';
}
function applyZenMode() {
  const zen = !!state.settings.zenMode;
  document.body.dataset.zen = zen ? 'true' : 'false';
  els.zenBar.hidden = !zen;
  if (!zen) els.addBox.classList.remove('zen-visible');
}
function syncSettingsUI() {
  const s = state.settings;
  const topOn = !!(s.alwaysOnTop || s.desktopPin !== false);
  els.setTop.checked = topOn;
  els.btnTop.classList.toggle('active', topOn);
  els.btnZen.classList.toggle('active', !!s.zenMode);
  const pct = Math.round((Number(s.opacity) || 1) * 100);
  els.setOpacity.value = pct;
  els.opacityValue.textContent = `${pct}%`;
  els.segBtns.forEach((b) => b.classList.toggle('active', b.dataset.themeValue === s.theme));
  els.setHideDone.checked = !!s.hideDone;
  els.setZen.checked = !!s.zenMode;
  els.newColorBtn.style.setProperty('--new-color', COLOR_VALUE[newColor]);
  applyZenMode();
}
let fitBusy = false;
let fitPending = false;
let appReady = false;
/* 内容变化时把窗口高度平滑动画到刚好装下内容 */
async function fitWindowToContent() {
  if (!appReady || !window.qingji) return;
  const api = window.qingji;
  if (!api.animateWindowHeight || !api.getWindowHeight) return;
  // 动画期间的新请求排队，动画结束后再补一轮
  if (fitBusy) { fitPending = true; return; }
  fitBusy = true;
  try {
    do {
      fitPending = false;
      // 首段 220ms 主缓动；跨越 @media(max-height:380px) 等断点后内容高度会阶跃，
      // 所以每段动画结束后复测，最多再补两段 90ms 的小幅缓动收尾
      for (let step = 0; step < 3; step++) {
        await new Promise((r) => requestAnimationFrame(r));
        const contentEl = document.querySelector('.content');
        const viewEl = view === 'calendar' ? els.viewCalendar : els.viewList;
        if (!contentEl || !viewEl) break;
        const diffCss = viewEl.scrollHeight - contentEl.clientHeight;
        if (Math.abs(diffCss) <= 2) break;
        const winH = await api.getWindowHeight();
        const viewH = window.innerHeight;
        if (!winH || !viewH) break;
        const target = Math.round(winH + diffCss * (winH / viewH));
        const ok = await api.animateWindowHeight(target, step === 0 ? 220 : 90);
        if (!ok) break; // 宿主在自检/禁用时不调整，避免空转
      }
    } while (fitPending);
  } catch (err) { /* 宿主不支持时忽略 */ }
  finally {
    fitBusy = false;
    // 补上动画收尾瞬间到达的排队请求（避免竞态丢失）
    if (fitPending) {
      fitPending = false;
      setTimeout(() => fitWindowToContent(), 0);
    }
  }
}

function updateSettings(patch) {
  state.settings = { ...state.settings, ...patch };
  applyTheme();
  // 专注模式只展示清单信息区
  if (state.settings.zenMode && view === 'calendar') setView('list');
  else renderAll();
  save();
}
function focusNewInput() {
  if (view !== 'list') setView('list');
  if (state.settings.zenMode) els.addBox.classList.add('zen-visible');
  els.newInput.focus();
}

/* ---------- 颜色浮层 ---------- */
function buildColorOptions() {
  COLORS.forEach((c) => {
    const b = document.createElement('button');
    b.className = 'color-option';
    b.dataset.color = c.key;
    b.title = c.name;
    b.style.setProperty('--swatch', c.value);
    b.addEventListener('click', () => applyColor(c.key));
    els.colorOptions.appendChild(b);
  });
}
function openColorPop(anchor, target, current) {
  colorTarget = target;
  els.colorPop.hidden = false;
  const r = anchor.getBoundingClientRect();
  const popW = Math.min(216, window.innerWidth - 16), popH = 140;
  let left = Math.max(8, Math.min(window.innerWidth - popW - 8, r.left - 60));
  let top = r.bottom + 8;
  if (top + popH > window.innerHeight) top = Math.max(8, r.top - popH - 8);
  els.colorPop.style.left = `${left}px`;
  els.colorPop.style.top = `${top}px`;
  els.colorOptions.querySelectorAll('.color-option').forEach((b) => {
    b.classList.toggle('selected', b.dataset.color === current);
  });
}
function closeColorPop() {
  els.colorPop.hidden = true;
  colorTarget = null;
}
function applyColor(key) {
  if (!colorTarget) return;
  if (colorTarget.type === 'new') {
    newColor = key;
    syncSettingsUI();
  } else {
    const t = findTodo(colorTarget.id);
    if (t) { t.color = key; save(); renderAll(); }
  }
  closeColorPop();
}

/* ---------- 抽屉 / toast ---------- */
function openDrawer() {
  clearTimeout(drawerTimer);
  els.drawer.hidden = false;
  els.scrim.hidden = false;
  requestAnimationFrame(() => {
    els.drawer.classList.add('open');
    els.scrim.classList.add('open');
  });
}
function closeDrawer() {
  if (els.drawer.hidden) return;
  els.drawer.classList.remove('open');
  els.scrim.classList.remove('open');
  drawerTimer = setTimeout(() => {
    els.drawer.hidden = true;
    els.scrim.hidden = true;
  }, 220);
}
function showToast(msg) {
  els.toastText.textContent = msg;
  els.toast.hidden = false;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(hideToast, 5000);
}
function hideToast() {
  els.toast.hidden = true;
  clearTimeout(toastTimer);
}
function undo() {
  if (!undoSnapshot) return;
  state.todos = undoSnapshot;
  undoSnapshot = null;
  save(); renderAll(); hideToast();
  showToast('已撤销');
  setTimeout(hideToast, 1400);
}

/* ---------- 事件绑定 ---------- */
function bindEvents() {
  els.tabs.forEach((b) => b.addEventListener('click', () => setView(b.dataset.view)));

  els.datePrev.addEventListener('click', () => setDate(shiftKey(selectedDate, -1)));
  els.dateNext.addEventListener('click', () => setDate(shiftKey(selectedDate, 1)));
  els.btnToday.addEventListener('click', () => setDate(todayKey()));
  els.dateLabel.addEventListener('click', () => setDate(todayKey()));

  els.btnAdd.addEventListener('click', () => {
    if (addTodo(els.newInput.value)) els.newInput.value = '';
    els.newInput.focus();
  });
  els.newInput.addEventListener('keydown', (e) => {
    if (e.key === 'Enter') {
      if (addTodo(els.newInput.value)) els.newInput.value = '';
    }
  });
  els.newColorBtn.addEventListener('click', (e) => {
    e.stopPropagation();
    openColorPop(e.currentTarget, { type: 'new' }, newColor);
  });
  els.btnHideDone.addEventListener('click', () => updateSettings({ hideDone: !state.settings.hideDone }));

  els.monthPrev.addEventListener('click', () => { calCursor = shiftMonth(calCursor, -1); renderCalendar(); });
  els.monthNext.addEventListener('click', () => { calCursor = shiftMonth(calCursor, 1); renderCalendar(); });
  els.calToday.addEventListener('click', () => {
    calSelected = todayKey();
    calCursor = monthOf(new Date());
    renderCalendar();
  });
  els.calAddBtn.addEventListener('click', () => {
    setDate(calSelected);
    setView('list');
    els.newInput.focus();
  });
  els.calClipBtn.addEventListener('click', () => copyDayTextToClipboard(calSelected));
  const toggleTop = (on) => updateSettings({ alwaysOnTop: on, desktopPin: on });
  els.btnTop.addEventListener('click', () => {
    toggleTop(!(state.settings.alwaysOnTop || state.settings.desktopPin !== false));
  });
  els.btnZen.addEventListener('click', () => updateSettings({ zenMode: !state.settings.zenMode }));
  els.btnSettings.addEventListener('click', openDrawer);
  els.btnMin.addEventListener('click', () => window.qingji.minimize());
  els.btnClose.addEventListener('click', () => window.qingji.hide());
  els.drawerClose.addEventListener('click', closeDrawer);
  els.scrim.addEventListener('click', closeDrawer);

  els.setTop.addEventListener('change', () => toggleTop(els.setTop.checked));
  els.setHideDone.addEventListener('change', () => updateSettings({ hideDone: els.setHideDone.checked }));
  els.setZen.addEventListener('change', () => updateSettings({ zenMode: els.setZen.checked }));
  els.setOpacity.addEventListener('input', () => {
    const pct = Number(els.setOpacity.value);
    els.opacityValue.textContent = `${pct}%`;
    updateSettings({ opacity: pct / 100 });
  });
  els.segBtns.forEach((b) => b.addEventListener('click', () => updateSettings({ theme: b.dataset.themeValue })));

  els.btnExport.addEventListener('click', async () => {
    const p = await window.qingji.exportData();
    showToast(p ? '备份已导出' : '已取消导出');
  });
  els.btnImport.addEventListener('click', async () => {
    const imported = await window.qingji.importData();
    if (!imported) { showToast('导入失败或已取消'); return; }
    snapshot();
    state.todos = imported.todos;
    save(); renderAll();
    showToast('备份已导入，可撤销');
  });
  els.btnOpenDir.addEventListener('click', () => window.qingji.openDataDir());
  els.btnQuit.addEventListener('click', () => window.qingji.quit());
  els.toastUndo.addEventListener('click', undo);
  els.zenSettings.addEventListener('click', openDrawer);
  els.zenExit.addEventListener('click', () => updateSettings({ zenMode: false }));

  document.addEventListener('click', (e) => {
    if (!els.colorPop.hidden && !els.colorPop.contains(e.target)) closeColorPop();
  });
  document.addEventListener('mouseup', clearDragStyles);

  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') {
      const hadPanel = !els.drawer.hidden || !els.colorPop.hidden;
      closeColorPop();
      closeDrawer();
      els.addBox.classList.remove('zen-visible');
      if (document.activeElement === els.newInput) els.newInput.blur();
      // 专注模式下，没有面板需要关闭时，Esc 直接一键回到普通界面
      if (state.settings.zenMode && !hadPanel) {
        updateSettings({ zenMode: false });
        return;
      }
    }
    const ctrl = e.ctrlKey || e.metaKey;
    const key = e.key.toLowerCase();
    if (ctrl && e.shiftKey && key === 'h') {
      e.preventDefault();
      updateSettings({ zenMode: !state.settings.zenMode });
      return;
    }
    if (ctrl && e.shiftKey && key === 'd') {
      e.preventDefault();
      updateSettings({ hideDone: !state.settings.hideDone });
      return;
    }
    if (ctrl && key === 'n') {
      e.preventDefault();
      focusNewInput();
      return;
    }
    if (e.target && e.target.tagName === 'INPUT') return;
    if (view === 'list' && !ctrl && !e.altKey) {
      if (e.key === 'ArrowLeft') { e.preventDefault(); setDate(shiftKey(selectedDate, -1)); }
      if (e.key === 'ArrowRight') { e.preventDefault(); setDate(shiftKey(selectedDate, 1)); }
    }
  });

  window.qingji.onSettingsChanged((settings) => {
    state.settings = { ...state.settings, ...settings };
    applyTheme();
    if (state.settings.zenMode && view === 'calendar') setView('list');
    else renderAll();
  });
}

/* ---------- 自检（仅开发时由主进程调用，不触碰真实数据） ---------- */
window.__qingjiSelfTest = async () => {
  const failures = [];
  const check = (ok, msg) => { if (!ok) failures.push(msg); };
  const original = JSON.parse(JSON.stringify(state.todos));
  // 与真实数据隔离：自检从空清单开始，结束时原样恢复
  state.todos = state.todos.filter((t) => t.date !== selectedDate);
  renderAll();
  try {
    const initialWin = await window.qingji.getWinState();
    check(
      initialWin && initialWin.alwaysOnTop === !!(state.settings.alwaysOnTop || state.settings.desktopPin !== false),
      'native topmost should match desktop pin setting'
    );
    addTodo('自检事项 A');
    let items = document.querySelectorAll('#todoList .todo-item');
    check(items.length === 1, `add failed (got ${items.length})`);
    const idA = items[0].dataset.id;

    toggleDone(idA);
    const doneEl = document.querySelector('#todoList .todo-item.done');
    check(!!doneEl, 'check did not mark done');
    check(
      doneEl && getComputedStyle(doneEl.querySelector('.item-text')).textDecorationLine.includes('line-through'),
      'strikethrough missing'
    );
    toggleDone(idA);
    check(!document.querySelector('#todoList .todo-item.done'), 'uncheck did not remove strikethrough');

    colorTarget = { type: 'todo', id: idA };
    applyColor('rose');
    check(document.querySelector('#todoList .todo-item').dataset.color === 'rose', 'color change failed');

    // 颜色色板更丰富
    check(
      COLORS.length >= 12 && document.querySelectorAll('#colorOptions .color-option').length >= 12,
      'color palette too small'
    );

    // 所属小项（子任务）
    const parent = findTodo(idA);
    addSubItem(parent, '自检小项 1');
    addSubItem(parent, '自检小项 2');
    check(parent.children.length === 2, 'sub-items add failed');
    check(
      document.querySelectorAll(`#todoList .todo-item[data-id="${idA}"] .sub-item`).length === 2,
      'sub-items render failed'
    );
    parent.children[0].done = true;
    save(); renderAll();
    check(
      !!document.querySelector(`#todoList .todo-item[data-id="${idA}"] .sub-item.done`),
      'sub-item done state failed'
    );
    const subSummary = document.querySelector(`#todoList .todo-item[data-id="${idA}"] .sub-summary`);
    check(subSummary && subSummary.textContent.includes('1/2'), 'sub-item summary failed');
    // 有子项时颜色圆点必须仍是正圆（长宽比没被改变）
    const dotBox = document.querySelector(`#todoList .todo-item[data-id="${idA}"] .item-color-dot`);
    const rect = dotBox && dotBox.getBoundingClientRect();
    check(rect && Math.abs(rect.width - rect.height) < 1, 'color dot distorted by sub-items');

    // 通过界面删掉全部小项后，空输入栏应自动收起
    let delBtn = document.querySelector(`#todoList .todo-item[data-id="${idA}"] .sub-del`);
    if (delBtn) delBtn.click();
    check(parent.children.length === 1, 'sub-item delete failed');
    delBtn = document.querySelector(`#todoList .todo-item[data-id="${idA}"] .sub-del`);
    if (delBtn) delBtn.click();
    check(parent.children.length === 0, 'sub-item delete all failed');
    const emptyPanel = document.querySelector(`#todoList .todo-item[data-id="${idA}"] .sub-panel`);
    check(emptyPanel && emptyPanel.hidden, 'empty sub-panel should auto collapse');

    // 不输入内容也能立刻收起刚打开的空输入栏
    const addBtn = document.querySelector(`#todoList .todo-item[data-id="${idA}"] .sub-add`);
    if (addBtn) addBtn.click();
    const reopened = document.querySelector(`#todoList .todo-item[data-id="${idA}"] .sub-panel`);
    check(reopened && !reopened.hidden, 'sub panel should open from +');
    const cancelBtn = document.querySelector(`#todoList .todo-item[data-id="${idA}"] .sub-cancel`);
    check(!!cancelBtn, 'sub cancel button missing');
    if (cancelBtn) cancelBtn.click();
    check(reopened && reopened.hidden, 'empty sub panel should close via cancel');

    addTodo('自检事项 B');
    // 勾选完成后自动沉到当天列表末尾
    const idsBefore = [...document.querySelectorAll('#todoList .todo-item')].map((el) => el.dataset.id);
    toggleDone(idsBefore[0]);
    const idsAfter = [...document.querySelectorAll('#todoList .todo-item')].map((el) => el.dataset.id);
    check(idsAfter[idsAfter.length - 1] === idsBefore[0], 'done item should sink to bottom');
    toggleDone(idsBefore[0]);
    items = document.querySelectorAll('#todoList .todo-item');
    const firstBefore = items[0].dataset.id;
    move(items[1].dataset.id, -1);
    check(document.querySelector('#todoList .todo-item').dataset.id !== firstBefore, 'reorder failed');

    // 已有已完成项时，新条目必须插在它上方，而不是排到最后
    toggleDone(idA);
    addTodo('自检事项 C');
    const orderEls = [...document.querySelectorAll('#todoList .todo-item')];
    const idxC = orderEls.findIndex((el) => {
      const label = el.querySelector('.item-text');
      return label && label.textContent === '自检事项 C';
    });
    const idxA = orderEls.findIndex((el) => el.dataset.id === idA);
    check(idxC >= 0 && idxA >= 0 && idxC < idxA, 'new item should be inserted above done items');
    state.todos = state.todos.filter((t) => t.text !== '自检事项 C');
    toggleDone(idA);
    save(); renderAll();

    setView('calendar');
    check(document.querySelectorAll('#calGrid .cal-cell').length >= 28, 'calendar grid failed');
    check(document.querySelector('#calGrid .cal-cell').draggable === true, 'calendar day should be draggable');
    check(document.querySelectorAll('#calGrid .cal-dot').length >= 2, 'calendar dots failed');
    check(document.querySelectorAll('#calTodoList .mini-item').length === 2, 'calendar detail failed');

    // 日历：把某一天的内容整体复制到另一天
    const targetKey = shiftKey(calSelected, 1);
    const countBefore = state.todos.length;
    const srcCount = todosOf(calSelected).length;
    const targetBefore = todosOf(targetKey).length;
    const todosBefore = state.todos.slice();
    copyDayTo(calSelected, targetKey);
    check(todosOf(targetKey).length === targetBefore + srcCount, 'calendar copy to another day failed');
    check(state.todos.length === countBefore + srcCount, 'calendar copy count failed');
    state.todos = todosBefore; // 精确恢复，不动用户其它日期的数据
    save(); renderAll();

    updateSettings({ alwaysOnTop: true, opacity: 0.8, theme: 'dark' });
    check(document.documentElement.dataset.theme === 'dark', 'theme switch failed');
    check(els.opacityValue.textContent === '80%', 'opacity UI failed');
    const ws = await window.qingji.getWinState();
    check(ws && Math.abs(ws.opacity - 0.8) < 0.02, `native opacity failed (${ws && ws.opacity})`);
    check(ws && ws.alwaysOnTop === true, 'native always-on-top failed');
    check(ws && (!ws.minSize || ws.minSize[0] <= 220), `window min width still too large (${ws && ws.minSize})`);
    const remote = await window.qingji.getData();
    check(remote.todos.length === state.todos.length, 'persistence failed');
    check(remote.settings.opacity === 0.8, 'settings persistence failed');

    // 已完成项：只隐藏、绝不清除
    setView('list');
    toggleDone(idA);
    const beforeHide = state.todos.length;
    updateSettings({ hideDone: true });
    check(document.querySelectorAll('#todoList .todo-item').length === 1, 'hide-done filtering failed');
    check(els.btnHideDone.textContent.includes('显示已完成'), 'hide-done toggle label failed');
    check(state.todos.length === beforeHide, 'hide-done must not delete todos');
    updateSettings({ hideDone: false });
    check(document.querySelectorAll('#todoList .todo-item').length === 2, 'show-done failed');
    toggleDone(idA);

    // 品牌更名
    check(document.title.includes('sheepyTodo'), 'app title not renamed');
    check(document.querySelector('.brand-name').textContent.trim() === 'sheepyTodo', 'brand not renamed');
    const appVer = await window.qingji.version();
    check(String(appVer) === '1.2.1', `app version should be 1.2.1 (got ${appVer})`);
    check(!!document.getElementById('brandDrag'), 'brand drag region missing');
    check(!!document.getElementById('zenLabelDrag'), 'zen label drag region missing');
    check('desktopPin' in state.settings, 'desktop pin setting missing');
    const topRowText = document.getElementById('setTop').closest('.setting-row').textContent;
    check(topRowText.includes('始终显示'), 'always-on-top label missing');
    check(!topRowText.includes('Win+D'), 'Win+D hint should be removed');
    check(!!els.calClipBtn, 'calendar clipboard button missing');
    // 复制文本格式：1. 2. 3. 编号 / 已完成标注 / 小项四空格 + a) 标注
    const fmtBackup = state.todos.slice();
    state.todos.push({
      id: 'selftest-fmt', text: '格式检查大项', done: true, color: 'blue',
      date: calSelected, createdAt: 0, expanded: false,
      children: [{ id: 'selftest-fmt-sub', text: '格式检查小项', done: false }],
    });
    const fmtText = buildDayText(calSelected);
    check(/^1\. /.test(fmtText), 'clipboard numbering failed');
    check(fmtText.includes('    a) 格式检查小项'), 'clipboard sub-item format failed');
    check(fmtText.includes('格式检查大项（已完成）'), 'clipboard done marker failed');
    state.todos = fmtBackup;

    // 专注模式：隐藏四周栏与边框
    updateSettings({ zenMode: true });
    check(document.body.dataset.zen === 'true', 'zen mode failed');
    check(getComputedStyle(document.querySelector('.titlebar')).display === 'none', 'zen did not hide titlebar');
    check(getComputedStyle(document.querySelector('.tabs')).display === 'none', 'zen did not hide tabs');
    check(getComputedStyle(els.addBox).display === 'none', 'zen did not hide add box');
    check(!els.zenBar.hidden, 'zen drag bar missing');
    const exitStyle = getComputedStyle(els.zenExit);
    check(exitStyle.display !== 'none' && exitStyle.opacity === '1', 'zen exit must be always visible');
    check(
      els.zenExit && els.zenExit.querySelector('svg') && els.zenExit.textContent.trim() === '',
      'zen exit should be an icon button'
    );
    updateSettings({ zenMode: false });
    check(document.body.dataset.zen === 'false', 'zen exit failed');
    check(typeof window.qingji.animateWindowHeight === 'function', 'animateWindowHeight bridge missing');

    // 标题栏文字按钮（不是全屏图标）+ 一键返回
    check(
      els.btnZen && els.btnZen.querySelector('svg') && els.btnZen.textContent.trim() === '',
      'zen toggle should be an icon button'
    );
    els.btnZen.click();
    check(
      document.body.dataset.zen === 'true' && els.btnZen.classList.contains('active'),
      'titlebar zen toggle failed'
    );
    els.zenExit.click();
    check(document.body.dataset.zen === 'false', 'one-click return from zen failed');
    els.btnZen.click();
    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
    check(document.body.dataset.zen === 'false', 'Esc return from zen failed');
  } catch (err) {
    failures.push(`exception: ${err && err.message ? err.message : err}`);
  } finally {
    setView('list');
    updateSettings({ alwaysOnTop: false, desktopPin: true, opacity: 1, theme: 'light', hideDone: false, zenMode: false });
    state.todos = original;
    await window.qingji.saveData(state);
    renderAll();
  }
  return { failures, checks: 61 };
};

/* ---------- 启动 ---------- */
async function init() {
  const loaded = await window.qingji.getData();
  if (loaded && Array.isArray(loaded.todos)) {
    state = {
      version: 1,
      settings: { ...state.settings, ...(loaded.settings || {}) },
      todos: loaded.todos,
    };
  }
  applyTheme();
  buildColorOptions();
  bindEvents();
  renderAll();
  try {
    els.dataPath.textContent = await window.qingji.dataPath();
    els.versionText.textContent = `sheepyTodo v${await window.qingji.version()} · 单文件便携版`;
  } catch (err) { /* 版本信息非关键 */ }
  window.__QINGJI_READY = true;
  appReady = true; // 启动完成后才允许内容变化触发窗口自适应
}

init().catch((err) => {
  console.error('init failed:', err && err.stack ? err.stack : err);
  window.__QINGJI_READY = true;
});
