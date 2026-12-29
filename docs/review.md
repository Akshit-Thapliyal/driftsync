# Checkpoint review

Done on 30 December 2026 against commit `09e5add`, by a separate reviewer agent that did not write the code. It covered the sync core, translation, simulator, API, storage and security.

**Result:** no critical findings, 2 high (both fixed), 12 lower ones waiting for the owner's decision.

**Checked** says how the author confirmed a finding afterwards. "Reviewer only" means it has not been repeated.

## Fixed

| # | Severity | Finding | Fix |
|---|---|---|---|
| 1 | High | If a copy of a device had already used its next ID, every later save on the original failed for good. A copied browser profile could cause it, and so could anyone with a field link on purpose. `src/web/storage/browser-store.ts` | A device that receives an edit with its own ID that it never made now takes a new device ID. The memory store refuses repeated IDs too, as IndexedDB does |
| 2 | High | An answer that arrived while head office was typing a decision was replaced without being seen. `src/web/components/decision.tsx` | What was on screen is frozen when typing starts, as in the inspection form. The conflict comes back with the new answer |

Each had a failing test first. See rows 9 and 10 in `bugs-found.md`.

## Open, most important first

| # | Severity | Finding | Suggested fix | Checked |
|---|---|---|---|---|
| 3 | Medium | The header says "Everything is synced" while an answer is unsent or refused, for example with two tabs open. The status on each inspection is right. `save-status.tsx` | Say it only when nothing is waiting or refused | By reading |
| 5 | Medium | When an edit is refused but a later edit of the same answer is not, merging goes wrong: usually a false conflict. After a device-ID clash, another person's answer can be replaced unseen. `device-store.ts` | Point unsent edits at the refused edit's own parents | False conflict repeated; the other by reviewer only |
| 7 | Medium | The simulator checks that every edit is still on screen, not that its value or status is right. `simulator/checks.ts` | Let the witness predict each answer and status. Add copied devices, long queues and refusals | Repeated for three kinds of damage |
| 8 | Medium | No test notices if the inspection form sends no `parents`. `record-form.tsx` | A browser test where an edit arrives while the form is open | Reviewer only |
| 6 | Medium | The date box accepts a five-digit year, which the server then refuses. `field-input.tsx` | Use the server's own rule in the form | Repeated |
| 4 | Medium | Opening the full project link again with no signal hides work saved on that device. Nothing is lost, and it opens without the link. `project-layout.tsx` | Open a known project straight away | By reading |
| 9 | Low to medium | One IPv6 home connection has many addresses, so one person could use up the daily limit of 500 new projects. `worker.ts` | Count IPv6 by network. Give the daily limit its own message | By reading |
| 10 | Low | Two hand-made edits that name each other as parents both disappear. `merge.ts` | Accept only parents the server already has. Design together with 5 | Repeated |
| 11 | Low | A conflict with more than 50 different edits cannot be settled. `operation.ts` | Raise the limit or settle in steps | Limit repeated |
| 12 | Low | The publish preview can show too few answers for review if the same draft also removes one. `form-draft.ts` | Count new items instead of the difference | Reviewer only |
| 13 | Low | Through the API, head office can swap the labels of existing choices, which changes what old answers say. `change-form.ts` | Refuse a new label on an existing choice | Repeated |
| 14 | Low | Two pushes close together could deploy in the wrong order. `ci.yml` | Check that the commit is still the newest before deploying | Not proven |

**Also noted**
- Unproven: pressing "Reload" on the update notice may reload other open tabs too.
- `npm audit` lists 4 moderate warnings in a tool used only while building. The offered fix would downgrade that tool.

## Found sound

Access rules, 401 and 403 answers, simultaneous publishing, size limits in bytes, SQL, token storage, logs, chained splits, Unicode names, and independence from clocks and arrival order. Some of these were checked only by reading.
