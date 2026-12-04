import React, { useEffect, useMemo, useState } from 'react';
import { CalendarDays, Check, Circle, Compass, ListTodo, MoreHorizontal, Pin, Plus, Sparkles, Trash2, X } from 'lucide-react';
import { createTag, createTask, DEFAULT_TAGS, getHomeSections, ITEM_TYPES, migrateLegacyTask, daysUntilDate } from './data/model.js';
import { deleteRecord, getAll, putRecord, putRecords } from './data/db.js';

const tabs = [
  { id: 'today', label: '今天', icon: Sparkles }, { id: 'tasks', label: '任务池', icon: ListTodo },
  { id: 'calendar', label: '日历', icon: CalendarDays }, { id: 'more', label: '更多', icon: MoreHorizontal },
];
const itemTypes = [ITEM_TYPES.ONE_TIME, ITEM_TYPES.ONGOING, ITEM_TYPES.AMBIGUOUS];

function TaskEditor({ task, tags, onAddTag, onSave, onClose }) {
  const [form, setForm] = useState(() => ({ title: task?.title ?? '', details: task?.details ?? '', dueDate: task?.dueDate ?? '', dueTime: task?.dueTime ?? '', itemType: task?.itemType ?? ITEM_TYPES.AMBIGUOUS, managementCategory: task?.managementCategory ?? '', priority: task?.priority ?? '', tagIds: task?.tagIds ?? [], progressText: task?.progressText ?? '' }));
  const [newTag, setNewTag] = useState('');
  const [savingTag, setSavingTag] = useState(false);
  const update = (key, value) => setForm((current) => ({ ...current, [key]: value }));
  function submit(event) {
    event.preventDefault();
    const title = form.title.trim();
    if (!title) return;
    onSave({ ...task, ...form, title, dueDate: form.dueDate || null, dueTime: form.dueDate ? (form.dueTime || null) : null, managementCategory: form.managementCategory.trim(), priority: form.priority || null, status: task?.status ?? 'active', type: 'task' });
  }
  return <div className="modal-backdrop" role="presentation" onMouseDown={(e) => e.target === e.currentTarget && onClose()}><form className="editor" onSubmit={submit}>
    <div className="editor-heading"><div><div className="eyebrow">任务详情</div><h2>{task ? '编辑任务' : '新增任务'}</h2></div><button type="button" className="icon-button" onClick={onClose} aria-label="关闭"><X size={19}/></button></div>
    <label className="field-label">任务名称 <span>必填</span><input autoFocus required maxLength={120} value={form.title} onChange={(e) => update('title', e.target.value)} placeholder="例如：完成高数作业" /></label>
    <label className="field-label">详情<textarea rows={4} value={form.details} onChange={(e) => update('details', e.target.value)} placeholder="备注、通知内容或网址" /></label>
    <div className="field-grid"><label className="field-label">截止日期<input type="date" value={form.dueDate} onChange={(e) => { update('dueDate', e.target.value); if (!e.target.value) update('dueTime', ''); }} /></label><label className="field-label">截止时间<input type="time" value={form.dueTime} disabled={!form.dueDate} onChange={(e) => update('dueTime', e.target.value)} /></label></div>
    <div className="field-grid"><label className="field-label">事项类型<select value={form.itemType} onChange={(e) => update('itemType', e.target.value)}>{itemTypes.map((itemType) => <option key={itemType}>{itemType}</option>)}</select></label><label className="field-label">管理类别（选填）<input value={form.managementCategory} onChange={(e) => update('managementCategory', e.target.value)} placeholder="自定义整理类别" /></label></div>
    <label className="field-label">优先级<select value={form.priority} onChange={(e) => update('priority', e.target.value)}><option value="">未设置</option><option value="high">高</option><option value="medium">中</option><option value="low">低</option></select></label>
    <div className="field-label">内容标签<div className="tag-options">{tags.map((tag) => <label key={tag.id} className="tag-option"><input type="checkbox" checked={form.tagIds.includes(tag.id)} onChange={(e) => update('tagIds', e.target.checked ? [...form.tagIds, tag.id] : form.tagIds.filter((item) => item !== tag.id))}/>{tag.name}</label>)}</div><div className="new-tag-row"><input value={newTag} onChange={(e) => setNewTag(e.target.value)} placeholder="自定义标签"/><button type="button" className="text-button" disabled={!newTag.trim() || savingTag} onClick={async () => { setSavingTag(true); try { const record = await onAddTag(newTag.trim()); if (record) { update('tagIds', [...form.tagIds, record.id]); setNewTag(''); } } finally { setSavingTag(false); } }}>添加</button></div></div>
    {form.itemType === ITEM_TYPES.ONGOING && <label className="field-label">长期任务进度<input value={form.progressText} onChange={(e) => update('progressText', e.target.value)} placeholder="例如：已完成 12/30 次" /></label>}
    <div className="editor-actions"><button type="button" className="secondary-button" onClick={onClose}>取消</button><button className="primary-button" type="submit">保存任务</button></div>
  </form></div>;
}

export default function App() {
  const [active, setActive] = useState('today');
  const [tasks, setTasks] = useState([]);
  const [tags, setTags] = useState([]);
  const [draft, setDraft] = useState('');
  const [editorTask, setEditorTask] = useState(undefined);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [futureExpanded, setFutureExpanded] = useState(false);
  const today = new Intl.DateTimeFormat('zh-CN', { month: 'long', day: 'numeric', weekday: 'long' }).format(new Date());

  async function refreshTasks() {
    try {
      const [storedTasks, savedTags] = await Promise.all([getAll('tasks'), getAll('tags')]);
      const savedTasks = storedTasks.map(migrateLegacyTask);
      await Promise.all(savedTasks.filter((task, index) => task !== storedTasks[index]).map((task) => putRecord('tasks', task)));
      const uniqueTags = [...new Map(savedTags.map((tag) => [tag.name.toLocaleLowerCase(), tag])).values()];
      const knownNames = new Set(uniqueTags.map((tag) => tag.name));
      const defaults = DEFAULT_TAGS.filter((name) => !knownNames.has(name)).map((name) => createTag(name));
      await Promise.all(defaults.map((tag) => putRecord('tags', tag)));
      setTags([...uniqueTags, ...defaults]); setTasks(savedTasks); setError('');
    }
    catch (err) { setError(`本地数据读取失败：${err.message}`); }
    finally { setLoading(false); }
  }
  useEffect(() => { refreshTasks(); }, []);

  async function saveTask(values) {
    try {
      const normalized = values;
      const existing = values.id ? normalized : createTask(normalized);
      await putRecord('tasks', existing);
      await refreshTasks(); setEditorTask(undefined); setDraft('');
    } catch (err) { setError(`任务保存失败：${err.message}`); }
  }
  async function addTag(name) {
    const existing = tags.find((tag) => tag.name.toLocaleLowerCase() === name.toLocaleLowerCase());
    if (existing) return existing;
    const tag = createTag(name);
    try { await putRecord('tags', tag); setTags((current) => [...current, tag]); return tag; }
    catch (err) { setError(`标签保存失败：${err.message}`); return null; }
  }
  function addTask(event) { event.preventDefault(); if (!draft.trim()) return; setEditorTask(createTask({ title: draft.trim() })); }
  async function changeStatus(task, status) {
    try { await putRecord('tasks', { ...task, status }); await refreshTasks(); }
    catch (err) { setError(`任务更新失败：${err.message}`); }
  }
  async function permanentlyDelete(task) {
    if (!window.confirm(`永久删除“${task.title}”？此操作无法恢复。`)) return;
    try { await deleteRecord('tasks', task.id); await refreshTasks(); }
    catch (err) { setError(`任务删除失败：${err.message}`); }
  }
  async function renameManagementCategory(currentName) {
    const nextName = window.prompt('将管理类别改名为：', currentName)?.trim();
    if (!nextName || nextName === currentName) return;
    try {
      const updated = tasks.filter((task) => task.managementCategory === currentName).map((task) => ({ ...task, managementCategory: nextName }));
      await putRecords('tasks', updated); await refreshTasks();
    } catch (err) { setError(`类别改名失败：${err.message}`); }
  }
  async function deleteManagementCategory(name) {
    if (!window.confirm(`删除管理类别“${name}”？关联任务会保留，只移除该类别。`)) return;
    try {
      const updated = tasks.filter((task) => task.managementCategory === name).map((task) => ({ ...task, managementCategory: '' }));
      await putRecords('tasks', updated); await refreshTasks();
    } catch (err) { setError(`类别删除失败：${err.message}`); }
  }
  const activeTasks = useMemo(() => tasks.filter((task) => task.status === 'active' && task.itemType !== ITEM_TYPES.INTEREST), [tasks]);
  const trashTasks = useMemo(() => tasks.filter((task) => task.status === 'deleted'), [tasks]);
  const doneTasks = useMemo(() => tasks.filter((task) => task.status === 'done'), [tasks]);
  const homeSections = getHomeSections(tasks);
  const { overdue: overdueTasks, recent: recentTasks, ongoing: ongoingTasks, recommendations: recommendedTasks, future: futureTasks } = homeSections;
  const poolTasks = [...activeTasks].sort((a, b) => (a.managementCategory || '').localeCompare(b.managementCategory || '') || a.title.localeCompare(b.title));
  const managementCategories = [...new Set(tasks.map((task) => task.managementCategory?.trim()).filter(Boolean))].sort((a, b) => a.localeCompare(b));

  async function toggleRecommendationPin(task) {
    try { await putRecord('tasks', { ...task, recommendationPinned: !task.recommendationPinned }); await refreshTasks(); }
    catch (err) { setError(`推荐设置保存失败：${err.message}`); }
  }

  function taskList(items, { trash = false, pinnable = false, overdue = false, ongoing = false } = {}) {
    return items.length ? <div className="task-list">{items.map((task) => <div key={task.id} className={`task-row-wrap ${overdue ? 'overdue-row' : ''}`}>
      <button className="task-open" onClick={() => setEditorTask(task)}><span className="check-circle"><Circle size={19}/></span><span className="task-copy"><strong>{task.title}</strong>{task.managementCategory && <small>{task.managementCategory}</small>}{overdue && <small className="overdue-label">已逾期</small>}{task.dueDate && <small>{task.dueDate}{task.dueTime ? ` · ${task.dueTime}` : ''}</small>}{task.priority && <small>优先级：{{ high: '高', medium: '中', low: '低' }[task.priority]}</small>}{task.details && <small className="task-details">{task.details}</small>}{ongoing && task.progressText && <small>进度：{task.progressText}</small>}</span></button>
      {pinnable && <button className={`complete-button pin-button ${task.recommendationPinned ? 'is-pinned' : ''}`} aria-label={task.recommendationPinned ? '取消固定推荐' : '固定推荐'} title={task.recommendationPinned ? '取消固定推荐' : '固定推荐'} onClick={() => toggleRecommendationPin(task)}><Pin size={15}/></button>}
      {trash ? <button className="restore-button" onClick={() => changeStatus(task, 'active')}>恢复</button> : <><button className="complete-button" aria-label="标记完成" onClick={() => changeStatus(task, 'done')}><Check size={16}/></button><button className="complete-button" aria-label="移入回收站" onClick={() => changeStatus(task, 'deleted')}><Trash2 size={15}/></button></>}
    </div>)}</div> : null;
  }

  return <div className="app-shell">
    <header className="topbar"><a className="brand" href="#today" onClick={() => setActive('today')} aria-label="回到今天"><span className="brand-mark"><Compass size={19} strokeWidth={2.3}/></span><span>校园日常</span></a><button className="avatar" aria-label="个人资料">同</button></header>
    <main className="content" key={active}>
      {error && <div className="error-note" role="alert">{error}</div>}
      {active === 'today' && <>
        <div className="eyebrow">{today}</div><h1>今天，慢慢来。</h1><p className="subtitle">把重要的事放在眼前，其他的交给以后。</p>
        <form className="quick-add" onSubmit={addTask}><Plus size={20}/><input value={draft} onChange={(e) => setDraft(e.target.value)} placeholder="先记下一件想做的事…" aria-label="任务名称"/>{draft.trim() && <button className="add-button" type="submit">添加</button>}</form>
        {loading ? <p className="loading-note">正在读取本地任务…</p> : <>
          <section className="section"><div className="section-heading"><h2>已逾期</h2><span className="count">{overdueTasks.length}</span></div>{taskList(overdueTasks, { overdue: true }) || <div className="hint-card"><p>目前没有逾期任务</p></div>}</section>
          <section className="section"><div className="section-heading"><h2>近期截止待办</h2><span className="count">{recentTasks.length}</span></div>{taskList(recentTasks) || <div className="hint-card"><p>近期没有截止任务</p></div>}</section>
          <section className="section"><div className="section-heading"><h2>长期持续</h2><span className="count">{ongoingTasks.length}</span></div>{taskList(ongoingTasks, { ongoing: true }) || <div className="hint-card"><p>暂无长期持续任务</p></div>}</section>
          <section className="section preview-section"><div className="section-heading"><h2>近期可以做</h2><span className="count">{recommendedTasks.length}</span><Sparkles size={16} className="muted-icon"/></div>{taskList(recommendedTasks, { pinnable: true }) || <div className="hint-card"><p>暂时没有可推荐的一次性任务</p><span>将行动明确的一次性任务设为“模糊/未设置”以外的事项类型，并保持无截止日期。</span></div>}</section>
          <section className="section future-section"><button className="future-toggle" aria-expanded={futureExpanded} onClick={() => setFutureExpanded((open) => !open)}><span><strong>远期目标</strong><span className="count">{futureTasks.length}</span></span>{futureTasks.length > 0 && <small>最近：{futureTasks[0].title} · 还剩 {daysUntilDate(futureTasks[0].dueDate)} 天</small>}<span className="future-action">{futureExpanded ? '收起' : '展开'}</span></button>{futureExpanded && (taskList(futureTasks) || <div className="hint-card"><p>暂无远期目标</p></div>)}</section>
        </>}
      </>}
      {active === 'tasks' && <><div className="eyebrow">收集与整理</div><h1>任务池</h1><p className="subtitle">大学生活里的待办，都可以先放在这里。</p><form className="quick-add" onSubmit={addTask}><Plus size={20}/><input value={draft} onChange={(e) => setDraft(e.target.value)} placeholder="添加一个任务…" aria-label="任务名称"/>{draft.trim() && <button className="add-button" type="submit">添加</button>}</form><section className="section"><div className="section-heading"><h2>全部任务</h2><span className="count">{activeTasks.length}</span></div>{loading ? <p className="loading-note">正在读取本地任务…</p> : taskList(poolTasks) || <div className="empty-card"><span className="empty-icon"><ListTodo size={21}/></span><div><strong>任务池还是空的</strong><p>先记下来，之后再补充日期和细节。</p></div></div>}</section>{managementCategories.length > 0 && <section className="section"><div className="section-heading"><h2>管理类别</h2></div><div className="category-list">{managementCategories.map((name) => <div className="category-row" key={name}><span>{name}</span><button type="button" className="text-button" onClick={() => renameManagementCategory(name)}>改名</button><button type="button" className="text-button category-delete" onClick={() => deleteManagementCategory(name)}>删除</button></div>)}</div></section>}<section className="section"><div className="section-heading"><h2>已完成</h2><span className="count">{doneTasks.length}</span></div>{doneTasks.length ? <div className="task-list">{doneTasks.map((task) => <div className="task-row-wrap" key={task.id}><button className="task-open is-done" onClick={() => setEditorTask(task)}><span className="check-circle"><Check size={15}/></span><span className="task-copy"><strong>{task.title}</strong></span></button><button className="restore-button" onClick={() => changeStatus(task, 'active')}>恢复</button></div>)}</div> : <p className="loading-note">暂无已完成任务</p>}</section><section className="section"><div className="section-heading"><h2>回收站</h2><span className="count">{trashTasks.length}</span></div>{trashTasks.length ? <div className="task-list">{trashTasks.map((task) => <div className="task-row-wrap" key={task.id}><span className="task-copy trash-title">{task.title}</span><button className="restore-button" onClick={() => changeStatus(task, 'active')}>恢复</button><button className="complete-button" aria-label="永久删除" onClick={() => permanentlyDelete(task)}><Trash2 size={15}/></button></div>)}</div> : <p className="loading-note">回收站是空的</p>}</section></>}
      {active === 'calendar' && <><div className="eyebrow">安排一周</div><h1>日历</h1><p className="subtitle">日历安排与任务分开，准备好时再把任务放进时间里。</p><div className="placeholder-card"><CalendarDays size={25}/><strong>周视图将在后续阶段开发</strong><p>这里会呈现周一至周日的安排。当前阶段先搭好页面与数据基础。</p></div></>}
      {active === 'more' && <><div className="eyebrow">你的空间</div><h1>更多</h1><p className="subtitle">成长、兴趣与数据管理入口。</p><div className="menu-list">{['长期任务进度统计', '成长记录', '兴趣收藏', '数据管理'].map((item, index) => <div className="menu-row" key={item}><span className="menu-index">0{index + 1}</span><strong>{item}</strong><span className="menu-arrow">›</span></div>)}</div><p className="coming-note">这些页面会在基础数据结构上逐步接入。</p></>}
    </main>
    <nav className="bottom-nav" aria-label="主导航">{tabs.map(({ id, label, icon: Icon }) => <button key={id} className={`nav-item ${active === id ? 'active' : ''}`} onClick={() => setActive(id)} aria-current={active === id ? 'page' : undefined}><Icon size={20} strokeWidth={active === id ? 2.3 : 1.8}/><span>{label}</span></button>)}</nav>
    {editorTask !== undefined && <TaskEditor task={editorTask} tags={tags} onAddTag={addTag} onClose={() => setEditorTask(undefined)} onSave={saveTask}/>}
  </div>;
}
