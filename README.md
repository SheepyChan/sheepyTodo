# sheepyTodo

一款轻巧的 Windows 桌面便签 / 待办工具。单文件可执行程序约 2.5 MB，基于 Neutralinojs 与 WebView2，无需安装、双击即用。

![主界面](preview/sheepyTodo.png)

![日历视图](preview/sheepyTodo-calendar.png)

## 功能

- 清单与日历双视图，按日期管理任务
- 已完成项自动沉底，新条目插在已完成项之前
- 大项可展开小项，支持拖拽排序
- 专注模式：收起四周栏与边框，只留内容
- 窗口高度随内容平滑自适应
- 「始终显示」开关、窗口透明度、浅色 / 深色主题
- 日历里把某一天拖到另一天即整体复制；也可一键把所选日期的任务复制成带编号的文本
- 托盘图标常驻，最小化 / 隐藏后可从托盘恢复
- 数据保存在本地，不上传

## 使用

从 [Releases](https://github.com/SheepyChan/sheepyTodo/releases) 下载 `sheepyTodo.exe`，双击运行即可。

## 构建

需要 Node.js 与 Windows 的 WebView2 运行时。

```bash
npm install
npm run build
```

产物位于 `dist/sheepyTodo/sheepyTodo-win_x64.exe`，交付时复制到 `release-lite/sheepyTodo.exe`。

前端主源在 `src/`，构建时同步到 `resources/`；`neutralino.config.json` 是窗口与应用配置。

当前版本：**v1.2.1**

---

# sheepyTodo (English)

A lightweight desktop sticky-note / to-do app for Windows. A single ~2.5 MB executable built with Neutralinojs and WebView2 — no installer, just double-click.

## Features

- List and calendar views, with tasks organized by date
- Completed items sink to the bottom; new items are inserted above them
- Sub-items with drag-and-drop reordering
- Zen mode that hides side bars and borders
- Window height smoothly adapts to content
- "Always on top" toggle, opacity control, light / dark themes
- In the calendar, drag one day onto another to copy all its tasks; or copy a day's tasks as numbered text
- Tray icon for showing, hiding and minimizing the window
- All data stays local

## Usage

Download `sheepyTodo.exe` from [Releases](https://github.com/SheepyChan/sheepyTodo/releases) and run it.

## Build

Requires Node.js and Windows with the WebView2 runtime.

```bash
npm install
npm run build
```

The output is `dist/sheepyTodo/sheepyTodo-win_x64.exe`; copy it to `release-lite/sheepyTodo.exe` for distribution.

Front-end sources live in `src/` and are synced into `resources/`; `neutralino.config.json` holds the window and app configuration.

Current version: **v1.2.1**
