//go:build !windows

package main

import (
	"bufio"
	"context"
	"fmt"
	"os"
	"strings"
)

// ─────────────────────────────────────────────────────────────
// ANSI 颜色
// ─────────────────────────────────────────────────────────────

const (
	ansiReset  = "\033[0m"
	ansiBold   = "\033[1m"
	ansiDim    = "\033[2m"
	ansiGreen  = "\033[38;5;114m"
	ansiYellow = "\033[38;5;221m"
	ansiRed    = "\033[38;5;203m"
	ansiBlue   = "\033[38;5;111m"
	ansiPurple = "\033[38;5;183m"
	ansiCyan   = "\033[38;5;152m"
	ansiWhite  = "\033[38;5;253m"
	ansiAccent = "\033[38;5;141m"
	ansiDimC   = "\033[38;5;240m"
)

var levelColorTUI = map[string]string{
	"INFO": ansiWhite,
	"OK":   ansiGreen,
	"WARN": ansiYellow,
	"ERR":  ansiRed,
	"AI":   ansiBlue,
	"BANK": ansiPurple,
	"SEND": ansiYellow,
	"VOTE": ansiCyan,
}

var levelPrefixTUI = map[string]string{
	"INFO": "[INFO] ",
	"OK":   " [OK]  ",
	"WARN": "[WARN] ",
	"ERR":  "[ERR]  ",
	"AI":   " [AI]  ",
	"BANK": "[BANK] ",
	"SEND": "[SEND] ",
	"VOTE": "[VOTE] ",
}

func printLog(text, level string) {
	col := levelColorTUI[level]
	if col == "" {
		col = ansiWhite
	}
	prefix := levelPrefixTUI[level]
	if prefix == "" {
		prefix = "[LOG]  "
	}
	fmt.Printf("%s%s%s%s\n", col, prefix, text, ansiReset)
}

// ─────────────────────────────────────────────────────────────
// TUI helpers
// ─────────────────────────────────────────────────────────────

var reader = bufio.NewReader(os.Stdin)

func prompt(msg, def string) string {
	if def != "" {
		fmt.Printf("%s  %s[%s]%s: ", msg, ansiDimC, def, ansiReset)
	} else {
		fmt.Printf("%s: ", msg)
	}
	line, _ := reader.ReadString('\n')
	line = strings.TrimSpace(line)
	if line == "" {
		return def
	}
	return line
}

func promptInt(msg string, def int) int {
	s := prompt(msg, fmt.Sprintf("%d", def))
	var v int
	if _, err := fmt.Sscanf(s, "%d", &v); err != nil || v <= 0 {
		return def
	}
	return v
}

func promptFloat(msg string, def float64) float64 {
	s := prompt(msg, fmt.Sprintf("%.1f", def))
	var v float64
	if _, err := fmt.Sscanf(s, "%f", &v); err != nil || v <= 0 {
		return def
	}
	return v
}

func printDivider() {
	fmt.Println(ansiDimC + strings.Repeat("─", 62) + ansiReset)
}

func printHeader() {
	fmt.Println()
	fmt.Printf("%s╔══════════════════════════════════════════════════════════╗%s\n", ansiAccent, ansiReset)
	fmt.Printf("%s║  ⚡  %-50s  ║%s\n", ansiAccent, AppTitle+"  "+AppVersion, ansiReset)
	fmt.Printf("%s╚══════════════════════════════════════════════════════════╝%s\n", ansiAccent, ansiReset)
	fmt.Println()
}

func printMenu() {
	total, verified := BankStats()
	printDivider()
	fmt.Printf("  %s[1]%s 自动答题  %s[2]%s 抓取题库  %s[3]%s 修改配置  %s[4]%s 查看题库  %s[5]%s 测试API  %s[6]%s 拉取模型  %s[0]%s 退出\n",
		ansiBold, ansiReset, ansiBold, ansiReset, ansiBold, ansiReset,
		ansiBold, ansiReset, ansiBold, ansiReset, ansiBold, ansiReset, ansiBold, ansiReset)
	printDivider()
	fmt.Printf("  %s题库: %d 题  (满分已验证: %d)%s\n", ansiDimC, total, verified, ansiReset)
	printDivider()
	fmt.Printf("  %s请选择功能 [0-6]: %s", ansiBold, ansiReset)
}

// ─────────────────────────────────────────────────────────────
// 配置编辑
// ─────────────────────────────────────────────────────────────

func editConfig(cfg Config) Config {
	fmt.Println()
	fmt.Println(ansiAccent + ansiBold + "  ── 修改配置 ──" + ansiReset)
	fmt.Println(ansiDimC + "  (直接回车保留当前值)" + ansiReset)
	fmt.Println()

	cfg.Name = prompt("  姓        名", cfg.Name)
	cfg.EmployeeID = prompt("  工        号", cfg.EmployeeID)
	cfg.Department = prompt("  部        门", cfg.Department)
	fmt.Println()
	cfg.BaseURL = prompt("  Base  URL", cfg.BaseURL)
	cfg.APIKey = prompt("  API   Key", cfg.APIKey)
	cfg.Model = prompt("  模        型", cfg.Model)
	fmt.Println()
	cfg.VoteRounds = promptInt("  投票轮数 ", cfg.VoteRounds)
	cfg.LoopCount = promptInt("  刷题次数 ", cfg.LoopCount)
	cfg.RequestDelay = promptFloat("  请求延迟(秒)", cfg.RequestDelay)

	if err := SaveConfig(cfg); err != nil {
		fmt.Println(ansiRed + "  保存失败: " + err.Error() + ansiReset)
	} else {
		fmt.Println(ansiGreen + "\n  ✅ 配置已保存" + ansiReset)
	}
	return cfg
}

// ─────────────────────────────────────────────────────────────
// 题库查看
// ─────────────────────────────────────────────────────────────

func showBank() {
	rows := BankRows()
	total, verified := BankStats()
	fmt.Println()
	fmt.Printf("%s  题库统计：共 %d 题，满分已验证 %d，未验证 %d%s\n",
		ansiAccent, total, verified, total-verified, ansiReset)
	printDivider()
	if len(rows) == 0 {
		fmt.Println(ansiDimC + "  题库为空" + ansiReset)
		return
	}
	fmt.Printf("  %s%-4s  %-36s  %-6s  %-4s  %s%s\n",
		ansiBold, "#", "题目", "答案", "类型", "状态", ansiReset)
	printDivider()
	for i, r := range rows {
		status := ansiDimC + "未验证" + ansiReset
		if r.Verified {
			status = ansiGreen + "✓ 满分" + ansiReset
		}
		tl := typeLabel(r.QType)
		text := truncRune(r.Text, 34)
		fmt.Printf("  %-4d  %-36s  %-6s  %-4s  %s\n",
			i+1, text, r.Answer, tl, status)
	}
	printDivider()
}

// ─────────────────────────────────────────────────────────────
// 执行任务
// ─────────────────────────────────────────────────────────────

func runTask(mode string, cfg Config) {
	fmt.Println()
	examURL := prompt("  考试链接", "")
	if examURL == "" {
		fmt.Println(ansiRed + "  链接不能为空" + ansiReset)
		return
	}
	if cfg.Name == "" || cfg.EmployeeID == "" || cfg.Department == "" {
		fmt.Println(ansiYellow + "  姓名/工号/部门未填写，请先修改配置 [选 3]" + ansiReset)
		return
	}
	fmt.Println()

	ctx, cancel := context.WithCancel(context.Background())
	defer cancel()

	emit := func(text, level string) { printLog(text, level) }
	if mode == "answer" {
		RunAutoExam(ctx, examURL, cfg, emit)
	} else {
		RunBuildBank(ctx, examURL, cfg, emit)
	}
}

// ─────────────────────────────────────────────────────────────
// main
// ─────────────────────────────────────────────────────────────

func testAPICLI(cfg Config) {
	fmt.Println()
	fmt.Printf("%s  测试 %s  模型: %s%s\n", ansiAccent, cfg.BaseURL, cfg.Model, ansiReset)
	latency, err := TestAPIKey(cfg.BaseURL, cfg.APIKey, cfg.Model, cfg.ProxyURL)
	if err != nil {
		fmt.Printf("%s  ✗ 失败: %v%s\n", ansiRed, err, ansiReset)
	} else {
		fmt.Printf("%s  ✓ 连通成功，延迟 %dms%s\n", ansiGreen, latency.Milliseconds(), ansiReset)
	}
}

func fetchModelsCLI(cfg Config) {
	fmt.Println()
	fmt.Printf("%s  拉取模型列表: %s%s\n", ansiAccent, cfg.BaseURL, ansiReset)
	models, err := FetchModels(cfg.BaseURL, cfg.APIKey, cfg.ProxyURL)
	if err != nil {
		fmt.Printf("%s  ✗ 失败: %v%s\n", ansiRed, err, ansiReset)
		return
	}
	fmt.Printf("%s  共 %d 个模型:%s\n", ansiGreen, len(models), ansiReset)
	printDivider()
	for i, m := range models {
		fmt.Printf("  %s%3d%s  %s\n", ansiDimC, i+1, ansiReset, m)
	}
	printDivider()
	fmt.Printf("  输入序号选用模型（回车跳过）: ")
	line, _ := reader.ReadString('\n')
	line = strings.TrimSpace(line)
	if line == "" {
		return
	}
	var idx int
	if _, e := fmt.Sscanf(line, "%d", &idx); e == nil && idx >= 1 && idx <= len(models) {
		cfg.Model = models[idx-1]
		_ = SaveConfig(cfg)
		fmt.Printf("%s  ✓ 已选用: %s%s\n", ansiGreen, cfg.Model, ansiReset)
	}
}

func main() {
	printHeader()
	cfg := LoadConfig()

	for {
		printMenu()
		choice, _ := reader.ReadString('\n')
		choice = strings.TrimSpace(choice)
		switch choice {
		case "1":
			runTask("answer", cfg)
		case "2":
			runTask("bank", cfg)
		case "3":
			cfg = editConfig(cfg)
		case "4":
			showBank()
		case "5":
			testAPICLI(cfg)
		case "6":
			fetchModelsCLI(cfg)
		case "0", "q", "quit", "exit":
			fmt.Println(ansiDimC + "\n  再见！\n" + ansiReset)
			os.Exit(0)
		default:
			fmt.Println(ansiYellow + "  无效选项，请输入 0~6" + ansiReset)
		}
		fmt.Println()
	}
}
