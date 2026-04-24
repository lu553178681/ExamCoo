// ── 状态 ──
let allModels = [];
let selectedModelIdx = -1;
let bankEditRows = [];
let bankEditFiltered = [];
let selectedEditRow = -1;
let bankViewRows = [];

// ── 初始化 ──
window.addEventListener('DOMContentLoaded', () => {
    loadConfig();
    refreshBankStats();
    setupEvents();
});

function setupEvents() {
    window.runtime.EventsOn('log', (data) => {
        appendLog(data.text, data.level);
    });
    window.runtime.EventsOn('task-state', (data) => {
        document.getElementById('btn-start').disabled = data.running;
        document.getElementById('btn-stop').disabled = !data.running;
        document.getElementById('status-text').textContent = data.running ? '任务执行中...' : '就绪';
    });
    window.runtime.EventsOn('bank-stats', (data) => {
        document.getElementById('bank-stats').textContent = `题库: ${data.total} 题（满分校验 ${data.verified}）`;
    });
    window.runtime.EventsOn('api-test-result', (data) => {
        const el = document.getElementById('status-text');
        el.textContent = data.success ? `连通成功 (${data.latency}ms)` : `测试失败: ${data.error}`;
        setTimeout(() => { if (el.textContent.includes('成功') || el.textContent.includes('失败')) el.textContent = '就绪'; }, 5000);
    });
    window.runtime.EventsOn('models-fetched', (data) => {
        if (data.error) {
            document.getElementById('model-count').textContent = `拉取失败: ${data.error}`;
            return;
        }
        allModels = data.models || [];
        document.getElementById('model-count').textContent = `共 ${allModels.length} 个模型`;
        renderModelList(allModels);
    });
}

// ── 配置 ──
async function loadConfig() {
    const cfg = await window.go.main.App.GetConfig();
    document.getElementById('user-name').value = cfg.name || '';
    document.getElementById('user-eid').value = cfg.employee_id || '';
    document.getElementById('user-dept').value = cfg.department || '';
    document.getElementById('base-url').value = cfg.base_url || '';
    document.getElementById('proxy-url').value = cfg.proxy_url || '';
    document.getElementById('api-key').value = cfg.api_key || '';
    document.getElementById('model-name').value = cfg.model || '';
    document.getElementById('vote-rounds').value = cfg.vote_rounds || 3;
    document.getElementById('loop-count').value = cfg.loop_count || 1;
    document.getElementById('request-delay').value = cfg.request_delay || 1;
}

function collectConfig() {
    return {
        name: document.getElementById('user-name').value.trim(),
        employee_id: document.getElementById('user-eid').value.trim(),
        department: document.getElementById('user-dept').value.trim(),
        base_url: document.getElementById('base-url').value.trim().replace(/\/+$/, ''),
        proxy_url: document.getElementById('proxy-url').value.trim(),
        api_key: document.getElementById('api-key').value.trim(),
        model: document.getElementById('model-name').value.trim(),
        vote_rounds: parseInt(document.getElementById('vote-rounds').value) || 3,
        loop_count: parseInt(document.getElementById('loop-count').value) || 1,
        request_delay: parseFloat(document.getElementById('request-delay').value) || 1,
        target_score: 100,
    };
}

async function saveConfig() {
    const cfg = collectConfig();
    const err = await window.go.main.App.SaveConfigFromUI(cfg);
    const el = document.getElementById('status-text');
    if (err) {
        el.textContent = `保存失败: ${err}`;
    } else {
        el.textContent = '配置已保存';
    }
    setTimeout(() => { el.textContent = '就绪'; }, 3000);
}

// ── API 测试 ──
function testAPI() {
    const cfg = collectConfig();
    if (!cfg.base_url) { setStatus('请先填写 Base URL'); return; }
    if (!cfg.model) { setStatus('请先填写模型名称'); return; }
    appendLog(`[${ts()}] 测试 API 连通性...`, 'INFO');
    window.go.main.App.TestAPI(cfg.base_url, cfg.api_key, cfg.model, cfg.proxy_url);
}

// ── 模型选择 ──
function openModelPicker() {
    allModels = window.go.main.App.GetCachedModels() || [];
    selectedModelIdx = -1;
    document.getElementById('model-search').value = '';
    if (allModels.length > 0) {
        document.getElementById('model-count').textContent = `共 ${allModels.length} 个模型`;
        renderModelList(allModels);
    } else {
        document.getElementById('model-count').textContent = '正在加载...';
        renderModelList([]);
        fetchModels();
    }
    showModal('modal-model');
}

function fetchModels() {
    const cfg = collectConfig();
    if (!cfg.base_url) { setStatus('请先填写 Base URL'); return; }
    document.getElementById('model-count').textContent = '拉取中，请稍候...';
    window.go.main.App.FetchModelsList(cfg.base_url, cfg.api_key, cfg.proxy_url);
}

function filterModels() {
    const kw = document.getElementById('model-search').value.toLowerCase().trim();
    const filtered = kw ? allModels.filter(m => m.toLowerCase().includes(kw)) : allModels;
    document.getElementById('model-count').textContent = 
        kw ? `筛选 ${filtered.length} / ${allModels.length} 个` : `共 ${allModels.length} 个模型`;
    renderModelList(filtered);
}

function renderModelList(models) {
    const container = document.getElementById('model-list');
    container.innerHTML = '';
    models.forEach((m, i) => {
        const div = document.createElement('div');
        div.className = `model-item ${i === selectedModelIdx ? 'selected' : ''}`;
        div.textContent = m;
        div.onclick = () => {
            selectedModelIdx = i;
            container.querySelectorAll('.model-item').forEach(el => el.classList.remove('selected'));
            div.classList.add('selected');
        };
        container.appendChild(div);
    });
}

function useSelectedModel() {
    if (selectedModelIdx < 0 || selectedModelIdx >= allModels.length) {
        setStatus('请先选择一个模型');
        return;
    }
    document.getElementById('model-name').value = allModels[selectedModelIdx];
    closeModal('modal-model');
}

// ── 任务执行 ──
async function startTask() {
    const url = document.getElementById('exam-url').value.trim();
    const cfg = collectConfig();
    const mode = document.querySelector('input[name="mode"]:checked').value;
    const result = await window.go.main.App.StartTask(url, cfg, mode);
    if (result.error) {
        setStatus(result.error);
    }
}

function stopTask() {
    window.go.main.App.StopTask();
}

// ── 题库统计 ──
async function refreshBankStats() {
    const stats = await window.go.main.App.GetBankStats();
    document.getElementById('bank-stats').textContent = `题库: ${stats.total} 题（满分校验 ${stats.verified}）`;
}

// ── 查看题库 ──
async function openBankViewer() {
    bankViewRows = await window.go.main.App.GetBankRows();
    const stats = await window.go.main.App.GetBankStats();
    document.getElementById('bank-view-title').textContent = `题库  共 ${stats.total} 题  满分校验 ${stats.verified} 题`;
    document.getElementById('view-filter-type').value = '';
    document.getElementById('view-filter-verify').value = '';
    document.getElementById('view-filter-search').value = '';
    applyViewerFilter();
    showModal('modal-bank-view');
}

function applyViewerFilter() {
    const typeF = document.getElementById('view-filter-type').value;
    const verifyF = document.getElementById('view-filter-verify').value;
    const kw = document.getElementById('view-filter-search').value.toLowerCase().trim();

    const filtered = bankViewRows.filter(r => {
        if (typeF && r.QType !== typeF) return false;
        if (verifyF === 'yes' && !r.Verified) return false;
        if (verifyF === 'no' && r.Verified) return false;
        if (kw && !r.Text.toLowerCase().includes(kw)) return false;
        return true;
    });

    document.getElementById('view-filter-count').textContent = `${filtered.length} / ${bankViewRows.length} 题`;

    const tbody = document.getElementById('bank-view-tbody');
    tbody.innerHTML = filtered.map((r, i) => `
        <tr>
            <td>${i + 1}</td>
            <td>${esc(r.Answer)}</td>
            <td>${typeLabel(r.QType)}</td>
            <td>${r.Verified ? '<span style="color:#10b981;font-weight:bold;">满分</span>' : '—'}</td>
            <td class="col-stretch" title="${esc(r.Text)}">${esc(r.Text)}</td>
        </tr>
    `).join('');
}

// ── 编辑题库 ──
async function openBankEditor() {
    bankEditRows = await window.go.main.App.GetBankRows();
    selectedEditRow = -1;
    document.getElementById('filter-type').value = '';
    document.getElementById('filter-verify').value = '';
    document.getElementById('filter-search').value = '';
    document.getElementById('edit-panel').style.display = 'none';
    applyEditorFilter();
    showModal('modal-bank-edit');
}

function applyEditorFilter() {
    const typeF = document.getElementById('filter-type').value;
    const verifyF = document.getElementById('filter-verify').value;
    const kw = document.getElementById('filter-search').value.toLowerCase().trim();

    bankEditFiltered = bankEditRows.filter(r => {
        if (typeF && r.QType !== typeF) return false;
        if (verifyF === 'yes' && !r.Verified) return false;
        if (verifyF === 'no' && r.Verified) return false;
        if (kw && !r.Text.toLowerCase().includes(kw)) return false;
        return true;
    });

    document.getElementById('filter-count').textContent = `${bankEditFiltered.length} / ${bankEditRows.length} 题`;

    const tbody = document.getElementById('bank-edit-tbody');
    tbody.innerHTML = '';
    
    bankEditFiltered.forEach((r, i) => {
        const tr = document.createElement('tr');
        tr.dataset.idx = i;
        if (i === selectedEditRow) tr.classList.add('selected');
        tr.innerHTML = `
            <td>${i + 1}</td>
            <td style="font-weight:600; color:var(--primary);">${esc(r.Answer)}</td>
            <td>${typeLabel(r.QType)}</td>
            <td style="color:#10b981; font-weight:bold; font-size:14px;">${r.Verified ? '✓' : ''}</td>
            <td class="col-stretch" title="${esc(r.Text)}">${esc(r.Text)}</td>
        `;
        tr.onclick = () => selectEditRow(i);
        tbody.appendChild(tr);
    });
}

function selectEditRow(idx) {
    selectedEditRow = idx;
    const tbody = document.getElementById('bank-edit-tbody');
    tbody.querySelectorAll('tr').forEach((tr, i) => {
        tr.classList.toggle('selected', i === idx);
    });

    const r = bankEditFiltered[idx];
    if (!r) return;

    const panel = document.getElementById('edit-panel');
    panel.style.display = 'block';

    const label = typeLabel(r.QType);
    const text = r.Text.length > 120 ? r.Text.substring(0, 120) + '...' : r.Text;
    document.getElementById('edit-question').textContent = `[${label}]  ${esc(text)}`;

    // 选项渲染
    const optDiv = document.getElementById('edit-options');
    optDiv.innerHTML = '';
    if (r.QType !== 's3' && r.OptionsMap) {
        const keys = Object.keys(r.OptionsMap).sort();
        const inputType = r.QType === 's1' ? 'radio' : 'checkbox';
        const inputName = r.QType === 's1' ? 'opt-radio' : '';
        
        keys.forEach(k => {
            const div = document.createElement('div');
            div.className = 'opt-item';
            const isChecked = (r.Answer && r.Answer.toUpperCase().includes(k)) ? 'checked' : '';
            
            div.innerHTML = `
                <label style="display:flex; align-items:center; gap:6px; cursor:pointer;">
                    <input type="${inputType}" ${inputName ? `name="${inputName}"` : ''} value="${k}" ${isChecked}>
                    <span><strong>${k}.</strong> ${esc(r.OptionsMap[k])}</span>
                </label>
            `;
            div.querySelector('input').addEventListener('change', syncAnswerFromOpts);
            optDiv.appendChild(div);
        });
    }

    document.getElementById('edit-answer').value = r.Answer || '';
    document.getElementById('edit-verified').checked = r.Verified;
    document.getElementById('edit-status').textContent = '';
    document.getElementById('batch-status').textContent = `正在编辑：第 ${idx + 1} 题`;
}

function syncAnswerFromOpts() {
    const r = bankEditFiltered[selectedEditRow];
    if (!r) return;
    const optDiv = document.getElementById('edit-options');
    const inputs = optDiv.querySelectorAll('input');
    let ans = '';
    inputs.forEach(inp => {
        if (inp.checked) ans += inp.value;
    });
    document.getElementById('edit-answer').value = ans;
}

async function saveCurrentRow() {
    if (selectedEditRow < 0 || selectedEditRow >= bankEditFiltered.length) return;
    const r = bankEditFiltered[selectedEditRow];
    const answer = document.getElementById('edit-answer').value.trim();
    const verified = document.getElementById('edit-verified').checked;
    if (!answer) { setStatus('答案不能为空'); return; }

    const result = await window.go.main.App.SaveBankEntry(r.Key, answer, verified);
    if (result.error) {
        setStatus(result.error);
        return;
    }

    // 更新本地数据
    r.Answer = answer;
    r.Verified = verified;
    // 同步到 bankEditRows
    const orig = bankEditRows.find(x => x.Key === r.Key);
    if (orig) { orig.Answer = answer; orig.Verified = verified; }

    applyEditorFilter();
    document.getElementById('edit-status').textContent = `已保存 ✔️ 答案: ${answer}  状态: ${verified ? '已校验' : '未校验'}`;
    
    // 清除状态提示(3秒后)
    setTimeout(() => {
        const statusEl = document.getElementById('edit-status');
        if(statusEl.textContent.includes('已保存')) statusEl.textContent = '';
    }, 3000);
}

// ── 确认弹窗 ──
let _confirmCallback = null;

function showConfirm(msg, onConfirm) {
    document.getElementById('confirm-msg').textContent = msg;
    _confirmCallback = onConfirm;
    showModal('modal-confirm');
}

function closeConfirm(ok) {
    closeModal('modal-confirm');
    if (ok && _confirmCallback) {
        const fn = _confirmCallback;
        _confirmCallback = null;
        fn();
    }
    _confirmCallback = null;
}

async function batchVerifyAll() {
    showConfirm('将当前筛选出的/全部题目标记为已校验？', async () => {
        const result = await window.go.main.App.BatchVerifyAll();
        if (result.error) { setStatus(result.error); return; }
        bankEditRows.forEach(r => r.Verified = true);
        applyEditorFilter();
        document.getElementById('batch-status').textContent = result.message;
    });
}

async function batchUnverifyAll() {
    showConfirm('清除全部题目的校验状态？', async () => {
        const result = await window.go.main.App.BatchUnverifyAll();
        if (result.error) { setStatus(result.error); return; }
        bankEditRows.forEach(r => r.Verified = false);
        applyEditorFilter();
        document.getElementById('batch-status').textContent = result.message;
    });
}

async function deleteSelectedRow() {
    if (selectedEditRow < 0 || selectedEditRow >= bankEditFiltered.length) {
        setStatus('请先选择一道题目');
        return;
    }
    const r = bankEditFiltered[selectedEditRow];
    showConfirm('确定删除「' + r.Text.substring(0, 20) + '...」？此操作不可恢复。', async () => {
        const result = await window.go.main.App.DeleteBankEntry(r.Key);
        if (result.error) { setStatus(result.error); return; }
        bankEditRows = bankEditRows.filter(x => x.Key !== r.Key);
        selectedEditRow = -1;
        document.getElementById('edit-panel').style.display = 'none';
        applyEditorFilter();
        document.getElementById('batch-status').textContent = result.message;
    });
}

// ── 日志 ──
function appendLog(text, level) {
    const view = document.getElementById('log-view');
    const div = document.createElement('div');
    div.className = `log-entry log-${level || 'INFO'}`;
    div.textContent = text;
    view.appendChild(div);
    view.scrollTop = view.scrollHeight;
}

function clearLog() {
    document.getElementById('log-view').innerHTML = '';
}

// ── 工具 ──
function setStatus(msg, duration) {
    const el = document.getElementById('status-text');
    el.textContent = msg;
    setTimeout(() => { if (el.textContent === msg) el.textContent = '就绪'; }, duration || 3000);
}
function ts() {
    const d = new Date();
    return `${pad(d.getHours())}:${pad(d.getMinutes())}:${pad(d.getSeconds())}`;
}
function pad(n) { return n < 10 ? `0${n}` : `${n}`; }

function typeLabel(qt) {
    return { s1: '单选', s2: '多选', s3: '判断' }[qt] || '未知';
}

function esc(s) {
    if (!s) return '';
    // 替换爬虫抓取到的 &nbsp; 为真正的空格，解决显示脏数据
    let cleanText = s.replace(/&nbsp;/g, ' ');
    const d = document.createElement('div');
    d.textContent = cleanText;
    return d.innerHTML;
}

function showModal(id) { document.getElementById(id).style.display = 'flex'; }
function closeModal(id) { document.getElementById(id).style.display = 'none'; }