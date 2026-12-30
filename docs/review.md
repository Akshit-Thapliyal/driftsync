# Final review

Done on 30 December 2026 against commit `e205fdc`, by a separate reviewer agent that did not write the code. It ran the tests, the simulator and the app itself, and broke the code on purpose 24 times to see what the tests notice.

**Result:** 0 critical, 1 high, 6 medium, 14 low.

**Status on 31 December 2026:** the owner approved the recommended fixes. **Fixed:** 1 to 14, 16 to 18 and 20. **Left as known limits:** 15 and 19. **Part of the release:** 21.

Two fixes differ from the suggestion:

- **2:** no lock between tabs. Ignoring late refusals is enough, and there is less to explain.
- **8:** remembering what an answer had replaced was not enough to tell two edits with the same ID apart, so the saved time is compared too.

For finding 7, each listed mistake was made on purpose again, and a test now fails for each. The two-tab simulator finds the old versions of 2 and 8 on its own, but rarely: in 2 of 40,000 days.

**Checked** says how the author confirmed each finding afterwards: "Repeated" means it was reproduced with a separate script or test, "By reading" means the code was read again.

| # | Severity | Finding | Suggested fix | Checked |
|---|---|---|---|---|
| 1 | High | Using "Split" early, or making both answers agree, leaves the demo guide stuck. An answer to the missing question is refused, and the demo does not show that. `guide.ts`, `open-demo.ts`, `head-office-panel.tsx` | Offer the split only when the guide reaches it, explain what to do when both answers agree, and show refused answers in the device panels | Repeated |
| 2 | Medium | With two tabs open, a late reply can remove an answer from the device although the server has it. It needs an earlier refused answer. The check for unknown parents added in Stage 7 made this possible. `device-store.ts`, `planReply` | Let only one tab sync at a time, and ignore refusals for edits that are no longer waiting | Repeated in memory, not with two real tabs |
| 3 | Medium | Someone with a field link can store edits that make one reply more than 20 MB. Other devices might then never get past it. `server-log.ts` | Limit a reply by size as well as by count | Size repeated. The effect on Cloudflare is not proven |
| 4 | Medium | A question with more than 20 choices cannot be published, the message is unreadable, and a reload deletes the whole draft. `change-form.ts`, `form-draft.ts` | Check the limit when the question is added, and keep the rest of a draft | Repeated |
| 5 | Medium | A half-written inspection is lost without warning on leaving the page. `record-form.tsx` | Keep a draft, as the form editor does | Repeated |
| 6 | Medium | A refused answer does not say which inspection it belongs to, and one click deletes the only copy. `notices.tsx` | Name the inspection, ask before removing, and offer the download | By reading |
| 7 | Medium | Tests miss important mistakes. For example, active projects could be deleted after 30 days and every test would pass. Also untested: project size limits, the daily limit, tokens in logs, batch size, telling other tabs, and the reason shown in Review | Add a test for each, and add two tabs to the simulator | The 30-day case repeated |
| 8 | Low | On a copied browser profile, an answer can still replace one its author never saw. `device-store.ts` | Remember what a dismissed answer had replaced | Repeated in memory |
| 9 | Low | Very long numbers change silently, and `0x1F` becomes 31. `field-input.tsx` | Accept only plain numbers that can be stored exactly | Long number repeated |
| 10 | Low | Long text without spaces makes the page scroll sideways on a phone. `base.css`, `.strip` | Let long words break | Repeated |
| 11 | Low | If the reply to publishing is lost, the published change stays in the draft and is offered again. `form-editor.tsx` | Compare the newest version with the draft after syncing | Repeated |
| 12 | Low | Keyboard focus is lost when the screen changes. | Move it to the new heading | Repeated |
| 13 | Low | If the browser blocks storage, the message says to connect, which cannot help. `project-layout.tsx` | Say that storage is blocked | Repeated |
| 14 | Low | Every check for news recalculates everything, even when there is none. `session.ts` | Skip it when nothing changed | By reading |
| 15 | Low | Every sync reads all form versions. `server-log.ts` | Leave it: at most 200 small rows, well inside the free limit | By reading |
| 16 | Low | Two choices can have the same words. `change-form.ts` | Refuse it | By reading |
| 17 | Low | A project cannot be removed from "Opened in this browser". `home.tsx` | Add a way to remove it | By reading |
| 18 | Low | Dismissing a refused answer does not update other tabs. `session.ts` | Tell them | By reading |
| 19 | Low | Someone with a link can fill a project or use up the day's free requests. | State it as a known limit | By reading |
| 20 | Low | Outdated lines in `SPEC.md`, `PLAN.md` and this file | Correct them | Repeated |
| 21 | Low | There is no README. | Already planned for the release | Repeated |

**Earlier findings:** the reviewer found all 14 fixed. Numbers 2 and 8 above are what is left of number 5. Number 14 was checked only by reading.

**Found sound:** access rules, input checks, secrets, database transactions, retries, the expiry alarm, and 10,000 new simulated days. With one tab per device, the reviewer could not lose or silently replace an answer.

**Not checked:** Cloudflare's real limits under load, Firefox, Safari, real phones and screen readers.

---

# Earlier review: checkpoint before Stage 6

Done on 30 December 2026 against commit `09e5add`, by a separate reviewer agent that did not write the code. It covered the sync core, translation, simulator, API, storage and security.

**Result:** no critical findings, 2 high and 12 lower. All 14 findings are fixed.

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
