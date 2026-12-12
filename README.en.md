# sheepyTodo

> Language: [中文](README.md) · **English**

A lightweight desktop sticky-note / to-do app for Windows. A single ~2.5 MB executable built with Neutralinojs and WebView2 — no installer, just double-click.

![Main view](preview/sheepyTodo.png)

![Calendar view](preview/sheepyTodo-calendar.png)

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
