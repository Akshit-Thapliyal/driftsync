# Stage 6: The showpiece

## What it does

- **Demo** (`/demo`): two inspectors' devices, the server's log and head office on one page. A seven-step guide leads to a disagreement, then to an answer written on an old form.
- **Failure lab** (`/lab`): plays 500 simulated days in the browser, with the real sync code or one of four broken methods, and steps through a day that failed.
- **First page**: starts the demo with one click and explains the project below the picture.
- **Expiry**: demos are deleted after 24 hours, other projects after 30 days without use.

## What is real in the demo?

| Part | Real or not |
|---|---|
| Sync code, conflict rules, form translation | Real, the same files the app uses |
| Each device's storage | Real, a separate IndexedDB database for each |
| The server and its log | Real, an ordinary project on Cloudflare |
| The signal switch | **Pretended.** An "offline" device refuses to use the network |
| Three people on three machines | **Pretended.** They share one browser |
| Names and buildings | Invented |

In the lab, the sync and server logic is real. The network, clocks, disks and crashes are simulated.

## Read the files in this order

1. `src/core/expiry.ts`: when a project ends
2. `src/server/project-object.ts`, from `alarm` down: the deleting
3. `src/server/network-of.ts`: one IPv6 connection counts as one person
4. `src/web/demo/saved-demo.ts`: starts a demo and remembers it across a refresh
5. `src/web/demo/open-demo.ts`: **the main file**, three devices and the pretended signal
6. `src/web/demo/guide.ts`: the seven steps, and how each one knows it is done
7. `src/web/demo/demo-screen.tsx`, then the panels beside it
8. `src/web/components/timeline.tsx`: the drawing shared by the demo and the lab
9. `src/web/lab/lab-worker.ts`, `use-lab.ts`: running and cancelling
10. `src/web/lab/story.ts`: picks the moments that matter out of a whole day
11. `src/web/lab/lab-screen.tsx`, `day-replay.tsx`
12. `src/web/screens/explanation.tsx`: the text on the first page

## Why it is built this way

- **Why does the guide watch the data and not the buttons?** Each step has a `done` check on what the devices really hold. Visitors can explore, or do things their own way, and the guide still keeps up.
- **Why a Web Worker?** Hundreds of days are heavy work. On the page's own thread, scrolling and the Cancel button would freeze. Cancelling simply ends the worker.
- **Why does the lab play a failed day again instead of keeping it?** The same seed always gives the same day, so only the seed is needed.
- **Why an alarm for expiry?** Each project sets its own alarm in its Durable Object, so nothing has to search through all projects. When the alarm rings, it checks the last use again before deleting.
- **Why note a project's use only once an hour?** An open app asks for news every few seconds. Writing each time would waste the free limit.

## Limits

- Projects made before this stage have no expiry until someone next opens them. One that is never opened again stays.
- Refreshing the demo keeps the answers, the step and the signal, but the timeline starts again.
- Starting a demo needs the server and counts towards 500 new projects a day. The lab works without the server.
