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
@font-face {
  font-family: Inter;
  font-style: normal;
  font-weight: 700;
  font-display: swap;
  src: url("/focus-timer/fonts/inter-latin-700.woff2") format("woff2");
}
@font-face {
  font-family: Inter;
  font-style: normal;
  font-weight: 800;
  font-display: swap;
  src: url("/focus-timer/fonts/inter-latin-800.woff2") format("woff2");
}
:root { color-scheme: dark; }
* { box-sizing: border-box; }
html, body {
  margin: 0;
  height: 100%;
  background-color: #002335;
  background-image: linear-gradient(135deg, #002335 0%, #00426b 58%, #0b5583 100%);
  color: #fff;
  font-family: Inter, "Helvetica Neue", Arial, sans-serif;
}
body {
  display: flex;
  flex-direction: column;
  padding: 0.55rem 0.75rem 0.65rem;
  gap: 0.15rem;
}
body.break {
  background-color: #84bd00;
  background-image: linear-gradient(135deg, #84bd00 0%, #9fcf3d 100%);
  color: #002335;
}
.top { display: flex; align-items: center; gap: 0.45rem; }
.mark { width: 0.95rem; height: auto; flex: none; color: currentColor; }
#task {
  margin: 0;
  flex: 1;
  min-width: 0;
  font-size: 1rem;
  font-weight: 700;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}
#task.empty { opacity: 0.8; }
#mode {
  margin: 0;
  text-align: center;
  letter-spacing: 0.16em;
  font-size: 0.85rem;
  font-weight: 800;
  color: #84bd00;
}
body.amber #mode,
body.amber #note { color: #ffb020; }
body.break #mode { color: #002335; }
#time {
  margin: 0;
  flex: 1;
  display: grid;
  place-items: center;
  font-size: 4.4rem;
  font-weight: 800;
  line-height: 0.85;
  letter-spacing: -0.05em;
  font-variant-numeric: tabular-nums;
}
body.break #time { font-size: 3.8rem; }
#bar {
  height: 0.85rem;
  border-radius: 999px;
  background: #002335;
  overflow: hidden;
}
#fill {
  display: block;
  height: 100%;
  width: 0%;
  background: #84bd00;
  box-shadow: 0 0 12px rgba(132, 189, 0, 0.65);
}
body.amber #fill { background: #ffb020; box-shadow: 0 0 12px rgba(255, 176, 32, 0.7); }
body.break #bar { background: #e7f6b8; }
body.break #fill { background: #002335; box-shadow: none; }
@media (prefers-reduced-motion: no-preference) {
  body.amber #fill { animation: amber-pulse 1.5s ease-in-out infinite; }
}
@keyframes amber-pulse {
  0%, 100% { box-shadow: 0 0 6px rgba(255, 176, 32, 0.35); }
  50% { box-shadow: 0 0 16px rgba(255, 176, 32, 0.95); }
}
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
  mode.hidden = false;
  mode.textContent = model.mode === 'break' ? 'BREAK' : 'FOCUS';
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
  const top = doc.createElement('div');
  top.className = 'top';
  const task = doc.createElement('p');
  task.id = 'task';
  top.append(task, markIcon(doc));
  const mode = doc.createElement('p');
  mode.id = 'mode';
  mode.textContent = 'FOCUS';
  const time = doc.createElement('p');
  time.id = 'time';
  const bar = doc.createElement('div');
  bar.id = 'bar';
  const fill = doc.createElement('span');
  fill.id = 'fill';
  bar.append(fill);
  doc.body.replaceChildren(top, mode, time, bar);
}

function markIcon(doc: Document): SVGSVGElement {
  const svg = doc.createElementNS('http://www.w3.org/2000/svg', 'svg');
  svg.setAttribute('class', 'mark');
  svg.setAttribute('viewBox', '619.152 183.067 88.416 120.656');
  svg.setAttribute('aria-hidden', 'true');
  for (const d of [
    'M619.152,224.901L619.152,303.723L707.568,303.723L707.568,251.730L653.267,251.730L639.623,265.378L693.924,265.378L693.924,290.075L632.800,290.075L632.800,211.998L619.152,224.901Z',
    'M663.361,183.067L640.326,204.848L640.349,204.859L639.623,205.546L639.623,205.812L639.623,265.377L653.267,251.730L653.267,211.390L663.361,201.847L693.924,230.745L693.924,246.121L707.568,246.121L707.568,224.866L663.361,183.067Z',
  ]) {
    const path = doc.createElementNS('http://www.w3.org/2000/svg', 'path');
    path.setAttribute('fill', 'currentColor');
    path.setAttribute('d', d);
    svg.append(path);
  }
  return svg;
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
