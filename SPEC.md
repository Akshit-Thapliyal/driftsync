# DriftSync: Specification

Status: approved 29 December 2026, built, and kept up to date with the code.

## 1. Summary

DriftSync is an inspection app that works offline, even when the form changes while people are away from the network. Devices holding different versions of a form can sync later without silently losing an answer.

**Users**

- **Field inspectors** check buildings where there is often no signal. They need to save work immediately and trust that it will arrive.
- **Head office** designs the form, changes it mid-project, and settles the cases a computer should not guess.

**Problem:** most form tools either block old versions, overwrite one person's edit, or drop answers that no longer fit.

**What a visitor should remember**

1. **Two-device demo:** take a device offline, change the form, reconnect, and see nothing lost.
2. **Failure lab:** run hundreds of simulated crashes and network faults in the browser, swap in a deliberately broken sync method, and watch the checks catch it.

**Platform:** a desktop-first web app that runs in the browser. It is not a mobile app. It runs on `localhost` during development and at a public Cloudflare URL for everyone else. "Device" in this document means any browser holding its own copy of the data; the demo simulates two of them inside one page. Pages still adapt to small screens.

## 2. Features and acceptance criteria

### F1. Projects and access

- F1.1 Creating a project needs only a name and returns two secret links: head office and field.
- F1.2 A field link cannot publish a form. The server answers 403 even if the UI is bypassed.
- F1.3 A wrong or missing token gets 401 and reveals nothing about the project.
- F1.4 Demo projects are deleted after 24 hours. Other projects are deleted after 30 days without activity. The UI states this.

### F2. Offline records

- F2.1 After one online visit, the app opens and reloads with no network.
- F2.2 Records can be created and edited offline, and survive a reload.
- F2.3 An edit and its place in the sync queue are saved in one IndexedDB transaction, so neither exists without the other.
- F2.4 Each record shows one status: **On this device**, **Syncing**, **Synced** or **Could not sync**.
- F2.5 "Synced" appears only after the server confirms the write.
- F2.6 A record with a missing required answer can be saved. It is marked **Incomplete**, not rejected.
- F2.7 If the browser refuses persistent storage, the app says that unsynced work could be cleared.
- F2.8 If the project has expired, local data stays readable and can be downloaded as JSON.
- F2.9 A half-written inspection is kept in the browser until it is saved or cancelled, together with what was on screen when it was opened.

### F3. Sync

- F3.1 Sending the same operation twice stores it once.
- F3.2 If the server saves a batch but the reply is lost, the next sync completes with no duplicate or loss.
- F3.3 One invalid operation does not block the valid ones in its batch. It stays on the device with a reason.
- F3.4 Two tabs of the app on one device never create the same operation ID.
- F3.5 A wrong device clock never changes which edit wins.

### F4. Conflicts

- F4.1 Two edits to one field, made without seeing each other, produce a conflict showing both values, who made them and when.
- F4.2 Edits to different fields of one record merge without a conflict.
- F4.3 Two people entering the same value is not a conflict.
- F4.4 Head office can keep either value or type a new one. The decision is a normal operation, so it syncs like any other edit and works offline.
- F4.5 If another edit arrives that the decision had not seen, the conflict reopens.

### F5. Changing forms

- F5.1 Field types are text, number, date and single choice. A form has 1 to 30 fields.
- F5.2 Head office can make five kinds of change: rename, add, remove, split a text field in two, and replace choices.
- F5.3 Before publishing, a preview shows what happens to existing answers, including how many need review. The count covers records on this device.
- F5.4 Published versions never change. If two people publish from the same version, the second gets a clear message and keeps their draft.
- F5.5 A device receives a new form in the same sync as the data. If a record is open for editing, the person finishes on the version they started.

### F6. Review inbox

- F6.1 One screen lists conflicts and answers that could not be translated.
- F6.2 Every item shows the original answer, its form version and the reason it needs a person.
- F6.3 Answers to removed fields appear under **Archived answers** on the record.

### F7. Two-device demo

- F7.1 One click starts it, with no sign-up. It opens with sample records labelled as invented.
- F7.2 It shows two devices, each with an offline switch and visible form version, plus a head office panel.
- F7.3 A short guide leads to an edit conflict and a split-field case. Visitors can also ignore it and explore.
- F7.4 Both devices use the real sync code and real server. Only the offline switch is simulated, and the page says so.
- F7.5 Reset starts a fresh project.

### F8. Simulator and failure lab

- F8.1 One command runs a chosen number of schedules and prints a seed for any failure.
- F8.2 The same seed and code version always produce the same event trace.
- F8.3 Faults cover offline periods, lost requests, lost replies, duplicates, delays, reordering, crashes before and after saving, server restarts, wrong clocks, copied devices, two tabs on one device and forms published mid-run.
- F8.4 The lab page runs the same simulator in a Web Worker, shows progress, and can be cancelled.
- F8.5 The lab can swap in four broken methods: newest clock wins, confirm before saving, no duplicate removal, and drop what cannot be translated. Each is caught by a named check.
- F8.6 A failure opens a step-by-step timeline showing where data was lost.

## 3. User flows

**Inspector:** open field link → records list → new inspection → save offline → status "On this device" → signal returns → "Synced".

**Head office:** open form → make a change → read the preview → publish → watch the inbox → settle each item.

**Interviewer:** landing page → start demo → follow the guide → open the failure lab → break the sync method → step through the failure.

## 4. How it works

### 4.1 Everything is an operation

Nothing is overwritten. Each saved answer is an immutable operation, and the screen is calculated from all of them.

```ts
type Operation = {
  opId: string;         // "<deviceId>:<seq>"
  recordId: string;
  fieldId: string;      // stable ID, not the label
  value: string | number | null;
  formVersion: number;  // version the person was looking at
  parents: string[];    // edits to this field they had already seen
  author: string;       // display name, not proof of identity
  savedAt: string;      // device time, for display only
};
```

`parents` is captured when the person **opens** the field for editing, not when they save. Anything that arrives in between was not seen.

### 4.2 Merging

For each field of each record:

1. Translate every operation to the latest form.
2. Drop any edit named in the `parents` of another edit to that field.
3. Look at what remains:
   - nothing: empty
   - one distinct value: that is the answer
   - several distinct values: conflict
   - any value that could not be translated: needs review

The result depends only on the **set** of operations, so arrival order and duplicates cannot affect it. This is a small multi-value register, a well-known CRDT. It is written by hand because translating between form versions is the interesting part, and general libraries do not know this app's rules.

### 4.3 Translating

Fields and choices have permanent IDs, which are never reused. Translation goes forward only, one version at a time.

| Change | Effect on an old answer |
|---|---|
| Rename | None. Only the label changes, because the ID is stable |
| Add | None. Old records may become incomplete |
| Remove | Answer becomes archived and stays visible |
| Split | Text is cut at the first space into two new fields. With no space, both parts need review |
| Replace choices | Head office maps each retired choice to a new one, or marks it "ask a person" |

**Example:** a v1 device changes *Site contact* to "Meera Rao" while a v2 device changes *First name* to "Mira". The v1 edit becomes two effects: *First name* conflicts, and *Last name* becomes "Rao" with no conflict.

### 4.4 Hard cases

| Case | Expected result |
|---|---|
| v1 edits the full name while v2 edits the first name | Conflict on the first name only |
| Field removed while an offline device edits it | The late answer is archived and visible |
| "Damaged" is replaced by "Minor damage" and "Major damage" | Needs review, original shown |
| Device clock is two days ahead | Displayed time is wrong; the merge is unaffected |
| App closes after the server saves but before the reply | Resent, recognised as a duplicate, marked synced |
| New form arrives while a record is open | The edit is saved in the old version, then translated |
| Browser storage is cleared | Unsynced work is lost, which no design can prevent; the device gets a new ID, so IDs do not clash |

### 4.5 Rules that must always hold

1. **Local durability:** an edit shown as saved survives an app crash.
2. **Server durability:** every confirmed operation is in the server log.
3. **Convergence:** devices with the same operations and form show the same result.
4. **Repeat safety:** receiving an operation twice changes nothing.
5. **Order independence:** delivery order does not change the result.
6. **No silent loss:** every operation is current, replaced by an edit that had seen it, in conflict, in review, or archived.
7. **Right answer:** every question shows the value and status that a separate calculation expects.

## 5. Architecture

```text
React app (inspector or head office)
  screens -> sync core -> IndexedDB
                 |
                 |  POST /sync (sends and receives)
                 v
Cloudflare Worker: routing, input limits
                 |
                 v
Durable Object, one per project: tokens, forms, operation log (SQLite)
```

| Choice | Why | Trade-off |
|---|---|---|
| TypeScript everywhere | Browser, server and simulator run the same sync code | Runtime input still needs checking, done with Zod |
| Cloudflare Workers | Free hosting for app and API | Tied to one provider |
| One Durable Object per project | Handles a project's writes in one place, giving one clear order | One very busy project has a throughput ceiling |
| Server stores but does not merge | Small server, low CPU use, and translation fixes apply by recalculating | Each device does the merging |
| Plain HTTP, checking every few seconds | One delivery path to test and explain | Updates are not instant |
| One package with clear folders | Easy to navigate and run | Boundaries are enforced by lint rules |
| Plain CSS with shared variables | No styling library to learn | A little more CSS to write |

The core receives its storage, network, clock and random source from outside. The app passes real ones and the simulator passes controllable fakes, so both run the same sync logic.

**What the simulator cannot prove:** real IndexedDB, real browsers and Cloudflare itself. The same storage tests therefore run against the fake and real stores, and Playwright tests the full app.

```text
src/
  core/        operations, merging, translation, sync (no browser or server code)
  simulator/   fake network and storage, faults, checks, broken methods
  server/      Worker, Durable Object, SQLite storage
  web/         screens, components, IndexedDB storage, styles
tests/e2e/     Playwright tests
docs/          decisions, bugs found, explanation notes
```

**Planned dependencies:** React, React Router, Zod, `idb`, `vite-plugin-pwa`. **Development:** Vite, Wrangler, Vitest with Cloudflare's test pool, Playwright, axe, ESLint, Prettier.

## 6. Data model

**Server, per project (SQLite)**

| Table | Columns |
|---|---|
| `project` | name, head_office_token_hash, field_token_hash, created_at |
| `forms` | version (primary key), body (the whole version as JSON) |
| `operations` | position (primary key), op_id (unique), body (the whole operation as JSON), received_at |

Beside the tables, one stored value called `life` holds whether the project is a demo, when it was created and when it was last used. It sets an alarm, and when the alarm rings everything is deleted. It is separate because projects made before Stage 6 have no such columns. Their 30 days start when they are next opened.

`position` is the server's arrival order. Devices use it only to ask for "everything after N"; it never decides a winner.

**Device (IndexedDB)**

| Store | Contents |
|---|---|
| `operations` | operation and sync state; indexed by sync state |
| `forms` | every published version |
| `refused` | operations the server would not accept, with the reason |
| `meta` | device ID, next sequence number, last position |

Project links and the person's display name are in `localStorage`.

## 7. API

All bodies are JSON. Project routes need `Authorization: Bearer <token>`.

| Route | Purpose | Main errors |
|---|---|---|
| `POST /api/projects` | Create a project; returns its ID and two tokens | 400, 429 |
| `GET /api/projects/:id` | Name, role, latest version, expiry | 401 |
| `POST /api/projects/:id/sync` | Send up to 100 operations and receive what is new | 400, 401, 413 |
| `POST /api/projects/:id/forms` | Publish changes against a base version | 400, 401, 403, 409 |
| `GET /api/health` | Confirms the Worker and Durable Object storage respond; returns the deployed commit | 503 |

**Sync request:** `operations`, `afterPosition`, `knownFormVersion`.
**Sync response:** `results` (accepted, duplicate or rejected with a reason, per operation), `forms`, `operations`, `nextPosition`, `hasMore`.

- Forms and operations arrive together, so a device always has the form it needs.
- The reply is sent only after the write is committed.
- An operation ID reused with different content is rejected, never overwritten.
- An operation that names a parent the server has never seen is sent back. Otherwise it could hide an answer that has not been written yet. The device leaves that parent out and sends it again.
- An operation can name up to 1,000 parents.
- One reply holds at most 500 operations and about 1 MB. The device asks again until it has everything.
- A question can have at most 20 choices, all with different words, and one form version at most 50 changes.
- A refused answer that a person removes from the list is still remembered on the device, because an open form may be built on it.
- Known limit: anyone with a link can fill that project, or use up the day's free requests. Only user accounts would solve this properly.
- An operation built on one refused in the same request is sent back. The device points it at whatever the refused one had replaced, then sends it again.
- For a new form version, the client sends the changes and the server works out the resulting form.
- An expired project is indistinguishable from an unknown one, so both return 401. The app then explains that the link is wrong or the project has expired.

**Error shape:** `{ "error": { "code": "form_out_of_date", "message": "Someone published a newer version.", "requestId": "..." } }`

## 8. Security and limits

- Tokens hold at least 128 random bits. The server stores only SHA-256 hashes.
- Links carry the token after `#`, so browsers do not send it in page requests. The app then removes it from the address bar.
- Anyone holding a link has that role. There are no accounts, so author names are labels, not proof. The UI says so.
- Zod checks every request: body up to 256 KB, text up to 2,000 characters, 100 operations per request, 5,000 per demo project and 20,000 per other project.
- Values must match the field type in the form version they claim.
- User text is never rendered as HTML. A strict Content Security Policy is set.
- Each API request writes one structured log line: request ID, route, status, duration and error code. Error replies include the request ID so a failure can be traced.
- Logs never contain tokens, link fragments or answers.
- Sample data is invented, and the UI asks people not to enter personal data.

**Cloudflare free limits (checked 29 December 2026):** per day, 100,000 Worker requests, 100,000 Durable Object requests, 100,000 rows written and 5 million rows read; 5 GB stored in total; 10 ms CPU per Worker request. Static files are free and unlimited.

Each stored operation costs about two row writes, one for the row and one for its unique index. That allows roughly 50,000 operations a day across all projects. Once the limit is reached the API fails until 00:00 UTC, but local work and the failure lab continue.

**Limiting project creation:** Cloudflare's rate-limit binding is only approximate, so a small Durable Object counts exactly: 20 projects per network in 10 minutes and 500 a day overall. An IPv6 address is counted by its first four groups, because one connection has billions of addresses.

## 9. Visual direction

**Idea:** a building cut open. You can see who has signal, who does not, and where their answers meet. The owner chose this direction ("Cutaway", with the moving ribbons from "Currents") on 30 Dec 2026, replacing the plainer look of Stages 1 to 5.

**Not allowed:** stock dashboard cards, gradient hero sections, decorative charts, component-library defaults, or filler text. Every element must show state, explain the problem, or help someone act.

- **Colour:** sky blue and warm paper, with navy text and buttons. Yellow has one meaning: *this exists only on this device*. Red is for conflicts and failures, green for synced. Blue, orange and navy only tell the sides of a disagreement apart.
- **State is never colour alone:** every status has an icon and a word.
- **Type:** Figtree, with Atkinson Hyperlegible Mono for versions, links and seeds. Fonts are bundled for offline use.
- **Layout:** designed first for a wide desktop workspace. The demo places two devices side by side with the server's log between them and a timeline below. It narrows to one column on small screens. Touch targets are at least 44 px.
- **Drawings:** the cut-open building on the first page, a small building beside each inspection, and a picture for each fire exit answer. The small building is picked from the record's ID and says nothing about the real place. Questions that head office adds have no pictures, so their answers are shown as text.
- **Signature elements:** when answers differ, a ribbon runs from each one to the place where they meet. Each answer also has a history strip showing who changed it, on which form version, and what replaced it.
- **Motion:** used only to show answers travelling to where they meet. Ribbons stop within five seconds unless someone is pointing at an answer, and are off under reduced-motion settings.
- **Words:** "On this device", not "pending operation".

**Process:** Stage 1 begins with a visual prototype of the demo, record and failure lab screens. The owner approves the look before real screens are built. The approved look is `docs/design/cutaway-*.png`, with the ribbons from `currents-desktop.png`. `prototype.html` is the earlier design, kept for its layout of the demo and failure lab.

Every screen has loading, empty and error states, works at 360 px wide and by keyboard, and targets WCAG 2.2 AA.

**Screens:** landing, demo, failure lab, records list, record, form editor, review inbox.

## 10. Quality targets

These are targets, not results. Only measured numbers go in the README or resume.

- 100,000 simulated schedules pass all seven rules.
- 1,000 queued operations sync in under 10 seconds on a normal connection.
- 10,000 operations recalculate in under 500 ms on a mid-range laptop.
- The landing page scores at least 95 for accessibility and 90 for performance in Lighthouse.

## 11. Out of scope

Accounts and passwords, photos, CSV export, record deletion, live co-editing, WebSockets, translation to older versions, changing a field's type, log compaction, native apps, notifications, multiple languages, and real personal data.

**Changes from the original plan:** removed the hybrid clock, WebSockets, `fast-check` and pnpm workspaces; added the in-browser failure lab; made renames free by using stable IDs; changed late answers for removed fields from "needs review" to "archived", so removing a field does not flood the inbox.
