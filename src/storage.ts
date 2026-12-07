const SETTINGS_KEY = 'focus-timer.settings';
const TASK_KEY = 'focus-timer.task';
const TODAY_KEY = 'focus-timer.today';

export interface Settings {
  focusMin: number;
  breakMin: number;
}

export const DEFAULT_SETTINGS: Settings = { focusMin: 25, breakMin: 5 };

interface TodayRecord {
  date: string;
  count: number;
}

function readJson(key: string): unknown {
  try {
    const raw = localStorage.getItem(key);
    if (!raw) return null;
    return JSON.parse(raw) as unknown;
  } catch {
    return null;
  }
}

function clampInt(value: unknown, min: number, max: number, fallback: number): number {
  const n = typeof value === 'number' ? value : Number(value);
  if (!Number.isInteger(n) || n < min || n > max) return fallback;
  return n;
}

export function loadSettings(): Settings {
  const parsed = readJson(SETTINGS_KEY);
  if (!parsed || typeof parsed !== 'object') return { ...DEFAULT_SETTINGS };
  const record = parsed as Partial<Settings>;
  return {
    focusMin: clampInt(record.focusMin, 1, 180, DEFAULT_SETTINGS.focusMin),
    breakMin: clampInt(record.breakMin, 1, 60, DEFAULT_SETTINGS.breakMin),
  };
}

export function saveSettings(settings: Settings): void {
  try {
    localStorage.setItem(SETTINGS_KEY, JSON.stringify(settings));
  } catch {
    // The timer still runs for this visit if storage is blocked.
  }
}

export function loadTask(): string {
  try {
    return localStorage.getItem(TASK_KEY) ?? '';
  } catch {
    return '';
  }
}

export function saveTask(task: string): void {
  try {
    localStorage.setItem(TASK_KEY, task);
  } catch {
    // Ignore quota and private-mode failures.
  }
}

export function localDate(now = new Date()): string {
  const month = String(now.getMonth() + 1).padStart(2, '0');
  const day = String(now.getDate()).padStart(2, '0');
  return `${now.getFullYear()}-${month}-${day}`;
}

export function loadToday(now = new Date()): number {
  const parsed = readJson(TODAY_KEY);
  if (!parsed || typeof parsed !== 'object') return 0;
  const record = parsed as Partial<TodayRecord>;
  if (record.date !== localDate(now)) return 0;
  if (!Number.isInteger(record.count) || (record.count ?? 0) < 0) return 0;
  return record.count ?? 0;
}

export function incrementToday(now = new Date()): number {
  const count = loadToday(now) + 1;
  try {
    localStorage.setItem(TODAY_KEY, JSON.stringify({ date: localDate(now), count }));
  } catch {
    // The on-screen count still updates for this visit.
  }
  return count;
}

export function todayLabel(count: number): string {
  const noun = count === 1 ? 'focus block' : 'focus blocks';
  return `${count} ${noun} today`;
}
