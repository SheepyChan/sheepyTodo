# sheepyTodo

> 语言：**中文** · [English](README.en.md)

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
