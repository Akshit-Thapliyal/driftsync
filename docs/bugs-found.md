# Bugs found

Each entry says how the bug was found, what caused it and how it was fixed.
**Found by the simulator so far: none in the sync code.** The simulator does catch every bug planted on purpose.

| # | Found by | Problem | Cause | Fix |
|---|---|---|---|---|
| 1 | Browser test | An inspection whose every answer was refused vanished from the screen | Refused answers were shown inside the inspection, which no longer existed | Refused answers are shown for the whole project |
| 2 | Design review while writing Stage 2 | A queue of long answers could stop syncing for ever | 100 operations could exceed the server's 256 KB limit, and every retry sent the same batch | Batches are limited by size as well as count |
| 3 | Live check after the first deployment | The limit on creating projects let most of a burst through | Cloudflare's rate limiter is approximate | An exact counter in a Durable Object |
| 4 | Simulator results | The planted "confirm before saving" bug was caught in only 2 of 1,000 runs | Server crashes rarely fell just after a request | Crashes now often follow a request; caught in 500 of 10,000 runs |

Number 4 was a weakness in the simulator, not the app. It is listed because a test that rarely catches a bug is almost as misleading as one that never does.
