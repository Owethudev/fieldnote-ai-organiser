export const LIMITS = { text: 10000, summary: 1200, title: 200, owner: 120, tasks: 15 };
export const priorities = ['low', 'normal', 'high'];
export const isObject = (value) => !!value && typeof value === 'object' && !Array.isArray(value);
export const isText = (value, max) => typeof value === 'string' && value.trim().length > 0 && value.length <= max;
export const isDate = (value) => {
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value) || value.startsWith('0000')) return false;
  const date = new Date(value + 'T00:00:00Z');
  return Number.isFinite(date.valueOf()) && date.toISOString().slice(0, 10) === value;
};
export const isId = (value) => typeof value === 'string' && /^[a-f0-9]{24}$/i.test(value);

export function taskChanges(raw) {
  if (!isObject(raw) || !Object.keys(raw).length) return null;
  const checks = {
    title: (v) => isText(v, LIMITS.title),
    owner: (v) => v === null || isText(v, LIMITS.owner),
    dueDate: (v) => v === null || isDate(v),
    priority: (v) => priorities.includes(v),
    completed: (v) => typeof v === 'boolean',
  };
  if (!Object.entries(raw).every(([key, value]) => Object.hasOwn(checks, key) && checks[key](value))) return null;
  return Object.fromEntries(Object.entries(raw).map(([key, value]) => [key, typeof value === 'string' ? value.trim() : value]));
}
