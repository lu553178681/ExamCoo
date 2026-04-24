# ExamCoo 自动答题工具

基于 Go + Wails 的 Windows 桌面应用，用于 examcoo.com 的自动化答题。通过调用 OpenAI 兼容 API 的大语言模型分析题目并作答，支持题库缓存复用，提高后续答题效率。

## 功能

- **自动答题** — 抓取考试题目，调用 AI 多轮投票作答，自动提交并查询成绩，结果回写题库
- **扫题入库** — 仅抓取题目结构保存到本地题库，不调用 AI、不作答
- **题库管理** — 查看、编辑、筛选、批量校验/删除题库条目
- **多模型支持** — 支持任意 OpenAI 兼容 API，内置模型列表拉取和搜索选择
- **AI 投票机制** — 对同一题进行多轮 AI 调用，取多数答案，输出置信度

## 构建

需要 Go 1.22+ 和 [Wails CLI](https://wails.io/zh-Hans/docs/gettingstarted/installation)。

```bash
# 构建 Windows 应用
wails build

# 开发模式（热重载）
wails dev
```

构建产物在 `build/bin/` 目录下。

## 使用

1. 启动 `examcoo.exe`，首次运行自动生成 `config.json`
2. 填写姓名、工号、部门
3. 配置 AI 接口：Base URL、API Key、模型名称
4. 粘贴考试链接，选择模式，点击「开始执行」

详细步骤和常见问题请查看 [USAGE.md](USAGE.md)。

### 配置说明

配置文件 `config.json` 会自动生成在可执行文件同目录下：

| 字段 | 说明 | 默认值 |
|------|------|--------|
| `name` | 姓名 | 空 |
| `employee_id` | 工号 | 空 |
| `department` | 部门 | 空 |
| `base_url` | OpenAI 兼容 API 地址 | `https://api.kilo.ai/api/openrouter` |
| `api_key` | API 密钥 | `anonymous` |
| `model` | 模型名称 | `bytedance-seed/dola-seed-2.0-pro:free` |
| `vote_rounds` | AI 投票轮数 | 3 |
| `loop_count` | 扫题循环次数 | 1 |
| `request_delay` | 请求间隔（秒） | 1.0 |
| `target_score` | 目标满分值 | 100 |

### 题型支持

- `s1_` 单选题（A=1, B=2, C=4, D=8）
- `s2_` 多选题（各选项值之和，如 AB=3）
- `s3_` 判断题（正确=1, 错误=2）

## 项目结构

```
core.go        — 核心业务逻辑（抓题、AI 答题、题库管理、成绩解析）
app.go         — Wails 绑定层，导出方法供前端调用
main.go        — Windows 入口，Wails 应用初始化
main_other.go  — 非 Windows 平台 CLI 入口
frontend/      — 前端资源（HTML/CSS/JS）
  index.html   — 页面结构
  app.js       — UI 逻辑
  style.css    — 样式
```
