/**
 * Checks the built app at BASE_URL (default http://127.0.0.1:4173/focus-timer/).
 * Run a preview server first. Playwright must be resolvable (NODE_PATH is fine).
 *
 *   npm run build && npm run preview
 *   node scripts/verify.mjs
 */
import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { chromium } from 'playwright';

const baseUrl = process.env.BASE_URL ?? 'http://127.0.0.1:4173/focus-timer/';
const outDir = process.env.SHOTS ?? join(process.cwd(), 'screenshots');
mkdirSync(outDir, { recursive: true });

const report = {
  baseUrl,
  checks: [],
  screenshots: [],
  pip: null,
  errors: [],
};

function assert(condition, message) {
  if (!condition) throw new Error(message);
  report.checks.push(message);
}

function rgb(color) {
  return color.replace(/\s/g, '');
}

async function readUi(page) {
  return page.evaluate(() => {
    const body = getComputedStyle(document.body);
    const fill = getComputedStyle(document.getElementById('bar-fill'));
    const time = document.getElementById('time');
    const label = document.getElementById('mode-label');
    return {
      title: document.title,
      time: time.textContent,
      fontSize: parseFloat(getComputedStyle(time).fontSize),
      bg: body.backgroundColor,
      bar: fill.backgroundColor,
      barWidth: document.getElementById('bar-fill').style.width,
      modeHidden: label.hidden,
      modeText: label.textContent,
      amber: document.body.classList.contains('is-amber'),
      flashing: document.body.classList.contains('is-flashing'),
      phase: ['is-idle', 'is-running', 'is-paused', 'is-completing'].find((name) =>
        document.body.classList.contains(name),
      ),
      start: document.getElementById('start').textContent,
      today: document.getElementById('today').textContent,
      task: document.getElementById('task').value,
      live: document.getElementById('live').textContent,
      testHidden: document.getElementById('test-note').hidden,
    };
  });
}

function installSpies(context) {
  return context.addInitScript(() => {
    window.__notes = [];
    window.__oscillators = 0;
    window.__asked = false;
    const Native = window.Notification;
    const realPerm = Native ? Native.permission : 'denied';
    window.__realPerm = realPerm;
    let perm = realPerm === 'granted' || realPerm === 'denied' ? realPerm : 'default';
    if (Native) {
      const Wrapped = function Notification(title, options) {
        const record = {
          title,
          body: options && options.body,
          silent: options && options.silent,
          tag: options && options.tag,
        };
        window.__notes.push(record);
        if (Native.permission === 'granted') {
          try {
            return new Native(title, options);
          } catch (error) {
            window.__noteError = String(error);
          }
        }
        return record;
      };
      Wrapped.requestPermission = () => {
        window.__asked = true;
        perm = 'granted';
        return Promise.resolve('granted');
      };
      Object.defineProperty(Wrapped, 'permission', { get: () => perm });
      window.Notification = Wrapped;
    }
    const Orig = window.AudioContext;
    if (Orig) {
      const WrappedAudio = function AudioContext(options) {
        const ctx = new Orig(options);
        const create = ctx.createOscillator.bind(ctx);
        ctx.createOscillator = function () {
          window.__oscillators += 1;
          return create();
        };
        return ctx;
      };
      WrappedAudio.prototype = Orig.prototype;
      window.AudioContext = WrappedAudio;
    }
  });
}

async function shot(page, name) {
  const file = join(outDir, name);
  await page.screenshot({ path: file });
  report.screenshots.push(file);
  return file;
}

async function main() {
  // The headless shell reports Notification.permission as "denied", so use the
  // full Chromium build. There, a first visit is "default" and Start can ask.
  const browser = await chromium.launch({ headless: true, channel: 'chromium' });
  try {
    await manifestAndIcons(browser);
    await screenshots(browser);
    await functional(browser);
    await reducedMotion(browser);
    await pictureInPicture(browser);
  } finally {
    await browser.close();
  }
  writeFileSync(join(outDir, 'report.json'), JSON.stringify(report, null, 2));
  console.log(JSON.stringify(report, null, 2));
}

async function manifestAndIcons(browser) {
  const page = await browser.newPage();
  const manifestRes = await page.request.get(new URL('manifest.webmanifest', baseUrl).href);
  assert(manifestRes.ok(), 'manifest responds');
  const manifest = await manifestRes.json();
  assert(manifest.name === 'Focus Timer', 'manifest name is Focus Timer');
  assert(manifest.display === 'standalone', 'manifest display is standalone');
  assert(manifest.start_url === '/focus-timer/', 'manifest start_url is /focus-timer/');
  assert(manifest.scope === '/focus-timer/', 'manifest scope is /focus-timer/');
  assert(manifest.icons.length >= 4, 'manifest has icons');
  for (const name of ['icons/icon-192.png', 'icons/icon-512.png', 'sw.js']) {
    const res = await page.request.get(new URL(name, baseUrl).href);
    assert(res.ok(), `${name} responds`);
    if (name.endsWith('.png')) {
      const body = await res.body();
      assert(body[0] === 0x89 && body[1] === 0x50, `${name} is a png`);
    }
    if (name === 'sw.js') {
      const text = await res.text();
      assert(text.includes('/focus-timer/index.html'), 'service worker precaches index.html');
      assert(text.includes('/focus-timer/manifest.webmanifest'), 'service worker precaches the manifest');
      assert(text.includes('/focus-timer/assets/'), 'service worker precaches built assets');
    }
  }
  await page.close();
}

async function screenshots(browser) {
  const context = await browser.newContext({
    viewport: { width: 1440, height: 900 },
    deviceScaleFactor: 1,
  });
  await context.addInitScript(() => {
    const real = Date.now.bind(Date);
    let offset = 0;
    Date.now = () => real() + offset;
    window.__setClockOffset = (ms) => {
      offset = ms;
    };
  });
  const page = await context.newPage();
  await page.goto(baseUrl, { waitUntil: 'domcontentloaded' });
  await page.waitForFunction(() => document.getElementById('time').textContent === '25:00');
  await page.fill('#task', 'Price the deck boards');
  await page.click('#start');
  await page.waitForFunction(() => document.body.classList.contains('is-running'));

  await page.evaluate(() => window.__setClockOffset(25 * 60 * 1000 - (15 * 60 + 42) * 1000));
  await page.waitForFunction(() => /^15:\d{2}$/.test(document.getElementById('time').textContent));
  await page.waitForTimeout(300);
  const mid = await readUi(page);
  assert(mid.fontSize > 140, `focus time is large (${mid.fontSize}px)`);
  assert(!mid.amber, 'mid-countdown bar is not amber');
  assert(rgb(mid.bg) === 'rgb(0,35,53)', `focus background ${mid.bg}`);
  assert(rgb(mid.bar) === 'rgb(132,189,0)', `focus bar ${mid.bar}`);
  assert(mid.modeText === 'FOCUS' && !mid.modeHidden, 'FOCUS label is shown');
  assert(mid.title === `${mid.time} Focus`, `title ${mid.title}`);
  assert(mid.task === 'Price the deck boards', 'task is on screen');
  assert(mid.start === 'Pause', 'timer is running');
  const midWidth = parseFloat(mid.barWidth);
  assert(midWidth > 50 && midWidth < 80, `bar has drained to ${mid.barWidth}`);
  await shot(page, 'focus_mode_mid_countdown.png');

  await page.evaluate(() => window.__setClockOffset(25 * 60 * 1000 - 84 * 1000));
  await page.waitForFunction(() => document.body.classList.contains('is-amber') && /^01:\d{2}$/.test(document.getElementById('time').textContent));
  await page.waitForTimeout(300);
  const amber = await readUi(page);
  assert(amber.amber, 'last two minutes uses the amber state');
  assert(rgb(amber.bar) === 'rgb(255,176,32)', `amber bar ${amber.bar}`);
  assert(rgb(amber.bg) === 'rgb(0,35,53)', 'background stays navy in the last two minutes');
  assert((await page.locator('#amber-note').innerText()) === 'Last 2 minutes', 'amber has a text label');
  assert(amber.title.endsWith('Focus'), `amber title ${amber.title}`);
  await shot(page, 'focus_last_two_minutes_amber.png');

  await page.evaluate(() => window.__setClockOffset(25 * 60 * 1000 + 3000));
  await page.waitForSelector('body.is-completing');
  await page.evaluate(() => window.__setClockOffset(0));
  await page.waitForFunction(
    () =>
      document.body.classList.contains('mode-break') &&
      !document.body.classList.contains('is-flashing') &&
      document.getElementById('start').textContent === 'Pause',
  );
  await page.waitForTimeout(600);
  const brk = await readUi(page);
  assert(brk.modeText === 'BREAK' && !brk.modeHidden, 'big BREAK label');
  assert(rgb(brk.bg) === 'rgb(132,189,0)', `break background ${brk.bg}`);
  assert(!brk.amber, 'break bar is not amber');
  assert(rgb(brk.bar) === 'rgb(0,35,53)', `break bar ${brk.bar}`);
  assert(/^0[45]:\d{2}$/.test(brk.time), `break started near 5:00, saw ${brk.time}`);
  assert(brk.title === `${brk.time} Break`, `break title ${brk.title}`);
  assert(brk.today === '1 focus block today', `count after a focus block: ${brk.today}`);
  assert(brk.task === 'Price the deck boards', 'task stays on the break screen');
  await shot(page, 'break_mode.png');
  await context.close();
}

async function functional(browser) {
  const context = await browser.newContext({
    viewport: { width: 1440, height: 900 },
    recordVideo: { dir: join(outDir, 'video'), size: { width: 1440, height: 900 } },
  });
  await installSpies(context);
  const page = await context.newPage();
  const pageErrors = [];
  page.on('pageerror', (error) => pageErrors.push(String(error)));
  const url = new URL('?test=1', baseUrl).href;
  await page.goto(url, { waitUntil: 'domcontentloaded' });
  await page.waitForFunction(() => document.getElementById('time').textContent === '00:05');
  assert((await readUi(page)).testHidden === false, 'test mode note is visible');

  const pipSupported = await page.evaluate(() => 'documentPictureInPicture' in window);
  const pipVisible = await page.locator('#popout').isVisible();
  assert(pipVisible === pipSupported, `pop out button matches API support (visible=${pipVisible}, supported=${pipSupported})`);
  report.pip = { ...(report.pip ?? {}), supportedInTest: pipSupported, visibleInTest: pipVisible };

  await page.focus('#task');
  await page.keyboard.type('Cut the skirting');
  await page.keyboard.press('Space');
  await page.keyboard.type('boards');
  assert((await page.locator('#task').inputValue()) === 'Cut the skirting boards', 'space types inside the task field');
  assert((await readUi(page)).phase === 'is-idle', 'space in the field does not start the timer');
  await page.keyboard.press('Enter');
  assert(
    (await page.evaluate(() => document.activeElement?.id)) !== 'task',
    'enter leaves the task field',
  );

  await page.click('#settings-btn');
  assert((await page.inputValue('#focus-min')) === '25', 'settings open on 25 minutes');
  assert((await page.inputValue('#break-min')) === '5', 'settings open on 5 minutes');
  await page.fill('#focus-min', '0');
  await page.click('#save-settings');
  assert((await page.locator('#settings-error').innerText()).includes('whole minutes'), 'invalid lengths are rejected');
  assert(await page.locator('#settings-dialog').evaluate((node) => node.open), 'dialog stays open when invalid');
  await page.fill('#focus-min', '99');
  await page.keyboard.press('Escape');
  await page.click('#settings-btn');
  assert((await page.inputValue('#focus-min')) === '25', 'escape does not save settings');
  await page.fill('#focus-min', '30');
  await page.fill('#break-min', '10');
  await page.click('#save-settings');
  const afterSave = await readUi(page);
  assert(afterSave.time === '00:05', 'test mode keeps the 5 second countdown');
  const stored = await page.evaluate(() => localStorage.getItem('focus-timer.settings'));
  assert(stored === '{"focusMin":30,"breakMin":10}', `settings saved ${stored}`);

  await page.keyboard.press('Space');
  await page.waitForFunction(() => document.body.classList.contains('is-running'));
  const asked = await page.evaluate(() => window.__asked === true || window.__realPerm === 'granted');
  assert(asked, 'first Start requests notification permission when it has not been decided');
  await page.waitForFunction(() => document.getElementById('live').textContent.includes('Last two minutes'));
  await page.waitForFunction(() => {
    const time = document.getElementById('time').textContent;
    return time === '00:04' || time === '00:03';
  });
  const ticking = await readUi(page);
  assert(ticking.title === `${ticking.time} Focus`, `title tracks the countdown (${ticking.title})`);
  const width = parseFloat(ticking.barWidth);
  assert(width < 95 && width > 20, `5 second bar is draining (${ticking.barWidth})`);
  assert(ticking.amber, 'a 5 second focus block is inside the last two minutes');

  await page.keyboard.press('Space');
  await page.waitForFunction(() => document.body.classList.contains('is-paused'));
  const pausedAt = await page.title();
  await page.waitForTimeout(700);
  assert((await page.title()) === pausedAt, 'pause holds the title');
  await page.click('#reset');
  const reset = await readUi(page);
  assert(reset.time === '00:05' && reset.phase === 'is-idle' && reset.start === 'Start', 'reset restores the block');
  assert(reset.task === 'Cut the skirting boards', 'reset keeps the task');

  await page.click('#start');
  const sawFlash = page.waitForFunction(() => document.body.classList.contains('is-flashing'), null, {
    timeout: 12000,
  });
  await sawFlash;
  const animation = await page.evaluate(() => getComputedStyle(document.getElementById('flash')).animationName);
  assert(animation === 'screen-flash', `flash animation is ${animation}`);
  const frames = [];
  for (let i = 0; i < 8; i += 1) {
    const file = join(outDir, `flash-frame-${i}.png`);
    await page.screenshot({ path: file });
    frames.push(file);
    await page.waitForTimeout(70);
  }
  report.flashFrames = frames;

  await page.waitForFunction(() => document.title.endsWith('Break'), null, { timeout: 8000 });
  const breakTitle = await page.title();
  assert(/^\d{2}:\d{2} Break$/.test(breakTitle), `switched title ${breakTitle}`);
  assert((await page.locator('#start').innerText()) === 'Pause', 'break starts on its own');
  assert((await page.locator('#mode-label').innerText()) === 'BREAK', 'BREAK label after the switch');
  await page.waitForFunction((prev) => document.title !== prev && document.title.endsWith('Break'), breakTitle);

  await page.waitForFunction(
    () =>
      document.body.classList.contains('mode-focus') &&
      !document.body.classList.contains('is-flashing') &&
      document.getElementById('start').textContent === 'Start' &&
      document.getElementById('time').textContent === '00:05',
    null,
    { timeout: 15000 },
  );
  const done = await readUi(page);
  assert(done.today === '1 focus block today', `today count ${done.today}`);
  assert(done.live.includes('Press start'), `live message ${done.live}`);
  const spies = await page.evaluate(() => ({
    notes: window.__notes,
    oscillators: window.__oscillators,
    asked: window.__asked,
    realPerm: window.__realPerm,
    noteError: window.__noteError ?? null,
  }));
  report.notifications = spies;
  assert(spies.oscillators >= 12, `chime oscillators ${spies.oscillators}`);
  assert(spies.notes.some((note) => note.title === 'Focus block complete' && note.silent === true), 'focus notification');
  assert(spies.notes.some((note) => note.title === "Break's over" && note.tag === 'focus-timer'), 'break notification');

  await page.goto(baseUrl, { waitUntil: 'domcontentloaded' });
  await page.waitForFunction(() => document.getElementById('time').textContent === '30:00');
  const persisted = await readUi(page);
  assert(persisted.task === 'Cut the skirting boards', 'task persists after reload');
  assert(persisted.today === '1 focus block today', 'today count persists after reload');
  assert(persisted.testHidden, 'test note is hidden without ?test=1');
  assert(persisted.title === '30:00 Focus', `reloaded title ${persisted.title}`);
  await page.click('#settings-btn');
  assert((await page.inputValue('#focus-min')) === '30', 'saved focus length reloads');
  assert((await page.inputValue('#break-min')) === '10', 'saved break length reloads');
  await page.keyboard.press('Escape');

  await page.evaluate(() => navigator.serviceWorker.ready);
  if (!(await page.evaluate(() => navigator.serviceWorker.controller))) {
    await page.reload({ waitUntil: 'domcontentloaded' });
    await page.waitForFunction(() => navigator.serviceWorker.controller);
  }
  await context.setOffline(true);
  await page.reload({ waitUntil: 'domcontentloaded' });
  await page.waitForFunction(() => document.getElementById('time').textContent === '30:00');
  const offline = await readUi(page);
  assert(offline.task === 'Cut the skirting boards', 'task still there offline');
  assert(offline.title === '30:00 Focus', 'timer shell loads offline');
  await context.setOffline(false);

  assert(pageErrors.length === 0, `no page errors (${pageErrors.join('; ')})`);
  const video = page.video();
  await context.close();
  if (video) {
    const src = await video.path();
    report.video = src;
  }
}

async function reducedMotion(browser) {
  const context = await browser.newContext({
    viewport: { width: 1280, height: 800 },
    reducedMotion: 'reduce',
  });
  const page = await context.newPage();
  await page.goto(new URL('?test=1', baseUrl).href, { waitUntil: 'domcontentloaded' });
  await page.waitForFunction(() => document.getElementById('time').textContent === '00:05');
  await page.click('#start');
  await page.waitForFunction(() => document.body.classList.contains('is-flashing'), null, { timeout: 12000 });
  const animation = await page.evaluate(() => getComputedStyle(document.getElementById('flash')).animationName);
  assert(animation === 'screen-flash-gentle', `reduced motion flash is ${animation}`);
  await page.waitForFunction(() => document.body.classList.contains('mode-break'), null, { timeout: 8000 });
  assert((await page.locator('#mode-label').innerText()) === 'BREAK', 'reduced motion still switches to break');
  await context.close();
}

async function pictureInPicture(browser) {
  const context = await browser.newContext({ viewport: { width: 1440, height: 900 } });
  const page = await context.newPage();
  await page.goto(baseUrl, { waitUntil: 'domcontentloaded' });
  await page.waitForFunction(() => document.getElementById('time').textContent === '25:00');
  const supported = await page.evaluate(() => 'documentPictureInPicture' in window);
  const visible = await page.locator('#popout').isVisible();
  const result = { supported, visible, opened: false, model: null, targets: [], screenshot: null, error: null };
  if (supported && visible) {
    await page.fill('#task', 'Price the deck boards');
    await page.click('#start');
    try {
      await page.click('#popout');
      await page.waitForTimeout(600);
      result.model = await page.evaluate(() => {
        const pip = documentPictureInPicture.window;
        if (!pip) return null;
        return {
          time: pip.document.getElementById('time')?.textContent ?? '',
          task: pip.document.getElementById('task')?.textContent ?? '',
          width: pip.innerWidth,
          height: pip.innerHeight,
          breakHidden: pip.document.getElementById('mode')?.hidden ?? null,
        };
      });
      result.opened = Boolean(result.model);
      const session = await context.newCDPSession(page);
      const targets = await session.send('Target.getTargets');
      result.targets = targets.targetInfos.map((info) => ({
        type: info.type,
        url: info.url,
        title: info.title,
        targetId: info.targetId,
      }));
      const own = await session.send('Target.getTargetInfo');
      const extra = targets.targetInfos.filter((info) => info.targetId !== own.targetInfo.targetId && info.type === 'page');
      if (extra[0]) {
        const attached = await context.newCDPSession(page);
        await attached.send('Target.attachToTarget', { targetId: extra[0].targetId, flatten: true });
      }
    } catch (error) {
      result.error = String(error);
    }
  }
  report.pip = { ...(report.pip ?? {}), attempt: result };
  await context.close();
}

main().catch((error) => {
  console.error(error);
  try {
    writeFileSync(join(outDir, 'report.json'), JSON.stringify({ ...report, fatal: String(error.stack || error) }, null, 2));
  } catch {
    // ignore
  }
  process.exit(1);
});
