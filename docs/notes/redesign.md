# The new look

Done between the checkpoint review and Stage 6, at the owner's request. Only the look changed: no sync, translation or server code.

## What changed

- **First page:** a building cut open. Asha has signal, Ravi is in a basement without any, and a ribbon from each of them meets underground.
- **When answers differ:** the two answers are large cards. The fire exit question shows a picture of each answer. Ribbons run from the cards to the place where they meet.
- **Everywhere:** sky blue, warm paper and navy, rounder shapes, a new typeface, and a small building beside each inspection.

## How it works

- Drawings are SVG written as React components, so there are no image files to download and they work offline.
- A ribbon is one curved line with a dashed stroke. Moving the dashes along the line makes it flow. That is one CSS animation, with no library.
- Fire exit pictures are found by choice ID (`clear`, `blocked`, `damaged`), not by label, so renaming a choice keeps its picture.
- Cards and ribbons ask how wide their own box is (a container query), not how wide the window is. In a narrow box the cards stack and the ribbons are hidden, because they would point at nothing.

## Why it is built this way

- **Yellow still means only "on this device".** Ravi's vest is orange for that reason.
- **Ribbons stop within five seconds.** Movement that never ends is tiring, and accessibility rules ask for a way to stop it. Pointing at an answer makes its ribbon move again.
- **Rejected: an animation library.** It would add a dependency for something CSS does in a few lines.

## Read the files in this order

1. `src/web/styles/base.css`: colours, type and the ribbon animation
2. `src/web/drawings/meeting-ribbons.tsx`, then `choice-picture.tsx`
3. `src/web/components/decision.tsx`: where both are used
4. `src/web/drawings/building-scene.tsx` and `building-icon.tsx`
5. `src/web/styles/app.css`
