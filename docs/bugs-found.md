# Bugs found

Each entry says how the bug was found, what caused it and how it was fixed.
**Found by the simulator so far: none in the sync code.** It catches all four broken sync methods, but the checkpoint review showed that it misses many smaller mistakes in values (finding 7 in `review.md`).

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

Numbers 4 and 5 were weaknesses in the simulator, not the app. They are listed because a test that rarely catches a bug is almost as misleading as one that never does.
