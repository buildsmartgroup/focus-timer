export interface PipModel {
  time: string;
  progress: number;
  task: string;
  mode: 'focus' | 'break';
  amber: boolean;
}

interface PictureInPictureApi {
  requestWindow(options?: { width?: number; height?: number }): Promise<Window>;
  readonly window: Window | null;
}

declare global {
  interface Window {
    documentPictureInPicture?: PictureInPictureApi;
  }
}

const PIP_CSS = `
:root { color-scheme: dark; }
* { box-sizing: border-box; }
html, body {
  margin: 0;
  height: 100%;
  background: #0A1730;
  color: #fff;
  font-family: Inter, "Segoe UI", system-ui, sans-serif;
}
body {
  display: flex;
  flex-direction: column;
  padding: 0.7rem 0.9rem 0.8rem;
  gap: 0.2rem;
}
body.break { background: #06382A; }
#task {
  margin: 0;
  font-size: 1.15rem;
  font-weight: 700;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}
#task.empty { color: #E7EDF6; }
#mode {
  margin: 0;
  text-align: center;
  letter-spacing: 0.16em;
  font-size: 1rem;
  font-weight: 700;
}
#time {
  margin: 0;
  flex: 1;
  display: grid;
  place-items: center;
  font-size: 5.5rem;
  font-weight: 700;
  line-height: 0.85;
  letter-spacing: -0.04em;
  font-variant-numeric: tabular-nums;
}
body.break #time { font-size: 4.6rem; }
#bar {
  height: 0.95rem;
  border-radius: 999px;
  background: rgba(255, 255, 255, 0.22);
  overflow: hidden;
}
#fill {
  display: block;
  height: 100%;
  width: 0%;
  background: #fff;
}
body.amber #fill { background: #F0B429; }
`;

let pipDoc: Document | null = null;

export function pipSupported(): boolean {
  return 'documentPictureInPicture' in window;
}

export function syncPip(model: PipModel): void {
  if (!pipDoc) return;
  const task = pipDoc.getElementById('task');
  const mode = pipDoc.getElementById('mode');
  const time = pipDoc.getElementById('time');
  const fill = pipDoc.getElementById('fill');
  if (!task || !mode || !time || !fill) return;
  task.textContent = model.task || 'What am I doing?';
  task.classList.toggle('empty', model.task.length === 0);
  mode.hidden = model.mode !== 'break';
  time.textContent = model.time;
  const pct = Math.min(100, Math.max(0, model.progress * 100));
  fill.style.width = `${pct}%`;
  pipDoc.body.classList.toggle('break', model.mode === 'break');
  pipDoc.body.classList.toggle('amber', model.amber);
}

function buildPipDocument(doc: Document): void {
  doc.documentElement.lang = 'en';
  const style = doc.createElement('style');
  style.textContent = PIP_CSS;
  doc.head.append(style);
  const task = doc.createElement('p');
  task.id = 'task';
  const mode = doc.createElement('p');
  mode.id = 'mode';
  mode.textContent = 'BREAK';
  mode.hidden = true;
  const time = doc.createElement('p');
  time.id = 'time';
  const bar = doc.createElement('div');
  bar.id = 'bar';
  const fill = doc.createElement('span');
  fill.id = 'fill';
  bar.append(fill);
  doc.body.replaceChildren(task, mode, time, bar);
}

export async function togglePip(model: PipModel, onChange: (open: boolean) => void): Promise<void> {
  const api = window.documentPictureInPicture;
  if (!api) return;
  if (api.window) {
    api.window.close();
    pipDoc = null;
    onChange(false);
    return;
  }
  const pip = await api.requestWindow({ width: 480, height: 280 });
  // Chrome sometimes applies its own size after requestWindow returns.
  // Setting it again on the next frame keeps the mini window mini.
  const fit = () => {
    try {
      pip.resizeTo(480, 280);
    } catch {
      // The size passed to requestWindow still applies.
    }
  };
  fit();
  pip.setTimeout(fit, 50);
  pipDoc = pip.document;
  buildPipDocument(pipDoc);
  syncPip(model);
  onChange(true);
  pip.addEventListener('pagehide', () => {
    pipDoc = null;
    onChange(false);
  });
}
