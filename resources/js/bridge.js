'use strict';

/*
 * sheepyTodo 轻量版宿主桥接层
 * 把 Neutralino 的原生 API 包装成 app.js 使用的 window.qingji 接口，
 * 因此前端（清单 / 日历 / 主题 / 专注模式 / 拖拽排序）可以原样复用。
 */

(function () {
  const KEY = 'yyTodoState';
  const VERSION = '1.3.0';
  const listeners = [];
  let cached = null;
  let selftest = false;
  let previewMode = false;
  let heightAnimRAF = null;
  let heightAnimResolve = null;
  let lastAnimStats = null;
  // Win+D「显示桌面」状态会把托盘恢复出来的窗口再次隐藏/最小化，
  // 且不一定派发 windowMinimize 事件。改为持续轮询窗口可见性。
  let guardActive = false;
  let guardTimer = null;
  let guardDeadline = 0;
  let userInitiatedMinimize = false;

  function stopRestoreGuard() {
    guardActive = false;
    if (guardTimer) { clearInterval(guardTimer); guardTimer = null; }
  }
  function startRestoreGuard() {
    guardActive = true;
    guardDeadline = Date.now() + 60000;
    if (guardTimer) clearInterval(guardTimer);
    guardTimer = setInterval(async () => {
      if (!guardActive || Date.now() > guardDeadline) { stopRestoreGuard(); return; }
      try {
        const hidden = await Neutralino.window.isMinimized();
        const visible = await Neutralino.window.isVisible();
        if (hidden || !visible) {
          if (hidden) await Neutralino.window.unminimize();
          await Neutralino.window.show();
          await Neutralino.window.focus();
        }
      } catch (e) { /* ignore */ }
    }, 150);
  }

  // 系统拖动会把窗口挡在离屏幕顶端几十像素处（实测 y≈59），
  // 但 window.move() 能直接放到 y=0，所以停止拖动后强制贴顶
  let snapTimer = null;
  function maybeSnapTop() {
    clearTimeout(snapTimer);
    snapTimer = setTimeout(async () => {
      try {
        const p = await Neutralino.window.getPosition();
        if (p && p.y > 0 && p.y <= 80) await Neutralino.window.move(p.x, 0);
      } catch (e) { /* ignore */ }
    }, 180);
  }

  let ready = false;
  let resolveReady;
  const readyPromise = new Promise((r) => { resolveReady = r; });
  function waitReady() { return ready ? Promise.resolve() : readyPromise; }
  setTimeout(() => { if (!ready) { ready = true; resolveReady(); } }, 8000);

  function defaults() {
    return {
      version: 1,
      settings: {
        alwaysOnTop: false, desktopPin: true, opacity: 1, theme: 'light',
        hideDone: false, zenMode: false, language: 'en', langVersion: 1,
      },
      todos: [],
    };
  }

  function normalize(s) {
    const src = s && typeof s === 'object' ? s : {};
    const st = src.settings && typeof src.settings === 'object' ? src.settings : {};
    const o = Number(st.opacity);
    return {
      version: 1,
      settings: {
        alwaysOnTop: !!st.alwaysOnTop,
        desktopPin: st.desktopPin === undefined ? true : !!st.desktopPin,
        language: st.language === 'zh' ? 'zh' : 'en',
        langVersion: Number(st.langVersion) || 0,
        opacity: Number.isFinite(o) ? Math.min(1, Math.max(0.3, o)) : 1,
        theme: st.theme === 'dark' ? 'dark' : 'light',
        hideDone: !!st.hideDone,
        zenMode: !!st.zenMode,
      },
      todos: Array.isArray(src.todos) ? src.todos : [],
    };
  }

  // 从旧版 Electron 数据目录迁移，待办不丢
  async function migrateLegacy() {
    try {
      const base = await Neutralino.os.getEnv('APPDATA');
      if (!base) return null;
      for (const name of ['yyTodo', 'QingjiTodo', 'qingji-todo', '轻记']) {
        try {
          const raw = await Neutralino.filesystem.readFile(base + '\\' + name + '\\data.json');
          const parsed = JSON.parse(raw);
          if (parsed && Array.isArray(parsed.todos)) return normalize(parsed);
        } catch (e) { /* 该目录不存在 */ }
      }
    } catch (e) { /* ignore */ }
    return null;
  }

  async function readState() {
    await waitReady();
    try {
      const raw = await Neutralino.storage.getData(KEY);
      if (raw) return normalize(JSON.parse(raw));
    } catch (e) { /* key 不存在 */ }
    const legacy = await migrateLegacy();
    if (legacy) {
      try { await Neutralino.storage.setData(KEY, JSON.stringify(legacy)); } catch (e) {}
      return legacy;
    }
    return defaults();
  }

  // 透明窗口下让各层背景带 alpha，桌面真正透出来（不是整体调暗/调亮）
  let currentOpacity = 1;
  function applyWindowSettings(s) {
    const o = Number(s && s.opacity);
    const value = Number.isFinite(o) ? Math.min(1, Math.max(0.3, o)) : 1;
    currentOpacity = value;
    const root = document.documentElement;
    root.style.opacity = '';
    root.style.setProperty('--win-alpha', String(value));
    root.classList.toggle('translucent', value < 1);
    try { Neutralino.window.setAlwaysOnTop(!!(s && (s.alwaysOnTop || s.desktopPin !== false))); } catch (e) {}
  }

  let trayLang = null;
  async function refreshTray(s) {
    const en = !!(s && s.language === 'en');
    trayLang = en ? 'en' : 'zh';
    window.__QINGJI_TRAY_LANG = trayLang; // 自检用：确认菜单与当前语言同步
    try {
      await Neutralino.os.setTray({
        icon: '/resources/icons/tray.png',
        menuItems: [
          { id: 'show', text: en ? 'Show sheepyTodo' : '显示 sheepyTodo' },
          { text: '-' },
          { id: 'top', text: en ? 'Always on top' : '窗口置顶', isChecked: !!(s && s.alwaysOnTop) },
          { id: 'hideDone', text: en ? 'Hide completed' : '隐藏已完成', isChecked: !!(s && s.hideDone) },
          { id: 'zen', text: en ? 'Zen mode (hide borders)' : '专注模式（隐藏边框）', isChecked: !!(s && s.zenMode) },
          { text: '-' },
          { id: 'quit', text: en ? 'Quit' : '退出' },
        ],
      });
    } catch (e) { /* 托盘不可用时不影响主功能 */ }
  }

  async function showMainWindow() {
    try {
      // 窗口被最小化时 show() 不会恢复，必须先 unminimize
      const minimized = await Neutralino.window.isMinimized();
      if (minimized) await Neutralino.window.unminimize();
      await Neutralino.window.show();
      // Win+D「显示桌面」后系统常拒绝后台进程的前台激活：短暂置顶强制拿到焦点，
      // 否则窗口虽显示但没真正激活，点击窗口外部会被系统重新最小化
      const wasTop = !!(cached && cached.settings &&
        (cached.settings.alwaysOnTop || cached.settings.desktopPin !== false));
      await Neutralino.window.setAlwaysOnTop(true);
      await Neutralino.window.focus();
      await new Promise((r) => setTimeout(r, 120));
      if (!wasTop) await Neutralino.window.setAlwaysOnTop(false);
      startRestoreGuard();
    } catch (e) { /* ignore */ }
  }

  async function onTrayClick(evt) {
    const id = evt && evt.detail && evt.detail.id;
    if (!id) return;
    if (id === 'show') {
      showMainWindow();
      return;
    }
    if (id === 'quit') {
      try { await Neutralino.app.exit(); } catch (e) {}
      return;
    }
    const map = { top: 'alwaysOnTop', hideDone: 'hideDone', zen: 'zenMode' };
    const key = map[id];
    if (!key) return;
    const s = cached || await readState();
    s.settings[key] = !s.settings[key];
    cached = s;
    applyWindowSettings(s.settings);
    try { await Neutralino.storage.setData(KEY, JSON.stringify(s)); } catch (e) {}
    refreshTray(s.settings);
    listeners.forEach((cb) => { try { cb(s.settings); } catch (e) {} });
  }

  function dialogPath(result) {
    if (typeof result === 'string') return result;
    if (Array.isArray(result)) return result[0] || null;
    if (result && typeof result === 'object') return result.path || result.selectedItem || null;
    return null;
  }

  async function exportData() {
    await waitReady();
    try {
      const p = dialogPath(await Neutralino.os.showSaveDialog('导出待办备份', {
        defaultPath: 'sheepyTodo-backup.json',
        filters: [{ name: 'JSON 备份文件', extensions: ['json'] }],
      }));
      if (!p) return null;
      await Neutralino.filesystem.writeFile(p, JSON.stringify(cached || await readState(), null, 2));
      return p;
    } catch (e) { return null; }
  }

  async function importData() {
    await waitReady();
    try {
      const p = dialogPath(await Neutralino.os.showOpenDialog('导入待办备份', {
        filters: [{ name: 'JSON 备份文件', extensions: ['json'] }],
        multiSelections: false,
      }));
      if (!p) return null;
      return normalize(JSON.parse(await Neutralino.filesystem.readFile(p)));
    } catch (e) { return null; }
  }

  window.qingji = {
    getData: async () => {
      if (!cached) cached = await readState();
      return cached;
    },
    saveData: async (state) => {
      cached = state;
      applyWindowSettings(state && state.settings);
      await waitReady();
      // 自检模式只走内存，绝不覆盖真实待办数据
      if (!selftest) {
        try { await Neutralino.storage.setData(KEY, JSON.stringify(state)); } catch (e) {}
      }
      // 语言变了就重建托盘菜单，保证菜单文案随界面语言切换
      const lang = state && state.settings && state.settings.language === 'zh' ? 'zh' : 'en';
      if (lang !== trayLang) await refreshTray(state && state.settings);
      return { ok: true };
    },
    dataPath: async () => (typeof NL_DATAPATH !== 'undefined' ? NL_DATAPATH : ''),
    version: async () => VERSION,
    openDataDir: async () => {
      await waitReady();
      let dir = typeof NL_DATAPATH !== 'undefined' ? NL_DATAPATH : '';
      if (!dir) { try { dir = await Neutralino.os.getEnv('APPDATA'); } catch (e) {} }
      try {
        await Neutralino.os.execCommand('explorer.exe "' + dir + '"', { background: true });
      } catch (e) {}
      return true;
    },
    exportData,
    importData,
    getWindowHeight: async () => {
      try {
        const s = await Neutralino.window.getSize();
        return s && s.height ? s.height : 0;
      } catch (e) { return 0; }
    },
    // 逐帧平滑动画：rAF 驱动，每帧直接发 setSize，不等待 WebSocket 往返
    animateWindowHeight: async (target, duration) => {
      if (selftest && !previewMode) return false;
      try {
        const s = await Neutralino.window.getSize();
        if (!s || !s.height) return false;
        const startH = s.height;
        const w = s.width;
        // 记录位置：setSize 有时会把窗口从屏幕顶端挪开，动画结束后还原
        let pos = null;
        try { pos = await Neutralino.window.getPosition(); } catch (e) {}
        const endH = Math.round(Math.min(2000, Math.max(140, Number(target) || startH)));
        if (Math.abs(endH - startH) < 2) return true;
        if (heightAnimRAF) {
          cancelAnimationFrame(heightAnimRAF);
          heightAnimRAF = null;
          if (heightAnimResolve) { heightAnimResolve(false); heightAnimResolve = null; }
        }
        const dur = Math.max(120, Math.min(400, Number(duration) || 220));
        const t0 = performance.now();
        let frames = 0;
        let lastFrame = 0;
        return await new Promise((resolve) => {
          heightAnimResolve = resolve;
          const step = (now) => {
            // 锁到约 60fps，避免 WebView2 在无 vsync 时每帧 resize 过于频繁
            if (now - lastFrame < 15) { heightAnimRAF = requestAnimationFrame(step); return; }
            lastFrame = now;
            const p = Math.min(1, (now - t0) / dur);
            const eased = 1 - Math.pow(1 - p, 3); // easeOutCubic
            const h = Math.round(startH + (endH - startH) * eased);
            try { Neutralino.window.setSize({ width: w, height: h }); } catch (e) {}
            frames++;
            if (p < 1) {
              heightAnimRAF = requestAnimationFrame(step);
            } else {
              heightAnimRAF = null;
              heightAnimResolve = null;
              const ms = Math.round(now - t0);
              lastAnimStats = {
                frames, ms, avgMs: frames ? Math.round(ms / frames) : 0,
                from: startH, to: endH,
              };
              if (pos) {
                try { Neutralino.window.move(pos.x, pos.y); } catch (e) {}
              }
              resolve(true);
            }
          };
          heightAnimRAF = requestAnimationFrame(step);
        });
      } catch (e) { return false; }
    },
    adjustWindowHeight: async (delta) => {
      if (selftest && !previewMode) return 0; // 自检时不改窗口；预览专注模式时允许
      try {
        const s = await Neutralino.window.getSize();
        if (!s || !s.height) return 0;
        const nh = Math.round(Math.min(2000, Math.max(140, s.height + (Number(delta) || 0))));
        if (nh !== s.height) await Neutralino.window.setSize({ width: s.width, height: nh });
        return nh;
      } catch (e) { return 0; }
    },
    minimize: () => {
      stopRestoreGuard();
      userInitiatedMinimize = true; // 用户主动最小化，不触发保护期恢复
      return Neutralino.window.minimize();
    },
    hide: () => {
      stopRestoreGuard();
      return Neutralino.window.hide();
    },
    quit: () => Neutralino.app.exit(),
    getWinState: async () => ({
      opacity: currentOpacity,
      alwaysOnTop: !!(cached && cached.settings &&
        (cached.settings.alwaysOnTop || cached.settings.desktopPin !== false)),
      minSize: [200, 140],
    }),
    onSettingsChanged: (cb) => { listeners.push(cb); },
  };

  // 自动化自检：YYTODO_SELFTEST=1 时运行 32 项检查，结果写入系统临时目录
  async function runSelfTestIfRequested() {
    let flag = '';
    try { flag = await Neutralino.os.getEnv('YYTODO_SELFTEST'); } catch (e) {}
    if (flag !== '1') return;
    selftest = true;
    await waitReady();
    const failures = [];
    let checks = 0;
    for (let i = 0; i < 120 && !window.__QINGJI_READY; i++) {
      await new Promise((r) => setTimeout(r, 100));
    }
    if (!window.__QINGJI_READY) failures.push('renderer never became ready');
    else {
      try {
        const r = await window.__qingjiSelfTest();
        if (r && r.failures) failures.push(...r.failures);
        checks = (r && r.checks) || 0;
      } catch (e) { failures.push(String(e && e.stack ? e.stack : e)); }
    }
    const result = { passed: failures.length === 0, failures, checks };
    try {
      const tmp = await Neutralino.os.getPath('temp');
      await Neutralino.filesystem.writeFile(tmp + '/yyTodo-selftest.json', JSON.stringify(result, null, 2));
    } catch (e) {}
    try { await Neutralino.app.exit(); } catch (e) {}
  }

  async function previewIfRequested() {
    let flag = '';
    try { flag = await Neutralino.os.getEnv('YYTODO_PREVIEW'); } catch (e) {}
    if (flag !== '1') return;
    previewMode = true;
    selftest = true; // 预览绝不写用户数据
    await waitReady();
    let mode = '';
    try { mode = await Neutralino.os.getEnv('YYTODO_PREVIEW_MODE'); } catch (e) {}
    if (mode === 'calendar' || mode === 'calendar-small') {
      const tab = document.querySelector('.tab[data-view="calendar"]');
      if (tab) tab.click();
    }
    if (mode === 'calendar-small') {
      let h = 340;
      try { h = Number(await Neutralino.os.getEnv('YYTODO_PREVIEW_HEIGHT')) || 340; } catch (e) {}
      try { await Neutralino.window.setSize({ width: 420, height: h }); } catch (e) {}
    }
    if (mode === 'tray-restore') {
      // 真实验证：最小化 → 托盘「显示 sheepyTodo」→ 检查窗口是否恢复可见
      try {
        const tmp = await Neutralino.os.getPath('temp');
        await Neutralino.window.minimize();
        await new Promise((r) => setTimeout(r, 350));
        await showMainWindow();
        await new Promise((r) => setTimeout(r, 350));
        await Neutralino.filesystem.writeFile(tmp + '/yyTodo-restore.json', JSON.stringify({
          minimized: await Neutralino.window.isMinimized(),
          visible: await Neutralino.window.isVisible(),
        }));
      } catch (e) {
        try {
          const tmp = await Neutralino.os.getPath('temp');
          await Neutralino.filesystem.writeFile(tmp + '/yyTodo-restore.json', JSON.stringify({ error: String(e) }));
        } catch (e2) {}
      }
    }
    if (mode === 'maximize') {
      // 最大化后检查 .app 是否真的从 y=0 开始（顶部空白是不是原生非客户区）
      try {
        const tmp = await Neutralino.os.getPath('temp');
        await Neutralino.window.maximize();
        await new Promise((r) => setTimeout(r, 600));
        const el = document.querySelector('.app');
        const r = el ? el.getBoundingClientRect() : null;
        await Neutralino.filesystem.writeFile(tmp + '/yyTodo-max.json', JSON.stringify({
          appTop: r ? r.top : null,
          appHeight: r ? r.height : null,
          innerHeight: window.innerHeight,
          winSize: await Neutralino.window.getSize(),
          winPos: await Neutralino.window.getPosition(),
        }));
      } catch (e) {
        try {
          const tmp = await Neutralino.os.getPath('temp');
          await Neutralino.filesystem.writeFile(tmp + '/yyTodo-max.json', JSON.stringify({ error: String(e) }));
        } catch (e2) {}
      }
    }
    if (mode === 'snap-top') {
      // 模拟「拖到最上被挡在 y=59」，验证停止拖动后自动贴到 y=0
      try {
        const tmp = await Neutralino.os.getPath('temp');
        const p0 = await Neutralino.window.getPosition();
        await Neutralino.window.move(p0.x, 59);
        window.dispatchEvent(new MouseEvent('mouseup', { bubbles: true }));
        await new Promise((r) => setTimeout(r, 700));
        const after = await Neutralino.window.getPosition();
        await Neutralino.window.move(p0.x, p0.y);
        await Neutralino.filesystem.writeFile(tmp + '/yyTodo-snap.json', JSON.stringify({ before: 59, after }));
      } catch (e) {
        try {
          const tmp = await Neutralino.os.getPath('temp');
          await Neutralino.filesystem.writeFile(tmp + '/yyTodo-snap.json', JSON.stringify({ error: String(e) }));
        } catch (e2) {}
      }
    }
    if (mode === 'pos-top') {
      // 量一下宿主能否把窗口真正移到 y=0 / 负 y（贴顶补偿）
      try {
        const tmp = await Neutralino.os.getPath('temp');
        const p0 = await Neutralino.window.getPosition();
        const out = { p0 };
        for (const y of [0, -20, -40]) {
          await Neutralino.window.move(p0.x, y);
          await new Promise((r) => setTimeout(r, 350));
          out['move' + y] = await Neutralino.window.getPosition();
        }
        await Neutralino.window.move(p0.x, p0.y);
        await Neutralino.filesystem.writeFile(tmp + '/yyTodo-postop.json', JSON.stringify(out));
      } catch (e) {
        try {
          const tmp = await Neutralino.os.getPath('temp');
          await Neutralino.filesystem.writeFile(tmp + '/yyTodo-postop.json', JSON.stringify({ error: String(e) }));
        } catch (e2) {}
      }
    }
    if (mode === 'pos-hold') {
      // 触发一次高度动画，验证窗口位置（尤其贴顶时的 y）不被改动
      try {
        const tmp = await Neutralino.os.getPath('temp');
        const before = await Neutralino.window.getPosition();
        await window.qingji.animateWindowHeight(420, 220);
        await new Promise((r) => setTimeout(r, 400));
        const after = await Neutralino.window.getPosition();
        await Neutralino.filesystem.writeFile(tmp + '/yyTodo-pos.json', JSON.stringify({
          before, after, same: before.x === after.x && before.y === after.y,
        }));
      } catch (e) {
        try {
          const tmp = await Neutralino.os.getPath('temp');
          await Neutralino.filesystem.writeFile(tmp + '/yyTodo-pos.json', JSON.stringify({ error: String(e) }));
        } catch (e2) {}
      }
    }
    if (mode === 'win-d-guard') {
      // 分别模拟系统用 hide / minimize 把托盘恢复的窗口弄没，验证守护都能拉回来
      try {
        const tmp = await Neutralino.os.getPath('temp');
        startRestoreGuard();
        await Neutralino.window.hide();
        await new Promise((r) => setTimeout(r, 1800));
        const afterHide = {
          minimized: await Neutralino.window.isMinimized(),
          visible: await Neutralino.window.isVisible(),
        };
        await Neutralino.window.minimize();
        await new Promise((r) => setTimeout(r, 1800));
        const afterMin = {
          minimized: await Neutralino.window.isMinimized(),
          visible: await Neutralino.window.isVisible(),
        };
        await Neutralino.filesystem.writeFile(tmp + '/yyTodo-wind.json', JSON.stringify({
          afterHide, afterMin, guardActive,
        }));
      } catch (e) {
        try {
          const tmp = await Neutralino.os.getPath('temp');
          await Neutralino.filesystem.writeFile(tmp + '/yyTodo-wind.json', JSON.stringify({ error: String(e) }));
        } catch (e2) {}
      }
    }
    if (mode === 'fit-items') {
      // 模拟：添加 3 项 → 删除 1 项 → 给某项添加 1 个小项（全部只在内存）
      const input = document.getElementById('newInput');
      const addBtn = document.getElementById('btnAdd');
      if (input && addBtn) {
        for (let i = 1; i <= 3; i++) { input.value = `预览事项 ${i}`; addBtn.click(); }
      }
      const delBtn = document.querySelector('#todoList .mini-btn.del');
      if (delBtn) delBtn.click();
      const subAdd = document.querySelector('#todoList .mini-btn.sub-add');
      if (subAdd) {
        subAdd.click();
        const subInput = document.querySelector('#todoList .sub-input');
        if (subInput) {
          subInput.value = '预览小项 1';
          subInput.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true }));
        }
      }
    }
    if (mode === 'zen-fit' || mode === 'zen-fit-3' || mode === 'fit-roundtrip') {
      if (mode !== 'zen-fit') {
        // 预览用的 3 条临时数据只存在于内存，不写用户数据
        const input = document.getElementById('newInput');
        const addBtn = document.getElementById('btnAdd');
        if (input && addBtn) {
          for (let i = 1; i <= 3; i++) {
            input.value = `预览事项 ${i}`;
            addBtn.click();
          }
        }
      }
      const btn = document.getElementById('btnZen');
      if (btn) btn.click();
      if (mode === 'fit-roundtrip') {
        setTimeout(() => {
          const b = document.getElementById('btnZen');
          if (b) b.click();
        }, 900);
      }
    }
    let previewOpacity = '';
    try { previewOpacity = await Neutralino.os.getEnv('YYTODO_PREVIEW_OPACITY'); } catch (e) {}
    if (previewOpacity && Number(previewOpacity) < 1) {
      selftest = true; // 预览只改内存，绝不写用户数据
      applyWindowSettings({
        ...(cached && cached.settings ? cached.settings : {}),
        opacity: Number(previewOpacity),
      });
    }
    await new Promise((r) => setTimeout(r, 2600));
    try {
      const tmp = await Neutralino.os.getPath('temp');
      await Neutralino.window.snapshot(tmp + '/yyTodo-preview.png');
      // 诊断：列出嵌入资源的真实路径，便于核对图标路径
      try {
        const files = await Neutralino.resources.getFiles();
        await Neutralino.filesystem.writeFile(tmp + '/yyTodo-resources.json', JSON.stringify(files));
      } catch (e) {}
      // 诊断：确认透明度的 alpha 真正作用到了根背景与各层
      try {
        const root = document.documentElement;
        await Neutralino.filesystem.writeFile(tmp + '/yyTodo-preview-info.json', JSON.stringify({
          alpha: root.style.getPropertyValue('--win-alpha'),
          translucent: root.classList.contains('translucent'),
          htmlBg: getComputedStyle(root).backgroundColor,
          bodyBg: getComputedStyle(document.body).backgroundColor,
          appBg: getComputedStyle(document.querySelector('.app')).backgroundColor,
          titleBg: getComputedStyle(document.querySelector('.titlebar')).backgroundColor,
          innerHeight: window.innerHeight,
          innerWidth: window.innerWidth,
          contentOverflowY: (() => {
            const c = document.querySelector('.content');
            return c ? c.scrollHeight - c.clientHeight : null;
          })(),
          contentBlank: (() => {
            const c = document.querySelector('.content');
            const v = document.querySelector('.view:not([hidden])');
            return (c && v) ? c.clientHeight - v.scrollHeight : null;
          })(),
          animStats: lastAnimStats,
          shortMedia: window.matchMedia('(max-height: 280px)').matches,
          calCellHeight: (() => {
            const c = document.querySelector('.cal-cell');
            return c ? getComputedStyle(c).height : null;
          })(),
        }));
      } catch (e) {}
    } catch (e) {}
    try { await Neutralino.app.exit(); } catch (e) {}
  }

  async function bootstrap() {
    Neutralino.events.on('ready', () => { ready = true; resolveReady(); });
    Neutralino.events.on('trayMenuItemClicked', onTrayClick);
    // 部分框架版本会派发托盘图标本身的点击事件；只要派发，左键就直接显示窗口
    ['trayIconClicked', 'trayClicked', 'trayIconDoubleClicked'].forEach((name) => {
      try { Neutralino.events.on(name, showMainWindow); } catch (e) {}
    });
    Neutralino.events.on('windowClose', () => {
      stopRestoreGuard();
      try { Neutralino.window.hide(); } catch (e) {}
    });
    // 托盘恢复后的守护期内，系统若把窗口又最小化就立刻还原
    Neutralino.events.on('windowMinimize', () => {
      if (userInitiatedMinimize) { userInitiatedMinimize = false; return; }
      if (!guardActive) return;
      // 立即执行，不用 setTimeout：窗口最小化后 WebView2 会节流定时器
      (async () => {
        try {
          if (await Neutralino.window.isMinimized()) await Neutralino.window.unminimize();
          await Neutralino.window.show();
          await Neutralino.window.focus();
        } catch (e) { /* ignore */ }
      })();
    });
    // 窗口内任意交互说明用户已开始正常使用，解除 Win+D 可见性守护
    ['mousedown', 'keydown'].forEach((evt) => {
      window.addEventListener(evt, () => stopRestoreGuard(), { capture: true });
    });
    try { Neutralino.events.on('windowMove', maybeSnapTop); } catch (e) {}
    window.addEventListener('mouseup', maybeSnapTop, { capture: true });
    Neutralino.init();
    await waitReady();

    // 原生图标：任务栏按钮 / 窗口图标（exe 资源之外再显式设一次）
    try { Neutralino.window.setIcon('/resources/icons/icon.png'); } catch (e) {}

    // 空白条 + logo/文字区 + 专注栏文字区都能拖动；按钮区不注册，点击不会被吞
    try {
      Neutralino.window.setDraggableRegion('titlebarDrag');
      Neutralino.window.setDraggableRegion('brandDrag');
      Neutralino.window.setDraggableRegion('zenDrag');
      Neutralino.window.setDraggableRegion('zenLabelDrag');
    } catch (e) {}

    try {
      const s = await readState();
      cached = s;
      applyWindowSettings(s.settings);
      await refreshTray(s.settings);
    } catch (e) {
      console.error('[bridge] init failed', e);
    }
    runSelfTestIfRequested();
    previewIfRequested();
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', bootstrap);
  } else {
    bootstrap();
  }
})();
