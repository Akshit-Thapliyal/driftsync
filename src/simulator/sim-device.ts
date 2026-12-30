import type { SyncRequest, SyncResponse } from '../core/api';
import { describeAnswer } from '../core/answers';
import { createDevice, type AnswerChange } from '../core/device';
import type { DeviceStore } from '../core/device-store';
import type { Field } from '../core/form';
import type { Answer } from '../core/operation';
import type { FieldAnswer } from '../core/records';
import type { MemoryStore } from './memory-store';
import type { SyncMethod } from './methods';
import type { Random } from './random';
import type { Timetable } from './timetable';
import type { TraceEvent } from './trace';
import { editKey, questionsAfter, type Witness } from './witness';

const hour = 3_600_000;
const names = ['Asha', 'Ravi', 'Meera', 'Dev'];
const words = ['Lakeview', 'Harbour Mill', 'Old Post Office', 'Canal House', 'Meera Rao', 'Mira'];

export function nameOfPerson(number: number): string {
  return names[number] ?? `Person ${number}`;
}

/** One run of the app in one tab, from opening it until it is closed or crashes. */
type Run = { alive: boolean; syncing: boolean; formOpen: boolean };

export type SimulatedDevice = ReturnType<typeof createSimulatedDevice>;

/** A person with a device: they open, type, save, lose signal, and sometimes the app crashes. */
export function createSimulatedDevice(tools: {
  number: number;
  /** Survives crashes, like a real disk. */
  disk: MemoryStore;
  method: SyncMethod;
  random: Random;
  time: Timetable;
  witness: Witness;
  send: (from: number, request: SyncRequest) => Promise<SyncResponse>;
  trace: (event: Omit<TraceEvent, 'at'>) => void;
  hasFaults: () => boolean;
}) {
  const { number, disk, method, random, time, witness, send, trace, hasFaults } = tools;
  const name = nameOfPerson(number);

  let online = true;
  let clockError = random.chance(0.5) ? random.between(-72 * hour, 72 * hour) : 0;
  /** Some people keep the app open in two tabs. Both use the same disk. */
  const tabs = Array.from({ length: random.chance(0.3) ? 2 : 1 }, startApp);
  if (clockError !== 0) traceClock();

  function traceClock(): void {
    const hours = Math.round(clockError / hour);
    const text = `Clock is ${Math.abs(hours)} h ${hours < 0 ? 'behind' : 'ahead'}`;
    trace({ place: number, kind: 'clock-changed', text });
  }

  function startApp() {
    const run: Run = { alive: true, syncing: false, formOpen: false };
    const device = createDevice({
      store: crashable(disk, run),
      now: () => new Date(Date.UTC(2026, 11, 1) + time.now() + clockError),
      send: (request) =>
        online ? send(number, request) : Promise.reject(new Error('This device is offline.')),
    });
    return { run, device };
  }

  /** Lets the app die just before or just after anything it writes to disk. */
  function crashable(store: DeviceStore, run: Run): DeviceStore {
    async function step<Result>(work: () => Promise<Result>): Promise<Result> {
      if (!run.alive) return neverFinishes();
      if (hasFaults() && random.chance(0.01)) return crash(run, 'before saving');
      const result = await work();
      if (hasFaults() && random.chance(0.01)) return crash(run, 'just after saving');
      return result;
    }
    return {
      saveEdits: (edits) => step(() => store.saveEdits(edits)),
      applyReply: (reply) => step(() => store.applyReply(reply)),
      readWaiting: (limit) => (run.alive ? store.readWaiting(limit) : neverFinishes()),
      readPlace: () => (run.alive ? store.readPlace() : neverFinishes()),
      dismissRefused: store.dismissRefused,
      readAll: store.readAll,
    };
  }

  function crash(run: Run, when: string): Promise<never> {
    run.alive = false;
    trace({ place: number, kind: 'crashed', text: `App closes ${when}` });
    time.after(random.between(500, 20_000), () => {
      const tab = tabs.findIndex((one) => one.run === run);
      tabs[tab] = startApp();
      trace({ place: number, kind: 'restarted', text: 'App opens again' });
    });
    return neverFinishes();
  }

  /** Opens an inspection, thinks for a while, then saves what they typed. */
  async function edit(recordIds: string[]): Promise<void> {
    const opened = random.pick(tabs);
    if (!opened.run.alive || opened.run.formOpen) return;
    await readRefusals();

    const contents = await disk.readAll();
    const form = contents.forms.at(-1);
    if (!form) return;
    opened.run.formOpen = true;

    const recordId = random.pick(recordIds);
    const record = method
      .view(contents.operations, contents.forms)
      .find((one) => one.recordId === recordId);
    const conflicts = record?.needsPerson ?? [];
    const fields =
      conflicts.length > 0 && random.chance(0.5)
        ? [random.pick(conflicts).field]
        : random.shuffle(form.fields).slice(0, random.between(1, 2));

    const changes = fields.map((field) => changeAnswer(field, record?.answers));
    const seen = new Map(
      fields.map((field) => [
        field.id,
        new Set(
          contents.operations
            .filter(
              (one) =>
                one.recordId === recordId &&
                questionsAfter(one.fieldId, one.formVersion, form.version, contents.forms).includes(
                  field.id,
                ),
            )
            .map(editKey),
        ),
      ]),
    );

    time.after(random.between(0, 30_000), () => {
      opened.run.formOpen = false;
      if (!opened.run.alive) return; // The app closed before they pressed save.
      void save({ recordId, formVersion: form.version, author: name, changes });
    });

    async function save(details: Parameters<typeof opened.device.save>[0]) {
      const before = await disk.readAll();
      const known = new Set(before.operations.map(editKey));
      void opened.device.save(details).then(
        (operations) => {
          for (const operation of operations) witness.shownAsSaved.add(editKey(operation));
        },
        () => witness.couldNotSave.push(name),
      );
      // Look at the disk itself, because the app may have crashed right after writing.
      for (let turn = 0; turn < 10; turn++) await undefined;
      const added = (await disk.readAll()).operations.filter(
        (operation) => !known.has(editKey(operation)),
      );
      if (added.length === 0) return;
      witness.write(number, added, seen);
      const what = added.map(({ fieldId, value }) => {
        const field = fields.find(({ id }) => id === fieldId);
        return field ? `${field.label}: ${describeAnswer(value, field)}` : fieldId;
      });
      trace({
        place: number,
        kind: 'saved',
        text: what.join(', '),
        opIds: added.map(({ opId }) => opId),
        questions: added.map(({ fieldId }) => `${recordId}/${fieldId}`),
      });
    }
  }

  function changeAnswer(field: Field, answers: FieldAnswer[] | undefined): AnswerChange {
    const current = answers?.find((answer) => answer.field.id === field.id)?.current ?? [];
    return { fieldId: field.id, value: makeUp(field), parents: current };
  }

  function makeUp(field: Field): Answer {
    if (random.chance(0.08)) return null;
    switch (field.type) {
      case 'text':
        return random.pick(words);
      case 'number':
        return random.between(1, 9);
      case 'date':
        return `2026-12-0${random.between(1, 9)}`;
      case 'choice':
        return random.pick(field.choices).id;
    }
  }

  async function sync(): Promise<void> {
    const { run, device } = random.pick(tabs);
    if (!run.alive || run.syncing) return;
    run.syncing = true;
    try {
      await device.sync();
    } catch {
      // Expected when messages are lost. The next sync picks up where this one stopped.
    }
    run.syncing = false;
    const { operations, waiting, refused } = await disk.readAll();
    for (const operation of operations) {
      if (!waiting.has(operation.opId)) witness.shownAsSynced.add(editKey(operation));
    }
    for (const { operation } of refused) witness.shownAsRefused.add(editKey(operation));
    // Sometimes straight away, while a form that was built on the refused answer is still open.
    if (random.chance(0.5)) await readRefusals();
  }

  /** The person reads the "could not sync" notices and clears them. */
  async function readRefusals(): Promise<void> {
    for (const { operation } of (await disk.readAll()).refused) {
      witness.shownAsRefused.add(editKey(operation));
      await disk.dismissRefused(operation.opId);
    }
  }

  return {
    disk,
    edit,
    sync,

    toggleConnection(): void {
      online = !online;
      const text = online ? 'Back online' : 'Loses signal';
      trace({ place: number, kind: online ? 'came-online' : 'went-offline', text });
    },

    changeClock(): void {
      clockError = random.between(-72 * hour, 72 * hour);
      traceClock();
    },

    reconnect(): void {
      if (!online) trace({ place: number, kind: 'came-online', text: 'Back online' });
      online = true;
    },
  };
}

/** What waiting on a crashed app looks like: no result and no error, ever. */
function neverFinishes(): Promise<never> {
  return new Promise(() => undefined);
}
