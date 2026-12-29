# Stage 4: Try to break it

## What it does

The simulator plays out a working day for two to four people while everything goes wrong: signal drops, requests and replies vanish, messages arrive late or twice, clocks are wrong, and apps and the server crash. At the end everyone reconnects, and six rules are checked.

```
npm run simulate -- --runs 1000
npm run simulate -- --seed 7
npm run simulate -- --method newest-clock-wins --runs 200
```

## Read the files in this order

1. `src/simulator/run.ts`: one simulated day from start to finish
2. `src/simulator/random.ts` and `timetable.ts`: repeatable randomness and a pretend clock
3. `src/simulator/network.ts`, `server.ts`, `sim-device.ts`: the parts that fail
4. `src/simulator/witness.ts`: remembers what really happened
5. `src/simulator/checks.ts`: the six rules
6. `src/simulator/methods.ts`: sync methods broken on purpose

## Why the same seed gives the same day

Every choice comes from one random generator started with the seed. Time is a sorted list of events, not a real clock. JavaScript runs one thing at a time, so nothing else can change the order. A failure found once can be replayed exactly.

## What is real and what is fake

- **Real:** `device.ts`, `merge.ts`, `records.ts` and `server-log.ts`, the same files the app and server run.
- **Fake:** the network, the clock, both storage layers and the people.

The fake storage passes the same tests as IndexedDB and SQLite. That is only as good as those tests: the checkpoint review found a case they missed, which is now one of them.

## Why the checker keeps its own notes

The witness records what each person had on screen, separately from the app's `parents`. If the app recorded parents wrongly, checking against those same parents would hide the mistake.

## Why there are broken methods

A test that always passes might be checking nothing. Each broken method makes a classic mistake, and a test fails if the simulator does not notice.

These were measured during Stage 4. `stage-5.md` has newer numbers, all from the same version of the code.

| Broken method | Failed schedules |
|---|---|
| Newest clock wins | 963 of 1,000, before server crashes were made more frequent |
| Keep duplicates | 509 of 1,000, before server crashes were made more frequent |
| Confirm before saving | 500 of 10,000 |

## Decision and rejected alternative

**Chosen:** a small simulator written for this project.
**Rejected:** random end-to-end tests in real browsers. They are slow and cannot be replayed exactly, so a rare failure might never be seen again.

## What it cannot find

- A wrong value. The rules check that each edit is still visible, not that its translated value or status is right. Swapping first and last names passes. Unit tests catch that instead. This is finding 7 in `docs/review.md`
- Mistakes in how the real screens record `parents`, because simulated people do that themselves
- Bugs in real IndexedDB, browsers or Cloudflare
- A crash in the middle of a transaction, because it assumes transactions are all or nothing
- Mistakes in the screens, which browser tests cover
- Any kind of failure nobody thought to simulate
