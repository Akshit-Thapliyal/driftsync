# Checkpoint review

Done on 30 December 2026 against commit `09e5add`, by a separate reviewer agent that did not write the code. It covered the sync core, translation, simulator, API, storage and security.

**Result:** no critical findings, 2 high and 12 lower. All 14 findings are fixed.

**Checked** says how the author confirmed a finding afterwards. "Reviewer only" means it has not been repeated.

## Fixed

| # | Severity | Finding | Fix |
|---|---|---|---|
| 1 | High | If a copy of a device had already used its next ID, every later save on the original failed for good. A copied browser profile could cause it, and so could anyone with a field link on purpose. `src/web/storage/browser-store.ts` | A device that receives an edit with its own ID that it never made now takes a new device ID. The memory store refuses repeated IDs too, as IndexedDB does |
| 2 | High | An answer that arrived while head office was typing a decision was replaced without being seen. `src/web/components/decision.tsx` | What was on screen is frozen when typing starts, as in the inspection form. The conflict comes back with the new answer |
| 3 | Medium | The header said "Everything is synced" while an answer was unsent or refused. `save-status.tsx` | It says so only when nothing is waiting or refused |
| 4 | Medium | Opening the full project link again with no signal hid work saved on that device. `project-layout.tsx` | A link used before opens straight away |
| 5 | Medium | An edit built on a refused edit merged wrongly, and could replace another person's answer unseen. `device-store.ts`, `server-log.ts` | It now replaces whatever the refused edit had replaced |
| 6 | Medium | The date box accepted a five-digit year, which the server refused. `field-input.tsx` | The form uses the server's own rule |
| 7 | Medium | The simulator checked that edits were visible, not that values were right. `simulator/checks.ts` | A seventh rule compares every answer with a separate calculation in `expected.ts`. Copied devices were added |
| 8 | Medium | No test noticed if the inspection form sent no `parents`. `record-form.tsx` | A browser test, shown to fail for both kinds of damage the reviewer tried |
| 9 | Low to medium | One IPv6 home connection has many addresses, so one person could use up the daily limit of 500 new projects. `worker.ts` | IPv6 is counted by network, and the daily limit has its own message. Fixed in Stage 6 |
| 10 | Low | Two hand-made edits that name each other as parents both disappear. `merge.ts` | The server refuses parents it has never seen. It was worse than reported: an answer could be hidden before it was written. See number 15 in `bugs-found.md` |
| 11 | Low | A conflict with more than 50 different edits cannot be settled. `operation.ts` | One edit can name 1,000 others |
| 12 | Low | The publish preview can show too few answers for review if the same draft also removes one. `form-draft.ts` | New questions are counted instead of the difference |
| 13 | Low | Through the API, head office can swap the labels of existing choices, which changes what old answers say. `change-form.ts` | An existing choice keeps its words |
| 14 | Low | Two pushes close together could deploy in the wrong order. `ci.yml` | Only the newest commit on `main` is deployed |

Each bug had a failing test first. See `bugs-found.md`. Fixing finding 7 led to one more real bug, number 14 there.

## Also noted, and settled in Stage 7

- Pressing "Reload" on the update notice did reload other open tabs. Proven with a test and fixed. See number 19 in `bugs-found.md`.
- `npm audit` listed 4 moderate warnings in a tool used only while building. `package.json` now points that tool at a patched `glob`, and `npm audit` finds none.

## Found sound

Access rules, 401 and 403 answers, simultaneous publishing, size limits in bytes, SQL, token storage, logs, chained splits, Unicode names, and independence from clocks and arrival order. Some of these were checked only by reading.
