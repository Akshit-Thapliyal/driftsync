# Stage 5: The form changes

## What it does

Head office can rename, add, remove or split a question, or replace its choices. Inspectors who are offline keep working on the version they have. When they reconnect, their old answers are carried forward to the new form. If there is no safe way to do that, the original answer waits for a person in Review.

## Read the files in this order

1. `src/core/form.ts`: the five kinds of change
2. `src/core/change-form.ts`: applies changes to a form, or says why it cannot
3. `src/core/translate.ts`: the heart of the project; carries one old answer forward
4. `src/core/translate.test.ts`: the hard cases from the spec come first
5. `src/core/records.ts`: translate first, then merge
6. `src/core/server-log.ts`, `publishForm`: only one of two publishers can win
7. `src/web/form-draft.ts` and `src/web/screens/form-editor.tsx`: the draft, the preview and the screen
8. `src/simulator/form-changes.ts` and `questionsAfter` in `witness.ts`

## Follow one answer

Asha is offline on version 1 and changes *Site contact* from "M. Rao" to "Meera Rao". Meanwhile head office splits that question into *First name* and *Last name*, and changes the first name to "Mira".

1. Asha's edit is stored exactly as she wrote it: `contact = "Meera Rao"`, form version 1.
2. `translate` turns it into two effects: first name "Meera", last name "Rao".
3. Merging looks at each question separately. The first name has two edits that had not seen each other, so it is a conflict. The last name has one, so it is simply "Rao".

## Why it is built this way

- **Why store the original and translate when reading?** If the translation has a bug, fixing the code fixes every record. Had the stored answers been rewritten, the originals would be gone.
- **Why only forwards?** Everyone ends up on the newest form, so only one direction is needed. Going backwards would mean inventing answers to questions that did not exist.
- **Why do renames need nothing?** Answers point at a question's permanent ID, not its label.
- **Why does the server work out the new form itself?** The browser sends only the changes. A form that does not match its own list of changes would make translation wrong for everyone.
- **Why is a draft kept after losing a race?** It is a list of changes, so it can be applied again on top of the version that won.

## Decision and rejected alternative

**Chosen:** ask a person when an old answer could mean two things.
**Rejected:** picking the closest match automatically. "Damaged" could become "Minor damage" or "Major damage", and a wrong guess in a safety report looks exactly like a real answer.

## Does the simulator notice mistakes here?

Form changes now happen during simulated days. Measured on seeds 1 to 2,000, after this stage:

| Method | Failed schedules |
|---|---|
| DriftSync (seeds 1 to 10,000) | 0 of 10,000 |
| Newest clock wins | 1,922 of 2,000 |
| Keep duplicates | 1,074 of 2,000 |
| Drop what does not fit | 536 of 2,000 |
| Confirm before saving | 84 of 2,000 |

The simulator checks that no answer disappears. It does **not** check that a translated value is right, which is left to the unit tests in `translate.test.ts`.

The real code was also damaged on purpose in six ways, one at a time. The simulator noticed four. The fifth, treating every sent answer as refused, showed a blind spot, which is now closed (see `docs/bugs-found.md`). The sixth, also applying a form's own changes to answers written on it, went unnoticed. It should make no difference, because an answer written on a version already uses that version's questions and choices.

## Limits

- Splitting always cuts at the first space. "Mary Ann Smith" becomes "Mary" and "Ann Smith", and nobody is asked.
- The preview counts only the inspections on this device.
- Questions cannot be reordered, and "needed" cannot be changed after a question is added.
