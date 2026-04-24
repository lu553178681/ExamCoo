//go:build windows

package main

import (
	"context"
	"strconv"
	"sync"

	"github.com/wailsapp/wails/v2/pkg/runtime"
)

// App 是 Wails 绑定层，所有导出方法可从 JS 调用
type App struct {
	ctx          context.Context
	cfg          Config
	mu           sync.Mutex
	cancel       context.CancelFunc
	busy         bool
	cachedModels []string
}

func NewApp() *App {
	return &App{cfg: LoadConfig()}
}

func (a *App) startup(ctx context.Context) { a.ctx = ctx }

func (a *App) shutdown(_ context.Context) {
	a.mu.Lock()
	defer a.mu.Unlock()
	if a.cancel != nil {
		a.cancel()
	}
}

// ── 配置 ──

func (a *App) GetConfig() Config { return a.cfg }

func (a *App) SaveConfigFromUI(cfg Config) error {
	a.cfg = cfg
	return SaveConfig(cfg)
}

// ── API 测试 ──

func (a *App) TestAPI(baseURL, apiKey, model, proxyURL string) {
	go func() {
		latency, err := TestAPIKey(baseURL, apiKey, model, proxyURL)
		if err != nil {
			runtime.EventsEmit(a.ctx, "log", map[string]string{"text": "[" + ts() + "] 测试失败: " + err.Error(), "level": "ERR"})
			runtime.EventsEmit(a.ctx, "api-test-result", map[string]interface{}{"success": false, "error": err.Error()})
		} else {
			runtime.EventsEmit(a.ctx, "log", map[string]string{"text": "[" + ts() + "] 连通成功，延迟 " + strconv.FormatInt(latency.Milliseconds(), 10) + "ms", "level": "OK"})
			runtime.EventsEmit(a.ctx, "api-test-result", map[string]interface{}{"success": true, "latency": latency.Milliseconds()})
		}
	}()
}

// ── 模型列表 ──

func (a *App) FetchModelsList(baseURL, apiKey, proxyURL string) {
	go func() {
		models, err := FetchModels(baseURL, apiKey, proxyURL)
		if err != nil {
			runtime.EventsEmit(a.ctx, "models-fetched", map[string]interface{}{"error": err.Error()})
			return
		}
		a.mu.Lock()
		a.cachedModels = models
		a.mu.Unlock()
		runtime.EventsEmit(a.ctx, "models-fetched", map[string]interface{}{"models": models})
	}()
}

func (a *App) GetCachedModels() []string {
	a.mu.Lock()
	defer a.mu.Unlock()
	return a.cachedModels
}

// ── 任务执行 ──

func (a *App) StartTask(examURL string, cfg Config, mode string) map[string]string {
	a.mu.Lock()
	if a.busy {
		a.mu.Unlock()
		return map[string]string{"error": "任务正在运行中，请稍候..."}
	}
	a.mu.Unlock()

	if examURL == "" {
		return map[string]string{"error": "请输入考试链接！"}
	}
	if cfg.Name == "" || cfg.EmployeeID == "" || cfg.Department == "" {
		return map[string]string{"error": "请填写姓名、工号、部门！"}
	}
	if cfg.BaseURL == "" {
		return map[string]string{"error": "请填写 AI Base URL！"}
	}

	a.cfg = cfg
	_ = SaveConfig(cfg)

	ctx, cancel := context.WithCancel(context.Background())
	a.mu.Lock()
	a.cancel = cancel
	a.busy = true
	a.mu.Unlock()

	runtime.EventsEmit(a.ctx, "task-state", map[string]bool{"running": true})

	go func() {
		emit := func(text, level string) {
			runtime.EventsEmit(a.ctx, "log", map[string]string{"text": text, "level": level})
		}
		if mode == "answer" {
			RunAutoExam(ctx, examURL, cfg, emit)
		} else {
			RunBuildBank(ctx, examURL, cfg, emit)
		}
		a.mu.Lock()
		a.busy = false
		a.mu.Unlock()
		runtime.EventsEmit(a.ctx, "task-state", map[string]bool{"running": false})
		total, verified := BankStats()
		runtime.EventsEmit(a.ctx, "bank-stats", map[string]int{"total": total, "verified": verified})
	}()

	return map[string]string{"ok": "true"}
}

func (a *App) StopTask() {
	a.mu.Lock()
	defer a.mu.Unlock()
	if a.cancel != nil {
		a.cancel()
	}
}

// ── 题库操作 ──

func (a *App) GetBankStats() map[string]int {
	total, verified := BankStats()
	return map[string]int{"total": total, "verified": verified}
}

func (a *App) GetBankRows() []BankRow { return BankRows() }

func (a *App) SaveBankEntry(key, answer string, verified bool) map[string]string {
	bank := loadBank()
	entry, ok := bank[key]
	if !ok {
		return map[string]string{"error": "题目不存在"}
	}
	entry.Answer = answer
	entry.Verified = verified
	bank[key] = entry
	if err := saveBank(bank); err != nil {
		return map[string]string{"error": "保存失败: " + err.Error()}
	}
	return map[string]string{"ok": "true"}
}

func (a *App) BatchVerifyAll() map[string]string {
	bank := loadBank()
	for k, e := range bank {
		e.Verified = true
		bank[k] = e
	}
	if err := saveBank(bank); err != nil {
		return map[string]string{"error": err.Error()}
	}
	return map[string]string{"ok": "true", "message": "已将全部 " + strconv.Itoa(len(bank)) + " 题标记为已校验"}
}

func (a *App) BatchUnverifyAll() map[string]string {
	bank := loadBank()
	for k, e := range bank {
		e.Verified = false
		bank[k] = e
	}
	if err := saveBank(bank); err != nil {
		return map[string]string{"error": err.Error()}
	}
	return map[string]string{"ok": "true", "message": "已清除全部校验状态"}
}

func (a *App) DeleteBankEntry(key string) map[string]string {
	bank := loadBank()
	if _, ok := bank[key]; !ok {
		return map[string]string{"error": "题目不存在"}
	}
	delete(bank, key)
	if err := saveBank(bank); err != nil {
		return map[string]string{"error": err.Error()}
	}
	return map[string]string{"ok": "true", "message": "已删除，剩余 " + strconv.Itoa(len(bank)) + " 题"}
}
