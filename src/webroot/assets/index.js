(function () {
    let It = null, rr = 0;
    const ii = "/data/adb/agh";
    const settingsPath = ii + "/settings.conf";
    const binLogPath = ii + "/bin.log";
    const historyLogPath = ii + "/history.log";
    const scriptTool = ii + "/scripts/tool.sh";
    const scriptDebug = ii + "/scripts/debug.sh";
    const scriptFilters = ii + "/scripts/filters.sh";
    const tmpDir = ii + "/tmp";
    const debugLogPath = ii + "/debug.log";
    const yamlPath = ii + "/bin/AdGuardHome.yaml";

    if (typeof ksu < "u" && typeof ksu.exec == "function") { It = ksu; }
    else if (typeof ap < "u" && typeof ap.exec == "function") { It = ap; }

    function exec(cmd) {
        return new Promise((resolve) => {
            if (!It) { resolve({ e: -1, s: "", r: "" }); return; }
            const cb = "_mc" + rr++;
            window[cb] = (code, out, err) => {
                delete window[cb];
                resolve({
                    e: code || 0,
                    s: (out || "").replace(/\r/g, ""),
                    r: (err || "").replace(/\r/g, "")
                });
            };
            It.exec(cmd, "{}", cb);
        });
    }

    const $ = id => document.getElementById(id);
    const t = (key, vars) => {
        let s = (window.i18n && window.i18n.t(key)) || key;
        if (vars) {
            Object.keys(vars).forEach((k) => {
                s = s.split("{" + k + "}").join(vars[k]);
            });
        }
        return s;
    };

    let currentStatus = "checking";
    let actionBusy = false;
    let refreshBusy = false;
    let bcryptLoading = null;
    let currentTab = "settings";

    const elements = {
        statusText: $('status-text'),
        statusContainer: $('status-container'),
        pidBadge: $('pid-badge'),
        toggle: $('btn-toggle'),
        actionOutput: $('action-output'),
        logContent: $('log-content'),
        linkPanel: $('btn-link-panel'),
        pageTitle: $('page-title'),
        fields: {
            enable_iptables: $('conf-enable_iptables'),
            redir_port: $('conf-redir_port'),
            adg_user: $('conf-adg_user'),
            adg_group: $('conf-adg_group'),
            ignore_uid_list: $('conf-ignore_uid_list')
        }
    };

    function showToast(msg) {
        const el = document.createElement('div');
        el.className = 'toast';
        el.textContent = msg;
        $('toast-container').appendChild(el);
        setTimeout(() => el.remove(), 3000);
    }

    function escapeHtml(value) {
        return String(value).replace(/[&<>"']/g, (ch) => ({
            "&": "&amp;",
            "<": "&lt;",
            ">": "&gt;",
            '"': "&quot;",
            "'": "&#39;"
        })[ch]);
    }

    function setToggleState(isRunning) {
        const b = elements.toggle;
        b.classList.toggle('btn-filled', !isRunning);
        b.classList.toggle('btn-secondary', isRunning);
        b.textContent = t(isRunning ? 'button.stop' : 'button.start');
        b.disabled = actionBusy;
    }

    function showActionOutput(text) {
        const box = elements.actionOutput;
        box.classList.remove('hidden');
        box.textContent = text;
        box.scrollTop = box.scrollHeight;
    }

    async function refresh() {
        if (refreshBusy || actionBusy) return;
        refreshBusy = true;
        try {
            const marker = "::SPLIT::";
            let parts;

            if (!window._loaded) {
                const cmd = `
                    ${scriptTool} status 2>/dev/null || true; echo "${marker}";
                    cat ${settingsPath} 2>/dev/null; echo "${marker}";
                    grep -m1 "address:" ${yamlPath} | sed 's/.*address: *//'
                `;
                parts = (await exec(cmd)).s.split(marker).map(p => p.trim());
            } else {
                // 配置和后台地址只在首次加载时读取，后续轮询只看运行状态
                const res = await exec(`${scriptTool} status 2>/dev/null || true`);
                parts = [res.s.trim()];
            }

            const pid = parts[0];
            const isRunning = pid && /^\d+$/.test(pid);
            document.body.className = isRunning ? 'running' : 'stopped';
            currentStatus = isRunning ? "running" : "stopped";
            elements.statusText.textContent = t(`status.${currentStatus}`);
            if (isRunning) {
                elements.pidBadge.textContent = "PID: " + pid;
                elements.pidBadge.classList.remove('hidden');
            } else {
                elements.pidBadge.classList.add('hidden');
            }

            if (!window._loaded) {
                const conf = {};
                parts[1].split('\n').forEach(l => {
                    const i = l.indexOf('=');
                    if (i <= 0) return;
                    let v = l.slice(i + 1).trim();
                    if (/^".*"$/.test(v) || /^'.*'$/.test(v)) v = v.slice(1, -1);
                    conf[l.slice(0, i).trim()] = v;
                });
                for (let k in elements.fields) {
                    const el = elements.fields[k];
                    if (el.type === 'checkbox') el.checked = conf[k] === 'true';
                    else el.value = conf[k] || "";
                }
                window._webAddr = parts[2] || "127.0.0.1:3000";
                window._loaded = true;
            }

            setToggleState(isRunning);
        } finally {
            refreshBusy = false;
        }
    }

    async function runAction(action) {
        if (actionBusy) return;
        actionBusy = true;

        const label = t(action === 'start' ? 'button.starting' : 'button.stopping');
        const header = `$ tool.sh ${action}`;
        elements.toggle.disabled = true;
        elements.toggle.textContent = label;
        elements.statusText.textContent = label;
        showActionOutput(header + "\n");

        try {
            const res = await exec(`${scriptTool} ${action}`);
            let out = (res.s + res.r).trim();
            if (!out) out = t('action.no_output');
            if (res.e !== 0) {
                out = `[${t('action.exit_code')} ${res.e}]\n` + out;
                showToast(t('action.failed'));
            }
            showActionOutput(header + "\n" + out);
        } finally {
            actionBusy = false;
            await refresh();
            setToggleState(currentStatus === 'running');
        }
    }

    elements.toggle.onclick = () => {
        runAction(currentStatus === 'running' ? 'stop' : 'start');
    };

    $('btn-save').onclick = async () => {
        let cmd = "";
        for (let k in elements.fields) {
            const el = elements.fields[k];
            let v = el.type === 'checkbox' ? el.checked : el.value;
            // 去掉会破坏 sed 脚本的字符，避免配置写入失败
            v = String(v).replace(/[|&'\\]/g, '');
            if (k === 'ignore_uid_list') {
                // 支持逗号/分号分隔；只保留 UID / 用户名与空格，并加引号以兼容 settings.conf 的 shell 语法
                v = v.replace(/[,，;；]/g, ' ');
                v = '"' + v.replace(/[^A-Za-z0-9_\-\s]/g, '').trim().replace(/\s+/g, ' ') + '"';
            }
            cmd += `sed -i 's|^${k}=.*|${k}=${v}|' ${settingsPath}; `;
            cmd += `grep -q '^${k}=' ${settingsPath} || echo '${k}=${v}' >> ${settingsPath}; `;
        }
        await exec(cmd);
        showToast(t("toast.saved"));
    };

    elements.linkPanel.onclick = () => {
        let addr = window._webAddr || "127.0.0.1:3000";
        if (addr.startsWith(":")) addr = "127.0.0.1" + addr;
        if (addr.startsWith("0.0.0.0")) addr = addr.replace("0.0.0.0", "127.0.0.1");
        window.open(`http://${addr}`, '_blank');
    };

    // ==================== 订阅源管理 ====================

    const subsState = {
        block: [],
        allow: [],
        section: "block",
        dirty: false,
        loaded: false,
        busy: false
    };
    let editingIndex = -1;
    let pendingConfirm = null;

    const TRASH_SVG = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 7h12M9 7V5h6v2M8 7l1 13h6l1-13" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"/></svg>';

    function subsItems() {
        return subsState[subsState.section];
    }

    function markDirty() {
        subsState.dirty = true;
        updateHint();
    }

    function updateHint() {
        const hint = $('subs-hint');
        if (!hint) return;
        hint.textContent = subsState.dirty ? t('subs.unsaved') : '';
    }

    function parseSubs(text) {
        const out = { block: [], allow: [] };
        (text || '').split('\n').forEach((line) => {
            if (!line.trim()) return;
            const p = line.split('\t');
            if (p.length < 5) return;
            const section = p[0] === 'allow' ? 'allow' : 'block';
            out[section].push({
                enabled: p[1] === '1',
                name: p[2] || '',
                url: p[3] || '',
                id: parseInt(p[4], 10) || 0
            });
        });
        return out;
    }

    async function loadSubs() {
        const res = await exec(`'${scriptFilters}' read 2>/dev/null`);
        if (res.e !== 0) {
            showToast(t('subs.read_fail'));
        }
        const parsed = parseSubs(res.s);
        subsState.block = parsed.block;
        subsState.allow = parsed.allow;
        subsState.loaded = true;
        subsState.dirty = false;
        renderSubs();
    }

    function renderSubs() {
        const list = subsItems();
        const box = $('subs-list');
        box.textContent = '';
        $('subs-empty').classList.toggle('hidden', list.length > 0);

        list.forEach((item, idx) => {
            const row = document.createElement('div');
            row.className = 'sub-row' + (item.enabled ? '' : ' disabled');

            const main = document.createElement('button');
            main.type = 'button';
            main.className = 'sub-main';
            const nm = document.createElement('span');
            nm.className = 'sub-name';
            nm.textContent = item.name || item.url;
            const u = document.createElement('span');
            u.className = 'sub-url';
            u.textContent = item.url;
            main.append(nm, u);
            main.onclick = () => openSubDialog(idx);

            const sw = document.createElement('label');
            sw.className = 'switch';
            const cb = document.createElement('input');
            cb.type = 'checkbox';
            cb.checked = item.enabled;
            cb.setAttribute('aria-label', t('subs.toggle'));
            cb.onchange = () => {
                item.enabled = cb.checked;
                markDirty();
                renderSubs();
            };
            const track = document.createElement('span');
            track.className = 'switch-track';
            sw.append(cb, track);

            const del = document.createElement('button');
            del.type = 'button';
            del.className = 'icon-btn danger';
            del.setAttribute('aria-label', t('subs.delete'));
            del.innerHTML = TRASH_SVG;
            del.onclick = () => askDelete(idx);

            row.append(main, sw, del);
            box.appendChild(row);
        });

        updateHint();
    }

    function closeSheets() {
        document.querySelectorAll('.sheet').forEach((el) => el.classList.add('hidden'));
        $('scrim').classList.add('hidden');
    }

    function openSheet(id) {
        closeSheets();
        $(id).classList.remove('hidden');
        $('scrim').classList.remove('hidden');
    }

    function openSubDialog(index, name, url) {
        editingIndex = typeof index === 'number' ? index : -1;
        const item = editingIndex >= 0 ? subsItems()[editingIndex] : null;
        $('sub-dialog-title').textContent = t(item ? 'subs.edit_title' : 'subs.add_title');
        $('sub-name').value = item ? item.name : (name || '');
        $('sub-url').value = item ? item.url : (url || '');
        openSheet('sub-dialog');
        setTimeout(() => $('sub-name').focus(), 60);
    }

    function validUrl(value) {
        return /^https?:\/\/\S+$/i.test(value);
    }

    function saveSub() {
        const name = $('sub-name').value.trim();
        const url = $('sub-url').value.trim();
        if (!name) { showToast(t('subs.need_name')); return; }
        if (!url) { showToast(t('subs.need_url')); return; }
        if (!validUrl(url)) { showToast(t('subs.bad_url')); return; }

        const duplicate = subsItems().some((it, i) => i !== editingIndex && it.url === url);
        if (duplicate) { showToast(t('subs.dup')); return; }

        if (editingIndex >= 0) {
            const item = subsItems()[editingIndex];
            item.name = name;
            item.url = url;
            showToast(t('subs.saved'));
        } else {
            subsItems().push({ enabled: true, name: name, url: url, id: nextId() });
            showToast(t('subs.added'));
        }
        markDirty();
        renderSubs();
        closeSheets();
    }

    function nextId() {
        let max = 0;
        subsState.block.concat(subsState.allow).forEach((it) => {
            if (it.id > max) max = it.id;
        });
        if (!max) max = 1000;
        return max + 1;
    }

    function askDelete(index) {
        const item = subsItems()[index];
        pendingConfirm = () => {
            subsItems().splice(index, 1);
            markDirty();
            renderSubs();
            showToast(t('subs.deleted'));
        };
        $('confirm-title').textContent = t('subs.delete_title');
        $('confirm-msg').textContent = t('subs.delete_msg', { name: item.name || item.url });
        $('confirm-ok').textContent = t('common.delete');
        openSheet('confirm-dialog');
    }

    function openPresets() {
        const items = (window.AGH_PRESETS && window.AGH_PRESETS[subsState.section]) || [];
        const box = $('preset-list');
        box.textContent = '';
        const lang = (window.i18n && window.i18n.lang) || 'en';

        items.forEach((p) => {
            const b = document.createElement('button');
            b.type = 'button';
            b.className = 'preset-item';
            const n = document.createElement('span');
            n.className = 'preset-name';
            n.textContent = p.name;
            const note = document.createElement('span');
            note.className = 'preset-note';
            note.textContent = (p.note && (p.note[lang] || p.note.en)) || p.url;
            b.append(n, note);
            // Fill the form only: nothing is added until the user taps Save.
            b.onclick = () => {
                closeSheets();
                openSubDialog(-1, p.name, p.url);
            };
            box.appendChild(b);
        });
        openSheet('preset-sheet');
    }

    function yamlQuote(value) {
        return '"' + String(value).replace(/\\/g, '\\\\').replace(/"/g, '\\"') + '"';
    }

    function buildFragment(section) {
        const key = section === 'block' ? 'filters' : 'whitelist_filters';
        const list = subsState[section];
        if (!list.length) return key + ': []\n';

        let out = key + ':\n';
        list.forEach((item) => {
            out += '  - enabled: ' + (item.enabled ? 'true' : 'false') + '\n';
            out += '    url: ' + yamlQuote(item.url) + '\n';
            out += '    name: ' + yamlQuote(item.name) + '\n';
            out += '    id: ' + (item.id || nextId()) + '\n';
        });
        return out;
    }

    // Single-quote the YAML fragment for sh: the only special character left
    // after this escape is the single quote itself.
    function shellQuote(text) {
        return "'" + String(text).replace(/'/g, "'\\''") + "'";
    }

    async function applySubs() {
        if (subsState.busy) return;
        subsState.busy = true;

        const btn = $('btn-subs-apply');
        const hint = $('subs-hint');
        btn.disabled = true;
        const original = btn.textContent;
        btn.textContent = t('subs.applying');
        hint.textContent = t('subs.applying');

        const cmd = `mkdir -p '${tmpDir}' && ` +
            `printf '%s' ${shellQuote(buildFragment('block'))} > '${tmpDir}/filters.frag' && ` +
            `printf '%s' ${shellQuote(buildFragment('allow'))} > '${tmpDir}/whitelist.frag' && ` +
            `${scriptFilters} apply 2>&1`;

        try {
            const res = await exec(cmd);
            let out = (res.s + res.r).trim();
            if (!out) out = t('action.no_output');
            showActionOutput(`$ filters.sh apply\n` + out);

            const ok = res.e === 0;
            await refresh();
            await loadSubs();
            // loadSubs() re-renders and clears the hint, so set the result after it.
            hint.textContent = ok ? t('subs.apply_ok') : t('subs.apply_fail');
            showToast(hint.textContent);
        } finally {
            subsState.busy = false;
            btn.disabled = false;
            btn.textContent = original;
        }
    }

    document.querySelectorAll('[data-subs]').forEach((b) => {
        b.onclick = () => {
            subsState.section = b.dataset.subs;
            document.querySelectorAll('[data-subs]').forEach((el) => el.classList.remove('active'));
            document.querySelectorAll(`[data-subs="${subsState.section}"]`).forEach((el) => el.classList.add('active'));
            renderSubs();
        };
    });

    $('btn-subs-add').onclick = () => openSubDialog(-1);
    $('btn-subs-presets').onclick = openPresets;
    $('btn-subs-apply').onclick = applySubs;
    $('sub-cancel').onclick = closeSheets;
    $('sub-save').onclick = saveSub;
    $('preset-close').onclick = closeSheets;
    $('scrim').onclick = closeSheets;
    $('confirm-cancel').onclick = () => { pendingConfirm = null; closeSheets(); };
    $('confirm-ok').onclick = () => {
        const fn = pendingConfirm;
        pendingConfirm = null;
        closeSheets();
        if (fn) fn();
    };

    // ==================== bcrypt ====================

    // bcrypt.js 只在“密码计算”页用到，首次进入该页时再按需加载
    function ensureBcrypt() {
        if (window.bcrypt) return Promise.resolve(true);
        if (bcryptLoading) return bcryptLoading;

        bcryptLoading = new Promise((resolve) => {
            const s = document.createElement('script');
            s.src = './assets/bcrypt.js';
            s.onload = () => resolve(!!window.bcrypt);
            s.onerror = () => {
                bcryptLoading = null;
                resolve(false);
            };
            document.head.appendChild(s);
        });
        return bcryptLoading;
    }

    document.querySelectorAll('[data-tab]').forEach(b => {
        b.onclick = () => {
            const tab = b.dataset.tab;
            currentTab = tab;

            document.querySelectorAll('.nav-item').forEach(el => el.classList.remove('active'));
            document.querySelectorAll(`[data-tab="${tab}"]`).forEach(el => el.classList.add('active'));
            document.querySelectorAll('.tab-content').forEach(el => el.classList.remove('active'));
            $('tab-' + tab).classList.add('active');

            elements.pageTitle.textContent = t('tab.' + tab);

            if (tab === 'logs') loadLog();
            if (tab === 'subs') {
                if (!subsState.loaded) loadSubs();
                else renderSubs();
            }
            if (tab === 'password') {
                ensureBcrypt();
                loadYamlUser();
            }
        };
    });

    let logType = 'bin';
    async function loadLog() {
        elements.logContent.textContent = t("toast.loading");
        const path = logType === 'bin' ? binLogPath : historyLogPath;
        const res = await exec(`tail -n 100 ${path}`);
        if (!res.s) {
            elements.logContent.textContent = t("toast.no_logs");
            return;
        }

        const lines = res.s.split('\n').map(line => {
            if (!line.trim()) return "";
            // Escape log text first; the highlight spans below are ours.
            line = escapeHtml(line);
            line = line.replace(/^(\d{4}[-/]\d{2}[-/]\d{2}\s\d{2}:\d{2}:\d{2}(\.\d+)?)/, '<span style="color:#888">$1</span>');
            line = line.replace(/\[(info|INFO|debug|DEBUG)\]/, '[<span style="color:#4CAF50">$1</span>]');
            line = line.replace(/\[(warn|WARN|warning|WARNING)\]/, '[<span style="color:#FFC107">$1</span>]');
            line = line.replace(/\[(error|ERROR|fatal|FATAL)\]/, '[<span style="color:#F44336">$1</span>]');
            line = line.replace(/(🟢|🔴|🧹|LOG)/g, '<span style="filter:drop-shadow(0 0 2px rgba(255,255,255,0.3))">$1</span>');
            return `<div>${line}</div>`;
        });

        elements.logContent.innerHTML = lines.join('');
        elements.logContent.scrollTop = elements.logContent.scrollHeight;
    }

    document.querySelectorAll('[data-log]').forEach(b => {
        b.onclick = () => {
            document.querySelectorAll('[data-log]').forEach(el => el.classList.remove('active'));
            b.classList.add('active');
            logType = b.dataset.log;
            loadLog();
        };
    });

    $('btn-refresh-log').onclick = loadLog;

    $('btn-debug').onclick = async () => {
        showToast(t("toast.generating"));
        await exec(`${scriptDebug}`);
        showToast(`${t("toast.generated")} ${debugLogPath}`);
    };

    $('btn-open-debug').onclick = async () => {
        await exec(`am start -a android.intent.action.VIEW -d "file://${debugLogPath}" -t "text/plain" || am start -a android.intent.action.VIEW -d "content://com.android.externalstorage.documents/document/primary%3A${debugLogPath.replace(/^\/data\/adb\//, 'adb/')}" -t "text/plain"`);
        showToast(t("toast.opening_file"));
    };

    // ==================== 密码计算 (AdGuardHome.yaml · bcrypt) ====================

    const pwEl = {
        user: $('pw-user'),
        plain: $('pw-plain'),
        confirm: $('pw-confirm'),
        cost: $('pw-cost'),
        result: $('pw-result'),
        status: $('pw-status'),
        generate: $('btn-pw-generate'),
        clear: $('btn-pw-clear'),
        copy: $('btn-pw-copy'),
        apply: $('btn-pw-apply')
    };

    // bcrypt 哈希形如 $2b$12$<22 字符盐><31 字符摘要>
    const HASH_RE = /^\$2[abxy]\$[0-9]{2}\$[.\/A-Za-z0-9]{53}$/;
    let pwBusy = false;
    let pwApplyArmed = 0;

    function setPwStatus(msg) {
        pwEl.status.textContent = msg || '';
    }

    async function readYamlLines() {
        const res = await exec(`cat ${yamlPath}`);
        if (!res.s) return null;
        return res.s.split('\n');
    }

    /** users 段的行号范围（左闭右开，不含 users: 自身与下一段的起始行） */
    function usersRange(lines) {
        let start = -1;
        for (let i = 0; i < lines.length; i++) {
            if (/^users:[ \t]*$/.test(lines[i])) { start = i + 1; break; }
        }
        if (start < 0) return null;

        let end = lines.length;
        for (let i = start; i < lines.length; i++) {
            if (/^[^\s#]/.test(lines[i])) { end = i; break; }
        }
        return { start: start, end: end };
    }

    /**
     * 列出 users 段中的所有用户
     * nameLine / pwLine 为 1 基行号；pwLine 为 -1 表示该条目没有 password 行
     */
    function listUsers(lines) {
        const range = usersRange(lines);
        if (!range) return [];

        const users = [];
        let entry = -1;
        for (let i = range.start; i <= range.end; i++) {
            const isEntry = i < range.end && /^\s*-\s*name:/.test(lines[i]);
            if (!isEntry && i !== range.end) continue;

            if (entry >= 0) {
                const m = /^\s*-\s*name:\s*(.+?)\s*$/.exec(lines[entry]);
                if (m) {
                    let pwLine = -1;
                    for (let j = entry + 1; j < i; j++) {
                        if (/^\s*password:/.test(lines[j])) { pwLine = j + 1; break; }
                    }
                    users.push({
                        name: m[1].replace(/^["']|["']$/g, ''),
                        nameLine: entry + 1,
                        pwLine: pwLine
                    });
                }
            }
            entry = i;
        }
        return users;
    }

    /** 切入密码页时，用配置文件里的用户名预填输入框 */
    async function loadYamlUser() {
        if (pwEl.user.value) return;
        const lines = await readYamlLines();
        const users = lines ? listUsers(lines) : [];
        pwEl.user.value = users.length ? users[0].name : 'root';
    }

    async function generatePwHash() {
        if (pwBusy) return;
        if (!(await ensureBcrypt())) { showToast(t('toast.pw_no_lib')); return; }

        const plain = pwEl.plain.value;
        if (!plain) { showToast(t('toast.pw_empty')); return; }
        if (plain !== pwEl.confirm.value) { showToast(t('toast.pw_mismatch')); return; }

        const cost = parseInt(pwEl.cost.value, 10);
        if (!(cost >= window.bcrypt.MIN_COST && cost <= window.bcrypt.MAX_COST)) {
            showToast(`${t('toast.pw_cost')} ${window.bcrypt.MIN_COST}-${window.bcrypt.MAX_COST}`);
            return;
        }

        pwBusy = true;
        pwEl.generate.disabled = true;
        pwEl.result.value = '';
        setPwStatus(t('toast.pw_computing'));
        const started = Date.now();
        try {
            pwEl.result.value = await window.bcrypt.hash(plain, cost, (progress) => {
                setPwStatus(`${t('toast.pw_computing')} ${Math.round(progress * 100)}%`);
            });
            setPwStatus(`${t('toast.pw_done')} (${((Date.now() - started) / 1000).toFixed(2)}s)`);
            showToast(t('toast.pw_done'));
        } catch (err) {
            setPwStatus('');
            showToast(err && err.message === 'BCRYPT_PASSWORD_TOO_LONG'
                ? t('toast.pw_too_long')
                : t('toast.pw_fail'));
        } finally {
            pwBusy = false;
            pwEl.generate.disabled = false;
        }
    }

    async function copyPwHash() {
        const hash = pwEl.result.value;
        if (!hash) { showToast(t('toast.pw_empty')); return; }

        try {
            if (navigator.clipboard && navigator.clipboard.writeText) {
                await navigator.clipboard.writeText(hash);
                showToast(t('toast.pw_copied'));
                return;
            }
        } catch (err) {
            // 剪贴板 API 不可用（非安全上下文）时回退到 execCommand
        }

        pwEl.result.focus();
        pwEl.result.setSelectionRange(0, hash.length);
        let ok = false;
        try { ok = document.execCommand('copy'); } catch (err) { ok = false; }
        showToast(ok ? t('toast.pw_copied') : t('toast.pw_copy_fail'));
    }

    /** 把哈希写回 AdGuardHome.yaml 中该用户的 password 行 */
    async function applyPwHash() {
        const hash = pwEl.result.value.trim();
        const user = pwEl.user.value.trim();
        if (!HASH_RE.test(hash)) { showToast(t('toast.pw_empty')); return; }
        if (!user) { showToast(t('toast.pw_user')); return; }

        const lines = await readYamlLines();
        if (!lines) { showToast(t('toast.pw_yaml_read')); return; }

        const entry = listUsers(lines).find((u) => u.name === user);
        if (!entry) { showToast(t('toast.pw_user_missing')); return; }
        if (entry.pwLine < 0) { showToast(t('toast.pw_no_field')); return; }

        // 属于危险操作：5 秒内连续点击两次才会真正写入
        if (Date.now() - pwApplyArmed > 5000) {
            pwApplyArmed = Date.now();
            setPwStatus(t('toast.pw_confirm'));
            showToast(t('toast.pw_confirm'));
            return;
        }
        pwApplyArmed = 0;

        // 单引号包 sed 脚本：bcrypt 哈希里的 $ 在双引号里会被 shell 当变量展开，
        // 必须用单引号才能原样写入；哈希只含 ./A-Za-z0-9，不会破坏 sed 语法
        const indent = (/^\s*/.exec(lines[entry.pwLine - 1]) || [''])[0];
        const newLine = indent + 'password: ' + hash;

        await exec(`cp -f '${yamlPath}' '${yamlPath}.bak'`);
        const res = await exec(`sed -i '${entry.pwLine}s|.*|${newLine}|' '${yamlPath}'`);
        const written = res.e === 0
            ? (await exec(`sed -n '${entry.pwLine}p' '${yamlPath}'`)).s.trim()
            : '';

        if (written !== newLine.trim()) {
            setPwStatus('');
            showToast(t('toast.pw_apply_fail'));
            return;
        }
        setPwStatus(`${t('toast.pw_applied')} · ${t('toast.pw_restart')}`);
        showToast(t('toast.pw_applied'));
    }

    pwEl.generate.onclick = generatePwHash;
    pwEl.copy.onclick = copyPwHash;
    pwEl.apply.onclick = applyPwHash;
    pwEl.clear.onclick = () => {
        pwEl.plain.value = '';
        pwEl.confirm.value = '';
        pwEl.result.value = '';
        pwEl.cost.value = window.bcrypt ? window.bcrypt.DEFAULT_COST : 12;
        pwApplyArmed = 0;
        setPwStatus('');
    };

    document.addEventListener("languageChanged", () => {
        elements.pageTitle.textContent = t('tab.' + currentTab);

        if (currentStatus === "running" || currentStatus === "stopped") {
            elements.statusText.textContent = t(`status.${currentStatus}`);
            if (!actionBusy) setToggleState(currentStatus === "running");
        }

        if (elements.logContent.textContent === t("toast.no_logs")) {
            elements.logContent.textContent = t("logs.waiting");
        }

        if (subsState.loaded) renderSubs();
    });

    if (It) {
        // 先让页面完成首帧渲染，再去跑 root 命令
        setTimeout(refresh, 0);
        setInterval(() => {
            if (!document.hidden) refresh();
        }, 5000);
        document.addEventListener("visibilitychange", () => {
            if (!document.hidden) refresh();
        });
    } else {
        elements.statusText.textContent = t("toast.open_manager");
    }
})();
