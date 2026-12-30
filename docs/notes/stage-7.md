# Stage 7: Polish and proof

## What was done

- The last review findings are fixed, and so is one bug the review had only suspected.
- Every page has its own title, a page that breaks shows a message, and shared links have a picture.
- The demo and the lab are loaded only when opened.
- New tests visit every screen, and use the keyboard alone.
- All targets were measured. See `docs/measurements.md`.

## Read the files in this order

1. `src/core/server-log.test.ts`: the attacks and mistakes the server now stops
2. `src/core/server-log.ts`, `saveOne`: the check for unknown parents
3. `src/core/device-store.ts`, `planReply`: how an honest device recovers
4. `src/web/components/notices.tsx`, `UpdateNotice`: reload only the tab where it was asked for
5. `src/web/components/crash-screen.tsx` and `src/web/app.tsx`: loading on demand, and what happens when that fails
6. `tests/e2e/screens.spec.ts` and `tests/e2e/update.spec.ts`
7. `src/simulator/measure.ts` and `tests/measure/sync.spec.ts`

## The bug worth remembering

Each edit lists its `parents`: the edits its author had seen and is replacing. The server trusted that list.

Edit IDs are easy to guess: device, colon, number. So anyone with an inspector's link could send an edit whose parent was `asha:58`, *before* Asha wrote number 58. When she did, her answer was already marked as replaced, and nobody saw it.

The server now refuses an edit if it has never seen one of its parents. This also makes loops impossible, because an edit can only point at older ones.

An honest device could end up there too, by building on an answer that was refused and then dismissed. Since the final review it remembers dismissed answers and uses *their* parents instead. As a safety net it also leaves out any parent nobody has, and sends the answer again. At worst someone is asked to choose between two answers. Nothing is lost.

## Why it is built this way

- **Why refuse, and not just ignore the unknown parent?** The server never changes what a device wrote. The device corrects its own edit, so both sides always hold the same thing.
- **Why does the offline test matter for a package update?** The first attempt at clearing the `npm audit` warnings built without errors, but stored no files for offline use. Only the offline tests noticed.
- **Why is the simulator run split into ten jobs?** Each job uses its own seeds and needs nothing from the others, so they can run at the same time.

## Limits

- Feedback from five people is still to come.
- Recalculating was measured on a fast laptop only.
- `parents` proves that an edit exists, not that its author really saw it. Someone with a link can still replace answers on purpose. The history shows it, and links are the only access control.
