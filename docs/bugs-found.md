# Bugs found

Each entry says how the bug was found, what caused it and how it was fixed.
**Found first by the simulator: one real sync bug, number 14.** It appeared in 1 of 10,000 schedules, only after the simulator was made stricter. Nobody had noticed it: not the author, the reviewer or any other test.

| # | Found by | Problem | Cause | Fix |
|---|---|---|---|---|
| 1 | Browser test | An inspection whose every answer was refused vanished from the screen | Refused answers were shown inside the inspection, which no longer existed | Refused answers are shown for the whole project |
| 2 | Design review while writing Stage 2 | A queue of long answers could stop syncing for ever | 100 operations could exceed the server's 256 KB limit, and every retry sent the same batch | Batches are limited by size as well as count |
| 3 | Live check after the first deployment | The limit on creating projects let most of a burst through | Cloudflare's rate limiter is approximate | An exact counter in a Durable Object |
| 4 | Simulator results | The planted "confirm before saving" bug was caught in only 2 of 1,000 runs | Server crashes rarely fell just after a request | Crashes now often follow a request; caught in 500 of 10,000 runs |
| 5 | Damaging the code on purpose | Marking every sent answer as refused passed all six rules | The simulator never checked that valid answers were accepted | A refused answer now fails the run; 300 of 300 runs catch the damage |
| 6 | Checking the code against `SPEC.md` | A retired choice ID could be used again through the API | Only question IDs were checked for reuse | Choice IDs are checked too |
| 7 | Browser test on the live site | "Version 2 is published" appeared before this device had version 2, so the next inspection could open on the old form | The message was shown before the sync that fetches the new form | It appears after that sync |
| 8 | Failed live test after a deployment | A visitor whose script could not load saw a blank page | Nothing was on the page until the script ran | The page starts with a message saying how to recover |
| 9 | Checkpoint review | A device could become unable to save anything | Another copy of it had already used its next ID | It takes a new device ID when it sees an edit it did not make under its own ID |
| 10 | Checkpoint review | A head-office decision replaced an answer that arrived while it was being typed | The decision used what was on screen at the click, not when typing started | The view is frozen when typing starts |
| 11 | Trace from a failed live test | During a deployment, a missing script came back as a web page with status 200. The offline cache could have stored it as the script and kept the app broken until the next release | Every unknown address returned the app's page | Missing files are now a 404. Only links into the app return the page |
| 12 | The same trace | Three small font files were blocked by the app's own security rules | The build tool put them inside the CSS | They stay separate files |
| 13 | Checkpoint review | "A saw a crack" could be replaced by "All fine" from someone who never saw it | An edit built on a refused edit still pointed at the refused ID, which could belong to someone else | It points at whatever the refused edit had replaced |
| 14 | **Simulator, seed 5280** | On a device that had taken a new ID, a newer edit could be sent before the older edit it was built on, so fix 13 did not apply | Numbering started again at 1 with the new ID, and edits are sent in number order | Numbering continues when the ID changes |
| 15 | Checkpoint review, and found to be worse while fixing it | Someone with a field link could hide an answer before it was even written, by naming its future ID as already replaced. Two edits could also hide each other | The server never checked that `parents` exist | It refuses unknown parents. An honest device leaves the unknown one out and sends the answer again |
| 16 | Checkpoint review | A disagreement between more than 50 edits could not be settled | An edit could name only 50 parents | It can name 1,000. Anything beyond that stays open and can be settled next |
| 17 | Checkpoint review | Through the API, head office could change the words of an existing choice, and so what old answers say | Only new choice IDs were checked | An existing choice keeps its words |
| 18 | Checkpoint review | The publish preview showed no answers for review if the same draft also removed one | It compared totals instead of counting new ones | It counts the questions that newly need a person |
| 19 | Checkpoint review, proven in Stage 7 | Pressing "Reload" reloaded every open tab and lost half-written text | An update takes over all tabs at once, and each one reloaded itself | Only the tab where it was pressed reloads. The others say so and wait |
| 20 | Final review | The demo guide could wait for ever, and an answer in the demo was refused without a word | The guide only moved forward, and the form could be split before its turn | The guide goes back when both answers agree. The split appears when it is needed, and refused answers are shown |
| 21 | Final review | With two tabs open, a late reply could remove an accepted answer from the device | A refusal was believed even when the edit was no longer waiting | Late refusals are ignored |
| 22 | Final review | On a copied device, "All fine" could still replace a crack its author never saw | A removed refusal was forgotten, so its ID looked like the other device's edit | Removed refusals are remembered, and parents are recognised by ID and time |
| 23 | Final review | Someone with a field link could make one reply more than 20 MB | Replies were limited by count only | They are limited by size too |
| 24 | Final review | A half-written inspection was lost on leaving the page | It lived only in the open screen | It is kept, with the parents from when it was opened |
| 25 | Final review | A form published while its reply was lost was offered for publishing again | The draft was cleared only after a good reply | The draft is cleared once the same changes arrive as a published version |

**Could the simulator have found 21 and 22?** Not as it was: it never had two tabs, or a refusal removed while a form was open. With both added and the old code put back, 2 of 40,000 days fail (seeds 3242 and 31446). With the new code, none do.

Numbers 4 and 5 were weaknesses in the simulator, not the app. They are listed because a test that rarely catches a bug is almost as misleading as one that never does.
