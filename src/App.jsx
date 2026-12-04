import React, { useEffect, useMemo, useState } from 'react';
import { CalendarDays, Check, ChevronDown, ChevronRight, Circle, Compass, Heart, ListTodo, MoreHorizontal, Pin, Plus, Settings, Sparkles, Trash2, X } from 'lucide-react';
import { createInterest, createTag, createTask, DEFAULT_TAGS, getHomeSections, ITEM_TYPES, migrateLegacyTask, daysUntilDate } from './data/model.js';
import { convertInterestRecord, deleteRecord, getAll, putRecord, putRecords } from './data/db.js';

const tabs = [
  { id: 'today', label: '今天', icon: Sparkles }, { id: 'tasks', label: '任务池', icon: ListTodo },
  { id: 'calendar', label: '日历', icon: CalendarDays }, { id: 'more', label: '更多', icon: MoreHorizontal },
];
const taskTypes = [ITEM_TYPES.ONE_TIME, ITEM_TYPES.ONGOING, ITEM_TYPES.AMBIGUOUS];
const themes = [
  ['white', '纯白'], ['dark', '深色'], ['green', '浅绿色'], ['blue', '浅蓝色'], ['purple', '淡紫色'], ['pink', '淡粉色'],
];
const todayText = () => new Intl.DateTimeFormat('zh-CN', { month: 'long', day: 'numeric', weekday: 'long' }).format(new Date());

function QuickCreateEditor({ initialTitle, onSaveTask, onSaveInterest, onClose }) {
  const [kind, setKind] = useState(ITEM_TYPES.AMBIGUOUS);
  const [form, setForm] = useState({ title: initialTitle || '', details: '', dueDate: '', dueTime: '', priority: '', progressText: '' });
  const [saving, setSaving] = useState(false);
  const update = (key, value) => setForm((current) => ({ ...current, [key]: value }));
  async function submit(event) {
    event.preventDefault();
    const title = form.title.trim();
    if (!title || saving) return;
    setSaving(true);
    try {
      if (kind === ITEM_TYPES.INTEREST) await onSaveInterest({ title, details: form.details.trim() });
      else await onSaveTask({ ...form, title, itemType: kind, dueDate: form.dueDate || null, dueTime: form.dueDate ? form.dueTime || null : null, priority: form.priority || null });
    } finally { setSaving(false); }
  }
  return <div className="modal-backdrop" role="presentation" onMouseDown={(e) => e.target === e.currentTarget && onClose()}><form className="editor" onSubmit={submit}>
    <div className="editor-heading"><div><div className="eyebrow">快速收纳</div><h2>新增事项</h2></div><button type="button" className="icon-button" onClick={onClose} aria-label="关闭"><X size={19}/></button></div>
    <label className="field-label">事项类型<select value={kind} onChange={(e) => setKind(e.target.value)}>{[...taskTypes, ITEM_TYPES.INTEREST].map((itemType) => <option key={itemType}>{itemType}</option>)}</select></label>
    <label className="field-label">{kind === ITEM_TYPES.INTEREST ? '收藏名称' : '任务名称'} <span>必填</span><input autoFocus required maxLength={120} value={form.title} onChange={(e) => update('title', e.target.value)} placeholder={kind === ITEM_TYPES.INTEREST ? '例如：想看的电影' : '例如：完成高数作业'} /></label>
    <label className="field-label">详情<textarea rows={3} value={form.details} onChange={(e) => update('details', e.target.value)} placeholder="选填" /></label>
    {kind !== ITEM_TYPES.INTEREST && <>
      <div className="field-grid"><label className="field-label">截止日期<input type="date" value={form.dueDate} onChange={(e) => { update('dueDate', e.target.value); if (!e.target.value) update('dueTime', ''); }} /></label><label className="field-label">截止时间<input type="time" value={form.dueTime} disabled={!form.dueDate} onChange={(e) => update('dueTime', e.target.value)} /></label></div>
      <label className="field-label">优先级<select value={form.priority} onChange={(e) => update('priority', e.target.value)}><option value="">未设置</option><option value="high">高</option><option value="medium">中</option><option value="low">低</option></select></label>
      {kind === ITEM_TYPES.ONGOING && <label className="field-label">长期任务进度<input value={form.progressText} onChange={(e) => update('progressText', e.target.value)} placeholder="选填" /></label>}
    </>}
    <div className="editor-actions"><button type="button" className="secondary-button" onClick={onClose} disabled={saving}>取消</button><button className="primary-button" type="submit" disabled={saving}>{saving ? '正在保存…' : '保存'}</button></div>
  </form></div>;
}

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
    <label className="field-label">任务名称 <span>必填</span><input autoFocus required maxLength={120} value={form.title} onChange={(e) => update('title', e.target.value)} /></label>
    <label className="field-label">详情<textarea rows={4} value={form.details} onChange={(e) => update('details', e.target.value)} placeholder="备注、通知内容或网址" /></label>
    <div className="field-grid"><label className="field-label">截止日期<input type="date" value={form.dueDate} onChange={(e) => { update('dueDate', e.target.value); if (!e.target.value) update('dueTime', ''); }} /></label><label className="field-label">截止时间<input type="time" value={form.dueTime} disabled={!form.dueDate} onChange={(e) => update('dueTime', e.target.value)} /></label></div>
    <div className="field-grid"><label className="field-label">事项类型<select value={form.itemType} onChange={(e) => update('itemType', e.target.value)}>{taskTypes.map((itemType) => <option key={itemType}>{itemType}</option>)}</select></label><label className="field-label">管理类别（选填）<input value={form.managementCategory} onChange={(e) => update('managementCategory', e.target.value)} placeholder="自定义整理类别" /></label></div>
    <label className="field-label">优先级<select value={form.priority} onChange={(e) => update('priority', e.target.value)}><option value="">未设置</option><option value="high">高</option><option value="medium">中</option><option value="low">低</option></select></label>
    <div className="field-label">内容标签<div className="tag-options">{tags.map((tag) => <label key={tag.id} className="tag-option"><input type="checkbox" checked={form.tagIds.includes(tag.id)} onChange={(e) => update('tagIds', e.target.checked ? [...form.tagIds, tag.id] : form.tagIds.filter((item) => item !== tag.id))}/>{tag.name}</label>)}</div><div className="new-tag-row"><input value={newTag} onChange={(e) => setNewTag(e.target.value)} placeholder="自定义标签"/><button type="button" className="text-button" disabled={!newTag.trim() || savingTag} onClick={async () => { setSavingTag(true); try { const record = await onAddTag(newTag.trim()); if (record) { update('tagIds', [...form.tagIds, record.id]); setNewTag(''); } } finally { setSavingTag(false); } }}>添加</button></div></div>
    {form.itemType === ITEM_TYPES.ONGOING && <label className="field-label">长期任务进度<input value={form.progressText} onChange={(e) => update('progressText', e.target.value)} placeholder="例如：已完成 12/30 次" /></label>}
    <div className="editor-actions"><button type="button" className="secondary-button" onClick={onClose}>取消</button><button className="primary-button" type="submit">保存任务</button></div>
  </form></div>;
}

function InterestEditor({ interest, onSave, onClose }) {
  const [title, setTitle] = useState(interest?.title ?? '');
  const [details, setDetails] = useState(interest?.details ?? '');
  return <div className="modal-backdrop" role="presentation" onMouseDown={(e) => e.target === e.currentTarget && onClose()}><form className="editor" onSubmit={(e) => { e.preventDefault(); if (title.trim()) onSave({ ...interest, title: title.trim(), details: details.trim() }); }}>
    <div className="editor-heading"><div><div className="eyebrow">兴趣收藏</div><h2>{interest ? '编辑收藏' : '新增收藏'}</h2></div><button type="button" className="icon-button" onClick={onClose} aria-label="关闭"><X size={19}/></button></div>
    <label className="field-label">名称 <span>必填</span><input autoFocus required maxLength={120} value={title} onChange={(e) => setTitle(e.target.value)} /></label>
    <label className="field-label">详情<textarea rows={4} value={details} onChange={(e) => setDetails(e.target.value)} placeholder="选填" /></label>
    <div className="editor-actions"><button type="button" className="secondary-button" onClick={onClose}>取消</button><button className="primary-button" type="submit">保存收藏</button></div>
  </form></div>;
}

function deadlineLabel(task, now = new Date()) {
  if (!task.dueDate) return '';
  const days = daysUntilDate(task.dueDate, now);
  if (days < 0) return `已逾期 ${Math.abs(days)} 天`;
  if (days === 0) return task.dueTime && new Date() > new Date(`${task.dueDate}T${task.dueTime}:00`) ? '已逾期 0 天' : '今天截止';
  return `还剩 ${days} 天`;
}

export default function App() {
  const [active, setActive] = useState('today');
  const [tasks, setTasks] = useState([]);
  const [interests, setInterests] = useState([]);
  const [tags, setTags] = useState([]);
  const [draft, setDraft] = useState('');
  const [editorTask, setEditorTask] = useState(undefined);
  const [editorInterest, setEditorInterest] = useState(undefined);
  const [quickCreate, setQuickCreate] = useState(false);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [toast, setToast] = useState('');
  const [futureExpanded, setFutureExpanded] = useState(false);
  const [groupOpen, setGroupOpen] = useState({ recent: true, future: false, ongoing: true, ambiguous: true });
  const [theme, setTheme] = useState(() => localStorage.getItem('campus-life-theme') || 'white');
  const [selectedInterest, setSelectedInterest] = useState(null);
  const [conversionInterest, setConversionInterest] = useState(null);

  useEffect(() => { document.documentElement.dataset.theme = theme; localStorage.setItem('campus-life-theme', theme); }, [theme]);
  useEffect(() => { if (!toast) return undefined; const timeout = window.setTimeout(() => setToast(''), 2600); return () => window.clearTimeout(timeout); }, [toast]);

  async function refreshData() {
    try {
      const [storedTasks, savedTags, savedInterests] = await Promise.all([getAll('tasks'), getAll('tags'), getAll('interests')]);
      const legacyInterests = storedTasks.filter((record) => record.itemType === ITEM_TYPES.INTEREST);
      for (const legacy of legacyInterests) {
        if (!legacy.title?.trim()) continue;
        const migrated = createInterest({ id: legacy.id, title: legacy.title, details: legacy.details || '', status: legacy.status || 'active', createdAt: legacy.createdAt });
        await putRecord('interests', migrated);
        await deleteRecord('tasks', legacy.id);
      }
      const savedTasks = storedTasks.filter((record) => !legacyInterests.some((legacy) => legacy.id === record.id)).map(migrateLegacyTask);
      await Promise.all(savedTasks.filter((task, index) => task !== storedTasks[index]).map((task) => putRecord('tasks', task)));
      const uniqueTags = [...new Map(savedTags.map((tag) => [tag.name.toLocaleLowerCase(), tag])).values()];
      const knownNames = new Set(uniqueTags.map((tag) => tag.name));
      const defaults = DEFAULT_TAGS.filter((name) => !knownNames.has(name)).map((name) => createTag(name));
      await Promise.all(defaults.map((tag) => putRecord('tags', tag)));
      setTags([...uniqueTags, ...defaults]); setTasks(savedTasks); setInterests(savedInterests); setError('');
    } catch (err) { setError(`本地数据读取失败：${err.message}`); }
    finally { setLoading(false); }
  }
  useEffect(() => { refreshData(); }, []);

  async function saveTask(values) {
    try {
      const isNew = !values.id || Boolean(conversionInterest);
      const saved = isNew ? createTask(values) : values;
      if (conversionInterest) {
        await convertInterestRecord(saved, { ...conversionInterest, status: 'converted', convertedTaskId: saved.id });
      } else await putRecord('tasks', saved);
      await refreshData(); setEditorTask(undefined); setQuickCreate(false); setConversionInterest(null); setDraft('');
      setToast(isNew ? '已加入任务池' : '修改已保存');
    } catch (err) { setError(`任务保存失败：${err.message}`); }
  }
  async function saveInterest(values) {
    try {
      const saved = values.id ? values : createInterest(values);
      await putRecord('interests', { ...saved, status: saved.status || 'active' });
      await refreshData(); setEditorInterest(undefined); setQuickCreate(false);
      setToast(values.id ? '修改已保存' : '已加入兴趣收藏');
    } catch (err) { setError(`兴趣收藏保存失败：${err.message}`); }
  }
  async function addTag(name) {
    const existing = tags.find((tag) => tag.name.toLocaleLowerCase() === name.toLocaleLowerCase());
    if (existing) return existing;
    const tag = createTag(name);
    try { await putRecord('tags', tag); setTags((current) => [...current, tag]); return tag; }
    catch (err) { setError(`标签保存失败：${err.message}`); return null; }
  }
  function beginAdd(event) { event?.preventDefault(); setError(''); setQuickCreate(true); }
  async function changeTaskStatus(task, status) {
    try { await putRecord('tasks', { ...task, status }); await refreshData(); }
    catch (err) { setError(`任务更新失败：${err.message}`); }
  }
  async function changeInterestStatus(interest, status) {
    try { await putRecord('interests', { ...interest, status }); await refreshData(); }
    catch (err) { setError(`兴趣收藏更新失败：${err.message}`); }
  }
  async function permanentlyDelete(record, store) {
    if (!window.confirm(`永久删除“${record.title}”？此操作无法恢复。`)) return;
    try { await deleteRecord(store, record.id); await refreshData(); }
    catch (err) { setError(`永久删除失败：${err.message}`); }
  }

  const activeTasks = useMemo(() => tasks.filter((task) => task.status === 'active' && task.itemType !== ITEM_TYPES.INTEREST), [tasks]);
  const doneTasks = useMemo(() => tasks.filter((task) => task.status === 'done'), [tasks]);
  const trashTasks = useMemo(() => tasks.filter((task) => task.status === 'deleted'), [tasks]);
  const activeInterests = useMemo(() => interests.filter((item) => item.status === 'active'), [interests]);
  const trashInterests = useMemo(() => interests.filter((item) => item.status === 'deleted'), [interests]);
  const homeSections = getHomeSections(tasks);
  const dueTasks = [...homeSections.overdue, ...homeSections.recent].sort((a, b) => (a.dueDate || '').localeCompare(b.dueDate || '') || (a.dueTime || '23:59').localeCompare(b.dueTime || '23:59'));
  const nearBoundary = homeSections.monthBoundary;
  const poolGroups = {
    recent: activeTasks.filter((t) => t.itemType === ITEM_TYPES.ONE_TIME && (!t.dueDate || t.dueDate <= nearBoundary)).sort((a,b) => (a.dueDate || '').localeCompare(b.dueDate || '') || a.title.localeCompare(b.title)),
    future: activeTasks.filter((t) => t.itemType === ITEM_TYPES.ONE_TIME && t.dueDate > nearBoundary).sort((a,b) => a.dueDate.localeCompare(b.dueDate) || a.title.localeCompare(b.title)),
    ongoing: activeTasks.filter((t) => t.itemType === ITEM_TYPES.ONGOING).sort((a,b) => a.title.localeCompare(b.title)),
    ambiguous: activeTasks.filter((t) => t.itemType === ITEM_TYPES.AMBIGUOUS || !taskTypes.includes(t.itemType)).sort((a,b) => a.title.localeCompare(b.title)),
  };
  const managementCategories = [...new Set(tasks.map((task) => task.managementCategory?.trim()).filter(Boolean))].sort((a,b) => a.localeCompare(b));

  async function toggleRecommendationPin(task) {
    try { await putRecord('tasks', { ...task, recommendationPinned: !task.recommendationPinned }); await refreshData(); }
    catch (err) { setError(`推荐设置保存失败：${err.message}`); }
  }
  function taskList(items, { trash = false, pinnable = false, compact = false } = {}) {
    return items.length ? <div className="task-list">{items.map((task) => {
      const overdue = task.dueDate && deadlineLabel(task).startsWith('已逾期');
      return <div key={task.id} className={`task-row-wrap ${overdue ? 'overdue-row' : ''}`}>
        <button className={`task-open ${compact ? 'compact-task' : ''}`} onClick={() => setEditorTask(task)}><span className="check-circle"><Circle size={19}/></span><span className="task-copy"><strong>{task.title}</strong><span className="task-meta">{task.priority && <span className={`priority-chip priority-${task.priority}`}>{({ high: '高', medium: '中', low: '低' })[task.priority]}</span>}{task.dueDate && <span className={`deadline-chip ${overdue ? 'deadline-overdue' : ''}`}>{deadlineLabel(task)}</span>}{task.managementCategory && <span className="meta-text">{task.managementCategory}</span>}{(task.tagIds || []).slice(0, 2).map((id) => tags.find((tag) => tag.id === id)?.name).filter(Boolean).map((name) => <span className="tag-chip" key={name}>{name}</span>)}</span>{task.details && <small className="task-details">{task.details}</small>}{task.itemType === ITEM_TYPES.ONGOING && task.progressText && <small>进度：{task.progressText}</small>}</span></button>
        {pinnable && <button className={`complete-button pin-button ${task.recommendationPinned ? 'is-pinned' : ''}`} aria-label={task.recommendationPinned ? '取消固定推荐' : '固定推荐'} onClick={() => toggleRecommendationPin(task)}><Pin size={15}/></button>}
        {trash ? <><button className="restore-button" onClick={() => changeTaskStatus(task, 'active')}>恢复</button><button className="complete-button" aria-label="永久删除" onClick={() => permanentlyDelete(task, 'tasks')}><Trash2 size={15}/></button></> : <><button className="complete-button" aria-label="标记完成" onClick={() => changeTaskStatus(task, 'done')}><Check size={16}/></button><button className="complete-button" aria-label="移入回收站" onClick={() => changeTaskStatus(task, 'deleted')}><Trash2 size={15}/></button></>}
      </div>;
    })}</div> : null;
  }
  function interestList(items, trash = false) {
    return items.length ? <div className="task-list interest-list">{items.map((item) => <div className="interest-card" key={item.id}><button className="interest-main" onClick={() => setSelectedInterest(item)}><Heart size={17}/><span><strong>{item.title}</strong>{item.details && <small>{item.details}</small>}</span></button><div className="row-actions">{trash ? <><button className="restore-button" onClick={() => changeInterestStatus(item, 'active')}>恢复</button><button className="complete-button" aria-label="永久删除收藏" onClick={() => permanentlyDelete(item, 'interests')}><Trash2 size={15}/></button></> : <><button className="text-button" onClick={() => setEditorInterest(item)}>编辑</button><button className="complete-button" aria-label="移入回收站" onClick={() => changeInterestStatus(item, 'deleted')}><Trash2 size={15}/></button></>}</div></div>)}</div> : <div className="hint-card"><p>{trash ? '回收站里没有兴趣收藏' : '还没有兴趣收藏'}</p><span>{trash ? '删除的收藏会在这里保留，之后可以恢复。' : '把想看的书、电影或想玩的游戏先收在这里。'}</span></div>;
  }
  function groupedTasks(groupId, title, items) {
    const open = groupOpen[groupId];
    return <section className="section group-section" key={groupId}><button className="group-toggle" aria-expanded={open} onClick={() => setGroupOpen((current) => ({ ...current, [groupId]: !current[groupId] }))}>{open ? <ChevronDown size={17}/> : <ChevronRight size={17}/>}<strong>{title}</strong><span className="count">{items.length}</span></button>{open && (taskList(items) || <p className="loading-note group-empty">这个分组还没有任务</p>)}</section>;
  }

  return <div className="app-shell">
    <header className="topbar"><button className="brand brand-button" onClick={() => { setActive('today'); setSelectedInterest(null); }} aria-label="回到今天"><span className="brand-mark"><Compass size={19} strokeWidth={2.3}/></span><span>拾序</span></button><span className="topbar-spacer"/></header>
    <main className="content" key={active}>
      {error && <div className="error-note" role="alert">{error}<button className="error-close" onClick={() => setError('')} aria-label="关闭错误提示"><X size={14}/></button></div>}
      {active === 'today' && <>
        <div className="eyebrow">{todayText()}</div><h1>今天，慢慢来。</h1><p className="subtitle">把重要的事放在眼前，其他的交给以后。</p>
        <form className="quick-add" onSubmit={beginAdd}><Plus size={20}/><input value={draft} onChange={(e) => setDraft(e.target.value)} placeholder="先记下一件想做的事…" aria-label="事项名称"/><button className="add-button" type="submit">新增</button></form>
        {loading ? <p className="loading-note">正在读取本地任务…</p> : <>
          <section className="section"><div className="section-heading"><h2>近期截止待办</h2><span className="count">{dueTasks.length}</span></div>{dueTasks.length ? taskList(dueTasks) : <div className="hint-card"><p>近期没有截止任务</p><span>所有逾期任务和一个自然月内截止的任务都会显示在这里。</span></div>}</section>
          <section className="section"><div className="section-heading"><h2>长期持续</h2><span className="count">{homeSections.ongoing.length}</span></div>{taskList(homeSections.ongoing) || <div className="hint-card"><p>暂无长期持续任务</p></div>}</section>
          <section className="section preview-section"><div className="section-heading"><h2>近期可以做</h2><span className="count">{homeSections.recommendations.length}</span><Sparkles size={16} className="muted-icon"/></div>{taskList(homeSections.recommendations, { pinnable: true }) || <div className="hint-card"><p>暂时没有可推荐的一次性任务</p><span>兴趣收藏和未明确行动的事项不会出现在推荐中。</span></div>}</section>
          <section className="section future-section"><button className="future-toggle" aria-expanded={futureExpanded} onClick={() => setFutureExpanded((open) => !open)}><span><strong>远期目标</strong><span className="count">{homeSections.future.length}</span></span>{homeSections.future.length > 0 && <small>最近：{homeSections.future[0].title} · 还剩 {daysUntilDate(homeSections.future[0].dueDate)} 天</small>}<span className="future-action">{futureExpanded ? '收起' : '展开'}</span></button>{futureExpanded && (taskList(homeSections.future) || <div className="hint-card"><p>暂无远期目标</p></div>)}</section>
        </>}
      </>}
      {active === 'tasks' && <><div className="eyebrow">收集与整理</div><h1>任务池</h1><p className="subtitle">大学生活里的待办，都可以先放在这里。</p><button className="quick-add quick-add-button" onClick={beginAdd}><Plus size={20}/><span>添加任务或兴趣收藏</span></button><section className="section"><div className="section-heading"><h2>全部任务</h2><span className="count">{activeTasks.length}</span></div>{loading ? <p className="loading-note">正在读取本地任务…</p> : <div className="group-list">{groupedTasks('recent', '一次性任务 · 近期', poolGroups.recent)}{groupedTasks('future', '一次性任务 · 远期', poolGroups.future)}{groupedTasks('ongoing', '长期持续任务', poolGroups.ongoing)}{groupedTasks('ambiguous', '模糊/未设置', poolGroups.ambiguous)}</div>}{activeTasks.length === 0 && !loading && <div className="empty-card"><span className="empty-icon"><ListTodo size={21}/></span><div><strong>任务池还是空的</strong><p>先记下来，之后再补充日期和细节。</p></div></div>}</section>{managementCategories.length > 0 && <section className="section"><div className="section-heading"><h2>管理类别</h2></div><div className="category-list">{managementCategories.map((name) => <div className="category-row" key={name}><span>{name}</span><button type="button" className="text-button" onClick={async () => { const next = window.prompt('将管理类别改名为：', name)?.trim(); if (!next || next === name) return; try { await putRecords('tasks', tasks.filter((t) => t.managementCategory === name).map((t) => ({ ...t, managementCategory: next }))); await refreshData(); } catch (err) { setError(`类别改名失败：${err.message}`); } }}>改名</button><button type="button" className="text-button category-delete" onClick={async () => { if (!window.confirm(`删除管理类别“${name}”？关联任务会保留。`)) return; try { await putRecords('tasks', tasks.filter((t) => t.managementCategory === name).map((t) => ({ ...t, managementCategory: '' }))); await refreshData(); } catch (err) { setError(`类别删除失败：${err.message}`); } }}>删除</button></div>)}</div></section>}<section className="section"><div className="section-heading"><h2>已完成</h2><span className="count">{doneTasks.length}</span></div>{doneTasks.length ? <div className="task-list">{doneTasks.map((task) => <div className="task-row-wrap" key={task.id}><button className="task-open is-done" onClick={() => setEditorTask(task)}><span className="check-circle"><Check size={15}/></span><span className="task-copy"><strong>{task.title}</strong></span></button><button className="restore-button" onClick={() => changeTaskStatus(task, 'active')}>恢复</button></div>)}</div> : <p className="loading-note">暂无已完成任务</p>}</section><section className="section"><div className="section-heading"><h2>回收站</h2><span className="count">{trashTasks.length + trashInterests.length}</span></div>{trashTasks.length + trashInterests.length ? <div className="task-list">{trashTasks.map((task) => <div className="task-row-wrap" key={task.id}><span className="task-copy trash-title">{task.title}</span><button className="restore-button" onClick={() => changeTaskStatus(task, 'active')}>恢复</button><button className="complete-button" aria-label="永久删除任务" onClick={() => permanentlyDelete(task, 'tasks')}><Trash2 size={15}/></button></div>)}{trashInterests.map((item) => <div className="task-row-wrap" key={item.id}><span className="task-copy trash-title">{item.title}<small>兴趣收藏</small></span><button className="restore-button" onClick={() => changeInterestStatus(item, 'active')}>恢复</button><button className="complete-button" aria-label="永久删除收藏" onClick={() => permanentlyDelete(item, 'interests')}><Trash2 size={15}/></button></div>)}</div> : <p className="loading-note">回收站是空的</p>}</section></>}
      {active === 'interests' && <>{selectedInterest ? <><button className="back-link" onClick={() => setSelectedInterest(null)}>‹ 兴趣收藏</button><div className="eyebrow">收藏详情</div><h1>{selectedInterest.title}</h1><p className="interest-detail">{selectedInterest.details || '还没有补充详情。'}</p><div className="detail-actions"><button className="secondary-button" onClick={() => setEditorInterest(selectedInterest)}>编辑收藏</button><button className="secondary-button" onClick={() => { const seed = createTask({ title: selectedInterest.title, details: selectedInterest.details, itemType: ITEM_TYPES.ONE_TIME }); setConversionInterest(selectedInterest); setEditorTask(seed); }}>转为一次性任务</button><button className="text-button" onClick={async () => { await changeInterestStatus(selectedInterest, 'deleted'); setSelectedInterest(null); }}>移入回收站</button></div></> : <><button className="back-link" onClick={() => setActive('more')}>‹ 更多</button><div className="eyebrow">单独收纳</div><h1>兴趣收藏</h1><p className="subtitle">先收下感兴趣的内容，准备行动时再转成任务。</p><button className="quick-add quick-add-button" onClick={() => setEditorInterest(null)}><Plus size={20}/><span>新增兴趣收藏</span></button><section className="section"><div className="section-heading"><h2>全部收藏</h2><span className="count">{activeInterests.length}</span></div>{interestList(activeInterests)}</section></>}</>}
      {active === 'settings' && <><button className="back-link" onClick={() => setActive('more')}>‹ 更多</button><div className="eyebrow">显示偏好</div><h1>设置</h1><p className="subtitle">主题选择会立即生效，并保存在此设备上。</p><section className="section"><div className="section-heading"><h2>主题</h2></div><div className="theme-options">{themes.map(([value, label]) => <button key={value} className={`theme-option theme-${value} ${theme === value ? 'selected' : ''}`} onClick={() => setTheme(value)} aria-pressed={theme === value}><span className="theme-swatch"/><span>{label}</span>{theme === value && <Check size={15}/>}</button>)}</div></section></>}
      {active === 'calendar' && <><div className="eyebrow">安排一周</div><h1>日历</h1><p className="subtitle">日历安排与任务分开，准备好时再把任务放进时间里。</p><div className="placeholder-card"><CalendarDays size={25}/><strong>周视图将在后续阶段开发</strong><p>这里会呈现周一至周日的安排。当前阶段先搭好页面与数据基础。</p></div></>}
      {active === 'more' && <><div className="eyebrow">你的空间</div><h1>更多</h1><p className="subtitle">成长、兴趣与数据管理入口。</p><div className="menu-list">{[{ label: '长期任务进度统计', icon: '01' }, { label: '成长记录', icon: '02' }, { label: '兴趣收藏', icon: '03', action: () => { setActive('interests'); setSelectedInterest(null); } }, { label: '设置', icon: '04', action: () => setActive('settings') }, { label: '数据管理', icon: '05' }].map((item) => <button className="menu-row menu-button" key={item.label} onClick={item.action || (() => {})}><span className="menu-index">{item.icon}</span><strong>{item.label}</strong><span className="menu-arrow">›</span></button>)}</div></>}
    </main>
    <nav className="bottom-nav" aria-label="主导航">{tabs.map(({ id, label, icon: Icon }) => <button key={id} className={`nav-item ${active === id ? 'active' : ''}`} onClick={() => { setActive(id); setSelectedInterest(null); }} aria-current={active === id ? 'page' : undefined}><Icon size={20} strokeWidth={active === id ? 2.3 : 1.8}/><span>{label}</span></button>)}</nav>
    {quickCreate && <QuickCreateEditor initialTitle={draft} onClose={() => setQuickCreate(false)} onSaveTask={(task) => saveTask(task)} onSaveInterest={(item) => saveInterest(item)}/>}
    {editorTask !== undefined && <TaskEditor task={editorTask} tags={tags} onAddTag={addTag} onClose={() => { setEditorTask(undefined); setConversionInterest(null); }} onSave={saveTask}/>}
    {editorInterest !== undefined && <InterestEditor interest={editorInterest} onClose={() => setEditorInterest(undefined)} onSave={saveInterest}/>}
    {toast && <div className="toast" role="status">{toast}</div>}
  </div>;
}
