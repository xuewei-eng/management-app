export const DB_NAME = 'campus-life-manager';
export const DB_VERSION = 1;

export const ITEM_TYPES = Object.freeze({
  ONE_TIME: '一次性任务',
  ONGOING: '长期持续任务',
  AMBIGUOUS: '模糊/未设置',
  INTEREST: '兴趣收藏',
});

export const LEGACY_TASK_CATEGORIES = Object.freeze({
  UPCOMING: '近期截止的一次性任务',
  ONGOING: '长期持续任务',
  FUTURE: '远期一次性目标',
  CONSIDER: '模糊/待考虑事项',
});

export const DEFAULT_TAGS = Object.freeze(['课程学习', '考试备考', '自我提升', '竞赛与实践', '生活事务', '兴趣与休闲']);

// Records use ISO date strings and UUIDs. Completion is a status only, never a completion timestamp.
export function createTask(values = {}) {
  return {
    id: crypto.randomUUID(), type: 'task', title: '', details: '', dueDate: null, dueTime: null,
    itemType: ITEM_TYPES.AMBIGUOUS, managementCategory: '', priority: null,
    tagIds: [], progressText: '', recommendationPinned: false, status: 'active', createdAt: new Date().toISOString(),
    ...values,
  };
}

// Safe, additive migration. Legacy fields are retained and user data is never cleared.
export function migrateLegacyTask(task) {
  if (task.itemType) return task;
  const legacyCategory = task.category;
  let itemType = ITEM_TYPES.AMBIGUOUS;
  let managementCategory = task.managementCategory ?? '';
  if (legacyCategory === LEGACY_TASK_CATEGORIES.ONGOING) itemType = ITEM_TYPES.ONGOING;
  else if (legacyCategory === LEGACY_TASK_CATEGORIES.UPCOMING || legacyCategory === LEGACY_TASK_CATEGORIES.FUTURE) itemType = ITEM_TYPES.ONE_TIME;
  else if (legacyCategory === LEGACY_TASK_CATEGORIES.CONSIDER) itemType = ITEM_TYPES.AMBIGUOUS;
  else if (legacyCategory) managementCategory ||= legacyCategory;
  else if (task.dueDate) itemType = ITEM_TYPES.ONE_TIME;
  return { ...task, itemType, managementCategory, recommendationPinned: Boolean(task.recommendationPinned) };
}

function localDateText(date) {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
}

function nextMonthBoundary(date) {
  const firstOfMonth = new Date(date.getFullYear(), date.getMonth(), 1);
  const targetMonth = firstOfMonth.getMonth() + 1;
  const lastDay = new Date(firstOfMonth.getFullYear(), targetMonth + 1, 0).getDate();
  return new Date(firstOfMonth.getFullYear(), targetMonth, Math.min(date.getDate(), lastDay));
}

function isTaskOverdue(task, now) {
  if (!task.dueDate) return false;
  if (task.dueTime) return now > new Date(`${task.dueDate}T${task.dueTime}:00`);
  const [year, month, day] = task.dueDate.split('-').map(Number);
  return now >= new Date(year, month - 1, day + 1);
}

function comparePriority(a, b) {
  const rank = { high: 0, medium: 1, low: 2 };
  return (rank[a.priority] ?? 3) - (rank[b.priority] ?? 3);
}

function compareDue(a, b) {
  return (a.dueDate || '9999').localeCompare(b.dueDate || '9999')
    || (a.dueTime || '23:59').localeCompare(b.dueTime || '23:59')
    || comparePriority(a, b);
}

// Pure homepage partitioning: managementCategory never affects placement.
export function getHomeSections(records, now = new Date()) {
  const active = records.filter((task) => task.status === 'active' && task.itemType !== ITEM_TYPES.INTEREST);
  const overdue = active.filter((task) => isTaskOverdue(task, now)).sort(compareDue);
  const overdueIds = new Set(overdue.map((task) => task.id));
  const notOverdue = active.filter((task) => !overdueIds.has(task.id));
  const boundary = localDateText(nextMonthBoundary(new Date(now.getFullYear(), now.getMonth(), now.getDate())));
  const recent = notOverdue.filter((task) => task.itemType === ITEM_TYPES.ONE_TIME && task.dueDate && task.dueDate <= boundary).sort(compareDue);
  const ongoing = notOverdue.filter((task) => task.itemType === ITEM_TYPES.ONGOING)
    .sort((a, b) => comparePriority(a, b) || (a.createdAt || '').localeCompare(b.createdAt || ''));
  const recommendations = notOverdue.filter((task) => task.itemType === ITEM_TYPES.ONE_TIME && !task.dueDate)
    .sort((a, b) => Number(Boolean(b.recommendationPinned)) - Number(Boolean(a.recommendationPinned))
      || comparePriority(a, b) || (a.createdAt || '').localeCompare(b.createdAt || '')).slice(0, 3);
  const future = notOverdue.filter((task) => task.itemType === ITEM_TYPES.ONE_TIME && task.dueDate && task.dueDate > boundary).sort(compareDue);
  return { overdue, recent, ongoing, recommendations, future, monthBoundary: boundary };
}

export function daysUntilDate(dateText, now = new Date()) {
  const [year, month, day] = dateText.split('-').map(Number);
  const target = new Date(year, month - 1, day);
  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  return Math.round((target - today) / 86400000);
}

export function createSchedule(taskId, startAt, endAt) {
  return { id: crypto.randomUUID(), type: 'schedule', taskId, startAt, endAt, status: 'active', canceledByTaskCompletion: false };
}

export function createInterest(values = {}) {
  return { id: crypto.randomUUID(), type: 'interest', title: '', details: '', status: 'active', createdAt: new Date().toISOString(), ...values };
}

export function createGrowthRecord(values = {}) {
  return { id: crypto.randomUUID(), type: 'growth', text: '', date: null, createdAt: new Date().toISOString(), ...values };
}

export function createTag(name) {
  return { id: crypto.randomUUID(), type: 'tag', name };
}

export function createBackup({ tasks = [], schedules = [], interests = [], growthRecords = [], tags = [] }) {
  return { format: 'campus-life-manager-backup', version: 1, exportedAt: new Date().toISOString(), data: { tasks, schedules, interests, growthRecords, tags } };
}

// Merge is ID-only: existing records win, and same-name records with different IDs are imported.
export function mergeById(existing = [], incoming = []) {
  const ids = new Set(existing.map((record) => record.id));
  return [...existing, ...incoming.filter((record) => !ids.has(record.id))];
}
