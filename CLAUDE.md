# DriftSync

Offline-first inspection app that syncs edits made on different versions of the same form.
Read `SPEC.md` for behaviour and `PLAN.md` for stages.

The progress table and handover notes in `PLAN.md` show where work stands. Assume no earlier chat is available.

The owner is a final-year CSE student who must be able to explain every part in an interview. Clear beats clever.
Claude writes all the code. The owner reads and checks every file, so keep changes easy to review and never ask them to write code.

It is a desktop-first web app, not a mobile app. Follow the approved design in `docs/design/` and never fall back to a template look.

## Commands

Created in Stage 1 unless noted. Keep this list accurate.

- `npm run dev`: run the app and API locally
- `npm run check`: lint, type check and unit tests
- `npm test`: unit and server tests
- `npm run test:e2e`: Playwright browser tests
- `npm run simulate -- --runs 1000`: run the simulator (Stage 4)
- `npm run simulate -- --seed 42`: replay one seed (Stage 4)
- `npm run measure`: time the targets in `SPEC.md` 10; the sync part uses the live site
- `npm run build`: production build
- `npm run deploy`: deploy to Cloudflare; normally CI does this

## Working rules

- Build only the current stage, then stop and wait for approval.
- Prefer simple, readable code. Ask before adding a major dependency not listed in `SPEC.md`.
- Keep secrets out of the code and git. Maintain `.env.example`.
- Validate input and handle errors on every endpoint.
- Every UI screen needs loading, empty and error states, and must work on mobile and by keyboard.
- Never weaken or skip a test to make it pass.
- Never use fake data or stubs without telling the owner. Label demo data as invented.
- Make small commits with clear messages.
- If the spec is wrong or unclear, say so and update it before coding around it.
- Report only numbers that were measured.

## Structure

- `src/core`: operations, merging, translation, sync
- `src/simulator`: faults, checks, broken methods
- `src/server`: Worker and Durable Object
- `src/web`: screens, components, drawings, IndexedDB storage
- `tests/e2e`: browser tests
- `docs`: decisions, bugs found, stage notes

## Rules that protect data

- `src/core` never imports from the other folders, and never uses `Date.now`, `Math.random`, `fetch` or storage directly. They are passed in.
- Operations are never changed or deleted, except when a whole project expires.
- Device time is for display only. It never decides a winner.
- Capture `parents` when a field opens, not when it is saved.
- Save an edit and its queue entry in one transaction.
- Confirm an operation only after the server write commits.
- Never drop an answer that cannot be translated. Send it to review or archive it.
- Broken methods live only in `src/simulator`, never behind a flag in `src/core`.
- Each sync bug gets a failing test first, then a fix and an entry in `docs/bugs-found.md`.

## Code style

- TypeScript strict mode. No `any`. Use Zod for data from outside.
- Use everyday names: `findConflicts`, not `processData`.
- Keep functions short, with one job. Prefer early returns to deep nesting.
- Write plain functions. Use a class only where the platform needs one.
- Comments explain why, not what. Skip comments that repeat the code.
- Avoid abstractions with only one use, unless the simulator needs to replace them.
- Error messages say what happened and what to do next.
- Keep tests next to the code. Name them after behaviour: "keeps both values when two devices edit offline".
- Use plain CSS with shared variables. Never show state by colour alone.

## Starting a stage

1. Read `SPEC.md`, `PLAN.md` and the previous stage's notes. Check that the previous stage is Done.
2. Give a short plan and the files to be touched. Wait for the owner's OK before editing.

## Ending a stage

1. Run `npm run check`, `npm run build` and the browser tests, plus the simulator from Stage 4.
2. Run the app and check the real user flow, at desktop and small-screen sizes. Show the actual output.
3. Write `docs/notes/stage-N.md`: what was built, how it works, why, and the order to read the files in.
4. Update the progress table, task boxes and handover notes in `PLAN.md`, then commit.
5. Check the deployed app once the change is on `main`. Ask before pushing if the owner has not approved it.
6. Tell the owner how to try it, the key decisions with one rejected alternative, anything incomplete or risky, and 3 interview questions without answers. Then stop.

## Reviews

The reviewer must be a subagent that did not write the code. Show ranked findings and wait for approval before fixing anything. See the review sections in `PLAN.md`.
