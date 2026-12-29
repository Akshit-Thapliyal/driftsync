# Stage 2: Works with no signal

## What it does

The app opens, saves and edits with no network. When the connection returns, everything waiting is sent. Each inspection says whether it is **On this device**, **Syncing**, **Synced** or **Could not sync**.

## Read the files in this order

1. `src/core/device-store.ts`: what any on-device storage must be able to do
2. `src/core/device.ts`: the sync loop, about 40 lines
3. `src/web/storage/browser-store.ts`: the real storage, using IndexedDB
4. `src/simulator/memory-store.ts`: the same storage in memory, for tests
5. `src/web/session.ts`: decides when to sync and tells the screens
6. `src/web/project-data.ts`: gives the screens their data

## The sync loop

1. Read up to 100 waiting operations.
2. Send them with "I have everything up to position N".
3. In one transaction, mark confirmed ones as synced, store what is new, and move N forward.
4. Repeat until nothing is waiting and nothing is new.

Stopping anywhere is safe. Anything not confirmed is sent again, and the server recognises an ID it already has.

## Why it is built this way

- **One transaction per save.** The answer and its place in the queue are the same row. If they were saved separately, a crash in between could leave an answer that is never sent.
- **IDs are given out inside that transaction.** Two tabs share one device ID, so they must not both take number 7.
- **The clock, network and storage are passed in.** The app gives the core real ones. Stage 4's simulator will give it fake ones that break on purpose.
- **One set of tests for both stores.** If the memory store behaved differently, the simulator would be testing something unreal.
- **The form freezes when opened.** If new data arrives while someone types, we still record exactly what they had seen. Stage 3 depends on this.

## Decision and rejected alternative

**Chosen:** our own small sync loop, run while the page is open.
**Rejected:** the browser's Background Sync API. It could send after the page closes, but Firefox and Safari do not support it, so the app would need this loop anyway.

## Problems the tests found

- A new inspection whose every answer was refused disappeared from the list. Refused answers now appear at project level.
- A batch of 100 long answers could exceed the server's size limit and block syncing for ever. Batches now have a size limit too.
- Cloudflare's built-in rate limiter let through 89 of 100 rapid requests against a limit of 10 a minute. An exact counter replaced it.
