/* 清雾 · 学生端扩展模块（错题本 / AI 答疑 / 学习计划 / 校园生活 / 工具箱 / 升学 / 试卷） */
(function () {
  'use strict';
  const Q = () => window.QW || {};
  const esc = (s) => (Q().esc ? Q().esc(s == null ? '' : s) : String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c])));
  const icon = (n) => (Q().icon ? Q().icon(n) : '');
  const today = () => new Date().toLocaleDateString('sv-SE');
  const now = () => Date.now();
  const F = (v) => esc(v);
  const uid = () => 'lc_' + now().toString(36) + Math.random().toString(36).slice(2, 7);
  const SUBJECTS = ['语文', '数学', '英语', '物理', '化学', '生物', '政治', '历史', '地理'];
  const COLLECTIONS = ['wrongQuestions', 'reviewSchedules', 'studyPlans', 'studySessions', 'resourceReviews', 'resourceReports', 'campusPosts', 'lostFound', 'secondHand', 'clubs', 'activities', 'activitySignups', 'toolboxItems', 'academicInfo', 'polls', 'pointsLogs', 'aiChatLogs', 'questionBank', 'paperTemplates', 'paperItems'];
  const LOCAL_KEY = 'qw_ext_local_v1';

  function me() { try { return Q().currentUser ? Q().currentUser() : null; } catch (e) { return null; } }
  function toast(msg, type) { if (Q().toast) Q().toast(msg, type || 'ok'); else if (window.console) console.log(msg); }
  function loading(text) { const app = document.getElementById('app'); if (app) app.innerHTML = `<div class="wrap view"><div class="empty glass" style="margin-top:28px;padding:40px 20px"><b>${F(text || '正在加载…')}</b></div></div>`; }
  function shell(page, title, desc, body, actions) {
    const u = me(); if (Q().updateChrome) { try { Q().updateChrome(page, u); } catch (e) {} }
    const app = document.getElementById('app'); if (!app) return;
    app.innerHTML = `<div class="wrap view"><div class="qw-page"><div class="qw-head"><div><span class="eyebrow blue">${icon('spark')} 清雾学习中心</span><h1>${F(title)}</h1><p>${F(desc)}</p></div><div class="qw-actions">${actions || ''}</div></div>${body}</div></div>`;
  }
  function emptyLocal() { const o = {}; COLLECTIONS.forEach(c => o[c] = []); return { state: o, featureFlags: {} }; }
  let extCache = null, extAt = 0;
  function localRead() { try { return JSON.parse(localStorage.getItem(LOCAL_KEY) || 'null') || emptyLocal(); } catch (e) { return emptyLocal(); } }
  function localWrite(obj) { try { localStorage.setItem(LOCAL_KEY, JSON.stringify(obj)); } catch (e) {} }
  async function loadState(force) {
    if (!force && extCache && now() - extAt < 30000) return extCache;
    if (Q().apiFetch) {
      try {
        const d = await Q().apiFetch('/api/ext/state');
        const st = (d && d.state) || {};
        COLLECTIONS.forEach(c => { if (!Array.isArray(st[c])) st[c] = []; });
        extCache = { state: st, featureFlags: (d && d.featureFlags) || {}, me: d && d.me, local: false };
        extAt = now(); return extCache;
      } catch (e) { /* 离线或旧后端回退到本地 */ }
    }
    const loc = localRead();
    extCache = { state: loc.state, featureFlags: loc.featureFlags || {}, local: true };
    extAt = now(); return extCache;
  }
  async function create(col, item) {
    const payload = Object.assign({ id: uid(), createdAt: now(), updatedAt: now() }, item);
    if (Q().apiFetch && !(extCache && extCache.local)) {
      try { const d = await Q().apiFetch('/api/ext/' + col, { method: 'POST', body: payload }); extCache = null; return (d && d.item) || payload; } catch (e) { toast(e.message || '保存失败，已先存到本机', 'err'); }
    }
    const loc = localRead(); (loc.state[col] = loc.state[col] || []).push(Object.assign({ ownerUid: me() && me().uid }, payload)); localWrite(loc); extCache = null; return payload;
  }
  async function patch(col, id, p) {
    if (Q().apiFetch && !(extCache && extCache.local)) {
      try { const d = await Q().apiFetch('/api/ext/' + col + '/' + encodeURIComponent(id), { method: 'PATCH', body: p }); extCache = null; return d && d.item; } catch (e) { toast(e.message || '更新失败', 'err'); return null; }
    }
    const loc = localRead(); const arr = loc.state[col] || []; const i = arr.findIndex(x => x.id === id); if (i >= 0) { arr[i] = Object.assign({}, arr[i], p, { updatedAt: now() }); localWrite(loc); extCache = null; return arr[i]; } return null;
  }
  async function remove(col, id) {
    if (Q().apiFetch && !(extCache && extCache.local)) {
      try { await Q().apiFetch('/api/ext/' + col + '/' + encodeURIComponent(id), { method: 'DELETE' }); extCache = null; return true; } catch (e) { toast(e.message || '删除失败', 'err'); return false; }
    }
    const loc = localRead(); loc.state[col] = (loc.state[col] || []).filter(x => x.id !== id); localWrite(loc); extCache = null; return true;
  }
  function mine(arr, col) { const u = me(); if (!u) return []; return (arr || []).filter(x => x && (x.ownerUid === u.uid || x.ownerUid === String(u.uid))); }
  function fmt(ts) { if (!ts) return ''; try { return new Date(ts).toLocaleString('zh-CN', { month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit' }); } catch (e) { return ''; } }
  function canManage() { const u = me(); return u && (u.role === 'owner' || u.role === 'admin' || u.role === 'teacher'); }

  /* ============ 错题本 ============ */
  const WRONG_INTERVALS = [1, 2, 4, 7, 15];
  const wrongFilter = { subject: '', mastery: '' };
  const MASTERY = { unmastered: '未掌握', reviewing: '复习中', mastered: '已掌握' };
  async function renderWrong() {
    loading('正在加载错题本…');
    const d = await loadState();
    const list = mine(d.state.wrongQuestions);
    const due = list.filter(w => w.mastery !== 'mastered' && (!w.nextReviewAt || w.nextReviewAt <= now())).length;
    const filtered = list.filter(w => (!wrongFilter.subject || w.subject === wrongFilter.subject) && (!wrongFilter.mastery || (w.mastery || 'unmastered') === wrongFilter.mastery)).sort((a, b) => (b.createdAt || 0) - (a.createdAt || 0));
    const count = (k) => list.filter(w => (w.mastery || 'unmastered') === k).length;
    const body = `<div class="qw-grid">
      <div class="qw-stat"><small>错题总数</small><b>${list.length}</b><span class="qw-chip">${due} 道今日待复习</span></div>
      <div class="qw-stat"><small>未掌握</small><b>${count('unmastered')}</b><span class="qw-chip warn">先弄懂再重做</span></div>
      <div class="qw-stat"><small>复习中</small><b>${count('reviewing')}</b><span class="qw-chip">按 1 / 2 / 4 / 7 / 15 天回看</span></div>
      <div class="qw-stat"><small>已掌握</small><b>${count('mastered')}</b><span class="qw-chip ok">独立做对才算</span></div>
    </div>
    <div class="qw-card qw-no-print"><div class="qw-row" style="justify-content:space-between">
      <div class="qw-row"><select class="qw-select" id="wfSubject" style="width:130px"><option value="">全部科目</option>${SUBJECTS.map(s => `<option ${wrongFilter.subject === s ? 'selected' : ''}>${s}</option>`).join('')}</select>
      <select class="qw-select" id="wfMastery" style="width:130px"><option value="">全部状态</option>${Object.keys(MASTERY).map(k => `<option value="${k}" ${wrongFilter.mastery === k ? 'selected' : ''}>${MASTERY[k]}</option>`).join('')}</select></div>
      <div class="qw-row"><button class="qw-btn" id="wrongPrint">${icon('download')} 导出 A4</button><button class="qw-btn primary" id="wrongAdd">${icon('plus')} 录入错题</button></div>
    </div></div>
    <div class="qw-list">${filtered.length ? filtered.map(w => `<div class="qw-item"><div class="qw-item-head"><div class="qw-row"><span class="qw-chip">${F(w.subject || '未分类')}</span><span class="qw-chip ${w.mastery === 'mastered' ? 'ok' : w.mastery === 'reviewing' ? '' : 'warn'}">${MASTERY[w.mastery || 'unmastered']}</span><span class="qw-muted">${F(w.chapter || '')}${w.chapter && w.knowledge ? ' · ' : ''}${F(w.knowledge || '')}</span></div>
      <div class="qw-row qw-no-print"><button class="qw-btn sm" data-w-toggle="${F(w.id)}">${w.mastery === 'mastered' ? '重新掌握' : '标记已掌握'}</button><button class="qw-btn sm" data-w-review="${F(w.id)}">重做 +1 轮</button><button class="qw-btn sm danger" data-w-del="${F(w.id)}">${icon('trash')}</button></div></div>
      <p class="qw-pre"><b>题干：</b>${F(w.stem || '')}</p>
      ${w.myAnswer ? `<p class="qw-pre"><b>我的答案：</b>${F(w.myAnswer)}</p>` : ''}
      ${w.correctAnswer ? `<p class="qw-pre"><b>正确答案：</b>${F(w.correctAnswer)}</p>` : ''}
      ${w.explanation ? `<p class="qw-pre"><b>解析：</b>${F(w.explanation)}</p>` : ''}
      ${w.reason ? `<p class="qw-pre"><b>错因：</b>${F(w.reason)}</p>` : ''}
      <div class="qw-muted">${F(w.source || '手动录入')} · ${fmt(w.createdAt)}${w.nextReviewAt ? ' · 下次复习 ' + fmt(w.nextReviewAt) : ''}${w.reviewCount ? ' · 已重做 ' + w.reviewCount + ' 次' : ''}</div></div>`).join('') : `<div class="qw-empty">还没有错题。点右上角「录入错题」，把反复错的题收进来，按计划回看。</div>`}</div>`;
    shell('wrong', '错题本', '把做错的题变成会做的题：按掌握状态管理，按 1 / 2 / 4 / 7 / 15 天节奏回看，支持 A4 导出。', body);
    const $ = s => document.querySelector(s);
    $('#wfSubject').onchange = e => { wrongFilter.subject = e.target.value; renderWrong(); };
    $('#wfMastery').onchange = e => { wrongFilter.mastery = e.target.value; renderWrong(); };
    $('#wrongAdd').onclick = () => openWrongModal();
    $('#wrongPrint').onclick = () => printWrong(filtered);
    document.querySelectorAll('[data-w-del]').forEach(b => b.onclick = async () => { if (!confirm('删除这道错题？')) return; if (await remove('wrongQuestions', b.dataset.wDel)) { toast('已删除'); renderWrong(); } });
    document.querySelectorAll('[data-w-toggle]').forEach(b => b.onclick = async () => { const w = list.find(x => x.id === b.dataset.wToggle); if (!w) return; const m = w.mastery === 'mastered' ? 'reviewing' : 'mastered'; const ok = await patch('wrongQuestions', w.id, { mastery: m, nextReviewAt: m === 'mastered' ? null : now() + 86400000 }); if (ok) { toast('状态已更新'); renderWrong(); } });
    document.querySelectorAll('[data-w-review]').forEach(b => b.onclick = async () => { const w = list.find(x => x.id === b.dataset.wReview); if (!w) return; const rc = (w.reviewCount || 0) + 1; const days = WRONG_INTERVALS[Math.min(rc, WRONG_INTERVALS.length - 1)]; const ok = await patch('wrongQuestions', w.id, { reviewCount: rc, mastery: rc >= 5 ? 'mastered' : 'reviewing', lastReviewedAt: now(), nextReviewAt: rc >= 5 ? null : now() + days * 86400000 }); if (ok) { toast('已记录重做，下次复习：' + (rc >= 5 ? '已掌握' : days + ' 天后')); renderWrong(); } });
  }
  function openWrongModal() {
    const html = `<div class="modal-head"><div><h3>录入错题</h3><p class="qw-muted">尽量把题干和自己的错因写清楚，复习时更省时间。</p></div><button class="modal-close" data-close-modal>${icon('close')}</button></div>
      <div class="modal-body"><div class="qw-form">
        <div class="qw-form-row"><label class="qw-label">科目<select class="qw-select" id="wSubject">${SUBJECTS.map(s => `<option>${s}</option>`).join('')}</select></label><label class="qw-label">来源<input class="qw-input" id="wSource" placeholder="如：周测 / 作业 / 模拟卷"></label></div>
        <div class="qw-form-row"><label class="qw-label">章节<input class="qw-input" id="wChapter" placeholder="如：导数与函数"></label><label class="qw-label">知识点<input class="qw-input" id="wKnowledge" placeholder="如：单调性讨论"></label></div>
        <label class="qw-label">题干 *<textarea class="qw-textarea" id="wStem" placeholder="粘贴或输入题目"></textarea></label>
        <div class="qw-form-row"><label class="qw-label">我的答案<input class="qw-input" id="wMy" placeholder="当时写的答案"></label><label class="qw-label">正确答案<input class="qw-input" id="wCorrect" placeholder="正确答案"></label></div>
        <label class="qw-label">错因 / 解析<textarea class="qw-textarea" id="wReason" placeholder="是概念不清、计算失误，还是思路没想到？"></textarea></label>
      </div></div>
      <div class="modal-foot"><button class="qw-btn" data-close-modal>取消</button><button class="qw-btn primary" id="wSave">保存错题</button></div>`;
    if (Q().openModal) Q().openModal(html, true);
    setTimeout(() => { const b = document.getElementById('wSave'); if (!b) return; b.onclick = async () => { const stem = document.getElementById('wStem').value.trim(); if (!stem) return toast('请填写题干', 'err'); b.disabled = true; const ok = await create('wrongQuestions', { subject: document.getElementById('wSubject').value, source: document.getElementById('wSource').value.trim(), chapter: document.getElementById('wChapter').value.trim(), knowledge: document.getElementById('wKnowledge').value.trim(), stem, myAnswer: document.getElementById('wMy').value.trim(), correctAnswer: document.getElementById('wCorrect').value.trim(), reason: document.getElementById('wReason').value.trim(), mastery: 'unmastered', reviewCount: 0, nextReviewAt: now() }); if (ok) { if (Q().closeModal) Q().closeModal(); toast('错题已保存'); renderWrong(); } else b.disabled = false; }; }, 30);
  }
  function printWrong(list) {
    const w = window.open('', '_blank'); if (!w) return toast('请允许弹出窗口后再导出', 'err');
    w.document.write(`<!doctype html><html><head><meta charset="utf-8"><title>清雾错题本</title><style>body{font-family:"Microsoft YaHei",system-ui,sans-serif;padding:22px;color:#142033}h1{font-size:20px;margin:0 0 6px}p.meta{color:#667;font-size:12px;margin:0 0 14px}table{width:100%;border-collapse:collapse}th,td{border:1px solid #cfd6e0;padding:7px;text-align:left;font-size:12px;vertical-align:top}th{background:#f3f6fb}tr{break-inside:avoid}@media print{@page{size:A4;margin:12mm}}</style></head><body><h1>清雾 · 错题本</h1><p class="meta">导出时间：${new Date().toLocaleString('zh-CN')} · 共 ${list.length} 题</p><table><thead><tr><th style="width:12%">科目 / 知识点</th><th style="width:30%">题干</th><th style="width:14%">我的答案</th><th style="width:16%">正确答案</th><th>错因 / 解析</th><th style="width:10%">状态</th></tr></thead><tbody>${list.map(x => `<tr><td>${F(x.subject || '')}<br>${F(x.chapter || '')} ${F(x.knowledge || '')}</td><td>${F(x.stem || '')}</td><td>${F(x.myAnswer || '')}</td><td>${F(x.correctAnswer || '')}</td><td>${F(x.reason || '')}${x.explanation ? ' ' + F(x.explanation) : ''}</td><td>${F(MASTERY[x.mastery || 'unmastered'])}</td></tr>`).join('')}</tbody></table><script>window.onload=function(){setTimeout(function(){window.print()},300)}<\/script></body></html>`);
    w.document.close();
  }

  /* ============ AI 答疑 ============ */
  function aiHistKey() { const u = me(); return 'qw_ai_hist_' + (u ? u.uid : 'guest'); }
  function aiHist() { try { return JSON.parse(localStorage.getItem(aiHistKey()) || '[]'); } catch (e) { return []; } }
  function aiHistSave(a) { try { localStorage.setItem(aiHistKey(), JSON.stringify(a.slice(-40))); } catch (e) {} }
  const AI_MODES = { hint: '只给思路', standard: '标准解析', error: '错因分析' };
  async function renderAI() {
    const u = me();
    loading('正在打开 AI 答疑…');
    const d = await loadState();
    const logs = mine(d.state.aiChatLogs).filter(x => (x.date || '') === today()).length;
    const hist = aiHist();
    const body = `<div class="qw-grid-2" style="align-items:start">
      <div class="qw-card"><div class="qw-row" style="justify-content:space-between"><h3 style="margin:0">${icon('spark')} 问清雾 AI</h3><span class="qw-chip">${logs ? '今日已用 ' + logs + ' 次' : '每日 20 次'}</span></div>
        <div class="qw-row" style="margin:10px 0">${Object.keys(AI_MODES).map(k => `<button class="qw-tab active" data-ai-mode="${k}" style="border:1px solid rgba(15,31,54,.08)">${AI_MODES[k]}</button>`).join('')}</div>
        <div class="qw-form"><textarea class="qw-textarea" id="aiText" placeholder="输入题目或你的疑问，例如：为什么这里要分类讨论？"></textarea><div class="qw-row" style="justify-content:space-between"><span class="qw-muted">AI 可能出错，请结合教材与老师讲解核对。</span><button class="qw-btn primary" id="aiSend">${icon('send')} 发送</button></div></div>
        <div id="aiAnswer" style="margin-top:12px"></div>
      </div>
      <div class="qw-card"><div class="qw-row" style="justify-content:space-between"><h3 style="margin:0">最近记录</h3>${hist.length ? `<button class="qw-btn sm" id="aiClearHist">清空</button>` : ''}</div>
        <div class="qw-chat" id="aiChat" style="margin-top:10px">${hist.length ? hist.map(m => `<div class="qw-msg ${m.role === 'user' ? 'user' : 'bot'}">${F(m.content)}</div>`).join('') : `<div class="qw-empty">还没有提问记录，试着输入一道题。</div>`}</div>
      </div></div>`;
    shell('ai', 'AI 答疑', '只给思路、标准解析、错因分析三种模式；没有配置 AI 服务时自动降级为思路框架并引导到社区提问。', body, `<button class="qw-btn" id="aiGoWrong">${icon('book')} 去错题本</button><button class="qw-btn" id="aiGoQA">${icon('search')} 题库搜题</button>`);
    let mode = 'hint';
    const $ = s => document.querySelector(s);
    if ($('#aiGoWrong')) $('#aiGoWrong').onclick = () => location.hash = '#/wrong';
    if ($('#aiGoQA')) $('#aiGoQA').onclick = () => location.hash = '#/qa';
    document.querySelectorAll('[data-ai-mode]').forEach(b => b.onclick = () => { mode = b.dataset.aiMode; document.querySelectorAll('[data-ai-mode]').forEach(x => x.classList.toggle('active', x === b)); });
    const chat = $('#aiChat');
    const append = (role, text) => { if (chat.querySelector('.qw-empty')) chat.innerHTML = ''; const el = document.createElement('div'); el.className = 'qw-msg ' + (role === 'user' ? 'user' : 'bot'); el.textContent = text; chat.appendChild(el); chat.scrollTop = chat.scrollHeight; };
    async function ask() {
      const ta = $('#aiText'), text = ta.value.trim(); if (!text) return toast('先输入题目或疑问', 'err');
      const btn = $('#aiSend'); btn.disabled = true; append('user', text); ta.value = '';
      const hist2 = aiHist(); hist2.push({ role: 'user', content: text }); aiHistSave(hist2);
      let answer = '', fallback = false;
      try {
        if (!Q().apiFetch) throw new Error('offline');
        const res = await Q().apiFetch('/api/ai/ask', { method: 'POST', body: { mode, text, modeLabel: AI_MODES[mode] } });
        answer = (res && res.answer) || '没有收到有效回复'; fallback = !!(res && res.fallback);
      } catch (e) {
        fallback = true;
        answer = 'AI 服务暂时不可用。先按这个思路自己走一遍：\n1. 圈出已知条件和所求；\n2. 写出对应的定义、公式或定理；\n3. 找出卡住的那一步，写出你尝试过的方法；\n4. 带着具体问题去社区提问，会更容易得到有用回答。';
      }
      append('bot', answer); hist2.push({ role: 'bot', content: answer }); aiHistSave(hist2);
      const box = $('#aiAnswer'); box.innerHTML = `<div class="qw-item">${fallback ? `<span class="qw-chip warn">AI 降级模式</span><p class="qw-pre" style="margin-top:6px">${F(answer)}</p><div class="qw-row" style="margin-top:8px"><button class="qw-btn sm" id="aiToCommunity">去社区提问 ${icon('arrow')}</button></div>` : ''}</div>`;
      const go = $('#aiToCommunity'); if (go) go.onclick = () => location.hash = '#/community';
      btn.disabled = false;
    }
    $('#aiSend').onclick = ask;
    $('#aiText').addEventListener('keydown', e => { if ((e.ctrlKey || e.metaKey) && e.key === 'Enter') ask(); });
    const clr = $('#aiClearHist'); if (clr) clr.onclick = () => { if (!confirm('清空本地提问记录？')) return; aiHistSave([]); renderAI(); };
  }

  /* ============ 学习计划与打卡 ============ */
  let pomo = { minutes: 25, left: 25 * 60, running: false, timer: null, subject: '数学', startedAt: 0 };
  function stopPomo() { if (pomo.timer) { clearInterval(pomo.timer); pomo.timer = null; } pomo.running = false; }
  async function renderPlans() {
    loading('正在加载学习计划…');
    const d = await loadState();
    const tasks = mine(d.state.studyPlans).filter(t => !t.date || t.date === today()).sort((a, b) => (a.done ? 1 : 0) - (b.done ? 1 : 0) || (a.createdAt || 0) - (b.createdAt || 0));
    const sessions = mine(d.state.studySessions);
    const doneCount = tasks.filter(t => t.done).length;
    const pct = tasks.length ? Math.round(doneCount / tasks.length * 100) : 0;
    const allSessions = sessions.concat(); const heatDays = [];
    for (let i = 13; i >= 0; i--) { const dt = new Date(now() - i * 86400000); const key = dt.toLocaleDateString('sv-SE'); const s = allSessions.filter(x => (x.date || '') === key); const mins = s.reduce((a, x) => a + (Number(x.minutes) || 0), 0) + mine(d.state.studyPlans).filter(t => t.done && t.date === key).reduce((a, t) => a + (Number(t.minutes) || 0), 0); heatDays.push({ key, mins, label: key.slice(5) }); }
    const totalMin = sessions.reduce((a, x) => a + (Number(x.minutes) || 0), 0);
    const body = `<div class="qw-grid">
      <div class="qw-card"><div class="qw-row" style="justify-content:space-between"><h3 style="margin:0">今日进度</h3><span class="qw-chip ${pct === 100 && tasks.length ? 'ok' : ''}">${pct}%</span></div><div class="qw-progress" style="margin:12px 0 8px"><i style="width:${pct}%"></i></div><div class="qw-muted">完成 ${doneCount}/${tasks.length} 项 · 累计专注 ${totalMin} 分钟</div></div>
      <div class="qw-card"><div class="qw-row" style="justify-content:space-between"><h3 style="margin:0">番茄钟</h3><div class="qw-row"><button class="qw-btn sm ${pomo.minutes === 25 ? 'primary' : ''}" data-pomo-min="25">25 分钟</button><button class="qw-btn sm ${pomo.minutes === 45 ? 'primary' : ''}" data-pomo-min="45">45 分钟</button></div></div><div class="qw-pomo" id="pomoDisplay">${String(Math.floor(pomo.left / 60)).padStart(2, '0')}:${String(pomo.left % 60).padStart(2, '0')}</div><div class="qw-row" style="justify-content:center"><input class="qw-input" id="pomoSubject" style="width:120px" value="${F(pomo.subject)}" placeholder="科目"><button class="qw-btn primary" id="pomoStart">${pomo.running ? '暂停' : '开始'}</button><button class="qw-btn" id="pomoReset">重置</button></div></div>
    </div>
    <div class="qw-grid-2" style="align-items:start">
      <div class="qw-card"><div class="qw-row" style="justify-content:space-between"><h3 style="margin:0">今日计划</h3><span class="qw-muted">${today()}</span></div>
        <div class="qw-row" style="margin:10px 0"><input class="qw-input" id="planTitle" style="flex:1;min-width:140px" placeholder="任务名，如：完成三角函数 20 题"><select class="qw-select" id="planSubject" style="width:92px">${SUBJECTS.map(s => `<option>${s}</option>`).join('')}</select><input class="qw-input" id="planMinutes" type="number" min="5" max="240" value="30" style="width:82px" title="预计分钟"><button class="qw-btn primary" id="planAdd">${icon('plus')}</button></div>
        <div class="qw-list">${tasks.length ? tasks.map(t => `<div class="qw-item"><div class="qw-row" style="justify-content:space-between"><label class="qw-row" style="cursor:pointer;flex:1"><input type="checkbox" data-plan-check="${F(t.id)}" ${t.done ? 'checked' : ''} style="width:18px;height:18px"><span style="${t.done ? 'text-decoration:line-through;opacity:.55' : ''}">${F(t.title)}</span></label><div class="qw-row"><span class="qw-chip">${F(t.subject || '')}</span><span class="qw-muted">${F(t.minutes || 25)} 分钟</span><button class="qw-btn sm danger" data-plan-del="${F(t.id)}">${icon('trash')}</button></div></div></div>`).join('') : `<div class="qw-empty">今天还没有计划，先加一项 25 分钟内能完成的小任务。</div>`}</div>
      </div>
      <div class="qw-card"><h3>近 14 天学习热力图</h3><div class="qw-heat">${heatDays.map(h => `<i class="${h.mins >= 90 ? 'l4' : h.mins >= 45 ? 'l3' : h.mins >= 20 ? 'l2' : h.mins > 0 ? 'l1' : ''}" title="${h.key}：${h.mins} 分钟"></i>`).join('')}</div><div class="qw-muted" style="margin-top:8px">${heatDays.map(h => h.label + ' ' + h.mins + 'm').join(' · ')}</div><p style="margin-top:12px">完成番茄钟或勾选计划都会计入学习时长。每天哪怕 25 分钟，也比周末突击更稳。</p></div>
    </div>`;
    shell('plans', '学习计划与打卡', '日计划、番茄钟、学习热力图放在一起：先定今天要做的事，再专注完成。', body, `<button class="qw-btn" id="planGoTimer">${icon('clock')} 番茄钟</button>`);
    const $ = s => document.querySelector(s);
    $('#planAdd').onclick = async () => { const title = $('#planTitle').value.trim(); if (!title) return toast('请填写任务名', 'err'); await create('studyPlans', { title, subject: $('#planSubject').value, minutes: Number($('#planMinutes').value) || 25, done: false, date: today() }); $('#planTitle').value = ''; renderPlans(); };
    $('#planTitle').addEventListener('keydown', e => { if (e.key === 'Enter') $('#planAdd').click(); });
    document.querySelectorAll('[data-plan-check]').forEach(cb => cb.onchange = async () => { await patch('studyPlans', cb.dataset.planCheck, { done: cb.checked, completedAt: cb.checked ? now() : null }); renderPlans(); });
    document.querySelectorAll('[data-plan-del]').forEach(b => b.onclick = async () => { if (await remove('studyPlans', b.dataset.planDel)) renderPlans(); });
    document.querySelectorAll('[data-pomo-min]').forEach(b => b.onclick = () => { if (pomo.running) return toast('先暂停或重置番茄钟', 'err'); pomo.minutes = Number(b.dataset.pomoMin); pomo.left = pomo.minutes * 60; renderPlans(); });
    $('#pomoStart').onclick = () => {
      if (pomo.running) { stopPomo(); renderPlans(); return; }
      pomo.subject = ($('#pomoSubject') && $('#pomoSubject').value.trim()) || '学习'; pomo.startedAt = pomo.startedAt || now(); pomo.running = true;
      const totalAtStart = pomo.minutes * 60; const startedLeft = pomo.left;
      pomo.timer = setInterval(async () => {
        if (!document.getElementById('pomoDisplay')) { stopPomo(); return; }
        pomo.left--; const disp = document.getElementById('pomoDisplay'); if (disp) disp.textContent = String(Math.max(0, Math.floor(pomo.left / 60))).padStart(2, '0') + ':' + String(Math.max(0, pomo.left % 60)).padStart(2, '0');
        if (pomo.left <= 0) { stopPomo(); const spent = Math.max(1, Math.round(totalAtStart / 60) - (pomo.left < 0 ? 0 : 0)); await create('studySessions', { subject: pomo.subject, minutes: Math.round((totalAtStart - Math.max(0, pomo.left)) / 60), date: today(), startedAt: pomo.startedAt, endedAt: now() }); pomo.left = pomo.minutes * 60; pomo.startedAt = 0; toast('番茄钟完成，已记录学习时长'); renderPlans(); }
      }, 1000); renderPlans();
    };
    $('#pomoReset').onclick = () => { stopPomo(); pomo.left = pomo.minutes * 60; pomo.startedAt = 0; renderPlans(); };
    $('#planGoTimer').onclick = () => { const el = document.querySelector('.qw-pomo'); if (el) el.scrollIntoView({ behavior: 'smooth', block: 'center' }); };
  }

  /* ============ 校园生活 ============ */
  const CAMPUS_TABS = [['feed', '校园动态'], ['treehole', '匿名树洞'], ['lost', '失物招领'], ['second', '二手交换'], ['clubs', '社团活动']];
  const BAD_WORDS = ['代写', '代考', '套现', '刷单', '加微信', '加V', 'vx', '博彩', '赌博', '色情', '裸照'];
  let campusTab = 'feed';
  function badWord(s) { const t = String(s || '').toLowerCase(); return BAD_WORDS.find(w => t.includes(w)); }
  async function renderCampus() {
    loading('正在加载校园生活…');
    const d = await loadState(); const st = d.state;
    const feed = (st.campusPosts || []).filter(x => x.status !== 'hidden' && (!x.type || x.type === 'feed'));
    const tree = (st.campusPosts || []).filter(x => x.type === 'treehole' && x.status !== 'hidden');
    const lost = st.lostFound || [];
    const second = st.secondHand || [];
    const clubs = st.clubs || [];
    const acts = st.activities || [];
    const signups = st.activitySignups || [];
    const u = me();
    const listHtml = campusTab === 'feed' ? (feed.length ? feed.map(x => postCard(x, false)).join('') : '<div class="qw-empty">还没有校园动态，来发第一条。</div>')
      : campusTab === 'treehole' ? (tree.length ? tree.map(x => postCard(x, true)).join('') : '<div class="qw-empty">树洞很安静，匿名说点什么吧。</div>')
      : campusTab === 'lost' ? (lost.length ? lost.map(x => `<div class="qw-item"><div class="qw-item-head"><div class="qw-row"><span class="qw-chip">${F(x.kind || '寻物')}</span><h4>${F(x.title || x.item || '')}</h4></div><span class="qw-muted">${fmt(x.createdAt)}</span></div><p class="qw-pre">${F(x.desc || '')}</p><div class="qw-muted">地点：${F(x.place || '未填写')} · 联系：${F(x.contact || '站内留言')}</div><div class="qw-row"><button class="qw-btn sm danger" data-del-col="lostFound" data-del-id="${F(x.id)}">${icon('trash')}</button></div></div>`).join('') : '<div class="qw-empty">暂无失物信息。</div>')
      : campusTab === 'second' ? (second.length ? second.map(x => `<div class="qw-item"><div class="qw-item-head"><div class="qw-row"><span class="qw-chip ${x.status === 'sold' ? 'warn' : 'ok'}">${x.status === 'sold' ? '已出' : x.status === 'off' ? '已下架' : '在售'}</span><h4>${F(x.name || '')}</h4></div><span class="qw-muted">¥${F(x.price || 0)} · ${fmt(x.createdAt)}</span></div><p class="qw-pre">${F(x.desc || '')}</p><div class="qw-row"><button class="qw-btn sm" data-mark-sold="${F(x.id)}">${x.status === 'sold' ? '重新上架' : '标记已出'}</button><button class="qw-btn sm danger" data-del-col="secondHand" data-del-id="${F(x.id)}">${icon('trash')}</button></div></div>`).join('') : '<div class="qw-empty">二手区还是空的，只允许校内闲置，不鼓励现金交易。</div>')
      : (acts.length || clubs.length ? `<div class="qw-grid">${acts.map(a => { const n = signups.filter(s => s.activityId === a.id).length; const joined = signups.some(s => s.activityId === a.id && String(s.ownerUid) === String(u.uid)); return `<div class="qw-item"><span class="qw-chip">活动</span><h4>${F(a.name || '')}</h4><p class="qw-pre">时间：${F(a.time || '待定')} · 地点：${F(a.place || '待定')}</p><p class="qw-pre">${F(a.desc || '')}</p><div class="qw-row"><span class="qw-muted">已报名 ${n}/${F(a.capacity || '不限')}</span><button class="qw-btn sm ${joined ? '' : 'primary'}" data-act-join="${F(a.id)}" ${joined ? 'disabled' : ''}>${joined ? '已报名' : '报名'}</button></div></div>`; }).join('')}${clubs.map(c => `<div class="qw-item"><span class="qw-chip">社团</span><h4>${F(c.name || '')}</h4><p class="qw-pre">${F(c.desc || '')}</p><div class="qw-muted">招募：${F(c.recruit || '长期')}</div></div>`).join('')}</div>` : '<div class="qw-empty">暂无社团活动。</div>');
    const formField = campusTab === 'feed' || campusTab === 'treehole' ? `<label class="qw-label">${campusTab === 'treehole' ? '树洞内容（匿名发布，不显示昵称）' : '内容'}<textarea class="qw-textarea" id="cpText" placeholder="${campusTab === 'treehole' ? '说说最近的烦恼或开心事…' : '分享学习日常、校园见闻…'}"></textarea></label>${campusTab === 'feed' ? `<input class="qw-input" id="cpTitle" placeholder="标题（可选）">` : ''}`
      : campusTab === 'lost' ? `<div class="qw-form-row"><select class="qw-select" id="cpKind"><option>寻物</option><option>招领</option></select><input class="qw-input" id="cpTitle" placeholder="物品名称"></div><input class="qw-input" id="cpPlace" placeholder="地点"><textarea class="qw-textarea" id="cpText" placeholder="物品描述、特征"></textarea><input class="qw-input" id="cpContact" placeholder="联系方式（可选）">`
      : campusTab === 'second' ? `<input class="qw-input" id="cpTitle" placeholder="物品名称"><div class="qw-form-row"><input class="qw-input" id="cpPrice" type="number" min="0" placeholder="价格（元）"><select class="qw-select" id="cpCond"><option>九成新</option><option>八成新</option><option>七成新及以下</option><option>全新</option></select></div><textarea class="qw-textarea" id="cpText" placeholder="物品描述、交易地点"></textarea>`
      : `<div class="qw-form-row"><select class="qw-select" id="cpKind"><option value="activity">社团活动</option><option value="club">社团招新</option></select><input class="qw-input" id="cpTitle" placeholder="活动/社团名称"></div><input class="qw-input" id="cpPlace" placeholder="地点"><input class="qw-input" id="cpTime" placeholder="时间，如：周五 17:00"><textarea class="qw-textarea" id="cpText" placeholder="活动内容与说明"></textarea>`;
    const body = `<div class="qw-tabs">${CAMPUS_TABS.map(([k, l]) => `<button class="qw-tab ${campusTab === k ? 'active' : ''}" data-campus-tab="${k}">${l}</button>`).join('')}</div>
      <div class="qw-grid-2" style="align-items:start"><div class="qw-card qw-no-print"><h3>${campusTab === 'treehole' ? '匿名树洞' : campusTab === 'feed' ? '发布动态' : '发布信息'}</h3><div class="qw-form">${formField}<button class="qw-btn primary" id="cpPublish">${icon('send')} 发布</button><span class="qw-muted">请遵守校园文明规范，禁止广告、交易引流和不良信息。</span></div></div>
      <div class="qw-list">${listHtml}</div></div>`;
    shell('campus', '校园生活', '校园动态、匿名树洞、失物招领、二手交换和社团活动，都在这里。', body);
    const $ = s => document.querySelector(s);
    document.querySelectorAll('[data-campus-tab]').forEach(b => b.onclick = () => { campusTab = b.dataset.campusTab; renderCampus(); });
    $('#cpPublish').onclick = async () => {
      const text = ($('#cpText') && $('#cpText').value.trim()) || ''; const title = ($('#cpTitle') && $('#cpTitle').value.trim()) || '';
      if (!text && !title) return toast('请填写内容', 'err'); const bad = badWord(title + text); if (bad) return toast('内容包含不适宜词：' + bad, 'err');
      if (campusTab === 'feed' || campusTab === 'treehole') await create('campusPosts', { type: campusTab === 'treehole' ? 'treehole' : 'feed', title: campusTab === 'treehole' ? '树洞' : (title || '校园动态'), body: text, anonymous: campusTab === 'treehole', status: 'published' });
      else if (campusTab === 'lost') await create('lostFound', { kind: $('#cpKind').value, title, place: $('#cpPlace').value.trim(), desc: text, contact: $('#cpContact').value.trim(), status: 'open' });
      else if (campusTab === 'second') await create('secondHand', { name: title, price: Number($('#cpPrice').value) || 0, cond: $('#cpCond').value, desc: text, status: 'onsale' });
      else if (campusTab === 'clubs') { if ($('#cpKind').value === 'club') await create('clubs', { name: title, desc: text, recruit: $('#cpTime').value.trim() || '长期' }); else await create('activities', { name: title, place: $('#cpPlace').value.trim(), time: $('#cpTime').value.trim(), desc: text, capacity: 50 }); }
      toast('已发布'); renderCampus();
    };
    document.querySelectorAll('[data-del-col]').forEach(b => b.onclick = async () => { if (!confirm('确认删除？')) return; if (await remove(b.dataset.delCol, b.dataset.delId)) { toast('已删除'); renderCampus(); } });
    document.querySelectorAll('[data-mark-sold]').forEach(b => b.onclick = async () => { const x = second.find(s => s.id === b.dataset.markSold); const next = x && x.status === 'sold' ? 'onsale' : 'sold'; await patch('secondHand', b.dataset.markSold, { status: next }); renderCampus(); });
    document.querySelectorAll('[data-act-join]').forEach(b => b.onclick = async () => { await create('activitySignups', { activityId: b.dataset.actJoin }); toast('报名成功'); renderCampus(); });
  }
  function postCard(x, anon) {
    const owner = (x.ownerUid === (me() && String(me().uid))) || (me() && (me().role === 'owner' || me().role === 'admin'));
    return `<div class="qw-item"><div class="qw-item-head"><div class="qw-row"><span class="qw-chip">${anon ? '匿名树洞' : '校园动态'}</span><h4>${F(x.title || '')}</h4></div><span class="qw-muted">${anon ? '匿名同学' : F(x.ownerName || '同学')} · ${fmt(x.createdAt)}</span></div><p class="qw-pre">${F(x.body || x.content || '')}</p>${owner ? `<div class="qw-row"><button class="qw-btn sm danger" data-del-col="campusPosts" data-del-id="${F(x.id)}">${icon('trash')}</button></div>` : ''}</div>`;
  }

  /* ============ 工具箱 ============ */
  const FORMULAS = [
    ['数学 · 三角', 'sin²α + cos²α = 1；sin(α±β) = sinαcosβ ± cosαsinβ；cos2α = 1 − 2sin²α'],
    ['数学 · 导数', '(xⁿ)′ = n·xⁿ⁻¹；(eˣ)′ = eˣ；(ln x)′ = 1/x；切线 y − f(x₀) = f′(x₀)(x − x₀)'],
    ['数学 · 数列', '等差：aₙ = a₁ + (n−1)d，Sₙ = n(a₁+aₙ)/2；等比：aₙ = a₁qⁿ⁻¹，Sₙ = a₁(1−qⁿ)/(1−q)'],
    ['物理 · 运动学', 'v = v₀ + at；x = v₀t + ½at²；v² − v₀² = 2ax'],
    ['物理 · 电磁', 'F = qE；F = BIL sinθ；洛伦兹力 f = qvB sinθ；E = U/d'],
    ['化学 · 物质的量', 'n = m/M = N/Nₐ = V/Vₘ（标准状况 Vₘ ≈ 22.4 L/mol）；c = n/V'],
    ['生物 · 遗传', '分离定律 Aa × Aa → 3:1；自由组合 AaBb × AaBb → 9:3:3:1']
  ];
  let calcExpr = '';
  async function renderTools() {
    const d = await loadState();
    const notes = mine(d.state.toolboxItems).filter(x => x.type === 'note');
    const daysToGaokao = Math.max(0, Math.ceil((new Date('2027-06-07T00:00:00+08:00') - now()) / 86400000));
    const body = `<div class="qw-grid">
      <div class="qw-stat"><small>距离 2027 年高考</small><b>${daysToGaokao}</b><span>天 · 2027-06-07</span></div>
      <div class="qw-card"><h3>快捷计算器</h3><div class="qw-row"><input class="qw-input" id="calcIn" value="${F(calcExpr)}" placeholder="如 (3+5)*12/4" style="flex:1"><button class="qw-btn primary" id="calcGo">=</button></div><div id="calcOut" class="qw-muted" style="margin-top:8px">支持 + - × ÷ 和括号</div></div>
      <div class="qw-card"><h3>单位换算</h3><div class="qw-form-row"><input class="qw-input" id="unitVal" type="number" value="1"><select class="qw-select" id="unitKind"><option value="len">长度（米基准）</option><option value="mass">质量（千克基准）</option><option value="temp">温度（摄氏转华氏）</option></select></div><button class="qw-btn" id="unitGo" style="margin-top:8px">换算</button><div id="unitOut" class="qw-muted" style="margin-top:8px"></div></div>
      <div class="qw-card"><h3>白噪音 · 专注背景</h3><p>轻雨白噪音，写作业或背诵时循环播放。</p><button class="qw-btn" id="noiseToggle">开始播放</button></div>
    </div>
    <div class="qw-grid-2" style="align-items:start">
      <div class="qw-card"><h3>公式速查</h3><div class="qw-list">${FORMULAS.map(([t, f]) => `<div class="qw-item"><span class="qw-chip">${F(t)}</span><p class="qw-pre" style="font-size:13px">${F(f)}</p></div>`).join('')}</div></div>
      <div class="qw-card"><h3>便签待办</h3><div class="qw-row" style="margin-bottom:8px"><input class="qw-input" id="noteText" style="flex:1" placeholder="写一条便签，按回车保存"><button class="qw-btn primary" id="noteAdd">${icon('plus')}</button></div><div class="qw-list">${notes.length ? notes.map(n => `<div class="qw-item"><div class="qw-row" style="justify-content:space-between"><span>${F(n.text)}</span><button class="qw-btn sm danger" data-note-del="${F(n.id)}">${icon('trash')}</button></div><span class="qw-muted">${fmt(n.createdAt)}</span></div>`).join('') : '<div class="qw-empty">还没有便签。</div>'}</div></div>
    </div>`;
    shell('tools', '工具箱', '计算器、单位换算、公式速查、便签、高考倒计时和白噪音，一页直达。', body, `<button class="qw-btn" id="toolsGoPlans">${icon('clock')} 番茄钟</button><button class="qw-btn" id="toolsGoWrong">${icon('book')} 错题本</button>`);
    const $ = s => document.querySelector(s);
    $('#toolsGoPlans').onclick = () => location.hash = '#/plans'; $('#toolsGoWrong').onclick = () => location.hash = '#/wrong';
    $('#calcGo').onclick = () => { const v = ($('#calcIn').value || '').replace(/×/g, '*').replace(/÷/g, '/'); if (!/^[0-9+\-*/(). %]+$/.test(v)) return $('#calcOut').textContent = '只支持数字和四则运算'; try { const r = Function('"use strict";return (' + v + ')')(); $('#calcOut').textContent = '结果：' + r; } catch (e) { $('#calcOut').textContent = '表达式有误'; } };
    $('#unitGo').onclick = () => { const v = Number($('#unitVal').value); const k = $('#unitKind').value; let out = ''; if (k === 'len') out = `${v} m = ${v * 100} cm = ${v * 1000} mm = ${(v / 1000).toFixed(4)} km`; else if (k === 'mass') out = `${v} kg = ${v * 1000} g = ${(v * 1000 * 1000)} mg = ${(v / 1000).toFixed(4)} t`; else out = `${v} ℃ = ${(v * 9 / 5 + 32).toFixed(1)} ℉ = ${(v + 273.15).toFixed(2)} K`; $('#unitOut').textContent = out; };
    $('#noteAdd').onclick = async () => { const text = $('#noteText').value.trim(); if (!text) return; await create('toolboxItems', { type: 'note', text }); renderTools(); };
    $('#noteText').addEventListener('keydown', e => { if (e.key === 'Enter') $('#noteAdd').click(); });
    document.querySelectorAll('[data-note-del]').forEach(b => b.onclick = async () => { if (await remove('toolboxItems', b.dataset.noteDel)) renderTools(); });
    let noise = null, gain = null;
    $('#noiseToggle').onclick = () => { const b = $('#noiseToggle'); if (noise) { try { noise.stop(); gain.disconnect(); } catch (e) {} noise = null; b.textContent = '开始播放'; return; } try { const AC = window.AudioContext || window.webkitAudioContext; const ac = new AC(); const buf = ac.createBuffer(1, ac.sampleRate * 2, ac.sampleRate); const data = buf.getChannelData(0); for (let i = 0; i < data.length; i++) data[i] = (Math.random() * 2 - 1) * 0.35; const src = ac.createBufferSource(); src.buffer = buf; src.loop = true; gain = ac.createGain(); gain.gain.value = 0.12; src.connect(gain); gain.connect(ac.destination); src.start(); noise = src; b.textContent = '停止播放'; } catch (e) { toast('当前浏览器不支持白噪音播放', 'err'); } };
  }

  /* ============ 升学信息 ============ */
  async function renderAcademic() {
    const body = `<div class="qw-card"><h3>官方查询入口（建议优先使用）</h3><div class="qw-grid">
      <a class="qw-item" href="https://gaokao.chsi.com.cn/" target="_blank" rel="noopener"><span class="qw-chip">官方</span><h4>阳光高考 · 教育部高校招生阳光工程</h4><p>查院校、专业、招生章程、特殊类型招生与政策。</p></a>
      <a class="qw-item" href="https://www.moe.gov.cn/" target="_blank" rel="noopener"><span class="qw-chip">官方</span><h4>中华人民共和国教育部</h4><p>高考政策、招生工作规定与权威通知。</p></a>
      <a class="qw-item" href="https://www.ynzs.cn/" target="_blank" rel="noopener"><span class="qw-chip">官方</span><h4>云南省招考频道</h4><p>云南本地高考报名、考试安排与录取信息。</p></a>
    </div><p class="qw-muted" style="margin-top:10px">分数线、招生计划和公告以当年各省教育考试院、高校本科招生网发布为准，本站不编造预测数据。</p></div>
    <div class="qw-grid-2" style="align-items:start">
      <div class="qw-card"><h3>专业库 · 按兴趣方向了解</h3><div class="qw-list">
        <div class="qw-item"><h4>理学 / 工学</h4><p>数学类、物理类、计算机类、电子信息类、自动化类、机械类、材料类、土木类等。选科多要求物理，部分要求化学。</p></div>
        <div class="qw-item"><h4>医学 / 生命科学</h4><p>临床医学、口腔医学、中医学、药学、生物科学、护理学等。医学类专业通常要求物理+化学，培养周期较长。</p></div>
        <div class="qw-item"><h4>人文 / 社科</h4><p>中国语言文学类、外国语言文学类、历史学类、哲学类、法学类、新聞传播学类、社会学类等。注意选科与长期阅读积累。</p></div>
        <div class="qw-item"><h4>经管 / 教育</h4><p>经济学类、财政学类、金融学类、工商管理类、教育学类、心理学类等。部分专业对数学基础要求较高。</p></div>
      </div></div>
      <div class="qw-card"><h3>志愿填报科普</h3><div class="qw-list">
        <div class="qw-item"><h4>1. 先看位次，再看分数</h4><p>每年试题难度不同，直接比分数容易误判；用全省位次对照往年录取位次更稳妥。</p></div>
        <div class="qw-item"><h4>2. 冲稳保拉开梯度</h4><p>结合近 3 年投档线、位次和专业组要求，把志愿分为冲、稳、保三档，避免全部集中在同一分数段。</p></div>
        <div class="qw-item"><h4>3. 看清选科与体检限制</h4><p>逐条核对高校招生章程中的选考科目、单科成绩、外语语种、身体条件等要求。</p></div>
        <div class="qw-item"><h4>4. 专业组服从调剂要慎重</h4><p>填报前读清专业组内包含哪些专业，确认自己能否接受组内所有可能被调剂的专业。</p></div>
      </div></div>
    </div>`;
    shell('academic', '升学信息', '专业方向、志愿填报方法与官方查询入口，具体招生信息以官方当年发布为准。', body);
  }

  /* ============ 试卷与组卷 ============ */
  async function renderPapers() {
    loading('正在加载试卷…');
    const d = await loadState();
    const list = (d.state.paperTemplates || []).filter(x => x.status !== 'draft' || canManage());
    const body = `${canManage() ? `<div class="qw-card"><h3>新建试卷 / 组卷</h3><div class="qw-form"><div class="qw-form-row"><input class="qw-input" id="paperTitle" placeholder="试卷标题，如：高三数学周测卷"><select class="qw-select" id="paperSubject">${SUBJECTS.map(s => `<option>${s}</option>`).join('')}</select></div><textarea class="qw-textarea" id="paperContent" placeholder="按题号录入题目与答案，例如：&#10;1. 已知函数 f(x)=...&#10;【答案】...&#10;【解析】..."></textarea><button class="qw-btn primary" id="paperCreate">${icon('plus')} 发布试卷</button></div></div>` : ''}
      <div class="qw-list">${list.length ? list.map(p => `<div class="qw-item"><div class="qw-item-head"><div class="qw-row"><span class="qw-chip">${F(p.subject || '综合')}</span><h4>${F(p.title || '未命名试卷')}</h4></div><span class="qw-muted">${fmt(p.createdAt)}</span></div><p class="qw-pre">${F(p.content || '').slice(0, 240)}${(p.content || '').length > 240 ? '…' : ''}</p><div class="qw-row"><button class="qw-btn sm" data-paper-view="${F(p.id)}">查看 / 打印</button>${canManage() ? `<button class="qw-btn sm" data-paper-print="${F(p.id)}">${icon('download')} 导出</button><button class="qw-btn sm danger" data-paper-del="${F(p.id)}">${icon('trash')}</button>` : ''}</div></div>`).join('') : `<div class="qw-empty">还没有已发布试卷。${canManage() ? '教师和最高权限员可以在上方组卷。' : '请等待老师发布试卷。'}</div>`}</div>`;
    shell('papers', '试卷与组卷', '查看已发布试卷，教师与管理员可在线组卷并导出 A4 打印。', body);
    const $ = s => document.querySelector(s);
    if ($('#paperCreate')) $('#paperCreate').onclick = async () => { const title = $('#paperTitle').value.trim(); const content = $('#paperContent').value.trim(); if (!title || !content) return toast('请填写标题和题目内容', 'err'); await create('paperTemplates', { title, subject: $('#paperSubject').value, content, status: 'published' }); toast('试卷已发布'); renderPapers(); };
    document.querySelectorAll('[data-paper-view]').forEach(b => b.onclick = () => { const p = list.find(x => x.id === b.dataset.paperView); if (p) { if (Q().openModal) Q().openModal(`<div class="modal-head"><div><h3>${F(p.title)}</h3><p class="qw-muted">${F(p.subject || '')} · ${fmt(p.createdAt)}</p></div><button class="modal-close" data-close-modal>${icon('close')}</button></div><div class="modal-body"><div class="qw-pre">${F(p.content || '')}</div></div><div class="modal-foot"><button class="qw-btn primary" data-close-modal>关闭</button></div>`, true); } });
    document.querySelectorAll('[data-paper-print]').forEach(b => b.onclick = () => { const p = list.find(x => x.id === b.dataset.paperPrint); if (p) printPaper(p); });
    document.querySelectorAll('[data-paper-del]').forEach(b => b.onclick = async () => { if (!confirm('删除这份试卷？')) return; if (await remove('paperTemplates', b.dataset.paperDel)) renderPapers(); });
  }
  function printPaper(p) {
    const w = window.open('', '_blank'); if (!w) return toast('请允许弹出窗口后再导出', 'err');
    w.document.write(`<!doctype html><html><head><meta charset="utf-8"><title>${F(p.title)}</title><style>body{font-family:"Microsoft YaHei",system-ui,sans-serif;padding:20px;line-height:1.8}h1{font-size:20px;text-align:center}pre{white-space:pre-wrap;font-family:inherit;font-size:14px}@media print{@page{size:A4;margin:15mm}}</style></head><body><h1>${F(p.title)}</h1><pre>${F(p.content || '')}</pre><script>window.onload=function(){setTimeout(function(){window.print()},250)}<\/script></body></html>`); w.document.close();
  }

  window.QW_RENDER_EXTRA = function (page, seg, params) {
    if (!me()) { location.hash = '#/login'; return true; }
    if (page === 'wrong') { renderWrong(); return true; }
    if (page === 'ai') { renderAI(); return true; }
    if (page === 'plans') { renderPlans(); return true; }
    if (page === 'campus') { renderCampus(); return true; }
    if (page === 'tools') { renderTools(); return true; }
    if (page === 'academic') { renderAcademic(); return true; }
    if (page === 'papers') { renderPapers(); return true; }
    return false;
  };
  window.QW_EXTRA_CLEAN = stopPomo;
})();
