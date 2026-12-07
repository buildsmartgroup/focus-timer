# Focus Timer

A big countdown for your desktop. One line for the task, a huge clock, and a bar that drains until the break. Built for keeping on screen and reading from across the desk.

Nothing leaves this computer. There is no account and no server. The task, the lengths, and today's count stay in the browser.

**Open it:** https://buildsmartgroup.github.io/focus-timer/

## Install on Mac

Use Chrome or Edge.

1. Open the link above.
2. In the address bar, click the install icon (a monitor with a down arrow).
3. Choose **Install**. Focus Timer opens in its own window.
4. To keep it handy, right-click its icon in the Dock and choose **Options → Keep in Dock**. You can also find it in Launchpad. In Chrome it is listed at `chrome://apps`. In Edge, open the **⋯** menu → **Apps**.

If the install icon is not in the address bar: in Chrome open the three-dot menu → **Cast, save, and share** → **Install Focus Timer**. In Edge open **⋯** → **Apps** → **Install Focus Timer**.

Drag the window to the size you want. The browser remembers that size next time. The first time it opens, a very small window is enlarged so the numbers are easy to see from your chair.

## Install on Windows

Use Chrome or Edge.

1. Open the link above.
2. Click the install icon at the right end of the address bar (a monitor with a down arrow).
3. Choose **Install**. The timer opens in its own window and shows up in the Start menu.
4. Pin it to the taskbar: right-click the icon while the app is open → **Pin to taskbar**.

The same browser menu works if the address-bar icon is missing: Chrome's three-dot menu → **Cast, save, and share** → **Install Focus Timer**. Edge's **⋯** menu → **Apps** → **Install Focus Timer**.

After it has loaded once, it opens with no network.

## How to use

1. Type the current job in **What am I doing?** It stays until you change it.
2. Press **Start**, or the space bar.
3. Work until the chime. In the last two minutes the bar turns amber.
4. A break starts on its own (5 minutes, unless you change it). When the break ends, the next focus block waits until you press Start.
5. **Pop out**, in Chrome and Edge, floats a small always-on-top timer (the number, the bar, and the task) over other windows. The button is hidden in browsers that cannot do this.
6. **Settings** changes the focus and break lengths. The default is 25 minutes, then 5. They are saved on this computer.
7. The small line at the bottom counts focus blocks finished today. It starts again tomorrow.

Space starts and pauses, including when a button is focused. It does not steal spaces while you are typing, or while Settings is open. Enter activates the focused button. Reset puts the current block back to its full length and pauses it.

The first time you press Start, the browser asks about notifications. Allow them if you want a banner when a block ends. A soft chime plays either way, and the screen flashes. If you have asked the system to reduce motion, that flash is a single gentle pulse.

The window title shows the time and the mode, for example `12:34 Focus`, so you can see it on the taskbar or Dock.

## Develop

```bash
npm install
npm run dev
```

The app is served at `http://localhost:5173/focus-timer/`.

```bash
npm run build
npm run preview
```

Preview is at `http://127.0.0.1:4173/focus-timer/`.

Add `?test=1` to run 5-second focus and break intervals so you can hear the chime and see the switch. That does not change the lengths saved in Settings.

Pushes to `main` build the app and deploy it to GitHub Pages.
