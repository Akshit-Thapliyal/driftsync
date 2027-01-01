# DriftSync

**An inspection app that works with no signal, and never silently loses an answer when everyone reconnects, even if the form changed while they were away.**

[Try it live](https://driftsync.akshit-thaps.workers.dev) · [Two-device demo](https://driftsync.akshit-thaps.workers.dev/demo) · [Failure lab](https://driftsync.akshit-thaps.workers.dev/lab)

No account needed. All names and buildings in the demo are invented.

![First page: a building with a basement that has no signal](docs/pictures/first-page.png)

## The problem

Asha and Ravi inspect a building. The basement has no signal, so they work offline.

- Asha marks the fire exit **Clear**. Ravi marks it **Blocked**. Many apps keep whichever arrives last and drop the other without telling anyone.
- Meanwhile head office splits _Site contact_ into _First name_ and _Last name_. Asha's answer now belongs to a question that no longer exists.

DriftSync keeps both answers and asks head office to choose. It carries old answers over to the new form, and asks a person when it cannot be sure.

## See it work

**The demo** puts two devices, the server and head office on one page. Both devices run the real sync code against the real server. Only the signal switch is pretended.

![Demo: both devices show that Clear and Blocked differ](docs/pictures/demo.png)

**The failure lab** plays 500 working days full of crashes, lost messages and wrong clocks, in your browser. Swap in a method that is broken on purpose, such as "newest clock wins", and watch the checks catch it.

![Failure lab: many days fail with a broken method](docs/pictures/lab.png)

## How it works

```mermaid
flowchart TB
  subgraph Browser
    UI[React screens] --> Core[Sync core]
    Core --> DB[(IndexedDB)]
  end
  Core <-->|"edits, new forms"| Worker[Cloudflare Worker]
  Worker --> Project["Durable Object, one per project"]
  Project --> Log[(SQLite log)]
  Sim[Simulator] -.->|"same code, fake network, clock and storage"| Core
```

1. **Never overwrite.** Every edit is added to a log. The screen is worked out from it.
2. **Remember what each person had seen.** An edit replaces another only if its author had that one on screen. Otherwise both stay, and that is a conflict. Clocks never decide.
3. **Translate when reading.** Answers are stored exactly as written, and carried to the newest form only when shown.
4. **Safe to repeat.** Every edit has its own ID, so a device can send it again after a lost reply without creating a duplicate.

The server and the simulator run the same files as the app, in [`src/core`](src/core).

## Results

| What | Result |
|---|---|
| Simulated days checked against seven rules | 100,000 passed, 0 failed |
| Automated tests | 162 unit and server tests, 102 browser tests |
| Recalculating 10,000 edits | About 80 ms on a fast laptop |
| Sending 1,000 waiting edits to the live site | 4 to 6 s in four of six runs, 11 to 12 s in the other two |
| First page in Lighthouse | Performance 96 to 100, accessibility 100 |

[Measurements](docs/measurements.md) explains each number and how to repeat it.

The simulator also found a real sync bug that appeared in 1 of 10,000 days and that no other test had noticed. It is number 14 in [bugs found](docs/bugs-found.md).

## Trade-offs

| Chosen | Instead of | Why |
|---|---|---|
| Ask a person about a conflict | Newest edit wins | Clocks are often wrong, and one answer would vanish |
| A small merge rule made for this app | A library such as Yjs or Automerge | Edits must be translated between form versions before merging |
| Checking for news every 10 seconds | WebSockets | Simpler, and offline work has to cope with delays anyway |
| Secret links | User accounts | Nothing to sign up for in a demo |

## Known limits

- Anyone with a project link can use it, like a key. They can also fill the project or use up the day's free requests.
- The browser keeps all edits of a project and recalculates them together. A project stops at 20,000 answers.
- Only the five kinds of form change are supported: rename, add, remove, split, and replace choices.
- Tested in Chromium only, not in Firefox, Safari or on a real phone.
- Projects are deleted after 30 days without use, and demos after 24 hours. Please do not enter real personal details.

## Run it yourself

You need [Node.js](https://nodejs.org) 22 or newer. No account or key is needed.

```sh
git clone https://github.com/Akshit-Thapliyal/driftsync.git
cd driftsync
npm install
npm run dev
```

Then open the address it prints.

| Command | What it does |
|---|---|
| `npm run check` | Lint, types, unit and server tests |
| `npm run simulate -- --runs 1000` | Plays 1,000 simulated days |
| `npm run build`, then `npm run test:e2e` | Browser tests. Run `npx playwright install chromium` once first |

## Find your way around

| Folder | Contents |
|---|---|
| [`src/core`](src/core) | Edits, merging, translation and sync |
| [`src/simulator`](src/simulator) | Faults, the seven rules and the broken methods |
| [`src/server`](src/server) | Worker and Durable Object |
| [`src/web`](src/web) | Screens, drawings and browser storage |
| [`docs`](docs) | [Plain-words explanation](docs/explain-it.md), [stage notes](docs/notes), [reviews](docs/review.md) |

**Built with** TypeScript, React, IndexedDB, Cloudflare Workers and Durable Objects, Zod, Vite, Vitest and Playwright. It runs on free plans only.
