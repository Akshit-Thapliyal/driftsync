# Measurements

Measured again on 31 December 2026 after the final review's fixes, against commit `2f5d3d5`. The targets come from `SPEC.md` 10.

| Target | Result | Met? |
|---|---|---|
| 100,000 simulated days pass all seven rules | 100,000 passed, 0 failed | Yes |
| 1,000 waiting edits sync in under 10 s | 4.1, 4.7, 4.8 and 6.1 s, but also 10.8 and 11.9 s | Usually, see the note |
| 10,000 edits recalculate in under 500 ms | About 80 ms; the slowest round took 93 ms | Yes, see the note |
| First page: accessibility at least 95 | 100 | Yes |
| First page: performance at least 90 | 99, 99 and 100 on mobile; 100, 99 and 96 on desktop | Yes |

Lighthouse also gave 100 for best practices and for search engines in all six runs.

## How to repeat them

| What | Command |
|---|---|
| 100,000 days | `gh workflow run simulate-nightly.yml`. It also runs every night with new seeds |
| Recalculating and syncing | `npm run measure` |
| First page | `npx lighthouse https://driftsync.akshit-thaps.workers.dev/`, adding `--preset=desktop` for desktop |

## What the numbers mean

- **Simulated days:** seeds 300000 to 399999, in ten parallel jobs. Together: 2,301,512 edits, with crashes, lost messages, wrong clocks and form changes.
- **Syncing:** a real browser, the live server and a home connection. The time includes opening the page. The 1,000 edits travel in 10 requests, one after another, and nearly all the time is spent waiting for the network: 0.3 to 0.45 s for each request. Two of the six runs missed the target. Those had no timings for each request, but the connection was uneven soon afterwards: a tiny health check took between 0.7 and 2.9 s. Sending more edits in one request would help most.
- **Recalculating:** 200 inspections with 50 edits each, across three form versions, in Node. The laptop has an Intel i7-13700HX and 16 GB of memory. **That is faster than the mid-range laptop in the target**, and a slower one has not been tried.
- **Lighthouse:** version 13.9.1, three runs for each form. It simulates a slower phone and network for mobile. Scores change a little between runs.
