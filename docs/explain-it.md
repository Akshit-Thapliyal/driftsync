# DriftSync in plain words

## In one sentence

DriftSync lets safety inspectors fill in forms with no signal, and makes sure nobody's answer is lost when everyone reconnects, even if the form changed meanwhile.

## The story

Asha inspects buildings for fire safety. Basements and plant rooms have no signal, so her answers are saved on her laptop until she is back online.

Two things can go wrong while she is offline:

1. **Ravi answers the same question.** Asha writes that the fire exit is *Clear*, Ravi writes *Blocked*. Many apps keep whichever arrived last and drop the other without telling anyone. Here, that could hide a blocked fire exit.
2. **Head office changes the form.** *Site contact* becomes *First name* and *Last name*. Asha's laptop still has the old form, so her answer no longer fits anywhere.

DriftSync handles both. It keeps both answers and asks head office to choose. It also carries old answers over to the new form: "Meera Rao" becomes *Meera* and *Rao*. When it cannot be sure, it asks a person instead of guessing.

## Who uses it

| Person | What they do |
|---|---|
| Inspector | Fills in inspections, online or offline |
| Head office | Designs the form, and settles answers that disagree |

Building safety is the example. The same problem exists wherever people fill in forms away from a good connection: health visits, surveys, deliveries, repairs.

## How it works, in four ideas

1. **Never overwrite.** Every answer is added to a list, like a bank statement. The screen is worked out from the list.
2. **Remember what each person had seen.** An answer replaces another only if its author had seen the other one. Otherwise both stay, and that is a conflict. Clocks are not trusted, because they are often wrong.
3. **Translate when reading.** Old answers are stored exactly as written, and carried to the newest form only when shown.
4. **Try to break it.** A simulator plays out thousands of bad days, with lost messages, crashes and wrong clocks, and checks that nothing was lost or changed.

## Say it in an interview (about 40 seconds)

> "I built an offline-first inspection app. The hard part isn't saving offline, it's what happens when people reconnect: two of them may have answered the same question, or the form itself may have changed while someone was away. Most apps let the latest write win, which silently loses data. Mine records what each person had seen, so it can tell a real update from a conflict, and it translates old answers to the new form. To check it, I built a simulator that replays thousands of days of crashes and lost messages. It found a bug that happened once in ten thousand runs, which no other test had caught."

## Likely follow-up questions

- Why not just use the time of each answer?
- What happens if the server saves an answer but the reply is lost?
- How do you know the simulator would notice a bug?

The answers are in `docs/notes/`, stages 3, 2 and 4.
