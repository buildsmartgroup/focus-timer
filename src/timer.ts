export type Mode = 'focus' | 'break';

export type Phase = 'idle' | 'running' | 'paused' | 'completing';

export interface Durations {
  focusMs: number;
  breakMs: number;
}

export interface TimerSnapshot {
  mode: Mode;
  phase: Phase;
  durationMs: number;
  remainingMs: number;
  amber: boolean;
}

const AMBER_MS = 2 * 60 * 1000;

export class FocusTimer {
  private mode: Mode = 'focus';
  private phase: Phase = 'idle';
  private durationMs = 0;
  private remainingMs = 0;
  private endsAt: number | null = null;

  constructor(private durations: Durations) {
    this.applyDuration();
  }

  setDurations(next: Durations): void {
    this.durations = next;
    if (this.phase === 'idle') this.applyDuration();
  }

  start(now: number): void {
    if (this.phase === 'running' || this.phase === 'completing') return;
    this.endsAt = now + this.remainingMs;
    this.phase = 'running';
  }

  pause(now: number): void {
    if (this.phase !== 'running' || this.endsAt == null) return;
    this.remainingMs = Math.max(0, this.endsAt - now);
    this.endsAt = null;
    this.phase = 'paused';
  }

  reset(): void {
    if (this.phase === 'completing') return;
    this.phase = 'idle';
    this.endsAt = null;
    this.applyDuration();
  }

  /** True once, when a running block hits zero. */
  tick(now: number): boolean {
    if (this.phase !== 'running' || this.endsAt == null) return false;
    const remaining = this.endsAt - now;
    if (remaining <= 0) {
      this.remainingMs = 0;
      this.endsAt = null;
      this.phase = 'completing';
      return true;
    }
    this.remainingMs = remaining;
    return false;
  }

  /**
   * After the end-of-block flash, move to the next mode.
   * Breaks start on their own. The next focus block waits for Start.
   */
  advance(): { autoStart: boolean } {
    if (this.mode === 'focus') {
      this.mode = 'break';
      this.phase = 'idle';
      this.applyDuration();
      return { autoStart: true };
    }
    this.mode = 'focus';
    this.phase = 'idle';
    this.applyDuration();
    return { autoStart: false };
  }

  snapshot(now: number): TimerSnapshot {
    let remainingMs = this.remainingMs;
    if (this.phase === 'running' && this.endsAt != null) {
      remainingMs = Math.max(0, this.endsAt - now);
    }
    return {
      mode: this.mode,
      phase: this.phase,
      durationMs: this.durationMs,
      remainingMs,
      amber: this.mode === 'focus' && remainingMs <= AMBER_MS,
    };
  }

  private applyDuration(): void {
    this.durationMs = this.mode === 'focus' ? this.durations.focusMs : this.durations.breakMs;
    this.remainingMs = this.durationMs;
    this.endsAt = null;
  }
}

/** Ceil to the next second so 25:00 stays up for the first second, and 00:00 only at zero. */
export function formatTime(ms: number): string {
  const safe = Math.max(0, ms);
  const totalSeconds = safe === 0 ? 0 : Math.ceil(safe / 1000);
  const minutes = Math.floor(totalSeconds / 60);
  const seconds = totalSeconds % 60;
  return `${String(minutes).padStart(2, '0')}:${String(seconds).padStart(2, '0')}`;
}

export function modeTitle(mode: Mode): string {
  return mode === 'focus' ? 'Focus' : 'Break';
}
