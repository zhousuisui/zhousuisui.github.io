/* 清雾 · 全站管理中心（仅 owner） */
(function () {
  'use strict';
  const Q = () => window.QW || {};
  const esc = (s) => (Q().esc ? Q().esc(s == null ? '' : s) : String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c])));
  const icon = (n) => (Q().icon ? Q().icon(n) : '');
  const F = esc;
  const fmt = (ts) => { if (!ts) return '-'; try { return new Date(ts).toLocaleString('zh-CN', { month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit' }); } catch (e) { return '-'; } };
  const ROLE = { user: '普通用户', teacher: '教师', manager: '普通管理员', admin: '超级管理员', owner: '最高权限员' };
  const FLAGS = ['wrongBook', 'aiTutor', 'studyPlans', 'resourceReviews', 'paperBuilder', 'pwaOffline', 'campusFeed', 'treeHole', 'lostFound', 'secondHand', 'clubs', 'toolbox', 'academicInfo', 'points'];
  const FLAG_LABEL = { wrongBook: '错题本', aiTutor: 'AI 答疑', studyPlans: '学习计划', resourceReviews: '资源评价', paperBuilder: '试卷组卷', pwaOffline: 'PWA 离线', campusFeed: '校园动态', treeHole: '匿名树洞', lostFound: '失物招领', secondHand: '二手交换', clubs: '社团活动', toolbox: '工具箱', academicInfo: '升学信息', points: '积分' };
  const TABS = [['overview', '数据总览'], ['users', '用户与权限'], ['learning', '学习数据'], ['content', '社区与资源'], ['papers', '题库与试卷'], ['campus', '校园内容'], ['flags', '功能开关'], ['audit', '审计日志']];
  let tab = 'overview', data = null, loading = false, userQuery = '';
  function me() { try { return Q().currentUser ? Q().currentUser() : null; } catch (e) { return null; } }
  function toast(m, t) { if (Q().toast) Q().toast(m, t || 'ok'); }
  function confirmBox(title, text, onOk, label) { if (Q().openConfirm) Q().openConfirm(title, text, onOk, label || '确认执行', true); else if (window.confirm(title + '\n' + text)) onOk(); }
  async function api(path, opts) { if (!Q().apiFetch) throw new Error('网络组件未就绪'); return Q().apiFetch(path, opts || {}); }
  function ext(col) { return (data && data.ext && Array.isArray(data.ext[col]) ? data.ext[col] : (data && data.ext && data.ext[col] && Array.isArray(data.ext[col].items) ? data.ext[col].items : [])); }
  async function load(force) {
    if (loading) return; loading = true; const app = document.getElementById('app'); if (app && !data) app.innerHTML = `<div class="wrap view"><div class="empty glass" style="margin-top:28px;padding:40px 20px"><b>正在加载全站管理中心…</b></div></div>`;
    try { const d = await api('/api/owner/overview'); data = d || {}; data.ext = data.ext || {}; data.users = data.users || []; data.auditLogs = data.auditLogs || []; data.featureFlags = data.featureFlags || {}; }
    catch (e) { if (app && !data) app.innerHTML = `<div class="wrap view"><div class="empty glass" style="margin-top:28px;padding:40px 20px"><b>加载失败</b><span>${F(e.message || '请稍后重试')}</span><button class="qw-btn" onclick="location.reload()">重新加载</button></div></div>`; toast(e.message || '加载失败', 'err'); }
    loading = false; render();
  }
  function canAccess() { const u = me(); return !!(u && u.role === 'owner'); }
  function shell(body) {
    const u = me(); if (Q().updateChrome) { try { Q().updateChrome('owner', u); } catch (e) {} }
    document.body.className = 'mode-admin'; const h = document.getElementById('siteHeader'), d = document.getElementById('mobileDock'); if (h) h.innerHTML = ''; if (d) d.innerHTML = '';
    const app = document.getElementById('app'); if (!app) return;
    app.innerHTML = `<div class="wrap view"><div class="qo-wrap">
      <div class="qw-head"><div><span class="eyebrow blue">${icon('shield')} 全站管理中心</span><h1>全站管理中心</h1><p>最高权限员专属后台：用户与角色、学习数据、社区资源、题库试卷、校园内容、功能开关与审计日志。</p></div></div>
      <div class="qo-banner"><div><b>${icon('shield')} 最高权限员操作模式</b><span style="opacity:.8;margin-left:8px">全站管理操作都会写入审计日志，请谨慎执行</span></div><div class="qo-row"><a class="qo-btn" href="#/admin">${icon('grid')} 管理后台</a><a class="qo-btn" href="#/exam-system">${icon('doc')} 考试系统</a><a class="qo-btn primary" href="#/home">${icon('home')} 返回用户端</a></div></div>
      <div class="qo-nav">${TABS.map(([k, l]) => `<button class="qo-tab ${tab === k ? 'active' : ''}" data-otab="${k}">${l}</button>`).join('')}</div>
      ${body}</div></div>`;
    app.querySelectorAll('[data-otab]').forEach(b => b.onclick = () => { tab = b.dataset.otab; render(); });
  }
  function render() {
    if (!canAccess()) { shell(`<div class="qo-card"><h3>无权访问</h3><p>全站管理中心仅最高权限员可用。</p></div>`); return; }
    if (!data) { load(); return; }
    if (tab === 'overview') renderOverview();
    else if (tab === 'users') renderUsers();
    else if (tab === 'learning') renderLearning();
    else if (tab === 'content') renderContent();
    else if (tab === 'papers') renderPapers();
    else if (tab === 'campus') renderCampus();
    else if (tab === 'flags') renderFlags();
    else renderAudit();
  }
  function stats() {
    const u = data.users || [], ext = data.ext || {};
    const cnt = k => Array.isArray(ext[k]) ? ext[k].length : 0;
    const pending = (data.reports || []).filter(r => r.status === 'pending').length + cnt('resourceReports');
    return { users: u.length, owners: u.filter(x => x.role === 'owner').length, teachers: u.filter(x => x.role === 'teacher').length, wrong: cnt('wrongQuestions'), ai: cnt('aiChatLogs'), plans: cnt('studyPlans'), posts: (data.posts || []).filter(p => p.status === 'published').length, pending, audits: (data.auditLogs || []).length, campus: cnt('campusPosts') };
  }
  function renderOverview() {
    const s = stats();
    const recent = (data.auditLogs || []).slice().sort((a, b) => (b.createdAt || 0) - (a.createdAt || 0)).slice(0, 8);
    shell(`<div class="qo-grid">
      <div class="qo-stat"><small>注册用户</small><b>${s.users}</b><span class="qo-chip">${s.owners} 位最高权限员 · ${s.teachers} 位教师</span></div>
      <div class="qo-stat"><small>错题总数</small><b>${s.wrong}</b><span class="qo-chip">来自全部用户</span></div>
      <div class="qo-stat"><small>AI 答疑调用</small><b>${s.ai}</b><span class="qo-chip">按天统计见学习数据</span></div>
      <div class="qo-stat"><small>已发布帖子</small><b>${s.posts}</b><span class="qo-chip">待处理举报 ${s.pending}</span></div>
      <div class="qo-stat"><small>校园内容</small><b>${s.campus}</b><span class="qo-chip">动态与树洞</span></div>
      <div class="qo-stat"><small>审计日志</small><b>${s.audits}</b><span class="qo-chip">敏感操作留痕</span></div>
    </div>
    <div class="qo-grid-2">
      <div class="qo-card"><h3>快捷入口</h3><div class="qo-row"><button class="qo-btn primary" data-go="users">用户与权限</button><button class="qo-btn" data-go="learning">学习数据</button><button class="qo-btn" data-go="content">社区与资源</button><button class="qo-btn" data-go="flags">功能开关</button><button class="qo-btn" data-go="audit">审计日志</button></div><p class="qo-muted" style="margin-top:12px">最高权限员自动继承超级管理员、教师端和普通用户全部权限；可在用户管理中任命或撤销其他角色。</p></div>
      <div class="qo-card"><h3>最近审计记录</h3>${recent.length ? `<div class="qo-list">${recent.map(a => `<div class="qo-item"><div class="qo-row"><span class="qo-chip">${F(a.role || a.actorRole || '')}</span><b>${F(a.actorName || a.actor || '系统')}</b><span class="qo-muted">${fmt(a.createdAt)}</span></div><div>${F(a.action || a.module || '')} ${F(a.target || a.targetId || '')}</div></div>`).join('')}</div>` : '<div class="qo-empty">暂无审计记录</div>'}</div>
    </div>`);
    document.querySelectorAll('[data-go]').forEach(b => b.onclick = () => { tab = b.dataset.go; render(); });
  }
  function renderUsers() {
    const users = data.users || [];
    const q = userQuery.trim().toLowerCase();
    const list = users.filter(u => !q || [u.nickname, u.uid, u.phone, u.email, u.role].join(' ').toLowerCase().includes(q));
    shell(`<div class="qo-card"><div class="qo-row" style="justify-content:space-between"><h3 style="margin:0">用户与权限（${users.length}）</h3><div class="qo-row"><input class="qo-input" id="ouSearch" value="${F(userQuery)}" placeholder="按昵称 / UID / 手机号搜索" style="width:230px"><button class="qo-btn" id="ouRefresh">${icon('refresh')} 刷新</button></div></div>
      <div class="qo-table-wrap" style="margin-top:12px"><table class="qo-table"><thead><tr><th>用户</th><th>手机 / 邮箱</th><th>角色</th><th>状态</th><th>操作</th></tr></thead><tbody>
      ${list.map(u => `<tr><td><b>${F(u.nickname || '未命名')}</b><div class="qo-muted">UID ${F(u.uid)} · ${F(u.verified ? '已实名' : '未实名')} · 注册 ${fmt(u.createdAt)}</div></td><td>${F(u.phone || u.email || '-')}</td><td><select class="qo-select" data-role-set="${F(u.uid)}" style="width:122px">${Object.keys(ROLE).map(r => `<option value="${r}" ${u.role === r ? 'selected' : ''}>${ROLE[r]}</option>`).join('')}</select></td><td>${u.banned ? '<span class="qo-chip red">已封禁</span>' : u.blocked ? '<span class="qo-chip warn">限制发言</span>' : '<span class="qo-chip ok">正常</span>'}</td><td><div class="qo-row"><button class="qo-btn" data-u-flag="blocked" data-uid="${F(u.uid)}">${u.blocked ? '解除拉黑' : '拉黑'}</button><button class="qo-btn ${u.banned ? '' : 'danger'}" data-u-flag="banned" data-uid="${F(u.uid)}">${u.banned ? '解封' : '封禁'}</button></div></td></tr>`).join('') || `<tr><td colspan="5" class="qo-empty">没有匹配用户</td></tr>`}
      </tbody></table></div></div>`);
    const $ = s => document.querySelector(s);
    $('#ouSearch').oninput = e => { userQuery = e.target.value; renderUsers(); };
    $('#ouSearch').focus();
    $('#ouRefresh').onclick = () => load(true);
    document.querySelectorAll('[data-role-set]').forEach(sel => sel.onchange = () => { const uid = sel.dataset.roleSet, role = sel.value; const target = users.find(x => String(x.uid) === String(uid)); confirmBox('修改用户角色', `确认把「${target ? target.nickname : uid}」设为「${ROLE[role]}」？`, async () => { try { await api('/api/owner/users/' + encodeURIComponent(uid) + '/role', { method: 'POST', body: { role } }); toast('角色已更新'); await load(true); } catch (e) { toast(e.message || '修改失败', 'err'); sel.value = target ? target.role : 'user'; } }, '确认修改'); });
    document.querySelectorAll('[data-u-flag]').forEach(btn => btn.onclick = () => { const uid = btn.dataset.uid, field = btn.dataset.uFlag; const target = users.find(x => String(x.uid) === String(uid)); const val = field === 'blocked' ? !target.blocked : !target.banned; confirmBox(field === 'blocked' ? (val ? '拉黑用户' : '解除拉黑') : (val ? '封禁账号' : '解除封禁'), `目标：${target.nickname}（UID ${uid}）`, async () => { try { await api('/api/admin/users/' + encodeURIComponent(uid) + '/flag', { method: 'POST', body: { field, value: val } }); toast('操作成功'); await load(true); } catch (e) { toast(e.message || '操作失败', 'err'); } }); });
  }
  function renderLearning() {
    const wrong = ext('wrongQuestions'), plans = ext('studyPlans'), sessions = ext('studySessions'), ai = ext('aiChatLogs');
    const bySub = {}; wrong.forEach(w => bySub[w.subject || '未分类'] = (bySub[w.subject || '未分类'] || 0) + 1);
    const byMastery = {}; wrong.forEach(w => byMastery[w.mastery || 'unmastered'] = (byMastery[w.mastery || 'unmastered'] || 0) + 1);
    const totalMin = sessions.reduce((a, s) => a + (Number(s.minutes) || 0), 0);
    shell(`<div class="qo-grid">
      <div class="qo-stat"><small>错题总数</small><b>${wrong.length}</b><span class="qo-chip">${wrong.filter(w => w.mastery === 'mastered').length} 已掌握</span></div>
      <div class="qo-stat"><small>学习计划</small><b>${plans.length}</b><span class="qo-chip">${plans.filter(p => p.done).length} 已完成</span></div>
      <div class="qo-stat"><small>学习记录</small><b>${sessions.length}</b><span class="qo-chip">${totalMin} 分钟</span></div>
      <div class="qo-stat"><small>AI 答疑记录</small><b>${ai.length}</b><span class="qo-chip">历史留档</span></div>
    </div>
    <div class="qo-grid-2">
      <div class="qo-card"><h3>错题分布</h3><div class="qo-list">${Object.keys(bySub).length ? Object.entries(bySub).sort((a, b) => b[1] - a[1]).map(([k, v]) => `<div class="qo-item"><div class="qo-row" style="justify-content:space-between"><b>${F(k)}</b><span class="qo-chip">${v} 题</span></div></div>`).join('') : '<div class="qo-empty">暂无错题</div>'}</div><p class="qo-muted" style="margin-top:8px">掌握状态：${Object.entries(byMastery).map(([k, v]) => ({ unmastered: '未掌握', reviewing: '复习中', mastered: '已掌握' }[k] || k) + ' ' + v).join(' · ') || '暂无'}</p></div>
      <div class="qo-card"><h3>AI 答疑记录</h3><div class="qo-list" style="max-height:380px;overflow:auto">${ai.length ? ai.slice().sort((a, b) => (b.createdAt || 0) - (a.createdAt || 0)).slice(0, 30).map(a => `<div class="qo-item"><div class="qo-row" style="justify-content:space-between"><span class="qo-chip">${F(a.mode || '答疑')}</span><span class="qo-muted">${fmt(a.createdAt)}</span></div><div class="qo-pre">${F((a.question || a.text || '').slice(0, 160))}</div><button class="qo-btn danger" data-del-ext="aiChatLogs" data-del-id="${F(a.id)}">删除</button></div>`).join('') : '<div class="qo-empty">暂无 AI 记录</div>'}</div></div>
    </div>
    <div class="qo-card"><h3>全部错题（${wrong.length}）</h3><div class="qo-table-wrap"><table class="qo-table"><thead><tr><th>用户</th><th>科目 / 知识点</th><th>题干</th><th>状态</th><th>操作</th></tr></thead><tbody>${wrong.slice().sort((a, b) => (b.createdAt || 0) - (a.createdAt || 0)).slice(0, 120).map(w => { const owner = (data.users || []).find(u => String(u.uid) === String(w.ownerUid)); return `<tr><td>${F(owner ? owner.nickname : w.ownerUid || '-')}</td><td>${F(w.subject || '-')}<div class="qo-muted">${F(w.knowledge || w.chapter || '')}</div></td><td class="qo-pre">${F((w.stem || '').slice(0, 120))}</td><td>${F({ unmastered: '未掌握', reviewing: '复习中', mastered: '已掌握' }[w.mastery || 'unmastered'])}</td><td><button class="qo-btn danger" data-del-ext="wrongQuestions" data-del-id="${F(w.id)}">删除</button></td></tr>`; }).join('') || '<tr><td colspan="5" class="qo-empty">暂无错题</td></tr>'}</tbody></table></div></div>`);
    bindExtDeletes();
  }
  function bindExtDeletes() {
    document.querySelectorAll('[data-del-ext]').forEach(b => b.onclick = () => { confirmBox('删除记录', '确认永久删除这条数据？', async () => { try { await api('/api/ext/' + b.dataset.delExt + '/' + encodeURIComponent(b.dataset.delId), { method: 'DELETE' }); toast('已删除'); await load(true); } catch (e) { toast(e.message || '删除失败', 'err'); } }, '确认删除'); });
  }
  function renderContent() {
    const posts = data.posts || [], comments = data.comments || [], reports = data.reports || [], reviews = ext('resourceReviews'), resReports = ext('resourceReports');
    shell(`<div class="qo-card"><div class="qo-row" style="justify-content:space-between"><h3 style="margin:0">社区帖子（${posts.length}）</h3><button class="qo-btn" onclick="location.reload()">刷新</button></div><div class="qo-table-wrap" style="margin-top:10px"><table class="qo-table"><thead><tr><th>标题</th><th>作者</th><th>状态</th><th>操作</th></tr></thead><tbody>${posts.slice().sort((a, b) => (b.createdAt || 0) - (a.createdAt || 0)).slice(0, 100).map(p => `<tr><td><b>${F(p.title)}</b><div class="qo-muted">${F((p.content || '').slice(0, 80))}</div></td><td>${F(p.authorName || p.authorUid)}</td><td><span class="qo-chip ${p.status === 'published' ? 'ok' : 'warn'}">${F(p.status || 'published')}</span></td><td><div class="qo-row"><button class="qo-btn" data-post-status="${F(p.id)}" data-status="${p.status === 'published' ? 'unpublished' : 'published'}">${p.status === 'published' ? '下架' : '恢复'}</button><button class="qo-btn danger" data-post-status="${F(p.id)}" data-status="deleted">删除</button></div></td></tr>`).join('') || '<tr><td colspan="4" class="qo-empty">暂无帖子</td></tr>'}</tbody></table></div></div>
    <div class="qo-grid-2">
      <div class="qo-card"><h3>举报处理（待处理 ${reports.filter(r => r.status === 'pending').length}）</h3><div class="qo-list">${reports.length ? reports.slice().sort((a, b) => (b.createdAt || 0) - (a.createdAt || 0)).slice(0, 40).map(r => `<div class="qo-item"><div class="qo-row"><span class="qo-chip ${r.status === 'pending' ? 'warn' : 'ok'}">${F(r.status)}</span><b>${F(r.reason || '')}</b><span class="qo-muted">${fmt(r.createdAt)}</span></div><div class="qo-pre">${F(r.targetExcerpt || '')}</div>${r.status === 'pending' ? `<div class="qo-row"><button class="qo-btn" data-report-act="dismiss" data-rid="${F(r.id)}">忽略</button><button class="qo-btn danger" data-report-act="unpublish" data-rid="${F(r.id)}">下架</button><button class="qo-btn danger" data-report-act="delete" data-rid="${F(r.id)}">删除</button></div>` : ''}</div>`).join('') : '<div class="qo-empty">暂无举报</div>'}</div></div>
      <div class="qo-card"><h3>资源评价与失效反馈</h3><div class="qo-list">${[...reviews.map(x => ({ ...x, _c: 'resourceReviews', _label: '评价' })), ...resReports.map(x => ({ ...x, _c: 'resourceReports', _label: '失效反馈' }))].slice(0, 40).map(x => `<div class="qo-item"><div class="qo-row"><span class="qo-chip">${x._label}</span><b>${F(x.resourceName || x.resourceId || '资源')}</b><span class="qo-muted">${'★'.repeat(Number(x.rating) || 0)}</span></div><div class="qo-pre">${F(x.content || x.reason || '')}</div><button class="qo-btn danger" data-del-ext="${x._c}" data-del-id="${F(x.id)}">删除</button></div>`).join('') || '<div class="qo-empty">暂无评价或反馈</div>'}</div></div>
    </div>`);
    bindExtDeletes();
    document.querySelectorAll('[data-post-status]').forEach(b => b.onclick = () => { confirmBox('社区内容管理', `确认将帖子状态改为「${b.dataset.status}」？`, async () => { try { await api('/api/admin/posts/' + encodeURIComponent(b.dataset.postStatus) + '/status', { method: 'POST', body: { status: b.dataset.status } }); toast('已更新'); await load(true); } catch (e) { toast(e.message || '操作失败', 'err'); } }); });
    document.querySelectorAll('[data-report-act]').forEach(b => b.onclick = () => { confirmBox('处理举报', `确认执行「${b.dataset.reportAct}」？`, async () => { try { await api('/api/admin/reports/' + encodeURIComponent(b.dataset.rid) + '/resolve', { method: 'POST', body: { action: b.dataset.reportAct } }); toast('已处理'); await load(true); } catch (e) { toast(e.message || '处理失败', 'err'); } }); });
  }
  function renderPapers() {
    const qb = ext('questionBank'), papers = ext('paperTemplates');
    shell(`<div class="qo-grid-2" style="align-items:start">
      <div class="qo-card"><h3>新增题目</h3><div class="qo-row" style="flex-direction:column;align-items:stretch"><select class="qo-select" id="oqbSubject"><option>数学</option><option>语文</option><option>英语</option><option>物理</option><option>化学</option><option>生物</option><option>政治</option><option>历史</option><option>地理</option></select><input class="qo-input" id="oqbChapter" placeholder="章节 / 知识点"><select class="qo-select" id="oqbDiff"><option>基础</option><option>中等</option><option>压轴</option></select><textarea class="qo-textarea" id="oqbStem" placeholder="题干"></textarea><input class="qo-input" id="oqbAnswer" placeholder="答案"><textarea class="qo-textarea" id="oqbAnalysis" placeholder="解析"></textarea><button class="qo-btn primary" id="oqbAdd">${icon('plus')} 保存题目</button></div></div>
      <div class="qo-card"><h3>题库（${qb.length}）</h3><div class="qo-list" style="max-height:420px;overflow:auto">${qb.slice().reverse().map(q => `<div class="qo-item"><div class="qo-row"><span class="qo-chip">${F(q.subject || '')}</span><span class="qo-muted">${F(q.difficulty || '')} · ${F(q.chapter || '')}</span></div><div class="qo-pre">${F((q.stem || '').slice(0, 160))}</div><div class="qo-muted">答案：${F((q.answer || '').slice(0, 80))}</div><div class="qo-row"><button class="qo-btn danger" data-del-ext="questionBank" data-del-id="${F(q.id)}">删除</button></div></div>`).join('') || '<div class="qo-empty">题库为空</div>'}</div></div>
    </div>
    <div class="qo-card"><h3>试卷（${papers.length}）</h3><div class="qo-table-wrap"><table class="qo-table"><thead><tr><th>标题</th><th>科目</th><th>状态</th><th>创建时间</th><th>操作</th></tr></thead><tbody>${papers.map(p => `<tr><td><b>${F(p.title || '')}</b><div class="qo-muted">${F((p.content || '').slice(0, 80))}</div></td><td>${F(p.subject || '')}</td><td><span class="qo-chip">${F(p.status || 'draft')}</span></td><td>${fmt(p.createdAt)}</td><td><div class="qo-row"><button class="qo-btn danger" data-del-ext="paperTemplates" data-del-id="${F(p.id)}">删除</button></div></td></tr>`).join('') || '<tr><td colspan="5" class="qo-empty">暂无试卷</td></tr>'}</tbody></table></div></div>`);
    bindExtDeletes();
    document.getElementById('oqbAdd').onclick = async () => { const stem = document.getElementById('oqbStem').value.trim(); if (!stem) return toast('请填写题干', 'err'); try { await api('/api/ext/questionBank', { method: 'POST', body: { subject: document.getElementById('oqbSubject').value, chapter: document.getElementById('oqbChapter').value.trim(), difficulty: document.getElementById('oqbDiff').value, stem, answer: document.getElementById('oqbAnswer').value.trim(), analysis: document.getElementById('oqbAnalysis').value.trim(), status: 'published' } }); toast('题目已保存'); await load(true); } catch (e) { toast(e.message || '保存失败', 'err'); } };
  }
  function renderCampus() {
    const posts = ext('campusPosts'), lost = ext('lostFound'), second = ext('secondHand'), clubs = ext('clubs'), acts = ext('activities');
    const card = (col, title, arr, renderItem) => `<div class="qo-card"><h3>${title}（${arr.length}）</h3><div class="qo-list">${arr.length ? arr.slice().reverse().slice(0, 40).map(renderItem).join('') : '<div class="qo-empty">暂无内容</div>'}</div></div>`;
    shell(`<div class="qo-grid-2" style="align-items:start">
      ${card('campusPosts', '校园动态 / 树洞', posts, x => `<div class="qo-item"><div class="qo-row"><span class="qo-chip ${x.type === 'treehole' ? 'warn' : ''}">${x.type === 'treehole' ? '匿名树洞' : '校园动态'}</span><b>${F(x.title || '')}</b><span class="qo-muted">发布者 UID ${F(x.ownerUid || '-')} · ${fmt(x.createdAt)}</span></div><div class="qo-pre">${F((x.body || '').slice(0, 200))}</div><button class="qo-btn danger" data-del-ext="campusPosts" data-del-id="${F(x.id)}">删除</button></div>`)}
      ${card('lostFound', '失物招领', lost, x => `<div class="qo-item"><div class="qo-row"><span class="qo-chip">${F(x.kind || '')}</span><b>${F(x.title || '')}</b><span class="qo-muted">${fmt(x.createdAt)}</span></div><div class="qo-pre">${F(x.desc || '')}</div><button class="qo-btn danger" data-del-ext="lostFound" data-del-id="${F(x.id)}">删除</button></div>`)}
      ${card('secondHand', '二手交换', second, x => `<div class="qo-item"><div class="qo-row"><span class="qo-chip">${F(x.status || '')}</span><b>${F(x.name || '')}</b><span class="qo-muted">¥${F(x.price || 0)} · ${fmt(x.createdAt)}</span></div><button class="qo-btn danger" data-del-ext="secondHand" data-del-id="${F(x.id)}">删除</button></div>`)}
      ${card('clubs', '社团 / 活动', [...clubs, ...acts], x => `<div class="qo-item"><div class="qo-row"><b>${F(x.name || '')}</b><span class="qo-muted">${fmt(x.createdAt)}</span></div><div class="qo-pre">${F((x.desc || '').slice(0, 120))}</div><button class="qo-btn danger" data-del-ext="${clubs.includes(x) ? 'clubs' : 'activities'}" data-del-id="${F(x.id)}">删除</button></div>`)}
    </div>`);
    bindExtDeletes();
  }
  function renderFlags() {
    const flags = data.featureFlags || {};
    shell(`<div class="qo-card"><h3>功能开关</h3><p class="qo-muted">关闭后普通用户和教师端将无法使用对应功能，最高权限员仍可在管理端管理。</p><div class="qo-grid" style="margin-top:12px">${FLAGS.map(k => `<label class="qo-switch"><span>${FLAG_LABEL[k] || k}<div class="qo-muted">${k}</div></span><input type="checkbox" data-flag="${k}" ${flags[k] !== false ? 'checked' : ''}></label>`).join('')}</div></div>`);
    document.querySelectorAll('[data-flag]').forEach(cb => cb.onchange = async () => { const key = cb.dataset.flag, enabled = cb.checked; try { await api('/api/owner/features', { method: 'POST', body: { key, enabled } }); data.featureFlags[key] = enabled; toast((enabled ? '已开启 ' : '已关闭 ') + (FLAG_LABEL[key] || key)); } catch (e) { cb.checked = !enabled; toast(e.message || '修改失败', 'err'); } });
  }
  function renderAudit() {
    const logs = (data.auditLogs || []).slice().sort((a, b) => (b.createdAt || 0) - (a.createdAt || 0));
    shell(`<div class="qo-card"><div class="qo-row" style="justify-content:space-between"><h3 style="margin:0">审计日志（${logs.length}）</h3><button class="qo-btn" id="oaRefresh">${icon('refresh')} 刷新</button></div><div class="qo-table-wrap" style="margin-top:10px"><table class="qo-table"><thead><tr><th>时间</th><th>操作人</th><th>角色</th><th>模块 / 动作</th><th>对象</th><th>详情</th><th>IP</th></tr></thead><tbody>${logs.slice(0, 200).map(a => `<tr><td style="white-space:nowrap">${fmt(a.createdAt)}</td><td>${F(a.actorName || a.by || a.uid || '-')}</td><td><span class="qo-chip">${F(ROLE[a.role || a.actorRole] || a.role || a.actorRole || '-')}</span></td><td>${F([a.module, a.action].filter(Boolean).join(' · '))}</td><td>${F(a.target || a.targetId || '')}</td><td class="qo-pre">${F(a.detail || a.desc || '')}${a.before ? ' 前：' + F(JSON.stringify(a.before)).slice(0, 80) : ''}${a.after ? ' 后：' + F(JSON.stringify(a.after)).slice(0, 80) : ''}</td><td>${F(a.ip || '-')}</td></tr>`).join('') || '<tr><td colspan="7" class="qo-empty">暂无审计日志</td></tr>'}</tbody></table></div></div>`);
    document.getElementById('oaRefresh').onclick = () => load(true);
  }
  window.QW_RENDER_OWNER = function (seg, params) {
    if (!me()) { location.hash = '#/login'; return; }
    if (!canAccess()) { shell(`<div class="qo-card"><h3>无权访问</h3><p>全站管理中心仅对最高权限员开放。</p></div>`); return; }
    if (seg && seg[1] && TABS.some(t => t[0] === seg[1])) tab = seg[1];
    render();
    if (!data && !loading) load();
  };
  window.QW_OWNER_RELOAD = function () { data = null; load(true); };
})();
