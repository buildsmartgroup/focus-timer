import './style.css';
import { unlockAudio, playChime } from './audio';
import { pipSupported, syncPip, togglePip, type PipModel } from './pip';
import {
  incrementToday,
  loadSettings,
  loadTask,
  loadToday,
  saveSettings,
  saveTask,
  todayLabel,
  type Settings,
} from './storage';
import { FocusTimer, formatTime, modeTitle, type Mode, type TimerSnapshot } from './timer';

const TEST_MS = 5_000;
const testMode = new URLSearchParams(location.search).get('test') === '1';

const savedSettings = loadSettings();
const timer = new FocusTimer(
  testMode
    ? { focusMs: TEST_MS, breakMs: TEST_MS }
    : toDurations(savedSettings),
);

const taskInput = el<HTMLInputElement>('task');
const timeEl = el<HTMLElement>('time');
const modeLabel = el<HTMLElement>('mode-label');
const amberNote = el<HTMLElement>('amber-note');
const bar = el<HTMLElement>('bar');
const barFill = el<HTMLElement>('bar-fill');
const startBtn = el<HTMLButtonElement>('start');
const resetBtn = el<HTMLButtonElement>('reset');
const todayEl = el<HTMLElement>('today');
const settingsBtn = el<HTMLButtonElement>('settings-btn');
const popBtn = el<HTMLButtonElement>('popout');
const testNote = el<HTMLElement>('test-note');
const dialog = el<HTMLDialogElement>('settings-dialog');
const form = el<HTMLFormElement>('settings-form');
const focusInput = el<HTMLInputElement>('focus-min');
const breakInput = el<HTMLInputElement>('break-min');
const errorEl = el<HTMLElement>('settings-error');
const flashEl = el<HTMLElement>('flash');
const live = el<HTMLElement>('live');
const themeMeta = document.getElementById('theme-color');

let askedNotification = false;
let amberAnnounced = false;
let finishing = false;

taskInput.value = loadTask();
todayEl.textContent = todayLabel(loadToday());
testNote.hidden = !testMode;

taskInput.addEventListener('input', () => {
  saveTask(taskInput.value);
  render();
});

taskInput.addEventListener('keydown', (event) => {
  if (event.key !== 'Enter') return;
  event.preventDefault();
  taskInput.blur();
});

startBtn.addEventListener('click', onToggle);
resetBtn.addEventListener('click', () => {
  timer.reset();
  render();
});

document.addEventListener('keydown', (event) => {
  if (event.code !== 'Space' || event.repeat) return;
  if (dialog.open) return;
  const target = event.target;
  if (target instanceof HTMLElement && target.closest('input, textarea, select, [contenteditable="true"]')) {
    return;
  }
  event.preventDefault();
  onToggle();
});

settingsBtn.addEventListener('click', openSettings);
form.addEventListener('submit', onSaveSettings);
el<HTMLButtonElement>('cancel-settings').addEventListener('click', () => dialog.close());
dialog.addEventListener('click', (event) => {
  if (event.target === dialog) dialog.close();
});

if (pipSupported()) {
  popBtn.hidden = false;
  popBtn.addEventListener('click', () => {
    void togglePip(pipModel(timer.snapshot(Date.now())), (open) => {
      popBtn.textContent = open ? 'Close pop-out' : 'Pop out';
    }).catch(() => {
      live.textContent = 'Could not open the mini timer.';
    });
  });
}

document.addEventListener('visibilitychange', () => {
  if (document.visibilityState !== 'visible') return;
  const done = timer.tick(Date.now());
  if (done) beginCompletion(timer.snapshot(Date.now()).mode);
  render();
});

window.setInterval(() => {
  const done = timer.tick(Date.now());
  if (done) beginCompletion(timer.snapshot(Date.now()).mode);
  render();
}, 200);

ensureDeskWindow();
render();
registerServiceWorker();

function onToggle(): void {
  const phase = timer.snapshot(Date.now()).phase;
  if (phase === 'completing') return;
  if (phase === 'running') {
    timer.pause(Date.now());
    render();
    return;
  }
  unlockAudio();
  askNotification();
  timer.start(Date.now());
  render();
}

function openSettings(): void {
  const current = loadSettings();
  focusInput.value = String(current.focusMin);
  breakInput.value = String(current.breakMin);
  errorEl.textContent = '';
  dialog.showModal();
  focusInput.focus();
}

function onSaveSettings(event: Event): void {
  event.preventDefault();
  const focusMin = Number(focusInput.value);
  const breakMin = Number(breakInput.value);
  if (!wholeMinute(focusMin, 1, 180) || !wholeMinute(breakMin, 1, 60)) {
    errorEl.textContent = 'Enter whole minutes: focus 1–180, break 1–60.';
    return;
  }
  const next: Settings = { focusMin, breakMin };
  saveSettings(next);
  // ?test=1 only shortens this visit. Saved lengths stay as entered.
  if (!testMode) timer.setDurations(toDurations(next));
  dialog.close();
  render();
}

function beginCompletion(finished: Mode): void {
  if (finishing) return;
  finishing = true;
  playChime();
  if (finished === 'focus') todayEl.textContent = todayLabel(incrementToday());
  notify(finished);
  document.body.classList.add('is-flashing');
  live.textContent =
    finished === 'focus'
      ? 'Focus block complete. Break starting.'
      : 'Break finished. Press start when you are ready to focus.';

  let settled = false;
  const timeout = window.setTimeout(finish, 2000);
  flashEl.addEventListener('animationend', finish);

  function finish(): void {
    if (settled) return;
    settled = true;
    window.clearTimeout(timeout);
    flashEl.removeEventListener('animationend', finish);
    document.body.classList.remove('is-flashing');
    const { autoStart } = timer.advance();
    if (autoStart) timer.start(Date.now());
    finishing = false;
    render();
  }
}

function render(): void {
  const now = Date.now();
  const snap = timer.snapshot(now);
  const label = formatTime(snap.remainingMs);
  const showAmber = snap.amber && snap.remainingMs > 0 && snap.phase !== 'completing';

  timeEl.textContent = label;
  const totalSeconds = Math.max(0, Math.ceil(snap.remainingMs / 1000));
  const minutes = Math.floor(totalSeconds / 60);
  const seconds = totalSeconds % 60;
  timeEl.setAttribute('aria-label', `${minutes} minutes and ${seconds} seconds remaining`);

  const pct = snap.durationMs <= 0 ? 0 : Math.min(1, Math.max(0, snap.remainingMs / snap.durationMs));
  barFill.style.width = `${pct * 100}%`;
  const maxSeconds = Math.max(1, Math.ceil(snap.durationMs / 1000));
  bar.setAttribute('aria-valuemax', String(maxSeconds));
  bar.setAttribute('aria-valuenow', String(Math.min(maxSeconds, totalSeconds)));
  bar.setAttribute('aria-valuetext', `${label} remaining`);

  document.title = `${label} ${modeTitle(snap.mode)}`;
  document.body.classList.toggle('mode-focus', snap.mode === 'focus');
  document.body.classList.toggle('mode-break', snap.mode === 'break');
  document.body.classList.toggle('is-running', snap.phase === 'running');
  document.body.classList.toggle('is-paused', snap.phase === 'paused');
  document.body.classList.toggle('is-idle', snap.phase === 'idle');
  document.body.classList.toggle('is-completing', snap.phase === 'completing');
  document.body.classList.toggle('is-amber', showAmber);

  modeLabel.hidden = false;
  modeLabel.textContent = snap.mode === 'break' ? 'BREAK' : 'FOCUS';
  amberNote.hidden = !showAmber;
  if (themeMeta) themeMeta.setAttribute('content', snap.mode === 'break' ? '#84BD00' : '#00426B');

  const ending = snap.phase === 'completing';
  startBtn.textContent = snap.phase === 'running' || ending ? 'Pause' : 'Start';
  startBtn.disabled = ending;
  resetBtn.disabled = snap.phase === 'completing';

  if (showAmber && snap.phase === 'running' && !amberAnnounced && !finishing) {
    amberAnnounced = true;
    live.textContent = 'Last two minutes of focus.';
  }
  if (!showAmber) amberAnnounced = false;

  syncPip(pipModel(snap));
}

function pipModel(snap: TimerSnapshot): PipModel {
  const showAmber = snap.amber && snap.remainingMs > 0 && snap.phase !== 'completing';
  const progress = snap.durationMs <= 0 ? 0 : snap.remainingMs / snap.durationMs;
  return {
    time: formatTime(snap.remainingMs),
    progress,
    task: taskInput.value.trim(),
    mode: snap.mode,
    amber: showAmber,
  };
}

function askNotification(): void {
  if (askedNotification) return;
  askedNotification = true;
  if (typeof Notification === 'undefined') return;
  if (Notification.permission === 'default') void Notification.requestPermission();
}

function notify(mode: Mode): void {
  if (typeof Notification === 'undefined' || Notification.permission !== 'granted') return;
  const task = taskInput.value.trim();
  const title = mode === 'focus' ? 'Focus block complete' : "Break's over";
  const body =
    mode === 'focus'
      ? task
        ? `Time for a break. Finished: ${task}`
        : 'Time for a break.'
      : task
        ? `Ready to focus on: ${task}`
        : 'Ready when you are.';
  try {
    new Notification(title, {
      body,
      icon: `${import.meta.env.BASE_URL}icons/icon-192.png`,
      silent: true,
      tag: 'focus-timer',
    });
  } catch {
    // The block still ends if the browser refuses the banner.
  }
}

function ensureDeskWindow(): void {
  if (window.matchMedia('(display-mode: browser)').matches) return;
  try {
    if (localStorage.getItem('focus-timer.window-sized') === '1') return;
  } catch {
    return;
  }
  if (window.outerWidth < 1000 || window.outerHeight < 680) {
    const width = Math.min(1280, Math.max(1040, Math.round(screen.availWidth * 0.62)));
    const height = Math.min(860, Math.max(720, Math.round(screen.availHeight * 0.72)));
    window.resizeTo(width, height);
  }
  try {
    localStorage.setItem('focus-timer.window-sized', '1');
  } catch {
    // A browser tab ignores resizeTo. The flag is only a convenience.
  }
}

function registerServiceWorker(): void {
  if (!import.meta.env.PROD || !('serviceWorker' in navigator)) return;
  window.addEventListener('load', () => {
    navigator.serviceWorker
      .register(`${import.meta.env.BASE_URL}sw.js`, {
        scope: import.meta.env.BASE_URL,
        updateViaCache: 'none',
      })
      .catch((error: unknown) => {
        console.error('Service worker registration failed', error);
      });
  });
}

function toDurations(settings: Settings): { focusMs: number; breakMs: number } {
  return { focusMs: settings.focusMin * 60_000, breakMs: settings.breakMin * 60_000 };
}

function wholeMinute(value: number, min: number, max: number): boolean {
  return Number.isInteger(value) && value >= min && value <= max;
}

function el<T extends HTMLElement>(id: string): T {
  const node = document.getElementById(id);
  if (!node) throw new Error(`Missing #${id}`);
  return node as T;
}
