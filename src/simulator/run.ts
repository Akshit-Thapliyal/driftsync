import { checkRules, type Failure } from './checks';
import { driftSync, type SyncMethod } from './methods';
import { createMemoryStore, type MemoryStore } from './memory-store';
import { createNetwork } from './network';
import { createRandom } from './random';
import { createServer } from './server';
import { createSimulatedDevice } from './sim-device';
import { createTimetable } from './timetable';
import type { TraceEvent } from './trace';
import { createWitness } from './witness';

export type RunResult = {
  seed: number;
  failures: Failure[];
  trace: TraceEvent[];
  counts: { edits: number; synced: number; crashes: number; lostMessages: number };
};

const minute = 60_000;

/**
 * Plays out one working day: people edit, signal drops, messages vanish, apps crash.
 * Then everything reconnects, and the seven rules are checked.
 * The seed decides every choice, so the same seed always plays out the same day.
 */
export async function runSchedule(
  seed: number,
  method: SyncMethod = driftSync,
): Promise<RunResult> {
  const random = createRandom(seed);
  const time = createTimetable();
  const witness = createWitness();
  const events: TraceEvent[] = [];
  let faults = true;

  const trace = (event: Omit<TraceEvent, 'at'>) => void events.push({ at: time.now(), ...event });
  const hasFaults = () => faults;
  const server = createServer({ method, random, time, trace, hasFaults });
  const send = createNetwork({ server, random, time, trace, hasFaults });
  const idsFor = (number: number) => {
    let used = 0;
    return () => `device-${number}-${++used}`;
  };
  const addDevice = (number: number, disk: MemoryStore) =>
    createSimulatedDevice({ number, disk, method, random, time, witness, send, trace, hasFaults });
  const devices = Array.from({ length: random.between(2, 4) }, (_, number) =>
    addDevice(number, createMemoryStore(idsFor(number))),
  );
  const recordIds = ['record-one', 'record-two'].slice(0, random.between(1, 2));

  for (const device of devices) time.after(0, () => void device.sync());

  const steps = random.between(20, 60);
  const dayMs = steps * minute;
  for (let step = 0; step < steps; step++) {
    time.after(random.between(0, dayMs), chooseAction());
  }

  if (random.chance(0.2)) time.after(random.between(0, dayMs), copyDevice);

  time.after(dayMs + minute, () => {
    faults = false;
    for (const device of devices) device.reconnect();
  });
  // Everyone needs one sync to send their own edits and another to receive the rest.
  for (let round = 1; round <= 3; round++) {
    time.after(dayMs + (1 + round * 2) * minute, () => {
      for (const device of devices) void device.sync();
    });
  }
  await time.runAll();

  const failures = checkRules({
    method,
    random,
    witness,
    log: server.log,
    devices: await Promise.all(devices.map((device) => device.disk.readAll())),
  });
  return {
    seed,
    failures,
    trace: events,
    counts: {
      edits: witness.written.size,
      synced: witness.shownAsSynced.size,
      crashes: events.filter((event) => event.kind === 'crashed').length,
      lostMessages: events.filter((event) => event.kind === 'lost').length,
    },
  };

  /** Someone restores a backup, so two devices now believe they are the same one. */
  function copyDevice(): void {
    const from = random.between(0, devices.length - 1);
    const original = devices[from];
    if (!original) return;
    const number = devices.length;
    devices.push(addDevice(number, original.disk.copy(idsFor(number))));
    trace({ place: number, kind: 'copied', text: `Copy of device ${from + 1}` });
  }

  function chooseAction(): () => void {
    const device = () => random.pick(devices);
    const roll = random.next();
    if (roll < 0.45) return () => void device().edit(recordIds);
    if (roll < 0.8) return () => void device().sync();
    if (roll < 0.92) return () => device().toggleConnection();
    if (roll < 0.95) return () => device().changeClock();
    if (roll < 0.98) return () => server.publish();
    return () => server.restart();
  }
}
