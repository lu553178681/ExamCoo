# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## 项目概述

Go + Web 前端的 Windows 桌面应用，用于 examcoo.com 的自动化答题工具。通过 OpenAI 兼容 API 调用大语言模型回答考试题目，并维护本地题库缓存。

## 构建与运行

```bash
# 使用 Wails CLI 构建 Windows GUI 应用
wails build

# 开发模式（热重载前端+后端）
wails dev

# 非 Windows 平台只能构建 CLI 版本
go build -o examcoo.exe  # 自动选择 main_other.go
```

首次运行会在可执行文件目录生成 `config.json`（API 配置）和 `answer_bank.json`（题库）。

## 架构

### 后端（Go）

- **core.go** — 核心业务逻辑，平台无关。数据类型定义（Config/Question/BankEntry）、HTTP 抓取题目、AI API 调用（`aiRound`/`aiVoting` 多轮投票取多数）、答案解析与编码、题库管理（JSON 文件）、成绩解析（5 种 HTML 策略）、评分验证
- **app.go** — Wails 绑定层（`//go:build windows`），`App` 结构体导出所有方法供 JS 前端调用。通过 `runtime.EventsEmit` 向前端推送日志和状态
- **main.go** — Windows 入口（`//go:build windows`），初始化 Wails 应用，嵌入 `frontend/*` 静态资源
- **main_other.go** — 非 Windows CLI/TUI 入口（`//go:build !windows`），终端 ANSI 彩色菜单界面

核心入口函数：`RunAutoExam`（自动答题+查成绩）和 `RunBuildBank`（仅扫题入库不作答），两个平台共享。

### 前端（HTML/CSS/JS）

- **frontend/index.html** — 页面结构，含考试信息表单、AI 配置区、日志区、题库查看/编辑模态框
- **frontend/app.js** — UI 逻辑，通过 `window.go.main.App.*` 调用 Go 方法，通过 `window.runtime.EventsOn` 接收后端事件
- **frontend/style.css** — 样式

### 前后端通信

- Go → JS：`runtime.EventsEmit(ctx, "log", ...)` 推送日志、状态变更
- JS → Go：`window.go.main.App.MethodName(...)` 调用 Wails 绑定方法
- 事件名：`log`（日志）、`task-state`（任务状态）、`bank-stats`（题库统计）、`api-test-result`（API 测试）、`models-fetched`（模型列表）

## 关键业务流程

1. 从考试页面 HTML 提取 `leid` 和 `tokenleid`
2. 通过 ExamCoo API 获取题目 JSON（只处理 `s1_`/`s2_`/`s3_` 前缀的题型）
3. 题库命中优先：已验证答案直接使用，未命中则调 AI
4. AI 投票机制（`aiVoting`）：多轮调用 LLM，对同一题多次作答后取出现次数最多的答案，输出置信度
5. 提交答案后解析成绩页面，支持 5 种逐题对错解析策略（图片标记、CSS class、JSON 数组、data 属性、文字匹配）
6. 成绩回写题库：满分标记全部 Verified，非满分按逐题数据校验

题库 key 优先使用 API 返回的题目 ID（如 `s1_1336888777351761923`），无 ID 时回退到题干+选项的 MD5。

答案编码：单选 A=1,B=2,C=4,D=8；多选为各选项值之和（如 AB=3）；判断题 正确=1,错误=2。

## 依赖管理

- Go 模块使用 `github.com/wailsapp/wails/v2` v2.12.0

## 配置文件

- `config.json` — 运行时配置（API Key、Base URL、模型名、投票轮数、刷题次数、请求延迟、目标分数等），程序自动生成
- `answer_bank.json` — 题库持久化存储，以题目 ID 为 key，值包含答案、是否已验证、题干、题型、选项映射
- `wails.json` — Wails 项目配置
