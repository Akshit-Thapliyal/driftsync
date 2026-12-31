# DriftSync: Build Plan

Seven build stages, then a final review and release. Each ends in something you can run and see, then work stops for your approval. Feature numbers refer to `SPEC.md`.

This file replaces the original `plan-offline-sync.md`. Each stage may start in a fresh session with no chat history, so anything the next stage needs must be written here or in `docs/`.

## Progress

| Stage | Status | Finished | Commit |
|---|---|---|---|
| 1. One record, end to end | Done | 30 Dec 2026 | `6d163fe` |
| 2. Works with no signal | Done | 30 Dec 2026 | `a1c3e68` |
| 3. Two people, one answer | Done | 30 Dec 2026 | `8df2274` |
| 4. Try to break it | Done | 30 Dec 2026 | `e68dd27` |
| 5. The form changes | Done | 30 Dec 2026 | `8376943` |
| Checkpoint review of sync and security | Done | 30 Dec 2026 | See `docs/review.md` |
| 6. The showpiece | In progress: needs one person to try it | | |
| 7. Polish and proof | In progress: needs feedback from five people | | |
| Final review and release | In progress: written, waits for feedback from Stages 6 and 7 | | |

Statuses: Not started, In progress, Blocked, Done.

## Handover notes

Added at the end of each stage: changes from the plan, unfinished items and known risks.

**Owner's approvals for the overnight run (30 Dec 2026):** no waiting for approval of stage plans or the look, for Stages 1 to 5. Critical and high findings from the checkpoint review may be fixed. The design is open to change if the owner dislikes it.

**Stage 1**
- Live at https://driftsync.akshit-thaps.workers.dev. Every push to `main` tests, deploys and runs a smoke test there.
- Cloudflare's rate-limit binding works on the free plan but is only approximate, so `CounterObject` replaced it.
- `@cloudflare/vite-plugin` stays on version 1, because version 2 drops support for `wrangler.jsonc`. TypeScript stays on 6 until `typescript-eslint` supports 7.
- Links and names are kept in `localStorage`, not IndexedDB, because screens need them before the database opens.

**Stage 2**
- Refused answers appear at project level, and can be removed from the list once dealt with.
- The expired-project notice and data download (F2.8) are already built. Project expiry itself is still Stage 6.

**Stage 3**
- Choosing between answers is limited to head office by the screens, not by the server. `docs/notes/stage-3.md` explains why.

**Stage 4**
- 10,000 schedules pass in about 9 seconds on the owner's PC. No real sync bug has been found by the simulator yet.
- The server's sync logic moved to `src/core/server-log.ts` so the simulator runs the real code.

**Stage 5**
- Unpublished form changes are kept in `localStorage`, so a refresh or a lost race does not lose them.
- Every text answer now uses a box that grows, because questions added later have no special names like *Notes*.
- The first deployment of this stage failed its live test, because Cloudflare was still switching versions. A trace from a later failure proved it: the same script address gave the script, then a web page. The pipeline now waits for 20 good answers in a row. A new visitor in that minute may see a message asking them to reload.
- Not planned, so not built: reordering questions, or changing whether an existing question is needed.

**Checkpoint review**
- No critical findings. Findings 1 to 8 are fixed, with the owner's approval. Findings 9 to 14 were fixed in Stages 6 and 7.
- The stricter simulator found a real bug on seed 5280. See number 14 in `docs/bugs-found.md`.
- The owner found the first design too plain and chose a new one: "Cutaway" with the ribbons from "Currents". Every existing screen now uses it. See SPEC 9 and `docs/notes/redesign.md`. The first page has the new picture, but the full landing page is still Stage 6.

**Stage 6**
- Everything is built. The stage becomes Done when one person who has not seen the project finishes the demo without help. The owner arranges this.
- Finding 9 of the review is fixed too. The rest were fixed in Stage 7.
- Projects made before this stage get an expiry date only when they are next opened.
- The simulator now uses question labels in its messages, so visitors can read them. The rules it checks did not change.

**Stage 7**
- The owner approved starting it while Stage 6 still waited for someone to try the demo.
- All 14 review findings are fixed, every target was met at the time (`docs/measurements.md` has the latest results), and `npm audit` finds nothing.
- `package.json` has an `overrides` entry for `glob`. It can go once `workbox-build` itself uses a patched version.
- Open: feedback from five people, and then fixing the main problems they find.

**Final review**
- The owner approved the recommended fixes. All are done except two, which stay as known limits: 15 (every sync reads all form versions) and 19 (a link holder can use up limits). The README, 21, comes with the release.
- The simulator now plays people with two tabs, and people who remove a refused answer while a form is open. This changed what every seed does, so old seed numbers such as 5280 no longer replay the old day.
- Interview notes, video script and resume lines are in `private/`, which git ignores. They exist only on the owner's computer.
- No lock between tabs was needed. The data itself is now enough to tell a late reply from a new one.

## Definition of done

**Every stage is done only when:**

- tests, lint, type checks and build pass locally and in CI, with the real output shown;
- the app has been run and the stage's real user flow checked;
- new screens have loading, empty and error states, and work at 360 px and by keyboard;
- the stage is deployed and checked at the public URL;
- `docs/notes/stage-N.md` explains it in plain language and lists the files in the order to read them;
- the progress table, task boxes and handover notes above are updated and committed.

Before approving the next stage, try the **Explain it** questions without notes. If one is hard to answer, ask for that part to be explained or simplified.

**Needed from you before Stage 1:** a free Cloudflare account, a public GitHub repository, and a Cloudflare API token saved as a GitHub secret. I'll give exact steps. Never paste the token into chat.

---

## Stage 1: One record, end to end

**Goal:** a deployed app where a record saved in one browser appears in another.

**Tasks**

- [x] Make a visual prototype of the demo, record and failure lab screens, with invented data and no working logic. Save it in `docs/design/`, then **stop for the owner's approval of the look**.
- [x] Set up TypeScript, linting, tests, CI (lint, tests and build on every push) and automatic deployment from `main`.
- [x] Create projects with two secret links (F1.1, F1.3).
- [x] Add a fixed inspection form, a records list and a create screen. It is online only at this stage.
- [x] Store records as operations in the project's Durable Object from the start.
- [x] Turn the approved prototype into shared colours, type, spacing and components.
- [x] Add the health check and structured server logs (SPEC 8).
- [x] Limit project creation, and confirm whether the rate-limit binding works on the free plan.

**Tests:** valid, invalid and unauthorised API requests; duplicate operations; a browser test that creates a record and reads it from a second browser session.

**See it:** run it on `localhost`, then open the public URL in two different browsers and add a record in one.

**Done when:** the look is approved, a push to `main` deploys, and the record survives a redeploy.

**Explain it:** What is a Durable Object? Why store operations instead of rows? Why does the token come after `#`?

---

## Stage 2: Works with no signal

**Goal:** inspectors can work offline and trust the status they see.

**Tasks**

- [x] Save operations and the sync queue in IndexedDB (F2.2, F2.3).
- [x] Write the sync core with storage, network, clock and randomness passed in.
- [x] Make the app installable and able to load offline (F2.1).
- [x] Add editing, sync statuses, retries with increasing delays, and the storage warning (F2.4 to F2.7).
- [x] Handle lost replies, partly rejected batches and multiple tabs (F3.1 to F3.4).

**Tests:** the same storage tests against the in-memory and real stores; lost reply; one bad operation in a batch; two tabs saving together; a browser test that edits offline, reloads, reconnects and syncs.

**See it:** disconnect your PC from the internet, add a record, close and reopen the tab, then reconnect.

**Done when:** that sequence works at the public URL in Chrome and one other browser.

**Explain it:** What if the app closes just before the server's reply arrives? Why must the edit and queue entry share a transaction?

---

## Stage 3: Two people, one answer

**Goal:** simultaneous edits are detected, shown and settled.

**Tasks**

- [x] Track `parents` and write the merge rules (F4.1 to F4.3, F3.5).
- [x] Add the review inbox and the choice between values (F4.4, F4.5, F6.1).
- [x] Add the history strip to each answer.

**Tests:** different fields; same value; three-way conflict; late edit after a decision; wrong clocks; every arrival order of a small set of operations gives the same result.

**See it:** edit one answer in two offline browsers, reconnect both, and settle the conflict.

**Done when:** both browsers show the same final answer and its full history.

**Explain it:** Why not let the newest edit win? Why is `parents` captured when a field opens? How is this related to a CRDT?

---

## Stage 4: Try to break it

**Goal:** a repeatable simulator that finds sync bugs before users do.

**Tasks**

- [x] Build the fake network and storage, seeded randomness and event schedule (F8.1, F8.2).
- [x] Add all faults except mid-run form changes, and check the rules in SPEC 4.5.
- [x] Keep the checker's record of confirmed edits separate from the code being tested.
- [x] Add the three broken methods that need no form changes.
- [x] Run 1,000 schedules on each push and 10,000 nightly.

**Tests:** the same seed gives the same trace; each broken method is caught by its expected check; each real bug gets a permanent test.

**See it:** run the simulator, switch on a broken method, and replay the failing seed.

**Done when:** 10,000 schedules pass and all three broken methods are caught. Real bugs are logged in `docs/bugs-found.md` with seed, cause and fix. If none are found, the file says so.

**Explain it:** Why are seeds useful? Which failures can the simulator not find?

---

## Stage 5: The form changes

**Goal:** devices on different form versions sync without silent loss.

**Tasks**

- [x] Build the form editor with the five changes, preview and publishing for head office only (F1.2, F5.1 to F5.4).
- [x] Write translation as one small function per change.
- [x] Deliver forms during sync and handle records open at the time (F5.5).
- [x] Add answers needing review, archived answers and incomplete records (F6.2, F6.3, F2.6).
- [x] Add form changes and the fourth broken method to the simulator.

**Tests:** every hard case in SPEC 4.4; edits crossing several versions; two people publishing at once; a field link trying to publish.

**See it:** split *Site contact* while another browser is offline editing it, then reconnect.

**Done when:** all hard cases pass, 10,000 mixed-version schedules pass, and the fourth broken method is caught.

**Explain it:** Why translate forward only? Why do renames need no translation? How can one edit conflict in one field but not another?

---

## Checkpoint review (after Stage 5)

A separate reviewer agent checks only the sync core, translation, simulator, API and security. A mistake there is cheaper to fix before the demo and lab are built on top. Findings follow the rules under **Final review and release**, and no critical or high finding may remain open before Stage 6.

---

## Stage 6: The showpiece

**Goal:** a stranger understands the project in about a minute.

**Tasks**

- [x] Build the two-device demo, guide and reset (F7), with edits visibly moving through the server and a timeline for every answer.
- [x] Build the failure lab with progress, broken methods and timeline (F8.4 to F8.6).
- [x] Build the landing page.
- [x] Add project expiry and the expired-project screen (F1.4, F2.8).

**Tests:** a browser test of the full guide; lab cancel and failure paths; expiry deletes all project data; the demo at desktop and small-screen sizes.

**See it:** follow the demo, then break the sync method in the lab.

**Done when:** one person who has not seen the project finishes the demo without help.

**Explain it:** Which parts of the demo are real and which are simulated?

---

## Stage 7: Polish and proof

**Goal:** feature-complete, polished and measured, ready for an independent review.

**Tasks**

- [x] Refine spacing, wording, motion and every error state against the approved design.
- [x] Complete accessibility, security and dependency reviews.
- [x] Run 100,000 schedules across CI jobs, and measure the targets in SPEC 10.
- [ ] Collect feedback from at least five people (you) and fix the main problems (me).

**Tests:** full regression run; automated accessibility checks on every screen; keyboard-only run; production smoke test.

**See it:** the finished site, and simulator results reproducible by one documented command.

**Done when:** 100,000 schedules pass, every target is met or its miss is stated, and no known data-loss bug remains.

**Explain it:** What would change for 10,000 devices in one project? What happens when the log grows very large? What would you do differently?

---

## Final review and release

**Goal:** an independent check, then a project ready to send to an interviewer.

**Part 1: Review, with no edits**

- [x] A subagent that did not write the code reviews the whole project against `SPEC.md`, as a strict senior engineer.
- [x] It covers missing requirements, bugs, security, performance, accessibility, weak tests and inconsistent UI.
- [x] It runs the tests, simulator and app itself instead of trusting the notes.
- [x] Save findings in `docs/review.md`, ranked critical, high, medium or low. Each has a file and line, evidence or steps to reproduce, and a suggested fix. Uncertain findings are marked as such.
- [x] Check each finding, show the list to the owner, then **stop for approval**.

**Part 2: Fix and release, after approval**

- [x] Fix the approved findings. Each bug gets a failing test first. Record rejected findings with the reason.
- [x] Rerun the full tests, the 100,000 schedules and the measurements, since fixes can change results.
- [ ] Confirm CI, production deployment, health check and logs all work. These exist from Stage 1.
- [x] Write the README: problem, live link, screenshots, architecture diagram, setup steps, measured results, trade-offs and known limitations.
- [x] Prepare interview notes, a 90-second video script and resume lines with measured numbers.

**Done when:** no critical or high finding is open, the setup steps work from a fresh clone, the live link works in a private window, and every README number can be reproduced.

---

## Main risks

| Risk | Response |
|---|---|
| Scope grows | Only the five form changes; new ideas wait until after Stage 7 |
| Free limits run out | Batch operations, cap project size, poll only while the page is visible |
| Simulator gives false confidence | Broken methods must be caught; real stores and browsers are tested too |
| The code works but you cannot explain it | Notes and questions close every stage; anything unclear is simplified |
