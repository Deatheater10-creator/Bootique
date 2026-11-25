# Running the 3D benchmark on the HD 520 laptop

Latest result: [benchmarks/hd520-benchmark.md](benchmarks/hd520-benchmark.md).

These steps measure the 3D proof of concept on your laptop (Intel HD Graphics 520) in Microsoft Edge.
It takes about 10 minutes. You do not need to judge the numbers yourself: just send them back.

## Before you start

1. Plug in the charger. On battery, Windows slows the graphics chip down.
2. Set Windows to its fastest power mode: **Settings > System > Power & battery > Power mode > Best performance**
   (on Windows 10: click the battery icon in the taskbar and drag the slider to **Best performance**).
3. Close heavy programs: games, video calls, other browsers, Photoshop, big downloads. Close other Edge tabs too.

## Start the page

4. Open a terminal (PowerShell) in the project folder and run:

   ```
   npm run dev
   ```

   Leave this window open. Vite also opens the main Kiroween app in a new tab by itself (this is the
   `open: true` setting in `vite.config.js`). Ignore that tab or close it.
5. In Edge, open **http://localhost:5173/dev/3d-poc.html**.
6. Check that you see the grey mannequin wearing the black cape with the red lining. Try the Front,
   Back, Left, Right and Three-quarter buttons once.
7. Check the graphics chip. The panel at the top left shows **GPU:** followed by a name. It should
   mention **Intel(R) HD Graphics 520**.
   - To double-check, open a new tab at **edge://gpu** and look for "GL_RENDERER" or "Graphics Feature Status".
     "Hardware accelerated" next to WebGL means the GPU is in use.
   - If the name contains **SwiftShader**, **llvmpipe**, **Basic Render** or **Microsoft Basic**, Edge is
     drawing on the CPU (software rendering). Open **edge://settings/system**, turn on
     **Use graphics acceleration when available**, click **Restart**, and start again from step 5.
8. Maximise the Edge window (double-click the title bar) and use 100% browser zoom (Ctrl+0). Keep it
   maximised for the whole run.

## Measure

9. Open Edge's own Task Manager with **Shift+Esc**. Find the row for the tab
   "Kiroween - 3D proof of concept". Write down its **Memory footprint** (for example 180 MB). This is
   the "before" number. Keep the Task Manager window to one side where you can see it without
   covering the page.
10. Click the page's address bar, change the address to
    **http://localhost:5173/dev/3d-poc.html?bench=60** and press Enter. (The small **Start 60 s
    benchmark** button at the bottom right does the same.)
11. **Do not touch the mouse or keyboard for about 65 seconds.** The page warms up for 3 seconds, then
    orbits and zooms the camera for 60 seconds. Do not switch tabs or minimise Edge; that spoils the run.
12. While it runs, watch the same row in Edge Task Manager and note the **highest** Memory footprint
    you see. This is the "peak" number.
13. When the run ends, a panel shows **PASS** or **FAIL** and a table. Click **Download JSON**. Edge
    saves a file called `kiroween-bench-<date and time>.json`, usually in your Downloads folder.
14. Move that file into the project's `docs/benchmarks/` folder.

## Make the report

15. In a second terminal in the project folder, run (replace the file name, and replace `<peak − before>`
    with the peak number minus the before number, in MB):

    ```
    node scripts/poc-report.mjs docs/benchmarks/kiroween-bench-<date and time>.json --memory-mb <peak − before>
    ```

    For example, before 180 MB and peak 260 MB gives `--memory-mb 80`.
    This rewrites `docs/3d-poc-report.md`.
16. Stop the dev server with **Ctrl+C** in the first terminal.
17. Send back `docs/3d-poc-report.md`. If that does not work, send the JSON file plus your before and
    peak memory numbers.

## What PASS and FAIL mean

- **PASS** on the page means: on average at least 30 frames per second, no single second below 24
  frames per second, at most 10 draw calls and at most 40,000 triangles. The report also needs the
  memory increase to be at most 300 MB.
- **FAIL** is a useful result too. Do not try to fix anything or re-run many times: send the report
  or the JSON and memory numbers as they are. We will propose the smallest change that should help
  (for example a lower render resolution), and you decide whether to try it.
- If the panel shows a yellow **Software rendering: not a hardware measurement** warning, the run does
  not count. Go back to step 7.
