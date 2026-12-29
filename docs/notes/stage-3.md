# Stage 3: Two people, one answer

## What it does

When two people change the same answer without seeing each other's edit, the app keeps both and asks head office to choose. Edits to different answers merge quietly. Every answer with more than one edit shows its history.

## Read the files in this order

1. `src/core/merge.ts`: the whole idea is in `findCurrent`, about ten lines
2. `src/core/merge.test.ts`: read the test names as a list of rules
3. `src/core/records.ts`: turns operations into the records on screen
4. `src/web/components/decision.tsx`: choosing between answers
5. `src/web/components/record-form.tsx`: where `parents` is captured

## The rule

Every edit lists its `parents`: the edits that were on screen when the person opened the field.

> An edit is replaced only by an edit that lists it as a parent.

Whatever has not been replaced is current. One current value is the answer. Two different ones are a conflict.

**Example:** the contact is "M. Rao" (edit A). Asha and Ravi both open it, so both of their edits list A as the parent. A is replaced, but neither of theirs is, so both stay. Head office then saves a choice that lists both as parents, and only that remains.

## Why it is built this way

- **Why not let the newest edit win?** "Newest" depends on device clocks, which are often wrong. Even with perfect clocks it would throw away one person's work without telling anyone.
- **Why capture `parents` when the field opens?** Another edit can arrive while someone is typing. They have not seen it, so their edit must not replace it.
- **Why is a decision an ordinary edit?** It syncs, works offline and appears in history without any special code. If an edit arrives that the decision had not seen, the conflict reopens by itself.
- **Is this a CRDT?** Yes, a small one called a multi-value register. The result depends only on which edits exist, so arrival order and duplicates cannot change it.

## Decision and rejected alternative

**Chosen:** keep both answers and ask a person.
**Rejected:** a library such as Yjs or Automerge. They merge text and lists well, but Stage 5 needs edits written on different form versions to be translated before merging, and that part has to know this app's rules.

## An honest limit

Only the head office screen offers the choice, but the server does not enforce it. A normal edit by someone who has seen two matching answers also has two parents, so the server cannot tell them apart.
